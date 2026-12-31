//! Mercado Litoral: 18 CSV con problemas sembrados a propósito, cada uno anotado en
//! `_anomalias_inyectadas.csv`, para medir qué entiende MIO y qué se le escapa. Los datos no están en el
//! repo (175 MB, `gen.py` los regenera): la prueba corre si están en `$MERCADO_LITORAL` o en
//! `~/Downloads/mercado_litoral`, y si no, avisa y pasa.

use mio_engine::combine::Step;
use mio_engine::progress::Progress;
use mio_engine::sheet::{Sheet, Source};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

const FILES: [&str; 18] = [
    "_anomalias_inyectadas", "clientes", "compras", "devoluciones", "empleados", "inventario_mensual_2023", "inventario_mensual_2024",
    "inventario_mensual_2025", "macro_mensual", "productos", "promociones", "proveedores", "sensores_frio", "tiendas", "ventas_detalle_2023",
    "ventas_detalle_2024", "ventas_detalle_2025", "ventas_tickets",
];

fn folder() -> Option<PathBuf> {
    let dir = std::env::var_os("MERCADO_LITORAL").map(PathBuf::from).or_else(|| Some(PathBuf::from(std::env::var_os("HOME")?).join("Downloads/mercado_litoral")))?;
    dir.join("_anomalias_inyectadas.csv").exists().then_some(dir)
}

/// `(ticket, línea)` de cada problema sembrado en `ventas_detalle`, por tipo.
fn seeded(dir: &Path) -> HashMap<String, HashSet<(String, String)>> {
    let mut out: HashMap<String, HashSet<(String, String)>> = HashMap::new();
    let mut r = csv::Reader::from_path(dir.join("_anomalias_inyectadas.csv")).unwrap();
    for row in r.records().flatten() {
        if &row[0] == "ventas_detalle" {
            if let Some((ticket, line)) = row[1].split_once('#') {
                out.entry(row[3].to_string()).or_default().insert((ticket.to_string(), line.to_string()));
            }
        }
    }
    out
}

