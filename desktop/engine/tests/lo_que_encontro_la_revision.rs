//! Las planillas de la revisión de MIO escritorio (14/12/2026), cada una con el número que tiene que dar:
//! una por cada error que se encontró en el motor, para que no vuelva.

use mio_engine::progress::Progress;
use mio_engine::sheet::Sheet;
use serde_json::Value;
use std::path::PathBuf;

/// Una carpeta por prueba (corren a la vez).
fn carpeta() -> PathBuf {
    let prueba = std::thread::current().name().unwrap_or("prueba").replace("::", "_");
    let dir = std::env::temp_dir().join("mio_revision").join(prueba);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn abrir(name: &str, text: &str) -> Sheet {
    let path = carpeta().join(name);
    std::fs::write(&path, text).unwrap();
    Sheet::open(&path, None, &Progress::NONE).unwrap_or_else(|e| panic!("{name}: {e}"))
}

fn analizar(s: &Sheet) -> Value {
    s.analysis(None, &Progress::NONE).unwrap()
}

/// Ventas de un mes con tendencia y temporada (para que un modelo le gane a repetir lo último).
fn venta_del_mes(i: usize) -> f64 {
    (1000.0 + 30.0 * i as f64 + 250.0 * (i as f64 * std::f64::consts::TAU / 12.0).sin()).round()
}

/// M1: una fila por mes durante 30 meses es la forma más común de llevar ventas, y no tenía pronóstico
/// (por semana, 3 de cada 4 semanas quedaban vacías). Igual con los meses escritos como texto y con
/// planillas que solo tienen algunos días de cada mes.
#[test]
fn las_ventas_mensuales_tienen_pronostico() {
    let fecha = |i: usize| format!("01/{:02}/{}", 1 + i % 12, 2022 + i / 12);
    let mensual: String = (0..30).map(|i| format!("{};{}\n", fecha(i), venta_del_mes(i))).collect();
    const MESES: [&str; 12] = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
    let texto: String = (0..30).map(|i| format!("{}-{};{}\n", MESES[i % 12], 22 + i / 12, venta_del_mes(i))).collect();
    let dias: String = (0..30)
        .flat_map(|i| (1..=12).map(move |d| format!("{d:02}/{:02}/{};{}\n", 1 + i % 12, 2022 + i / 12, venta_del_mes(i) / 12.0)))
        .collect();
    for (name, rows) in [("mensual.csv", mensual), ("meses_en_texto.csv", texto), ("dias_1_a_12.csv", dias)] {
        let a = analizar(&abrir(name, &format!("fecha;ventas\n{rows}")));
        let m = &a["forecast"]["metrics"];
        assert!(m["error"].is_null(), "{name}: {m}");
        assert_eq!(m["frecuencia"], "Mensual", "{name}");
    }
}

/// Tickets de un café sin número de ticket: fecha, producto, cantidad y total.
fn cafe(filas: usize) -> Vec<(String, &'static str, u32, u32)> {
    (0..filas)
        .map(|i| {
            let (producto, precio) = if i % 5 < 3 { ("Café", 900) } else { ("Medialunas", 1500) };
            (format!("{:02}/{:02}/2025", 1 + i / 30 % 28, 1 + i / 840 % 12), producto, 1, precio)
        })
        .collect()
}

/// M2: dos cafés iguales el mismo día son dos filas idénticas y dos ventas. Se borraban como duplicadas y
/// el total bajaba un 40 %. Con un número de ticket, una fila repetida sí es la misma cargada dos veces.
#[test]
fn no_se_borran_ventas_repetidas_reales() {
    let filas = cafe(800);
    let total: u32 = filas.iter().map(|f| f.3).sum();
    let text: String = filas.iter().map(|(d, p, c, t)| format!("{d};{p};{c};{t}\n")).collect();
    let s = abrir("cafe.csv", &format!("fecha;producto;cantidad;total\n{text}"));
    assert_eq!(s.frame.rows(), 800);
    assert_eq!(s.total("total"), Some(total as f64));
    assert!(s.report.duplicates_kept > 300, "se avisa cuántas se repiten: {}", s.report.duplicates_kept);
    assert!(s.overview()["avisos"].to_string().contains("iguales a otra"), "{}", s.overview()["avisos"]);

    // Con número de ticket, la última fila (el ticket 799 otra vez) es la misma venta cargada dos veces.
    let mut text: String = filas.iter().enumerate().map(|(i, (d, p, c, t))| format!("{i};{d};{p};{c};{t}\n")).collect();
    text.push_str(&format!("799;{};{};{};{}\n", filas[799].0, filas[799].1, filas[799].2, filas[799].3));
    let s = abrir("cafe_con_ticket.csv", &format!("nro_ticket;fecha;producto;cantidad;total\n{text}"));
    assert_eq!((s.frame.rows(), s.report.duplicates_removed), (800, 1));
    assert_eq!(s.total("total"), Some(total as f64));
}

/// M4: en el café el total solo vale 900 o 1.500, y por tener pocos valores pasaba a ser una categoría:
/// se analizaba la fecha y no había pronóstico ni valores raros. Una columna que se llama total, monto,
/// importe, venta o precio queda como número, y una fecha nunca es lo que se analiza.
#[test]
fn un_total_con_pocos_valores_se_sigue_analizando() {
    let text: String = cafe(800).iter().map(|(d, p, c, t)| format!("{d};{p};{c};{t}\n")).collect();
    let s = abrir("cafe.csv", &format!("fecha;producto;cantidad;total\n{text}"));
    let a = analizar(&s);
    assert_eq!(a["target_col"], "total");
    assert!(a["profile"]["numeric_columns"].as_array().unwrap().contains(&"total".into()));
    assert!(!a["forecast"]["metrics"].as_object().unwrap().is_empty(), "corre el pronóstico");

    // Sin ninguna columna de números, se analiza la primera que no es una fecha.
    let text: String = cafe(100).iter().map(|(d, p, _, _)| format!("{d};{p}\n")).collect();
    let a = analizar(&abrir("sin_numeros.csv", &format!("fecha;producto\n{text}")));
    assert_eq!(a["target_col"], "producto");
}
