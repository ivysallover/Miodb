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

/// Un detalle con cantidad, precio y subtotal, desde las ventas del kiosco.
fn detalle(name: &str, n: usize, cambio: impl Fn(usize, f64, f64) -> f64) -> Sheet {
    let rows: String = ventas(n, 5).iter().enumerate().map(|(i, (f, p, q, t))| {
        let precio = (t / q).round();
        format!("{f},{p},{q},{precio},{}\n", cambio(i, *q, precio))
    }).collect();
    let dir = std::env::temp_dir().join("mio_raros_y_devoluciones");
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join(name);
    std::fs::write(&path, format!("fecha,producto,cantidad,precio,subtotal\n{rows}")).unwrap();
    Sheet::open(&path, None, &Progress::NONE).unwrap()
}

/// Una nota de crédito (cantidad y precio en positivo, subtotal en negativo) es una devolución, sean pocas o muchas.
#[test]
fn una_nota_de_credito_es_una_devolucion() {
    for cada in [50, 15] {
        let s = detalle(&format!("nota_{cada}.csv"), 3000, |i, q, p| if i % cada == 0 { -q * p } else { q * p });
        let m = s.analysis(Some("subtotal"), &Progress::NONE).unwrap()["anomalies"]["metrics"].clone();
        assert_eq!((m["n_anomalias"].as_u64(), m["devoluciones"]["filas"].as_u64()), (Some(0), Some((3000 / cada) as u64)), "{}", m["anomalias_detalle"]);
    }
}

/// Una devolución con dos ceros de más es un error: se marca, y no infla lo que suman las otras.
#[test]
fn una_devolucion_mal_cargada_es_un_error() {
    for n in [300, 3000] {
        let mut v = ventas(n, 1);
        v.iter_mut().step_by(25).for_each(|r| r.3 = -r.3);
        let malas = [50, 100, 200];
        let suma: f64 = (0..n).step_by(25).filter(|i| !malas.contains(i)).map(|i| -v[i].3).sum();
        malas.iter().for_each(|&i| v[i].3 *= 100.0);
        let m = raros(&abrir(&format!("devolucion_mal_{n}.csv"), &v, true));
        assert_eq!(m["n_anomalias"], 3, "{n} filas: {}", m["anomalias_detalle"]);
        assert_eq!(m["devoluciones"]["filas"].as_u64(), Some((n / 25 - 3) as u64));
        assert!((m["devoluciones"]["suma"].as_f64().unwrap() - suma).abs() < 0.01);
    }
}

/// `precio_total` es lo que se cobró, no lo que vale una unidad. Y el aviso nombra la columna, con números de acá.
#[test]
fn el_precio_total_tambien_tiene_devoluciones() {
    let mut v = ventas(3000, 1);
    v.iter_mut().step_by(50).for_each(|r| r.3 = -r.3);
    let text = std::iter::once("fecha,producto,cantidad,precio_total".to_string()).chain(v.iter().map(|(f, p, q, t)| format!("{f},{p},{q},{t}"))).collect::<Vec<_>>().join("\n");
    let path = std::env::temp_dir().join("mio_precio_total.csv");
    std::fs::write(&path, text).unwrap();
    let s = Sheet::open(&path, None, &Progress::NONE).unwrap();
    let m = s.analysis(Some("cantidad"), &Progress::NONE).unwrap()["anomalies"]["metrics"].clone();
    let d = &m["devoluciones"];
    assert_eq!((d["columna"].as_str(), d["filas"].as_u64()), (Some("precio_total"), Some(60)));
    let texto = d["texto"].as_str().unwrap();
    assert!(texto.ends_with("ya restadas de «precio_total».") && !texto.contains('K'), "{texto}");
}

/// Entre muchas cuentas que no cierran por poco, las que más cambian el total van primero.
#[test]
fn lo_que_mas_cambia_el_total_va_primero() {
    let s = detalle("peso.csv", 6000, |i, q, p| match i {
        _ if i % 97 != 3 || i / 97 >= 60 => q * p,
        _ if i / 97 < 3 => 0.01 * q * p,
        _ => q * p + 5.0 + p / 10.0,
    });
    let a = s.analysis(Some("subtotal"), &Progress::NONE).unwrap();
    let m = &a["anomalies"]["metrics"];
    let registros = m["anomaly_records"].as_array().unwrap();
    assert_eq!((m["n_anomalias"].as_u64(), registros.len()), (Some(60), 40));
    let bajas = registros.iter().filter(|r| r["subtotal"].as_f64().unwrap() < 0.02 * r["cantidad"].as_f64().unwrap() * r["precio"].as_f64().unwrap()).count();
    assert_eq!(bajas, 3);
}

/// Una venta con cantidad 0 no se puede comparar por unidad: no es rara por eso.
#[test]
fn una_cantidad_en_cero_no_se_compara_por_unidad() {
    let mut v = ventas(300, 1);
    (0..4).for_each(|i| v[i * 50 + 7].2 = 0.0);
    let m = raros(&abrir("cantidad_cero.csv", &v, true));
    assert!(!m["anomalias_detalle"].to_string().contains("«total»"), "{}", m["anomalias_detalle"]);
}