#[test]
fn entiende_mercado_litoral() {
    let Some(dir) = folder() else {
        eprintln!("Sin los datos de Mercado Litoral: esta prueba no corrió.");
        return;
    };
    let files: Vec<PathBuf> = FILES.iter().map(|f| dir.join(format!("{f}.csv"))).collect();
    let t = std::time::Instant::now();
    let s = Sheet::open_many(&files.iter().map(|p| p.as_path()).collect::<Vec<_>>(), &Progress::NONE).unwrap();
    eprintln!("abrir y unir: {:?}", t.elapsed());

    // Las ventas de los tres años quedan juntas, aunque en 2025 cambien las columnas.
    let Source::Combined(steps) = &s.source else { panic!("tienen que quedar unidas") };
    let sales = steps.iter().find_map(|x| match x {
        Step::Stacked { files, rows, renamed } if files.iter().any(|f| f.contains("ventas_detalle")) => Some((files, rows, renamed)),
        _ => None,
    }).expect("ventas apiladas");
    assert_eq!(sales.0.len(), 3, "{steps:?}");
    assert_eq!(*sales.1, 1_157_455);
    assert!(sales.2.iter().any(|(_, from, to)| from == "precio_unit" && to == "precio_unitario"), "{:?}", sales.2);
    assert!(s.frame.col("canal").is_some(), "la columna nueva de 2025 queda");

    let text = |name: &str, i: usize| -> String { mio_engine::anomalies::cell_text(s.frame.col(name).unwrap(), i) };
    let number = |name: &str, i: usize| s.frame.col(name).unwrap().numbers().unwrap()[i];
    let n = s.frame.rows();
    let at: HashMap<(String, String), usize> = (0..n).map(|i| ((text("ticket_id", i), text("linea", i)), i)).collect();
    let row = |ticket: &str, line: &str| at[&(ticket.to_string(), line.to_string())];

    // Las líneas cargadas dos veces se sacan: el ticket con su línea dice cuál es cada una. Quedan solo las que
    // tienen el ticket o la línea vacíos.
    eprintln!("repetidas: {} afuera, {} quedan", s.report.duplicates_removed, s.report.duplicates_kept);
    assert!(s.report.duplicates_removed > 0);
    assert!(s.report.duplicates_kept * 100 <= s.report.duplicates_removed, "quedan demasiadas repetidas");

    // Coma decimal y moneda: cada valor con su formato, en la misma columna.
    let close = |a: f64, b: f64, what: &str| assert!((a - b).abs() < 0.01, "{what}: {a} y {b}");
    let mut raw = csv::Reader::from_path(dir.join("ventas_detalle_2023.csv")).unwrap();
    let mut seen_comma = 0;
    for rec in raw.records().flatten() {
        if rec[4].contains(',') && !rec[4].contains('.') && seen_comma < 200 && at.contains_key(&(rec[0].to_string(), rec[1].to_string())) {
            let i = row(&rec[0], &rec[1]);
            close(number("precio_unitario", i), rec[4].replace(',', ".").parse().unwrap(), &rec[4]);
            seen_comma += 1;
        }
    }
    assert_eq!(seen_comma, 200);
    let mut tickets = csv::Reader::from_path(dir.join("ventas_tickets.csv")).unwrap();
    let mut seen_money = 0;
    for rec in tickets.records().flatten() {
        if rec[11].contains('$') && seen_money < 200 {
            if let Some(i) = (1..7).find_map(|line| at.get(&(rec[0].to_string(), line.to_string()))) {
                let want: f64 = rec[11].replace(['$', ' ', '.'], "").replace(',', ".").parse().unwrap();
                close(number("total_neto", *i), want, &rec[11]);
                seen_money += 1;
            }
        }
    }
    assert_eq!(seen_money, 200);
    // El IVA con coma y el costo no se multiplican por 100.
    // El de un producto sin código o fuera del catálogo no se puede saber, y queda vacío.
    // Que sean pocos: si la mayoría quedara vacía, lo que sigue no probaría nada.
    let no_data = |name: &str, i: usize| ["null", mio_engine::clean::NO_DATA].contains(&text(name, i).as_str());
    let few_empty = |name: &str, rows: &[usize]| {
        let empty = rows.iter().filter(|&&i| no_data(name, i)).count() as f64 / rows.len() as f64;
        eprintln!("{name}: {:.2} % sin dato en {} filas", empty * 100.0, rows.len());
        assert!(empty <= 0.05, "{name}: {:.1} % sin dato", empty * 100.0);
    };
    let all: Vec<usize> = (0..n).collect();
    few_empty("iva_pct", &all);
    few_empty("sku", &all);
    // Si acepta marketing lo dice la ficha del cliente, y casi la mitad de las ventas no tiene cliente cargado.
    let with_client: Vec<usize> = all.iter().copied().filter(|&i| !no_data("cliente_id", i)).collect();
    assert!(with_client.len() * 2 > n, "{} de {n} ventas con cliente", with_client.len());
    few_empty("acepta_marketing", &with_client);
    let iva: HashSet<String> = (0..n).step_by(97).map(|i| text("iva_pct", i)).filter(|v| v != "null").collect();
    assert!(iva.iter().all(|v| v == "21" || v == "10.5"), "{iva:?}");

    // Las fechas: se leen todas las que existen, y las de 2027 dejan de arruinar la serie.
    let o = s.overview();
    let fecha = o["columnas"].as_array().unwrap().iter().find(|c| c["nombre"] == "fecha_hora").unwrap();
    eprintln!("fechas: {} a {}; vacías {}", fecha["fechas"]["desde"], fecha["fechas"]["hasta"], fecha["vacios"]);
    assert_eq!(fecha["fechas"]["meses"].as_array().unwrap().len(), 36, "{}", fecha["fechas"]["hasta"]);
    assert!(fecha["fechas"]["hasta"].as_str().unwrap().starts_with("2025-12"));

    // Lo escrito distinto cuenta como una sola cosa.
    let distinct = |name: &str| o["columnas"].as_array().unwrap().iter().find(|c| c["nombre"] == name).unwrap()["distintos"].as_u64().unwrap();
    eprintln!("medio_pago {} · tienda_id {} · sku {} · acepta_marketing {}", distinct("medio_pago"), distinct("tienda_id"), distinct("sku"), distinct("acepta_marketing"));
    assert!(distinct("medio_pago") <= 8);
    assert!(distinct("tienda_id") <= 42);
    // Códigos: `sku-000123` y `SKU000123` pasan a `SKU-000123`; quedan aparte solo los que no están en el catálogo.
    // (los vacíos dicen "Sin dato").
    let skus: Vec<String> = (0..n).step_by(7).map(|i| text("sku", i)).filter(|v| v != mio_engine::clean::NO_DATA).collect();
    let clean_sku = skus.iter().filter(|v| v.starts_with("SKU-")).count() as f64 / skus.len() as f64;
    assert!(clean_sku > 0.998, "{clean_sku}");
    let marketing: HashSet<String> = (0..n).step_by(11).map(|i| text("acepta_marketing", i)).filter(|v| v != mio_engine::clean::NO_DATA).collect();
    assert_eq!(marketing.len(), 2, "{marketing:?}");
    assert!((0..n).step_by(11).all(|i| !text("apellido", i).contains('Ã')), "sin acentos rotos");
    assert!(!s.profile.of_kind("numérica").iter().any(|c| ["lat", "lon", "ean13"].contains(&c.as_str())), "ni coordenadas ni códigos como cantidades");

    // Lo que MIO marca contra lo sembrado.
    let t = std::time::Instant::now();
    let a = s.analysis(Some("subtotal"), &Progress::NONE).unwrap();
    eprintln!("analizar: {:?}", t.elapsed());
    let seeds = seeded(&dir);
    let problems = s.problems();
    let of = |column: &str, kind: &str| -> HashSet<(String, String)> {
        problems.iter().filter(|p| p.column == column && p.kind == kind).flat_map(|p| p.rows.iter().map(|&i| (text("ticket_id", i), text("linea", i)))).collect()
    };
    let score = |what: &str, seed: &str, found: &HashSet<(String, String)>| -> f64 {
        let want: HashSet<_> = seeds[seed].iter().filter(|k| at.contains_key(*k)).collect();
        let hit = want.iter().filter(|k| found.contains(**k)).count();
        let recall = hit as f64 / want.len().max(1) as f64;
        eprintln!("{what}: encontró {hit} de {} sembradas ({:.0} %); marcó {}", want.len(), recall * 100.0, found.len());
        recall
    };
    // Los falsos avisos: de todo lo que marca en las ventas, qué parte es un error sembrado que cambia un número.
    let errors: HashSet<&(String, String)> = ["cantidad negativa", "precio cero", "outlier (x100)", "outlier extremo"].iter().flat_map(|k| seeds[*k].iter()).collect();
    let mut marked: HashSet<(String, String)> = problems.iter().flat_map(|p| p.rows.iter().map(|&i| (text("ticket_id", i), text("linea", i)))).collect();
    for r in a["anomalies"]["metrics"]["anomaly_records"].as_array().unwrap() {
        marked.insert((r["ticket_id"].as_str().map_or_else(|| r["ticket_id"].to_string(), str::to_string), r["linea"].to_string().trim_end_matches(".0").to_string()));
    }
    // Un total de ticket que no coincide con su detalle está mal en todas las líneas de ese ticket.
    let tickets: HashSet<String> = csv::Reader::from_path(dir.join("_anomalias_inyectadas.csv")).unwrap().records().flatten()
        .filter(|r| &r[0] == "ventas_tickets" && &r[3] == "no coincide con suma del detalle").map(|r| r[1].to_string()).collect();
    let is_error = |k: &(String, String)| errors.contains(k) || tickets.contains(&k.0);
    let right = marked.iter().filter(|k| is_error(k)).count();
    eprintln!("de las {} filas que marca, {} son errores sembrados ({:.1} %)", marked.len(), right, right as f64 / marked.len().max(1) as f64 * 100.0);
    for p in problems {
        let rows: HashSet<(String, String)> = p.rows.iter().map(|&i| (text("ticket_id", i), text("linea", i))).collect();
        eprintln!("  {:>6} filas, {:>5.1} % sembradas · {}", rows.len(), rows.iter().filter(|k| is_error(k)).count() as f64 / rows.len().max(1) as f64 * 100.0, p.text);
    }
    // Un ×100 es un error de tipeo; lo lejos sin ese patrón, un error o algo real (según se junte en pocos días).
    let far = |column: &str| -> HashSet<(String, String)> { ["tipeo", "lejos", "evento"].iter().flat_map(|k| of(column, k)).collect() };
    // Primero se mide todo y después se exige: si algo falla, igual se ve el resto.
    let found = [
        (score("cantidad negativa", "cantidad negativa", &of("cantidad", "negativo")), 0.99),
        (score("precio cero", "precio cero", &of("precio_unitario", "cero")), 0.99),
        (score("precio ×100 como tipeo", "outlier (x100)", &of("precio_unitario", "tipeo")), 0.9),
        (score("cantidad extrema", "outlier extremo", &far("cantidad")), 0.8),
    ];
    eprintln!("devoluciones: {}", a["anomalies"]["metrics"]["devoluciones"]);
    assert!(right as f64 >= 0.9 * marked.len() as f64, "demasiados falsos avisos");
    assert!(found.iter().all(|(recall, min)| recall > min), "{found:?}");
    let m = &a["anomalies"]["metrics"];
    eprintln!("n_anomalias {}; {} ejemplos", m["n_anomalias"], m["anomaly_records"].as_array().unwrap().len());

    // Lo que se puede deducir de la misma planilla no va a la mediana.
    for (name, (k, how, accuracy)) in &s.report.inferred {
        eprintln!("  deducido {name}: {k} {how} ({:.1} %)", accuracy * 100.0);
    }
    let (filled, how, accuracy) = s.report.inferred.get("subtotal").expect("el subtotal sale de una cuenta");
    assert!(*filled > 8_000 && how.contains("calculadas como") && *accuracy > 0.97, "{filled} {how} {accuracy}");
    assert!(s.report.inferred.values().all(|(_, _, a)| *a >= 0.9), "nada se deduce con una regla floja");

    // Con todo eso, hay predicción.
    let forecast: &Value = &a["forecast"];
    assert!(forecast["metrics"]["error"].is_null(), "{}", forecast["metrics"]["error"]);
    let f = &forecast["metrics"];
    eprintln!("predicción ({}, {}): {} · error {} contra {} de lo obvio", f["frecuencia"], f["agregado"], f["competencia"]["ganador"], f["competencia"]["error_ganador"], f["competencia"]["error_regla_simple"]);
    assert_eq!(f["agregado"], "total", "lo vendido se proyecta como total por período");
    eprintln!("{:?}", a["charts"].as_array().unwrap().iter().map(|c| c["metadata"]["title"].as_str().unwrap().to_string()).collect::<Vec<_>>());
}
