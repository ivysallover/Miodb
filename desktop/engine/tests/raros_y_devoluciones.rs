//! Qué marca MIO como raro (decidido por Noel el 21/12/2026): los errores de carga, ordenados por lo que cambian
//! el total, y las devoluciones aparte. Lo que es normal en un negocio (llevar varias unidades, vender algo
//! barato, devolver) no se marca.

use mio_engine::progress::Progress;
use mio_engine::sheet::Sheet;
use rand::{Rng, SeedableRng};
use rand_chacha::ChaCha8Rng;
use serde_json::Value;

const PRODUCTOS: [(&str, f64); 8] = [("Caramelo", 100.0), ("Café", 900.0), ("Medialuna", 700.0), ("Tostado", 3500.0), ("Almuerzo", 9000.0), ("Torta", 18000.0), ("Agua", 1200.0), ("Jugo", 2000.0)];

/// Ventas de un kiosco: 8 productos de precios muy distintos, casi siempre de a uno y a veces de a muchos.
fn ventas(n: usize, seed: u64) -> Vec<(String, &'static str, f64, f64)> {
    let mut rng = ChaCha8Rng::seed_from_u64(seed);
    (0..n).map(|i| {
        let (p, base) = PRODUCTOS[rng.gen_range(0..PRODUCTOS.len())];
        let q = 1.0 + (-rng.gen::<f64>().ln()).floor();
        let total = (base * q * rng.gen_range(0.95..1.05) * 100.0).round() / 100.0;
        (format!("2025-{:02}-{:02}", 1 + i * 12 / n, rng.gen_range(1..=28)), p, q, total)
    }).collect()
}

fn abrir(name: &str, v: &[(String, &'static str, f64, f64)], producto: bool) -> Sheet {
    let dir = std::env::temp_dir().join("mio_raros_y_devoluciones");
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join(name);
    let rows: String = v.iter().map(|(f, p, q, t)| if producto { format!("{f},{p},{q},{t}\n") } else { format!("{f},{q},{t}\n") }).collect();
    std::fs::write(&path, format!("fecha,{}cantidad,total\n{rows}", if producto { "producto," } else { "" })).unwrap();
    Sheet::open(&path, None, &Progress::NONE).unwrap()
}

fn raros(s: &Sheet) -> Value {
    s.analysis(None, &Progress::NONE).unwrap()["anomalies"]["metrics"].clone()
}

#[test]
fn las_ventas_normales_no_son_raras() {
    for n in [300, 3000] {
        for producto in [true, false] {
            for seed in 1..=5 {
                let m = raros(&abrir(&format!("normales_{n}_{producto}_{seed}.csv"), &ventas(n, seed), producto));
                assert_eq!(m["n_anomalias"], 0, "{n} filas, producto {producto}, {seed}: {}", m["anomalias_detalle"]);
                assert!(m["devoluciones"].is_null());
            }
        }
    }
}

#[test]
fn las_devoluciones_van_aparte() {
    for (n, cada) in [(300, 25), (3000, 25), (3000, 100)] {
        let mut v = ventas(n, 1);
        let mut suma = 0.0;
        for r in v.iter_mut().step_by(cada) {
            suma += r.3;
            r.3 = -r.3;
        }
        let s = abrir(&format!("devoluciones_{n}_{cada}.csv"), &v, true);
        let m = raros(&s);
        assert_eq!(m["n_anomalias"], 0, "{}", m["anomalias_detalle"]);
        let d = &m["devoluciones"];
        assert_eq!((&d["columna"], d["filas"].as_u64()), (&"total".into(), Some((n / cada) as u64)));
        assert!((d["suma"].as_f64().unwrap() - suma).abs() < 0.01, "{d} y {suma}");
        assert!(s.overview()["avisos"].to_string().contains("como devoluciones"), "{}", s.overview()["avisos"]);
    }
}

/// Si la mitad de la columna es negativa (entradas y salidas de una caja), no son devoluciones.
#[test]
fn una_columna_con_muchos_negativos_no_son_devoluciones() {
    let mut v = ventas(1000, 2);
    v.iter_mut().step_by(2).for_each(|r| r.3 = -r.3);
    assert!(raros(&abrir("caja.csv", &v, true))["devoluciones"].is_null());
}

/// Los errores se siguen viendo entre ventas y devoluciones, y primero los que más cambian el total.
#[test]
fn los_errores_se_ven_y_van_por_importancia() {
    for n in [300, 3000] {
        let mut v = ventas(n, 3);
        v.iter_mut().step_by(25).for_each(|r| r.3 = -r.3);
        let malas: Vec<usize> = (0..6).map(|k| 11 + k * 40).collect();
        malas.iter().for_each(|&i| v[i].3 = v[i].3.abs() * 100.0);
        let m = raros(&abrir(&format!("errores_{n}.csv"), &v, true));
        let registros: Vec<f64> = m["anomaly_records"].as_array().unwrap().iter().map(|r| r["total"].as_f64().unwrap()).collect();
        let hit = malas.iter().filter(|&&i| registros.iter().any(|t| (t - v[i].3).abs() < 1.0)).count();
        eprintln!("{n} filas: encontró {hit} de 6; marcó {}: {}", m["n_anomalias"], m["anomalias_detalle"]);
        assert!(hit == 6);
        assert_eq!(m["n_anomalias"].as_u64().unwrap() as usize, hit, "sin falsos avisos");
        assert!(registros.windows(2).all(|w| w[0] >= w[1]), "{registros:?}");
        assert!(!m.to_string().contains('σ'));
    }
}

/// Con 300 columnas al azar, casi cualquier fila se sale en alguna: no por eso es rara.
#[test]
fn muchas_columnas_no_marcan_todo() {
    let mut rng = ChaCha8Rng::seed_from_u64(4);
    let mut csv = String::from("fecha") + &(0..300).map(|c| format!(",m{c}")).collect::<String>() + "\n";
    for i in 0..1000 {
        let row: String = (0..300).map(|_| {
            let z = (0..12).map(|_| rng.gen::<f64>()).sum::<f64>() - 6.0;
            format!(",{:.2}", (5.0 + z).exp())
        }).collect();
        csv.push_str(&format!("2025-{:02}-{:02}{row}\n", 1 + i % 12, 1 + i % 28));
    }
    let path = std::env::temp_dir().join("mio_raros_ancha.csv");
    std::fs::write(&path, csv).unwrap();
    let m = raros(&Sheet::open(&path, None, &Progress::NONE).unwrap());
    eprintln!("300 columnas: marcó {} de 1000", m["n_anomalias"]);
    assert!(m["n_anomalias"].as_u64().unwrap() <= 20);
}
