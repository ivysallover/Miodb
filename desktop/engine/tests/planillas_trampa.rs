//! Planillas de oficina con las trampas de siempre, cada una con su respuesta correcta: filas de total,
//! negativos entre paréntesis, monedas con letras, fechas de Excel o con el mes en palabras, archivos en
//! UTF-16 o Latin-1, una sola columna, filas desparejas. Lo que se lee tiene que dar lo que dice la planilla.
//!
//! Con `lo_que_encontro_la_revision.rs`, `formatos_igual_que_csv.rs` y `excel_de_oficina.rs` están las 25 planillas
//! con las que se revisó el motor el 13/12/2026.

use mio_engine::progress::Progress;
use mio_engine::sheet::Sheet;
use std::path::PathBuf;

/// Las 240 ventas de prueba: fecha, sucursal y monto.
fn rows() -> Vec<(String, &'static str, f64)> {
    (0..240).map(|i| (format!("{:02}/{:02}/2024", 1 + i % 28, 1 + i % 12), ["Norte", "Sur", "Este"][i % 3], 100.0 + i as f64 * 7.5)).collect()
}
fn total() -> f64 {
    rows().iter().map(|r| r.2).sum()
}
/// "1.234,56".
fn ar(x: f64) -> String {
    let neg = x < 0.0;
    let cents = (x.abs() * 100.0).round() as i64;
    let mut whole = (cents / 100).to_string();
    let mut groups = Vec::new();
    while whole.len() > 3 {
        groups.insert(0, whole.split_off(whole.len() - 3));
    }
    groups.insert(0, whole);
    format!("{}{},{:02}", if neg { "-" } else { "" }, groups.join("."), cents % 100)
}
/// Una carpeta por prueba: corren a la vez y dos usan el mismo nombre de archivo (`espacios.csv`), así
/// que con una carpeta compartida una pisaba el archivo de la otra y la prueba fallaba a veces.
fn carpeta() -> PathBuf {
    let prueba = std::thread::current().name().unwrap_or("prueba").replace("::", "_");
    let dir = std::env::temp_dir().join("mio_planillas_trampa").join(prueba);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}
