//! El lector en Rust contra cómo lee el motor de Python los archivos de `tests/golden/csv/`
//! (`detect_csv_format` + pandas) y `tests/golden/xlsx/` (`read_excel_table`), generados por
//! `tests/golden/make_golden_reader.py`.

use mio_engine::progress::Progress;
use mio_engine::reader::{read_csv, read_excel, Column, Table};
use serde_json::Value;

mod common;
use common::iso;

fn as_values(c: &Column) -> Vec<Value> {
    match c {
        Column::Int(v) => v.iter().map(|x| Value::from(*x)).collect(),
        Column::Float(v) => v.iter().map(|x| {
            if x.is_nan() { Value::Null } else if x.is_infinite() { Value::from(if *x > 0.0 { "inf" } else { "-inf" }) } else { Value::from(*x) }
        }).collect(),
        Column::Bool(v) => v.iter().map(|x| x.map_or(Value::Null, Value::from)).collect(),
        Column::Text(v) => v.iter().map(|x| x.as_ref().map_or(Value::Null, |s| Value::from(s.clone()))).collect(),
        Column::Time(v) => v.iter().map(|x| x.map_or(Value::Null, |t| Value::from(iso(t)))).collect(),
    }
}

/// El nombre que pone pandas a una columna sin nombre o repetida ("Unnamed: 2", "ventas.1"), como lo pone MIO.
fn de_mio(name: &str) -> String {
    if let Some(i) = name.strip_prefix("Unnamed: ") {
        return format!("Columna {}", i.parse::<usize>().unwrap() + 1);
    }
    match name.rsplit_once('.') {
        Some((base, k)) if k.parse::<usize>().is_ok() => format!("{base} ({})", k.parse::<usize>().unwrap() + 1),
        _ => name.to_string(),
    }
}

#[test]
fn el_lector_lee_como_pandas() {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/golden");
    let doc: Value = serde_json::from_str(&std::fs::read_to_string(format!("{dir}/reader.json")).unwrap()).unwrap();
    let mut checked = 0;
    for c in doc["casos"].as_array().unwrap() {
        let file = c["file"].as_str().unwrap();
        // A propósito distinto de pandas: los códigos con ceros adelante siguen siendo texto y una coma al
        // final de cada fila no corre las columnas (pandas toma la primera como índice y pierde un dato).
        if ["ceros_adelante.csv", "coma_final.csv", "tipos.xlsx"].contains(&file) {
            continue;
        }
        let table: Table = if c["excel"] == true {
            read_excel(std::path::Path::new(&format!("{dir}/xlsx/{file}")), None).unwrap_or_else(|e| panic!("{file}: {e}")).table
        } else {
            let (fmt, table) = read_csv(std::path::Path::new(&format!("{dir}/csv/{file}")), &Progress::NONE).unwrap_or_else(|e| panic!("{file}: {e}"));
            assert_eq!(fmt.sep as char, c["sep"].as_str().unwrap().chars().next().unwrap(), "{file}: separador");
            assert_eq!(fmt.skiprows as u64, c["skiprows"].as_u64().unwrap(), "{file}: filas salteadas");
            assert_eq!(fmt.encoding, c["encoding"].as_str().unwrap(), "{file}: codificación");
            table
        };
        let cols = c["columns"].as_array().unwrap();
        assert_eq!(table.names, cols.iter().map(|x| de_mio(x["name"].as_str().unwrap())).collect::<Vec<_>>(), "{file}: nombres");
        assert_eq!(table.rows() as u64, c["rows"].as_u64().unwrap(), "{file}: filas");
        for (got, want) in table.columns.iter().zip(cols) {
            let name = want["name"].as_str().unwrap();
            assert_eq!(got.dtype(), want["dtype"].as_str().unwrap(), "{file}/{name}: tipo");
            let (g, w) = (as_values(got), want["values"].as_array().unwrap().clone());
            for (i, (a, b)) in g.iter().zip(&w).enumerate() {
                let same = match (a.as_f64(), b.as_f64(), a.as_str()) {
                    (Some(x), Some(y), _) => (x - y).abs() <= 1e-12 * y.abs().max(1.0),
                    // Columna mixta de Excel: pandas deja los números como números dentro del texto
                    // (el paso 1 de la limpieza los iguala; lo fija `fotos.rs`).
                    (None, Some(y), Some(s)) if c["excel"] == true => s.parse::<f64>() == Ok(y),
                    _ => a == b,
                };
                assert!(same, "{file}/{name}[{i}]: Rust {a} vs pandas {b}");
            }
            assert_eq!(g.len(), w.len(), "{file}/{name}: largo");
        }
        checked += 1;
    }
    assert_eq!(checked, 28, "31 casos menos los 3 que se apartan a propósito");
}