/// Devolver una parte (un 10 % de la venta) también es una devolución, no un error de tipeo.
#[test]
fn una_devolucion_parcial_no_es_un_error() {
    for n in [300, 3000] {
        let mut v = ventas(n, 1);
        v.iter_mut().step_by(25).for_each(|r| r.3 = -r.3);
        [50, 100, 200].iter().for_each(|&i| v[i].3 *= 0.1);
        let m = raros(&abrir(&format!("devolucion_parcial_{n}.csv"), &v, true));
        assert_eq!((m["n_anomalias"].as_u64(), m["devoluciones"]["filas"].as_u64()), (Some(0), Some((n / 25) as u64)), "{}", m["anomalias_detalle"]);
    }
}

/// Una cantidad mal cargada en negativo, con el subtotal vacío: MIO lo completa con la cuenta y da negativo, pero
/// no es una devolución. En una planilla con devoluciones escritas, la que venía sin subtotal es una más.
#[test]
fn un_subtotal_completado_no_hace_una_devolucion() {
    let dir = std::env::temp_dir().join("mio_raros_y_devoluciones");
    std::fs::create_dir_all(&dir).unwrap();
    let abrir = |name: &str, devoluciones: bool, max: f64, cada: usize| {
        let rows: String = ventas(3000, 6).iter().enumerate().map(|(i, (f, p, q, t))| {
            let (precio, q) = ((t / q).round(), q.min(max));
            let (cantidad, subtotal) = match i {
                _ if i % cada == 7 => (-q, String::new()),
                _ if devoluciones && i % 50 == 1 => (-q, (-q * precio).to_string()),
                _ => (q, (q * precio).to_string()),
            };
            format!("{f},{p},{cantidad},{precio},{subtotal}\n")
        }).collect();
        std::fs::write(dir.join(name), format!("fecha,producto,cantidad,precio,subtotal\n{rows}")).unwrap();
        let s = Sheet::open(&dir.join(name), None, &Progress::NONE).unwrap();
        let m = s.analysis(Some("subtotal"), &Progress::NONE).unwrap()["anomalies"]["metrics"].clone();
        let negativas = m["problemas"].as_array().unwrap().iter().find(|p| p["columna"] == "cantidad" && p["tipo"] == "negativo").map(|p| p["filas"].as_u64().unwrap());
        (negativas, m["devoluciones"]["filas"].as_u64())
    };
    // También si se vende de a 1 a 4 unidades: con tan pocos valores, la cantidad queda para agrupar.
    for max in [4.0, 100.0] {
        assert_eq!(abrir("subtotal_vacio.csv", false, max, 300), (Some(10), None), "hasta {max}");
        assert_eq!(abrir("subtotal_vacio_dev.csv", true, max, 300), (None, Some(70)), "hasta {max}");
        // Demasiadas para ser un error de carga: se dicen como devoluciones, no se pierden.
        assert_eq!(abrir("subtotal_vacio_muchas.csv", false, max, 25), (None, Some(120)), "hasta {max}");
    }
}

/// Un centavo de menos (en el descuento o en el IVA) es un redondeo: la fila no es una devolución ni un error, y no
/// tapa una cantidad mal cargada. Un descuento también crece con las unidades: llevar 12 no es raro.
#[test]
fn un_centavo_de_menos_es_un_redondeo() {
    for (n, neto, cada) in [(3000, true, 100), (3000, false, 100), (3000, false, 40), (3000, false, 14), (300, false, 100)] {
        let rows: String = ventas(n, 7).iter().enumerate().map(|(i, (f, p, q, t))| {
            let (bruto, centavo) = (t.round(), i % cada == 7);
            let (descuento, iva) = (if centavo { -0.01 } else { (t * 0.1).round() }, if centavo { -0.01 } else { (t * 0.21).round() });
            let fin = if neto { format!(",{:.2}", bruto - descuento) } else { String::new() };
            format!("{f},{p},{},{bruto},{descuento},{iva}{fin}\n", if n > 500 && i % 300 == 7 { -q } else { *q })
        }).collect();
        let path = std::env::temp_dir().join(format!("mio_centavo_{n}_{neto}_{cada}.csv"));
        std::fs::write(&path, format!("fecha,producto,cantidad,total_bruto,descuento_total,iva_total{}\n{rows}", if neto { ",total_neto" } else { "" })).unwrap();
        let m = Sheet::open(&path, None, &Progress::NONE).unwrap().analysis(Some("total_bruto"), &Progress::NONE).unwrap()["anomalies"]["metrics"].clone();
        let caso = format!("{n} filas, neto {neto}, cada {cada}: {}", m["anomalias_detalle"]);
        assert!(m["devoluciones"].is_null(), "{caso} {}", m["devoluciones"]);
        let tipos: Vec<(&str, &str)> = m["problemas"].as_array().map_or(Vec::new(), |a| a.iter().map(|p| (p["columna"].as_str().unwrap(), p["tipo"].as_str().unwrap())).filter(|(c, _)| *c != "cantidad").collect());
        assert!(tipos.is_empty(), "{caso}");
        if n > 500 {
            let negativas = m["problemas"].as_array().unwrap().iter().find(|p| p["columna"] == "cantidad" && p["tipo"] == "negativo").map(|p| p["filas"].as_u64().unwrap());
            assert_eq!(negativas, Some(10), "{caso}");
        } else {
            assert_eq!(m["n_anomalias"], 0, "{caso}");
        }
    }
}
