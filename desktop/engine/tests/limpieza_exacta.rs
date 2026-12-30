//! La limpieza no cambia un número ni saca una fila sin estar segura.

use mio_engine::progress::Progress;
use mio_engine::sheet::Sheet;
use serde_json::json;

/// Una carpeta por prueba (corren a la vez).
fn abrir(name: &str, text: &str) -> Sheet {
    let prueba = std::thread::current().name().unwrap_or("prueba").replace("::", "_");
    let dir = std::env::temp_dir().join("mio_limpieza_exacta").join(prueba);
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join(name), text).unwrap();
    Sheet::open(&dir.join(name), None, &Progress::NONE).unwrap()
}

/// Un precio pasaba a 32 bits para ahorrar memoria: 4330.14 se veía 4330.14013671875 en las filas de ejemplo, y las
/// sumas se hacían con esa precisión.
#[test]
fn un_precio_queda_como_esta_escrito() {
    let precio = |i: usize| (433_014 + i * 7) as f64 / 100.0;
    let text: String = std::iter::once("producto,precio\n".to_string()).chain((0..1000).map(|i| format!("P{},{:.2}\n", i % 9, precio(i)))).collect();
    let s = abrir("precios.csv", &text);
    let filas = s.rows_where("producto", &["P0".into()], "precio", 1).unwrap();
    assert_eq!(filas["grupos"][0]["muestra"][0], json!(["P0", 4330.14]));
    let total: f64 = (0..1000).map(precio).sum();
    assert!((s.total("precio").unwrap() - total).abs() < 1e-6);
    let c = s.frame.col("precio").unwrap();
    assert!((0..1000).all(|i| c.numbers().unwrap()[i] == precio(i)));
}

/// Con casi todos los clientes distintos, dos compras iguales del mismo cliente el mismo día pasaban por una cargada
/// dos veces y el total bajaba. El cliente dice quién compró, no cuál es la compra.
#[test]
fn el_cliente_no_dice_cual_es_la_venta() {
    let ventas = |clave: &str| {
        let fila = |i: usize| format!("{:02}/03/2024,{},{}\n", 1 + i % 28, 1000 + i, 900 + i);
        format!("fecha,{clave},total\n{}{}", (0..300).map(fila).collect::<String>(), fila(7))
    };
    let total: f64 = (0..300).map(|i| 900.0 + i as f64).sum();
    for clave in ["cliente_id", "id_cliente", "producto_id", "nro_socio"] {
        let s = abrir("clientes.csv", &ventas(clave));
        assert_eq!((s.report.duplicates_removed, s.report.duplicates_kept), (0, 1), "{clave}");
        assert_eq!(s.total("total"), Some(total + 907.0), "{clave}");
        assert!(s.overview()["avisos"].to_string().contains("1 filas iguales a otra en todo"), "{clave}: se avisa");
    }
    for clave in ["id", "ticket", "id_venta", "nro_factura", "Nro. de comprobante"] {
        let s = abrir("tickets.csv", &ventas(clave));
        assert_eq!(s.report.duplicates_removed, 1, "{clave}");
        assert_eq!(s.total("total"), Some(total), "{clave}");
    }
}