fn sheet(name: &str, bytes: Vec<u8>) -> Sheet {
    let dir = carpeta();
    let path: PathBuf = dir.join(name);
    std::fs::write(&path, bytes).unwrap();
    Sheet::open(&path, None, &Progress::NONE).unwrap_or_else(|e| panic!("{name}: {e}"))
}
fn csv(name: &str, head: &str, line: impl Fn(usize, &(String, &'static str, f64)) -> String) -> Sheet {
    let text: String = std::iter::once(format!("{head}\n")).chain(rows().iter().enumerate().map(|(i, r)| format!("{}\n", line(i, r)))).collect();
    sheet(name, text.into_bytes())
}
fn close(name: &str, got: Option<f64>, want: f64) {
    let got = got.unwrap_or_else(|| panic!("{name}: no quedó como número"));
    assert!((got - want).abs() < 0.01, "{name}: dio {got} y es {want}");
}

#[test]
fn saca_las_filas_de_total_y_subtotal() {
    let mut text = String::from("fecha;sucursal;monto\n");
    for (i, (d, s, m)) in rows().iter().enumerate() {
        text.push_str(&format!("{d};{s};$ {}\n", ar(*m)));
        if i % 60 == 59 {
            text.push_str(&format!(";Subtotal {s};$ {}\n", ar(*m)));
        }
    }
    text.push_str(&format!(";TOTAL;$ {}\n", ar(total())));
    let s = sheet("totales.csv", text.into_bytes());
    assert_eq!(s.frame.rows(), 240);
    close("totales", s.total("monto"), total());
    assert!(s.report.actions.iter().any(|a| a.contains("5 filas de totales")), "{:?}", s.report.actions);
    // Una sucursal que se llama "Total" en una fila completa es un dato.
    let s = csv("total_es_dato.csv", "fecha;sucursal;monto", |i, (d, s, m)| format!("{d};{};{}", if i == 3 { "Total" } else { s }, ar(*m)));
    assert_eq!(s.frame.rows(), 240);
}

#[test]
fn lee_negativos_monedas_y_miles_de_todas_las_formas() {
    let signed: Vec<f64> = rows().iter().enumerate().map(|(i, r)| if i % 10 == 0 { -r.2 } else { r.2 }).collect();
    let want: f64 = signed.iter().sum();
    let s = csv("parentesis.csv", "fecha;sucursal;monto", |i, (d, s, _)| format!("{d};{s};{}", if signed[i] < 0.0 { format!("({})", ar(-signed[i])) } else { ar(signed[i]) }));
    close("paréntesis", s.total("monto"), want);
    let s = csv("menos_atras.csv", "fecha;sucursal;monto", |i, (d, s, _)| format!("{d};{s};{}", if signed[i] < 0.0 { format!("{}-", ar(-signed[i])) } else { ar(signed[i]) }));
    close("menos atrás", s.total("monto"), want);
    for (name, fmt) in [
        ("codigo.csv", Box::new(|m: f64| format!("ARS {}", ar(m))) as Box<dyn Fn(f64) -> String>),
        ("dolares.csv", Box::new(|m: f64| format!("U$S {}", ar(m)))),
        ("espacios.csv", Box::new(|m: f64| ar(m).replace('.', " "))),
        ("nbsp.csv", Box::new(|m: f64| format!("$\u{a0}{}", ar(m)))),
        ("apostrofo.csv", Box::new(|m: f64| format!("{m:.2}").replace('.', "#").chars().rev().collect::<String>().replace('#', ".").chars().rev().collect::<String>())),
    ] {
        let s = csv(name, "fecha;sucursal;monto", |_, (d, s, m)| format!("{d};{s};{}", fmt(*m)));
        close(name, s.total("monto"), total());
    }
    let s = csv("miles_apostrofo.csv", "fecha;sucursal;monto", |_, (d, s, m)| format!("{d};{s};{}", if *m >= 1000.0 { format!("{}'{:06.2}", (*m / 1000.0) as i64, m % 1000.0) } else { format!("{m:.2}") }));
    close("apóstrofo", s.total("monto"), total());
}

#[test]
fn lee_fechas_de_excel_y_con_el_mes_en_palabras() {
    const MESES: [&str; 12] = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    let excel = |d: &str| {
        let (day, month): (i64, i64) = (d[..2].parse().unwrap(), d[3..5].parse().unwrap());
        mio_engine::dates::days_from_civil(2024, month, day) + 25_569
    };
    type Write = Box<dyn Fn(&str) -> String>;
    let cases: Vec<(&str, Write)> = vec![
        ("serial.csv", Box::new(move |d| excel(d).to_string())),
        ("abreviado.csv", Box::new(|d| format!("{}-{}-2024", &d[..2], &MESES[d[3..5].parse::<usize>().unwrap() - 1][..3]))),
        ("palabras.csv", Box::new(|d| format!("{} de {} de 2024", d[..2].parse::<u32>().unwrap(), MESES[d[3..5].parse::<usize>().unwrap() - 1]))),
    ];
    for (name, date) in cases {
        let s = csv(name, "fecha;sucursal;monto", |_, (d, s, m)| format!("{};{s};{}", date(d), ar(*m)));
        let o = s.overview();
        let f = o["columnas"].as_array().unwrap().iter().find(|c| c["nombre"] == "fecha").unwrap();
        assert_eq!((f["fechas"]["desde"].as_str(), f["fechas"]["hasta"].as_str()), (Some("2024-01-01"), Some("2024-12-28")), "{name}: {f}");
    }
    // Un año imposible (9999, 0001) queda vacío: no da la vuelta ni rompe nada.
    let s = csv("anios_imposibles.csv", "fecha;sucursal;monto", |i, (d, s, m)| format!("{};{s};{}", if i % 10 == 0 { format!("{}9999", &d[..6]) } else if i % 10 == 1 { format!("{}0001", &d[..6]) } else { d.clone() }, ar(*m)));
    assert_eq!(s.frame.rows(), 240);
    assert!(s.analysis(None, &Progress::NONE).is_ok());
    // Un teléfono de diez cifras no es una fecha.
    let s = csv("telefonos.csv", "telefono;sucursal;monto", |i, (_, s, m)| format!("{};{s};{}", 3_415_000_000u64 + i as u64, ar(*m)));
    assert!(s.profile.of_kind("fecha").is_empty());
}

#[test]
fn lee_archivos_de_excel_en_unicode_y_latin1() {
    let text: String = std::iter::once("fecha\tsucursal\tmonto\n".to_string()).chain(rows().iter().map(|(d, s, m)| format!("{d}\t{s} Ñandú\t{}\n", ar(*m)))).collect();
    let mut bytes = vec![0xFF, 0xFE];
    bytes.extend(text.encode_utf16().flat_map(u16::to_le_bytes));
    let s = sheet("unicode.txt", bytes);
    assert_eq!(s.columns().map(|c| c.name.as_str()).collect::<Vec<_>>(), ["fecha", "sucursal", "monto"]);
    close("UTF-16", s.total("monto"), total());
    assert!(s.fields().to_string().contains("Norte Ñandú"));

    let text: String = std::iter::once("fecha;sucursal;monto\n".to_string()).chain(rows().iter().map(|(d, s, m)| format!("{d};{s} Peñón;{}\n", ar(*m)))).collect();
    let s = sheet("latin1.csv", encoding_rs::WINDOWS_1252.encode(&text).0.into_owned());
    assert!(s.fields().to_string().contains("Sur Peñón"));
}

#[test]
fn lee_formas_raras_de_la_planilla() {
    // Una sola columna con coma decimal: la coma no separa.
    let s = csv("una_columna.csv", "monto", |_, (_, _, m)| ar(*m));
    assert_eq!(s.frame.rows(), 240);
    close("una columna", s.total("monto"), total());
    // Separadores de más al final: no se pierde ninguna fila ni el encabezado.
    let s = csv("desparejas.csv", "fecha;sucursal;monto;;", |i, (d, s, m)| format!("{d};{s};{}{}", ar(*m), if i % 2 == 0 { ";;;" } else { ";" }));
    assert_eq!(s.frame.rows(), 240);
    assert_eq!(s.columns().map(|c| c.name.as_str()).collect::<Vec<_>>(), ["fecha", "sucursal", "monto"]);
    // Comillas con separador y saltos de línea adentro.
    let s = csv("comillas.csv", "fecha,sucursal,nota,monto", |_, (d, s, m)| format!("{d},{s},\"Pedido, urgente\nllamar\",{m:.2}"));
    assert_eq!(s.frame.rows(), 240);
    close("comillas", s.total("monto"), total());
    // Códigos con ceros adelante y CUIT: quedan como texto, enteros.
    let s = csv("codigos.csv", "codigo;cuit;monto", |i, (_, _, m)| format!("{i:05};{};{}", 20_000_000_000u64 + i as u64 * 997, ar(*m)));
    assert!(s.fields().to_string().contains("\"00007\""));
    // La unidad pegada al número.
    let s = csv("unidad.csv", "producto;peso;monto", |i, (_, _, m)| format!("P{};{} kg;{}", i % 9, i % 7 + 1, ar(*m)));
    close("unidad", s.total("peso").or(Some(0.0)).filter(|x| *x > 0.0).or_else(|| s.frame.col("peso").and_then(|c| c.numbers()).map(|v| v.iter().sum())), (0..240).map(|i| (i % 7 + 1) as f64).sum());
    // Para tildar: el vacío es "No", no el valor más común.
    let s = csv("tildar.csv", "sucursal;marcado;monto", |i, (_, s, m)| format!("{s};{};{}", if i % 3 == 0 { "X" } else { "" }, ar(*m)));
    let marcado = s.fields()["columnas"].as_array().unwrap().iter().find(|c| c["nombre"] == "marcado").unwrap()["valores"].clone();
    assert_eq!(marcado, serde_json::json!([["No", 160], ["Sí", 80]]));
}

#[test]
fn lo_vacio_se_dice_sin_romperse() {
    let dir = carpeta();
    for (name, text) in [("solo_encabezado.csv", "fecha;sucursal;monto\n"), ("vacia.csv", ""), ("espacios.csv", "   \n\n  \n")] {
        std::fs::write(dir.join(name), text).unwrap();
        assert!(Sheet::open(&dir.join(name), None, &Progress::NONE).is_err(), "{name}");
    }
    let s = sheet("una_fila.csv", b"fecha;sucursal;monto\n01/02/2024;Norte;1.234,56\n".to_vec());
    close("una fila", s.total("monto"), 1234.56);
    assert!(s.analysis(None, &Progress::NONE).is_ok());
}

fn names(s: &Sheet) -> Vec<&str> {
    s.columns().map(|c| c.name.as_str()).collect()
}
fn says(s: &Sheet, text: &str) {
    let o = s.overview();
    assert!(o["avisos"].as_array().unwrap().iter().any(|a| a.as_str().unwrap().contains(text)), "falta \"{text}\" en {}", o["avisos"]);
}

/// Dos filas de encabezado: la de los nombres entraba como un dato y se analizaban las unidades (1501 filas en vez
/// de 1500). Con un solo grupo quedan los nombres de abajo; con varios, cada uno con el suyo adelante.
#[test]
fn un_encabezado_doble_no_es_una_fila() {
    let s = csv("doble.csv", ",Ventas,Ventas\nfecha,unidades,importe", |i, (d, _, m)| format!("{d},{},{m:.2}", i % 5 + 1));
    assert_eq!((s.frame.rows(), names(&s)), (240, vec!["fecha", "unidades", "importe"]));
    assert_eq!(s.target(None), "importe");
    close("doble", s.total("importe"), total());
    says(&s, "dos filas de encabezado");
    // Celdas combinadas: el grupo está escrito solo en la primera.
    let s = csv("grupos.csv", ";Ventas;;Costos;\nfecha;unidades;importe;unidades;importe", |i, (d, _, m)| format!("{d};{};{};2;{}", i % 5 + 1, ar(*m), ar(m / 2.0)));
    assert_eq!((s.frame.rows(), names(&s)), (240, vec!["fecha", "Ventas unidades", "Ventas importe", "Costos unidades", "Costos importe"]));
    close("grupos", s.total("Costos importe"), total() / 2.0);
    // Una columna sin nombre y una primera fila con textos no hacen un doble encabezado.
    let s = csv("sin_nombre.csv", "producto;;monto", |i, (_, s, m)| format!("{s};grande;{}", if i == 0 { "s/d".into() } else { ar(*m) }));
    assert_eq!((s.frame.rows(), names(&s)), (240, vec!["producto", "Columna 2", "monto"]));
}

/// El mismo doble encabezado en un Excel, con las celdas combinadas.
#[test]
fn un_encabezado_doble_en_excel() {
    let mut book = rust_xlsxwriter::Workbook::new();
    let hoja = book.add_worksheet();
    for (j, (group, name)) in [("", "sucursal"), ("Ventas", "unidades"), ("Ventas", "importe")].into_iter().enumerate() {
        if !group.is_empty() {
            hoja.write_string(0, j as u16, group).unwrap();
        }
        hoja.write_string(1, j as u16, name).unwrap();
    }
    for (i, (_, s, m)) in rows().iter().enumerate() {
        let r = i as u32 + 2;
        hoja.write_string(r, 0, *s).unwrap();
        hoja.write_number(r, 1, (i % 5 + 1) as f64).unwrap();
        hoja.write_number(r, 2, *m).unwrap();
    }
    let s = sheet("doble.xlsx", book.save_to_buffer().unwrap());
    assert_eq!((s.frame.rows(), names(&s)), (240, vec!["sucursal", "unidades", "importe"]));
    close("doble en Excel", s.total("importe"), total());
}

/// Los nombres internos de pandas ("Unnamed: 3", "total.1") llegaban a los gráficos y a los avisos.
#[test]
fn los_nombres_repetidos_o_vacios_se_entienden() {
    let s = csv("repetidos.csv", "fecha;total;;total", |i, (d, _, m)| format!("{d};{};{};{}", ar(*m), i % 4, ar(m * 2.0)));
    assert_eq!(names(&s), ["fecha", "total", "Columna 3", "total (2)"]);
    says(&s, "\"total\": a la segunda le puse \"total (2)\"");
    let a = s.analysis(None, &Progress::NONE).unwrap().to_string();
    assert!(!a.contains("Unnamed") && !a.contains("total.1"));
}

/// `1,500.00` sin comillas en un archivo separado por comas es un campo de más: la fila se leía corrida o se perdía,
/// y el total salía mal sin aviso. Si se sabe cuál es el monto, se vuelve a juntar; si no, se dice.
#[test]
fn un_monto_partido_por_la_coma_no_corre_las_columnas() {
    let us = |m: f64| if m >= 1000.0 { format!("{},{:03}.{:02}", m as i64 / 1000, m as i64 % 1000, (m * 100.0).round() as i64 % 100) } else { format!("{m:.2}") };
    let s = csv("miles.csv", "fecha,sucursal,monto", |_, (d, s, m)| format!("{d},{s},{}", us(*m)));
    assert_eq!((s.frame.rows(), names(&s)), (240, vec!["fecha", "sucursal", "monto"]));
    close("miles", s.total("monto"), total());
    says(&s, "la coma de un monto lo partía");
    // También si todas las filas pasan de mil, que se leían con la fecha como rótulo y todo corrido un lugar.
    let s = csv("todos_miles.csv", "fecha,sucursal,monto", |_, (d, s, m)| format!("{d},{s},{}", us(m + 1000.0)));
    assert_eq!(names(&s), ["fecha", "sucursal", "monto"]);
    close("todos de más de mil", s.total("monto"), total() + 240_000.0);
    // Con coma decimal.
    let s = csv("decimales.csv", "fecha,sucursal,monto", |_, (d, s, m)| format!("{d},{s},{}", format!("{m:.2}").replace('.', ",")));
    close("coma decimal", s.total("monto"), total());
    // No se sabe qué dato sobra: la fila queda afuera y se avisa cuál es.
    let s = csv("sobra.csv", "fecha,sucursal,monto", |i, (d, s, m)| if i == 9 { format!("{d},{s},grande,{m:.2}") } else { format!("{d},{s},{m:.2}") });
    assert_eq!(s.frame.rows(), 239);
    says(&s, "Quedó afuera una fila con más columnas que el encabezado");
    says(&s, "Es la 11 del archivo");
    // Si son casi todas, mejor decirlo que analizar lo que quedó.
    let text: String = std::iter::once("sucursal,producto,monto\n".to_string()).chain(rows().iter().map(|(_, s, _)| format!("{s},7,1,2\n"))).collect();
    let path = carpeta().join("casi_todas.csv");
    std::fs::write(&path, text).unwrap();
    assert!(Sheet::open(&path, None, &Progress::NONE).is_err_and(|e| e.contains("más columnas que el encabezado")));
}

/// Los rótulos de fila sin nombre (así exporta R) siguen siendo rótulos.
#[test]
fn los_rotulos_de_fila_no_son_datos() {
    let s = csv("rotulos.csv", "sucursal,monto", |i, (_, s, m)| format!("{},{s},{m:.2}", i + 1));
    assert_eq!((s.frame.rows(), names(&s)), (240, vec!["sucursal", "monto"]));
    close("rótulos", s.total("monto"), total());
}

/// Lo demás que se probó en la revisión del 13/12: fechas de las dos maneras y mal tipeadas, una serie con huecos,
/// devoluciones, trescientas columnas y un archivo grande. El total es siempre el de la planilla.
#[test]
fn el_total_es_el_de_la_planilla() {
    let s = csv("fechas_mezcladas.csv", "fecha;sucursal;monto", |i, (d, s, m)| {
        let iso = format!("2024-{}-{}", &d[3..5], &d[..2]);
        format!("{};{s};{}", match i { 5 => "31/02/2024".into(), 6 => "15/13/2024".into(), _ if i % 2 == 0 => iso, _ => d.clone() }, ar(*m))
    });
    assert_eq!(s.profile.of_kind("fecha"), ["fecha"]);
    assert!(s.frame.col("fecha").unwrap().numbers().is_none());
    close("fechas mezcladas", s.total("monto"), total());

    let s = csv("huecos.csv", "fecha;monto", |i, (_, _, m)| format!("{:02}/{:02}/{};{}", 1 + i % 28, [1, 2, 3, 7, 8, 12][i / 28 % 6], 2023 + i / 168, ar(*m)));
    close("serie con huecos", s.total("monto"), total());
    says(&s, "entre la primera y la última fecha");

    let signed = |i: usize, m: f64| if i.is_multiple_of(25) { -m } else { m };
    let s = csv("devoluciones.csv", "fecha;sucursal;monto", |i, (d, s, m)| format!("{d};{s};{}", ar(signed(i, *m))));
    close("devoluciones", s.total("monto"), rows().iter().enumerate().map(|(i, r)| signed(i, r.2)).sum());

    let head: String = (0..298).map(|j| format!(";medida_{j}")).collect();
    let s = csv("trescientas.csv", &format!("fecha;monto{head}"), |i, (d, _, m)| format!("{d};{}{}", ar(*m), (0..298).map(|j| format!(";{}", (i * 7 + j * 13) % 101)).collect::<String>()));
    assert_eq!(names(&s).len(), 300);
    close("trescientas columnas", s.total("monto"), total());
    assert!(s.analysis(Some("monto"), &Progress::NONE).is_ok());

    let text: String = std::iter::once("fecha;sku;monto\n".to_string()).chain((0..200_000).map(|i| format!("{:02}/{:02}/2024;{};{},50\n", 1 + i % 28, 1 + i % 12, 1000 + i % 300, i % 900))).collect();
    let s = sheet("grande.csv", text.into_bytes());
    close("doscientas mil filas", s.total("monto"), (0..200_000).map(|i| (i % 900) as f64 + 0.5).sum());
}

/// "4.590": entero con punto de miles, como se escribe un precio en pesos sin centavos.
fn entero(x: f64) -> String {
    ar(x.round()).trim_end_matches(",00").to_string()
}

#[test]
fn pesos_sin_centavos_con_punto_de_miles() {
    let want: f64 = rows().iter().map(|r| (r.2 * 10.0).round()).sum();
    for (name, pre) in [("pesos_signo.csv", "$ "), ("pesos_pegado.csv", "$"), ("pesos_ars.csv", "ARS "), ("pesos_solos.csv", "")] {
        let s = csv(name, "fecha;sucursal;monto", |_, (d, b, m)| format!("{d};{b};{pre}{}", entero(m * 10.0)));
        close(name, s.total("monto"), want);
    }
    // Una planilla en inglés, con dólares enteros.
    let s = csv("dolares.csv", "date;branch;amount", |_, (d, b, m)| format!("{d};{b};${}", entero(m * 10.0).replace('.', ",")));
    close("dolares.csv", s.total("amount"), want);
}
