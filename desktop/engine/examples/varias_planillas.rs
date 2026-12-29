//! Diagnóstico: cuánto tarda cada etapa de abrir varias planillas juntas.
//! `cargo run --release --example varias_planillas -- a.csv b.csv …`
use mio_engine::combine::{combine_with, Choices};
use mio_engine::progress::Progress;
use mio_engine::sheet::{Raw, Sheet};
use std::path::Path;
use std::time::Instant;
fn main() {
    let paths: Vec<String> = std::env::args().skip(1).collect();
    let paths: Vec<&Path> = paths.iter().map(Path::new).collect();
    let t = Instant::now();
    let (parts, bytes) = Sheet::read_parts(&paths, &Progress::NONE).unwrap();
    println!("leer {} archivos: {} ms", paths.len(), t.elapsed().as_millis());
    let t = Instant::now();
    let copy = parts.clone();
    println!("copiar lo leído: {} ms", t.elapsed().as_millis());
    let t = Instant::now();
    let c = combine_with(copy, &Choices::default());
    println!("unir: {} ms ({} filas)", t.elapsed().as_millis(), c.table.rows());
    let t = Instant::now();
    let s = Raw::from_parts(parts, bytes, &Choices::default()).into_sheet(&[], &Progress::NONE).unwrap();
    println!("unir + limpiar + perfilar: {} ms", t.elapsed().as_millis());
    let t = Instant::now();
    let _ = s.analysis(None, &Progress::NONE).unwrap();
    println!("analizar: {} ms", t.elapsed().as_millis());
}
