//! MIO no se vuelve lento sin que nadie se entere. Los límites no dependen de lo rápida que sea la compu: el
//! tiempo tiene que crecer a la par de las filas (con el cuádruple no puede tardar mucho más que el cuádruple),
//! y el tope en segundos es muchas veces lo que tarda hoy. Se mide el mejor de varios intentos.

use mio_engine::explore::{pivot, Pivot};
use mio_engine::forecaster::run_forecast;
use mio_engine::progress::Progress;
use mio_engine::review::review;
use mio_engine::sheet::Raw;
use serde_json::json;
use std::fmt::Write;
use std::path::Path;
use std::time::{Duration, Instant};

/// Ventas con lo de siempre: tres años de fechas, clientes, productos, montos con formato, celdas vacías y repetidas.
fn ventas(path: &Path, rows: usize) {
    let mut text = String::from("fecha;cliente_id;producto;sucursal;cantidad;precio;monto\n");
    for i in 0..rows {
        let day = i * 1095 / rows;
        let (units, price) = (1 + i * 7919 % 12, 500 + i * 104_729 % 9000);
        let sku = i * 31 % 400;
        let store = ["Centro", "Norte", "centro ", "Sur", ""][i * 13 % 5];
        let (whole, cents) = (units * price / 1000, units * price % 1000);
        writeln!(text, "{:02}/{:02}/{};{};SKU-{sku:03};{store};{units};{price};$ {whole}.{cents:03},50", 1 + day % 28, 1 + day / 28 % 12, 2023 + day / 336 % 3, i * 17 % (rows / 20)).unwrap();
    }
    std::fs::write(path, text).unwrap();
}

/// El mejor tiempo de `work` en `times` intentos: el que menos molestó el resto de la compu.
fn best<T>(times: usize, work: impl Fn() -> T) -> Duration {
    (0..times).map(|_| { let start = Instant::now(); std::hint::black_box(work()); start.elapsed() }).min().unwrap()
}

/// Lo que espera la persona: leer, revisar la limpieza, analizar y armar una tabla dinámica.
fn todo(path: &Path) {
    let raw = Raw::open(path, None, &Progress::NONE).unwrap();
    review(&raw, &[], None, &Progress::NONE).unwrap();
    let s = raw.into_sheet(&[], &Progress::NONE).unwrap();
    s.overview();
    s.analysis(None, &Progress::NONE).unwrap();
    pivot(&s, &Pivot::from_json(&json!({ "filas": "producto", "columnas": "fecha", "valor": "monto", "periodo": "anio" })).unwrap()).unwrap();
}

#[test]
#[cfg_attr(debug_assertions, ignore = "mide tiempos: corre con --profile ci o --release")]
fn el_tiempo_crece_a_la_par_de_las_filas() {
    let dir = std::env::temp_dir().join("mio_rendimiento");
    std::fs::create_dir_all(&dir).unwrap();
    let time = |rows: usize| {
        let path = dir.join(format!("{rows}.csv"));
        ventas(&path, rows);
        best(3, || todo(&path)).as_secs_f64()
    };
    let (small, big) = (time(75_000), time(300_000));
    eprintln!("75.000 filas: {small:.2} s · 300.000 filas: {big:.2} s · {:.1} veces", big / small);
    assert!(big < 6.0 * small, "con 4 veces más filas tarda {:.1} veces más ({small:.2} s → {big:.2} s)", big / small);
    assert!(big < 30.0, "300.000 filas tardan {big:.1} s");
}

/// Con un año y pico de datos, la predicción tardaba entre 5 y 44 segundos; con más o con menos, nada.
#[test]
#[cfg_attr(debug_assertions, ignore = "mide tiempos: corre con --profile ci o --release")]
fn la_prediccion_no_tarda_con_ningun_largo() {
    for n in [60, 120, 200, 364, 366, 380, 430, 500, 600, 730, 1095, 1800] {
        let days: Vec<f64> = (0..n).map(f64::from).collect();
        let values: Vec<f64> = days.iter().map(|d| (50_000.0 + 30.0 * d + 9000.0 * (d * std::f64::consts::TAU / 7.0).sin() + (d * 7919.0) % 997.0).round()).collect();
        let took = best(2, || run_forecast(&days, &values, "ventas", 60));
        assert!(took < Duration::from_secs(2), "con {n} días tarda {took:?}");
    }
}
