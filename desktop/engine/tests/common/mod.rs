//! Ayudas que comparten las pruebas; cada una usa las suyas.
#![allow(dead_code)]

/// Nanosegundos desde 1970 como `Timestamp.isoformat()` de pandas (AAAA-MM-DDTHH:MM:SS).
pub fn iso(ns: i64) -> String {
    let secs = ns.div_euclid(1_000_000_000);
    let (days, rem) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
    let (y, m, d) = mio_engine::dates::civil_from_days(days);
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}", rem / 3600, rem % 3600 / 60, rem % 60)
}

/// Las planillas de prueba (`golden/`, las de todos los formatos) y las cuatro del ejemplo de la app, en orden.
pub fn planillas() -> Vec<std::path::PathBuf> {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let folders = ["csv", "csv_analisis", "csv_limpieza", "xlsx", "formatos"].map(|d| root.join("tests/golden").join(d)).into_iter().chain([root.join("../src-tauri/ejemplos")]);
    let mut out: Vec<_> = folders.flat_map(|d| std::fs::read_dir(d).unwrap().flatten().map(|e| e.path())).filter(|p| !p.to_string_lossy().contains(" 2.")).collect(); // sin las copias de iCloud
    out.sort();
    out
}
