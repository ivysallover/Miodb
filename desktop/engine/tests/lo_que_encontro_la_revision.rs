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
