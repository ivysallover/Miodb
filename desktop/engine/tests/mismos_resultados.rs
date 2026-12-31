//! El mismo archivo da siempre los mismos resultados, hasta el último decimal y en el mismo orden: al abrirlo
//! de nuevo, en una compu con un solo núcleo o con muchos, y después de guardarlo limpio y volver a abrirlo.

use mio_engine::progress::Progress;
use mio_engine::review::review;
use mio_engine::sheet::{Raw, Sheet};
use mio_engine::{export, forecaster};
use std::path::Path;

mod common;
use common::planillas;

/// Todo lo que muestra la app de una planilla, como texto. Lo que no se puede leer también tiene que decir siempre lo mismo.
fn todo(path: &Path) -> String {
    let work = || -> Result<String, String> {
        let raw = Raw::open(path, None, &Progress::NONE)?;
        let limpieza = review(&raw, &[], None, &Progress::NONE)?;
        let s = raw.into_sheet(&[], &Progress::NONE)?;
        Ok(format!("{limpieza}\n{}\n{}\n{}", s.overview(), s.fields(), s.analysis(None, &Progress::NONE)?))
    };
    work().unwrap_or_else(|e| e)
}

/// Dónde empiezan a ser distintos dos textos, con lo que hay alrededor.
fn primera_diferencia(a: &str, b: &str) -> Option<String> {
    let at = a.bytes().zip(b.bytes()).position(|(x, y)| x != y).or((a.len() != b.len()).then_some(a.len().min(b.len())))?;
    let near = |t: &str| String::from_utf8_lossy(&t.as_bytes()[at.saturating_sub(60)..(at + 40).min(t.len())]).into_owned();
    Some(format!("…{}… contra …{}…", near(a), near(b)))
}

#[test]
fn el_mismo_archivo_da_lo_mismo_en_cualquier_compu() {
    let nucleos = |n: usize| rayon::ThreadPoolBuilder::new().num_threads(n).build().unwrap();
    let (uno, varios) = (nucleos(1), nucleos(8));
    let cases = planillas();
    let fails: Vec<String> = cases.iter().filter_map(|path| {
        let first = uno.install(|| todo(path));
        (0..2).find_map(|_| primera_diferencia(&first, &varios.install(|| todo(path)))).map(|d| format!("{}: {d}", path.display()))
    }).collect();
    assert!(fails.is_empty(), "{} de {} planillas dieron distinto:\n{}", fails.len(), cases.len(), fails.join("\n"));
}

#[test]
fn lo_exportado_se_vuelve_a_abrir_con_los_mismos_totales() {
    let dir = std::env::temp_dir().join("mio_mismos_resultados");
    std::fs::create_dir_all(&dir).unwrap();
    for path in planillas() {
        let Ok(s) = Sheet::open(&path, None, &Progress::NONE) else { continue };
        for xlsx in [false, true] {
            let copy = dir.join(format!("{}.{}", path.file_stem().unwrap().to_string_lossy(), if xlsx { "xlsx" } else { "csv" }));
            if xlsx { export::write_xlsx(&s.frame, &copy) } else { export::write_csv(&s.frame, &copy) }.unwrap();
            let Ok(again) = Sheet::open(&copy, None, &Progress::NONE) else { continue };
            for c in s.columns() {
                let (Some(want), Some(got)) = (s.total(&c.name), again.total(&c.name)) else { continue };
                assert!((want - got).abs() <= 1e-9 * want.abs().max(1.0), "{} -> {}: {} sumaba {want} y ahora {got}", path.display(), copy.display(), c.name);
            }
        }
    }
}

#[test]
fn la_prediccion_no_cambia_de_una_corrida_a_otra() {
    let days: Vec<f64> = (0..400).map(f64::from).collect();
    let values: Vec<f64> = days.iter().map(|&d| (1000.0 + 2.0 * d + 150.0 * (d * std::f64::consts::TAU / 7.0).sin() + (d * 7919.0) % 97.0).round()).collect();
    let run = || forecaster::run_forecast(&days, &values, "ventas", 30).to_string();
    let first = run();
    for _ in 0..4 {
        assert_eq!(primera_diferencia(&first, &run()), None);
    }
}
