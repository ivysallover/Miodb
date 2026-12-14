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

/// M3 y M7: un monto vacío se completaba con la mediana y sumaba al total (con 1 de cada 5 vacíos, un
/// 14,6 % de más), y un comentario vacío con el más común («Señora pagó con débito» en 301 filas). Un monto
/// vacío queda vacío y se avisa que el total es el de lo que está escrito; una categoría vacía pasa a «Sin dato».
#[test]
fn no_se_inventan_montos_ni_comentarios() {
    const NOTAS: [&str; 3] = ["Señora pagó con débito", "Pidió factura A", "Cliente de siempre"];
    let mut text = String::from("fecha;sucursal;observacion;total\n");
    let mut total = 0.0;
    for i in 0..1000 {
        let monto = 200.0 + (i * 37 % 900) as f64;
        let escrito = i % 5 != 0;
        if escrito {
            total += monto;
        }
        let nota = if i % 3 == 0 { NOTAS[i % 3] } else if i % 7 == 0 { NOTAS[1] } else { "" };
        let sucursal = if i % 11 == 0 { "" } else { ["Norte", "Sur"][i % 2] };
        text.push_str(&format!("{:02}/{:02}/2025;{sucursal};{nota};{}\n", 1 + i % 28, 1 + i / 84, if escrito { monto.to_string() } else { String::new() }));
    }
    let s = abrir("ventas.csv", &text);
    assert_eq!(s.total("total"), Some(total));
    assert_eq!(s.frame.col("total").unwrap().numbers().unwrap().iter().filter(|x| x.is_nan()).count(), 200);
    let filas = |col: &str, valores: &[&str]| -> u64 {
        let valores: Vec<String> = valores.iter().map(|v| v.to_string()).collect();
        let r = s.rows_where(col, &valores, "total", 0).unwrap();
        r["grupos"].as_array().unwrap().iter().map(|g| g["filas"].as_u64().unwrap()).sum()
    };
    assert_eq!(filas("observacion", &NOTAS[..1]), 334, "nadie escribió más comentarios");
    assert_eq!(filas("sucursal", &["Norte", "Sur"]), 909, "las sucursales vacías no pasan a Norte");
    assert_eq!(filas("sucursal", &["Sin dato"]), 91, "y se ven aparte");
    let avisos = s.overview()["avisos"].to_string();
    assert!(avisos.contains("«total» está vacía en 200 de 1000 filas: los totales y promedios son de las 800 que tienen valor."), "{avisos}");
    let a = analizar(&s);
    assert_eq!(a["kpis"]["Total"], mio_engine::pynum::format_number(total));
    assert!(a["cleaning_report"]["actions"].to_string().contains("200 celdas vacías quedaron vacías"), "{}", a["cleaning_report"]);
    // El pronóstico sigue tomando cada fila como una venta que pasó (ver `desktop/MEDICIONES.md`).
    assert!(!a["forecast"]["metrics"].as_object().unwrap().is_empty());
}

/// M10 y M13: un código de producto se repite y no se suma; «circuito» no es un CUIT; las columnas que se
/// cuentan son las del archivo, sin las que agrega MIO.
#[test]
fn los_codigos_no_se_suman_y_las_columnas_son_las_del_archivo() {
    use mio_engine::clean::{ID, NUMERIC};
    let filas: String = (0..400).map(|i| format!("{},{},{}\n", 1000 + i % 40, 100 + i % 60, 100 + i * 37 % 90)).collect();
    let s = abrir("codigos.csv", &format!("sku,circuito,importe\n{filas}"));
    assert_eq!(s.profile.kind("sku"), Some(ID));
    assert_eq!(s.profile.kind("circuito"), Some(NUMERIC));
    let a = analizar(&s);
    assert_eq!(a["kpis"]["Columnas"], 3);
    assert_eq!(a["profile"]["n_cols"], 3);
}

/// M6: con formato argentino, 1.500 en una columna de enteros es mil quinientos, no uno y medio.
#[test]
fn mil_quinientos_es_mil_quinientos() {
    let cantidades = ["7", "12", "3", "1.500"];
    let filas: String = (0..200).map(|i| format!("{:02}/03/2025;Café;{};$ {}.{:03},{:02}\n", 1 + i % 28, cantidades[i % 4], 1 + i % 90, i * 7 % 1000, i % 100)).collect();
    let s = abrir("cantidades.csv", &format!("Fecha;Producto;Cantidad;Importe\n{filas}"));
    let cantidad = s.frame.col("Cantidad").unwrap().numbers().unwrap();
    assert_eq!(cantidad.iter().filter(|x| **x == 1500.0).count(), 50, "{:?}", s.report.actions);
}

/// M12: el cliente 7 de las ventas es el 007 de la planilla de clientes.
#[test]
fn el_cruce_ve_claves_con_ceros_adelante() {
    let dir = carpeta();
    let ventas: String = (0..60).map(|i| format!("{:02}/03/2025,{},{}\n", 1 + i % 28, 1 + i % 6, 100 + i)).collect();
    let clientes: String = (1..=6).map(|i| format!("{i:03},Cliente {i}\n")).collect();
    std::fs::write(dir.join("ventas.csv"), format!("fecha,cliente_id,monto\n{ventas}")).unwrap();
    std::fs::write(dir.join("clientes.csv"), format!("id,nombre\n{clientes}")).unwrap();
    let (v, c) = (dir.join("ventas.csv"), dir.join("clientes.csv"));
    let s = Sheet::open_many(&[v.as_path(), c.as_path()], &Progress::NONE).unwrap();
    let columnas = s.overview()["columnas"].as_array().unwrap().clone();
    let nombre = columnas.iter().find(|c| c["nombre"] == "nombre").unwrap_or_else(|| panic!("no se cruzó: {columnas:?}"));
    assert_eq!(nombre["vacios"], 0, "cada venta encontró a su cliente");
}

/// Lo que se puede saber sin inventar se completa: un descuento vacío en una columna sin ningún 0 escrito es
/// sin descuento, y una fecha vacía entre dos filas del mismo día es ese día. Una fecha entre dos días
/// distintos podría ser cualquiera de los del medio, y queda vacía.
#[test]
fn se_completa_lo_que_se_puede_saber() {
    let mut text = String::from("fecha;producto;descuento;monto\n");
    for i in 0..60 {
        // Tres filas por día: la 19 queda entre dos del 07/03; la 21, entre el 07/03 y el 08/03.
        let fecha = if i == 19 || i == 21 { String::new() } else { format!("{:02}/03/2025", 1 + i / 3) };
        let descuento = if i % 4 == 0 { "10" } else { "" };
        text.push_str(&format!("{fecha};P{};{descuento};{}\n", i % 3, 100 + i));
    }
    let s = abrir("descuentos.csv", &text);
    let descuentos = s.frame.col("descuento").unwrap().numbers().unwrap().into_owned();
    assert_eq!(descuentos.iter().filter(|d| **d == 0.0).count(), 45);
    let Some(mio_engine::clean::Data::Time(fechas)) = s.frame.col("fecha").map(|c| &c.data) else { panic!("fecha") };
    assert_eq!(fechas[19], fechas[18]);
    assert_eq!(fechas[21], None);
}
