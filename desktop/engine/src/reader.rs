//! Leer una planilla como la lee el motor de Python: un CSV como `detect_csv_format` + `pd.read_csv`
//! (misma codificación, separador y filas salteadas) y un Excel como `read_excel_table`; el tipo de
//! cada columna se decide con las reglas de pandas. Los textos se guardan como diccionario (`dict.rs`).

use crate::dict::{Dict, TextBuilder};
use crate::progress::{Progress, Stage};
use encoding_rs_io::DecodeReaderBytesBuilder;
use rayon::prelude::*;
use std::borrow::Cow;
use std::fs::File;
use std::io::{BufRead, BufReader, Read};
use std::path::Path;

/// Una columna con el tipo que le daría pandas.
#[derive(Debug, Clone, PartialEq)]
pub enum Column {
    /// int64
    Int(Vec<i64>),
    /// float64; `NaN` = vacío
    Float(Vec<f64>),
    /// bool si no hay vacíos (`None`); con vacíos pandas la deja como object con True/False/NaN
    Bool(Vec<Option<bool>>),
    /// object (texto), como diccionario; `None` = vacío
    Text(Dict<Option<String>>),
    /// datetime64[ns] (nanosegundos desde 1970); solo lo da Excel, que guarda fechas de verdad
    Time(Vec<Option<i64>>),
}

impl Column {
    pub fn dtype(&self) -> &'static str {
        match self {
            Column::Int(_) => "int64",
            Column::Float(_) => "float64",
            Column::Bool(v) => if v.iter().all(|x| x.is_some()) { "bool" } else { "object" },
            Column::Text(_) => "object",
            Column::Time(_) => "datetime64[ns]",
        }
    }
    pub fn len(&self) -> usize {
        match self {
            Column::Int(v) => v.len(),
            Column::Float(v) => v.len(),
            Column::Bool(v) => v.len(),
            Column::Text(v) => v.len(),
            Column::Time(v) => v.len(),
        }
    }
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
}

#[derive(Debug, Clone, Default)]
pub struct Table {
    pub names: Vec<String>,
    pub columns: Vec<Column>,
    /// Rótulos de fila cuando pandas toma la primera columna como índice (filas con coma final).
    pub index: Option<Vec<String>>,
    /// Lo que hubo que decidir al leer y la persona tiene que saber (dos columnas con el mismo nombre, filas que
    /// quedaron afuera): va con lo que informa la limpieza.
    pub notes: Vec<String>,
}

impl Table {
    pub fn rows(&self) -> usize {
        self.columns.first().map_or(0, |c| c.len())
    }
}

/// Lo que detecta `detect_csv_format`.
#[derive(Debug, Clone, PartialEq)]
pub struct Format {
    pub encoding: &'static str,
    pub sep: u8,
    pub skiprows: usize,
}

/// Los textos que pandas toma como vacío (por defecto).
const NA: [&str; 19] = [
    "", "#N/A", "#N/A N/A", "#NA", "-1.#IND", "-1.#QNAN", "-NaN", "-nan", "1.#IND", "1.#QNAN", "<NA>", "N/A",
    "NA", "NULL", "NaN", "None", "n/a", "nan", "null",
];

/// Codificación, como la adivina `chardet` en los casos comunes.
fn guess_encoding(raw: &[u8]) -> &'static str {
    if raw.starts_with(&[0xEF, 0xBB, 0xBF]) {
        "UTF-8-SIG"
    } else if raw.starts_with(&[0xFF, 0xFE]) || looks_utf16(raw, 1) {
        // "Texto Unicode" de Excel: dos bytes por letra.
        "UTF-16LE"
    } else if raw.starts_with(&[0xFE, 0xFF]) || looks_utf16(raw, 0) {
        "UTF-16BE"
    } else if raw.is_ascii() {
        "ascii"
    } else if valid_prefix(raw) == raw.len() || (raw.len() >= 100_000 && valid_prefix(raw) > 0) {
        // UTF-8 válido (la muestra de 100.000 bytes puede cortar un carácter al final)
        "utf-8"
    } else if raw.iter().any(|b| (0x80..=0x9F).contains(b)) {
        "Windows-1252"
    } else {
        "ISO-8859-1"
    }
}

/// Sin marca al principio: texto común en UTF-16 tiene un cero en casi todos los bytes de un lado.
fn looks_utf16(raw: &[u8], zero_at: usize) -> bool {
    let pairs = raw.len().min(4_000) / 2;
    pairs >= 8 && (0..pairs).filter(|i| raw[i * 2 + zero_at] == 0).count() * 10 >= pairs * 9
}

/// Largo del prefijo que es UTF-8 válido (la muestra de 100.000 bytes puede cortar un carácter).
fn valid_prefix(raw: &[u8]) -> usize {
    match std::str::from_utf8(raw) {
        Ok(_) => raw.len(),
        Err(e) if e.error_len().is_none() => e.valid_up_to(),
        Err(_) => 0,
    }
}

fn decode(raw: &[u8], enc: &str) -> String {
    match enc {
        "UTF-8-SIG" => String::from_utf8_lossy(&raw[3..]).into_owned(),
        "ascii" | "utf-8" => String::from_utf8_lossy(raw).into_owned(),
        "Windows-1252" => encoding_rs::WINDOWS_1252.decode(raw).0.into_owned(),
        "UTF-16LE" => encoding_rs::UTF_16LE.decode(raw).0.into_owned(),
        "UTF-16BE" => encoding_rs::UTF_16BE.decode(raw).0.into_owned(),
        _ => raw.iter().map(|&b| b as char).collect(), // ISO-8859-1: cada byte es un carácter
    }
}

/// Como `detect_csv_format`: separador más frecuente en el encabezado y filas de título a saltear.
pub fn detect(raw: &[u8]) -> Format {
    let sample = &raw[..raw.len().min(100_000)];
    let encoding = guess_encoding(sample);
    let text = decode(sample, encoding);
    // Como Python: las primeras 15 líneas, sin las vacías.
    let lines: Vec<&str> = text.lines().take(15).filter(|l| !l.trim().is_empty()).collect();
    let mut sep = b',';
    let mut skiprows = 0;
    if !lines.is_empty() {
        // El separador se cuenta en la primera línea que tenga alguno (arriba puede haber un título).
        let seps = *b",;\t|";
        let header = lines.iter().find(|l| l.bytes().any(|b| seps.contains(&b))).unwrap_or(&lines[0]);
        let mut best = (b',', 0usize);
        for c in seps {
            let n = header.bytes().filter(|b| *b == c).count();
            if n > best.1 {
                best = (c, n);
            }
        }
        if best.1 > 0 {
            sep = best.0;
        }
        // Una sola columna con coma decimal ("monto" y abajo "1.234,56"): la coma no separa nada.
        let number = |l: &str| l.trim().trim_start_matches(['-', '$', ' ']).bytes().all(|b| b.is_ascii_digit() || b == b'.' || b == b',') && l.contains(',');
        let below = &lines[1..];
        if !lines[0].bytes().any(|b| seps.contains(&b)) && !below.is_empty() && below.iter().filter(|l| number(l)).count() * 10 >= below.len() * 8 {
            sep = SINGLE_COLUMN;
        }
        // `skiprows` cuenta líneas del archivo, incluidas las vacías.
        let physical: Vec<(usize, &str)> = text.lines().enumerate().filter(|(_, l)| !l.trim().is_empty()).take(15).collect();
        let fields: Vec<Vec<String>> = physical
            .iter()
            .map(|(_, line)| {
                let mut r = csv::ReaderBuilder::new().delimiter(sep).has_headers(false).flexible(true).from_reader(line.as_bytes());
                r.records().next().and_then(|x| x.ok()).map(|x| x.iter().map(str::to_string).collect()).unwrap_or_default()
            })
            .collect();
        skiprows = match title_rows(&fields) {
            0 => 0,
            first => physical[first].0,
        };
    }
    Format { encoding, sep, skiprows }
}

/// Un separador que no aparece en ningún texto: con una sola columna, nada se parte.
const SINGLE_COLUMN: u8 = 0x1f;

/// Cuántos campos tiene una fila sin contar los vacíos del final ("a;b;c;;" son tres).
fn width_of(fields: &[String]) -> usize {
    fields.iter().rposition(|f| !f.trim().is_empty()).map_or(0, |i| i + 1)
}

/// Títulos arriba del encabezado (común en exportaciones): con los campos de las primeras filas no
/// vacías, devuelve cuántas son títulos. Las primeras filas tienen menos campos que el ancho
/// dominante; se saltean hasta la primera con ese ancho, siempre que parezca un encabezado
/// (mayoría de texto). Es `_title_rows` del motor de Python.
fn title_rows(rows: &[Vec<String>]) -> usize {
    if rows.len() < 4 {
        return 0;
    }
    // Sin los vacíos del final: una fila "a;b;c;;" no es más ancha que el encabezado "a;b;c".
    let widths: Vec<usize> = rows.iter().take(10).map(|r| width_of(r)).collect();
    let mut counts: Vec<(usize, usize)> = Vec::new(); // (ancho, veces) en orden de aparición
    for &n in &widths[1..] {
        match counts.iter_mut().find(|(w, _)| *w == n) {
            Some(e) => e.1 += 1,
            None => counts.push((n, 1)),
        }
    }
    let (dominant, times) = counts.iter().fold((0, 0), |best, &(w, c)| if c > best.1 { (w, c) } else { best });
    if widths[0] >= dominant || times < 3 {
        return 0;
    }
    let first = widths.iter().position(|&n| n == dominant).unwrap();
    let header = &rows[first];
    let numeric = header.iter().filter(|f| !f.trim().is_empty() && f.trim().replace(',', ".").parse::<f64>().is_ok()).count();
    if (numeric as f64) >= header.len() as f64 / 2.0 {
        return 0;
    }
    // La fila de grupos de un doble encabezado ("Ventas" y "Costos" arriba de dos "importe") no es un título.
    let groups = rows[first - 1].iter().filter(|f| !f.trim().is_empty()).count() > 1;
    if groups && has_repeats(header) { first - 1 } else { first }
}

/// Si dos celdas con texto dicen lo mismo.
fn has_repeats(cells: &[String]) -> bool {
    let named: Vec<&str> = cells.iter().map(|c| c.trim()).filter(|c| !c.is_empty()).collect();
    named.iter().enumerate().any(|(i, c)| named[..i].contains(c))
}

/// Si una celda es una cifra: un número, una plata, un porcentaje o una fecha escrita con números.
fn is_figure(s: &str) -> bool {
    s.bytes().any(|b| b.is_ascii_digit()) && !s.chars().any(char::is_alphabetic)
}

/// Cuántas filas de datos se miran para saber si el encabezado es doble.
const BELOW: usize = 10;

/// Doble encabezado: arriba los grupos ("Ventas", "Ventas"), con nombres repetidos o vacíos, y abajo los nombres de
/// verdad. La segunda fila es de nombres si es todo texto y debajo de alguno de ellos hay cifras.
fn is_double_header(rows: &[Vec<String>]) -> bool {
    let [top, second, below @ ..] = rows else { return false };
    let cell = |r: &[String], j: usize| r.get(j).map_or("", |c| c.trim()).to_string();
    let named = |j: usize| !cell(second, j).is_empty();
    let width = top.len().max(second.len());
    let no_name = |j: usize| cell(top, j).is_empty() && !named(j) && below.iter().any(|r| !cell(r, j).is_empty());
    let groups = has_repeats(top) || (0..width).any(|j| cell(top, j).is_empty() && named(j));
    let texts = (0..width).filter(|&j| named(j)).all(|j| !is_figure(&cell(second, j)) && !crate::clean::is_null_text(&cell(second, j)));
    let figures = (0..width).filter(|&j| named(j)).any(|j| {
        let values: Vec<String> = below.iter().take(BELOW).map(|r| cell(r, j)).filter(|v| !v.is_empty()).collect();
        values.len() > 1 && values.iter().filter(|v| is_figure(v)).count() * 10 >= values.len() * 8
    });
    groups && texts && figures && !(0..width).any(no_name)
}

/// Los nombres de un doble encabezado: el de abajo, con su grupo adelante si hay más de uno ("Ventas importe",
/// "Costos importe"). Un grupo de celdas combinadas está escrito solo en la primera.
fn joined_header(top: &[String], second: &[String]) -> Vec<String> {
    let cell = |r: &[String], j: usize| r.get(j).map_or("", |c| c.trim()).to_string();
    let mut group = String::new();
    let columns: Vec<(String, String)> = (0..top.len().max(second.len())).map(|j| {
        let (above, name) = (cell(top, j), cell(second, j));
        if !above.is_empty() || name.is_empty() {
            group = above;
        }
        (group.clone(), name)
    }).collect();
    let mut groups: Vec<&String> = columns.iter().filter(|(g, n)| !g.is_empty() && !n.is_empty()).map(|(g, _)| g).collect();
    groups.dedup();
    let several = groups.len() > 1;
    columns.iter().map(|(g, n)| match (g.is_empty(), n.is_empty()) {
        (false, false) if several => format!("{g} {n}"),
        (_, false) => n.clone(),
        _ => g.clone(),
    }).collect()
}

fn parse_int(s: &str) -> Option<i64> {
    let t = s.trim();
    let digits = t.strip_prefix(['+', '-']).unwrap_or(t);
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    t.parse::<i64>().ok()
}

fn looks_int(s: &str) -> bool {
    let t = s.trim();
    let digits = t.strip_prefix(['+', '-']).unwrap_or(t);
    !digits.is_empty() && digits.bytes().all(|b| b.is_ascii_digit())
}

/// "1.500" o "12.345.678": enteros con punto de miles, que según la planilla pueden ser 1,5 o mil quinientos.
/// "0.750" no: ningún entero empieza con 0, así que prueba que en esa columna el punto es decimal.
fn dotted_int(s: &str) -> bool {
    let t = s.trim();
    let mut groups = t.strip_prefix(['+', '-']).unwrap_or(t).split('.');
    let head = groups.next().unwrap_or_default();
    let mut rest = groups.peekable();
    (1..=3).contains(&head.len()) && !head.starts_with('0') && head.bytes().all(|b| b.is_ascii_digit()) && rest.peek().is_some() && rest.all(|g| g.len() == 3 && g.bytes().all(|b| b.is_ascii_digit()))
}

fn parse_float(s: &str) -> Option<f64> {
    let t = s.trim();
    if t.is_empty() {
        return None;
    }
    let body = t.strip_prefix(['+', '-']).unwrap_or(t);
    if body.eq_ignore_ascii_case("inf") || body.eq_ignore_ascii_case("infinity") {
        return Some(if t.starts_with('-') { f64::NEG_INFINITY } else { f64::INFINITY });
    }
    // Solo dígitos, un punto y un exponente (Rust aceptaría también "nan", que pandas ya tomó como vacío).
    if !body.bytes().all(|b| b.is_ascii_digit() || matches!(b, b'.' | b'e' | b'E' | b'+' | b'-')) {
        return None;
    }
    t.parse::<f64>().ok()
}

fn parse_bool(s: &str) -> Option<bool> {
    match s {
        "True" | "TRUE" | "true" => Some(true),
        "False" | "FALSE" | "false" => Some(false),
        _ => None,
    }
}

/// Lo que hace falta saber de una columna para darle el tipo que le da pandas; se mira valor por
/// valor (`None` = vacío), sin guardarlos.
struct Scan {
    present: bool,
    has_na: bool,
    looks_int: bool,
    ints: bool,
    floats: bool,
    bools: bool,
    /// Algún código con ceros adelante ("00123"): es un código, no un número (pandas lo pasaría a 123).
    padded: bool,
    /// Enteros con algún "1.500" entre ellos: queda texto y la limpieza lo lee con el formato de la planilla
    /// (pandas lo pasaría a 1,5 aunque la planilla sea argentina).
    dotted: bool,
    only_ints_or_dotted: bool,
}

impl Default for Scan {
    fn default() -> Self {
        Scan { present: false, has_na: false, looks_int: true, ints: true, floats: true, bools: true, padded: false, dotted: false, only_ints_or_dotted: true }
    }
}

impl Scan {
    fn see(&mut self, v: Option<&str>) {
        let Some(s) = v else {
            self.has_na = true;
            return;
        };
        self.present = true;
        self.looks_int &= looks_int(s);
        self.ints = self.ints && self.looks_int && parse_int(s).is_some();
        self.floats = self.floats && parse_float(s).is_some();
        self.bools = self.bools && parse_bool(s).is_some();
        let t = s.trim();
        self.padded |= t.len() > 1 && t.starts_with('0') && t.bytes().all(|b| b.is_ascii_digit());
        let dotted = dotted_int(s);
        self.dotted |= dotted;
        self.only_ints_or_dotted &= dotted || looks_int(s);
    }

    /// La columna vacía, lista para llenarse con su tipo: enteros (si no hay vacíos), decimales,
    /// sí/no o texto. Sin filas queda texto; sin ningún valor, decimales vacíos.
    fn fill(&self) -> Fill {
        match self {
            Scan { present: false, has_na: false, .. } => Fill::Text(TextBuilder::default()),
            Scan { present: false, .. } => Fill::Float(Vec::new()),
            Scan { looks_int: true, padded: true, .. } => Fill::Text(TextBuilder::default()),
            // enteros que no entran en int64: pandas los deja como texto
            Scan { looks_int: true, ints: false, .. } => Fill::Text(TextBuilder::default()),
            Scan { looks_int: true, has_na: false, .. } => Fill::Int(Vec::new()),
            Scan { dotted: true, only_ints_or_dotted: true, .. } => Fill::Text(TextBuilder::default()),
            Scan { looks_int: true, .. } | Scan { floats: true, .. } => Fill::Float(Vec::new()),
            Scan { bools: true, .. } => Fill::Bool(Vec::new()),
            _ => Fill::Text(TextBuilder::default()),
        }
    }
}

/// Una columna que se llena ya con su tipo (los números no pasan por texto guardado).
enum Fill {
    Int(Vec<i64>),
    Float(Vec<f64>),
    Bool(Vec<Option<bool>>),
    Text(TextBuilder),
}

impl Fill {
    fn push(&mut self, v: Option<&str>) {
        match self {
            Fill::Int(c) => c.push(v.and_then(parse_int).expect("columna de enteros sin vacíos")),
            Fill::Float(c) => c.push(v.and_then(parse_float).unwrap_or(f64::NAN)),
            Fill::Bool(c) => c.push(v.and_then(parse_bool)),
            Fill::Text(c) => c.push(v),
        }
    }

    fn finish(self) -> Column {
        match self {
            Fill::Int(c) => Column::Int(c),
            Fill::Float(c) => Column::Float(c),
            Fill::Bool(c) => Column::Bool(c),
            Fill::Text(c) => Column::Text(c.finish()),
        }
    }
}

const EMPTY: &str = "El archivo está vacío: no tiene filas ni columnas para analizar.";

fn unreadable(e: impl std::fmt::Display) -> String {
    format!("No pude leer el archivo ({e}).")
}

const DOUBLE: &str = "La planilla tenía dos filas de encabezado: los nombres salen de la segunda.";

/// Los nombres de las columnas y lo que hay que avisar de ellos: una sin nombre es "Columna 4" y una repetida,
/// "total (2)" (pandas les pone "Unnamed: 3", que también llega escrito en lo que exporta, y "total.1").
fn column_names(header: &[String]) -> (Vec<String>, Vec<String>) {
    let (mut names, mut repeated): (Vec<String>, Vec<String>) = (Vec::new(), Vec::new());
    for (i, h) in header.iter().enumerate() {
        let blank = h.trim().is_empty() || h.strip_prefix("Unnamed: ").is_some_and(|n| n.bytes().all(|b| b.is_ascii_digit()));
        let base = if blank { format!("Columna {}", i + 1) } else { h.clone() };
        let mut name = base.clone();
        let mut k = 2;
        while names.contains(&name) {
            name = format!("{base} ({k})");
            k += 1;
        }
        if name != base && !repeated.contains(&base) {
            repeated.push(base);
        }
        names.push(name);
    }
    let notes = repeated.iter().map(|base| {
        let again: Vec<String> = names.iter().filter(|n| n.strip_prefix(base.as_str()).is_some_and(|x| x.starts_with(" ("))).map(|n| format!("\"{n}\"")).collect();
        format!("Hay más de una columna que se llama \"{base}\": a {} le puse {}.", if again.len() == 1 { "la segunda" } else { "las otras" }, again.join(", "))
    }).collect();
    (names, notes)
}

/// Bytes que mira `detect` (los mismos que lee `detect_csv_format`).
const SAMPLE: u64 = 100_000;

type CsvReader = csv::Reader<BufReader<Box<dyn Read>>>;

/// El CSV ya en UTF-8, desde la primera fila después de los títulos (el encabezado). Se lee de a
/// partes: el archivo nunca está entero en memoria.
fn csv_reader(path: &Path, fmt: &Format) -> Result<CsvReader, String> {
    let mut file = BufReader::new(File::open(path).map_err(unreadable)?);
    if fmt.encoding == "UTF-8-SIG" {
        file.read_exact(&mut [0; 3]).map_err(unreadable)?; // el BOM no es parte del encabezado
    }
    // Windows-1252 se pasa a UTF-8 (ISO-8859-1 sin bytes 0x80-0x9F es igual); UTF-8 y ASCII pasan tal cual.
    let text: Box<dyn Read> = match fmt.encoding {
        "Windows-1252" | "ISO-8859-1" => {
            Box::new(DecodeReaderBytesBuilder::new().encoding(Some(encoding_rs::WINDOWS_1252)).bom_sniffing(false).build(file))
        }
        "UTF-16LE" => Box::new(DecodeReaderBytesBuilder::new().encoding(Some(encoding_rs::UTF_16LE)).bom_sniffing(true).build(file)),
        "UTF-16BE" => Box::new(DecodeReaderBytesBuilder::new().encoding(Some(encoding_rs::UTF_16BE)).bom_sniffing(true).build(file)),
        _ => Box::new(file),
    };
    let mut text = BufReader::new(text);
    let mut line = Vec::new();
    for _ in 0..fmt.skiprows {
        line.clear();
        if text.read_until(b'\n', &mut line).map_err(unreadable)? == 0 {
            break;
        }
    }
    Ok(csv::ReaderBuilder::new().delimiter(fmt.sep).has_headers(false).flexible(true).double_quote(true).from_reader(text))
}

/// La próxima fila con datos (las líneas en blanco no cuentan); `false` al terminar el archivo.
fn next_record(rdr: &mut CsvReader, rec: &mut csv::ByteRecord) -> Result<bool, String> {
    while rdr.read_byte_record(rec).map_err(unreadable)? {
        if !(rec.len() == 1 && rec[0].is_empty()) {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Filas que se procesan juntas: cada tanda se reparte entre los núcleos, una columna por tarea.
const BATCH: usize = 50_000;

/// Recorre el resto de las filas de a tandas, sin las que `keep` deja afuera; después de cada una avisa por qué byte
/// va (y corta si `at` dice que hay que cortar: la persona canceló).
fn each_batch(rdr: &mut CsvReader, mut keep: impl FnMut(&mut csv::ByteRecord) -> bool, mut f: impl FnMut(&[csv::ByteRecord]), mut at: impl FnMut(u64) -> Result<(), String>) -> Result<(), String> {
    let mut batch = vec![csv::ByteRecord::new(); BATCH];
    loop {
        let mut n = 0;
        let mut more = true;
        while n < BATCH && more {
            more = next_record(rdr, &mut batch[n])?;
            n += usize::from(more && keep(&mut batch[n]));
        }
        if n > 0 {
            f(&batch[..n]);
            at(rdr.position().byte())?;
        }
        if !more {
            return Ok(());
        }
    }
}

/// Si una fila entra en `width` campos: los que sobran están vacíos.
fn fits(r: &csv::ByteRecord, width: usize) -> bool {
    r.len() <= width || r.iter().skip(width).all(|f| f.iter().all(u8::is_ascii_whitespace))
}

/// Un campo como texto (los bytes que no son UTF-8 válido se reemplazan).
fn field(r: &csv::ByteRecord, j: usize) -> Option<Cow<'_, str>> {
    r.get(j).map(String::from_utf8_lossy)
}

/// El valor de una celda como lo ve pandas (`None` = vacío).
fn cell<'a>(r: &'a csv::ByteRecord, j: usize) -> Option<Cow<'a, str>> {
    field(r, j).filter(|s| !NA.contains(&s.as_ref()))
}

/// Cuántas filas se miran antes de leer para saber cómo viene la planilla.
const PEEK: usize = 200;

/// Cómo vienen las filas de un CSV: cuántas son de encabezado, cuántos campos tiene cada una y qué hacer con las
/// que traen de más.
struct Shape {
    header: Vec<String>,
    /// Filas de encabezado: 1, o 2 si es doble.
    header_rows: usize,
    /// 1 si la primera columna son los rótulos de fila, sin nombre en el encabezado (así exporta R).
    offset: usize,
    /// En un archivo separado por comas, la columna de un monto con coma decimal sin comillas (`1234,50`).
    decimal: Option<usize>,
    commas: bool,
}

/// `1` y `500.00` son las dos partes de un `1,500.00` escrito sin comillas.
fn is_thousands(a: &str, b: &str) -> bool {
    let head = a.trim_start_matches(['-', '$', ' ']);
    let (group, cents) = b.split_once('.').unwrap_or((b, "0"));
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    digits(head) && head.len() <= 3 && digits(group) && group.len() == 3 && digits(cents)
}

/// `1234` y `50` pueden ser las dos partes de un `1234,50` escrito sin comillas.
fn is_decimal(a: &str, b: &str) -> bool {
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    digits(a.trim_start_matches(['-', '$', ' '])) && digits(b) && b.len() <= 2
}

impl Shape {
    fn of(rows: &[Vec<String>], commas: bool) -> Shape {
        let double = is_double_header(rows);
        let header_rows = if double { 2 } else { 1 };
        let header = if double { joined_header(&rows[0], &rows[1]) } else { rows[0].clone() };
        let width = header.len();
        let data = &rows[header_rows.min(rows.len())..];
        let long: Vec<&Vec<String>> = data.iter().filter(|r| width_of(r) > width).collect();
        let mut shape = Shape { header, header_rows, offset: 0, decimal: None, commas };
        if long.is_empty() {
            return shape;
        }
        let one_more = long.iter().all(|r| width_of(r) == width + 1);
        // Los rótulos de fila: todas las filas con un campo más, y el primero las numera o es distinto en cada una.
        let labels: Vec<&str> = data.iter().map(|r| r.first().map_or("", |s| s.trim())).collect();
        let numbers: Vec<i64> = labels.iter().filter_map(|l| parse_int(l)).collect();
        let counted = numbers.len() == labels.len() && numbers.windows(2).all(|w| w[1] == w[0] + 1);
        let distinct = labels.iter().collect::<std::collections::HashSet<_>>().len() == labels.len() && !labels.iter().any(|l| is_figure(l));
        let labelled = one_more && long.len() == data.len();
        if commas && one_more && long.len() > 1 && !(labelled && counted) {
            let at: Vec<usize> = (0..width).filter(|&j| long.iter().all(|r| is_decimal(r[j].trim(), r[j + 1].trim()))).collect();
            shape.decimal = match at[..] {
                [j] => Some(j),
                _ => None,
            };
        }
        if labelled && shape.decimal.is_none() && (counted || distinct) {
            shape.offset = 1;
        }
        shape
    }

    /// Si la fila entra en las columnas del encabezado, tal cual o volviendo a juntar un monto que la coma partió.
    fn tidy(&self, r: &mut csv::ByteRecord, rejoined: &mut usize) -> bool {
        let width = self.header.len();
        if fits(r, width + self.offset) {
            return true;
        }
        if !self.commas || self.offset > 0 {
            return false;
        }
        let fields: Vec<String> = (0..r.len()).map(|j| field(r, j).unwrap_or_default().trim().to_string()).collect();
        let fields = &fields[..width_of(&fields)];
        let mut whole: Vec<String> = Vec::with_capacity(width);
        for (j, f) in fields.iter().enumerate() {
            match whole.last_mut() {
                Some(amount) if is_thousands(&fields[j - 1], f) => amount.push_str(f),
                _ => whole.push(f.clone()),
            }
        }
        if whole.len() != width {
            whole = fields.to_vec();
            match self.decimal {
                Some(j) if fields.len() == width + 1 && is_decimal(&fields[j], &fields[j + 1]) => {
                    whole[j] = format!("{}.{}", fields[j], fields[j + 1]);
                    whole.remove(j + 1);
                }
                _ => return false,
            }
        }
        *r = whole.into();
        *rejoined += 1;
        true
    }
}

/// Lee un CSV en dos pasadas: la primera decide el tipo de cada columna sin guardar nada y la
/// segunda llena cada columna con su tipo. Así la memoria es la de la tabla, no la del texto.
pub fn read_csv(path: &Path, progress: &Progress) -> Result<(Format, Table), String> {
    // El avance: la mitad de la lectura es cada pasada.
    let total = std::fs::metadata(path).map_or(1, |m| m.len().max(1)) as f64;
    let read = |pass: f64| move |byte: u64| progress.report(Stage::Reading, Some((pass + byte as f64 / total) / 2.0));
    let mut sample = Vec::new();
    File::open(path).map_err(unreadable)?.take(SAMPLE).read_to_end(&mut sample).map_err(unreadable)?;
    let fmt = detect(&sample);
    let mut rec = csv::ByteRecord::new();
    let mut rdr = csv_reader(path, &fmt)?;
    let mut first: Vec<Vec<String>> = Vec::new();
    while first.len() < PEEK && next_record(&mut rdr, &mut rec)? {
        first.push((0..rec.len()).map(|j| field(&rec, j).unwrap_or_default().into_owned()).collect());
    }
    if first.is_empty() {
        return Err(EMPTY.into());
    }
    let shape = Shape::of(&first, fmt.sep == b',');
    let (offset, width) = (shape.offset, shape.header.len());
    let (names, mut notes) = column_names(&shape.header);
    notes.extend((shape.header_rows > 1).then(|| DOUBLE.to_string()));
    let start = || -> Result<CsvReader, String> {
        let mut rdr = csv_reader(path, &fmt)?;
        for _ in 0..shape.header_rows {
            next_record(&mut rdr, &mut csv::ByteRecord::new())?;
        }
        Ok(rdr)
    };

    let (mut kept, mut rejoined, mut dropped, mut example) = (0usize, 0usize, 0usize, None);
    let mut scans: Vec<Scan> = (0..width).map(|_| Scan::default()).collect();
    let count = |r: &mut csv::ByteRecord| {
        let fits = shape.tidy(r, &mut rejoined);
        kept += usize::from(fits);
        dropped += usize::from(!fits);
        if !fits && example.is_none() {
            example = Some((r.position().map_or(0, |p| p.line()) + fmt.skiprows as u64, r.iter().map(String::from_utf8_lossy).collect::<Vec<_>>().join(", ")));
        }
        fits
    };
    each_batch(&mut start()?, count, |batch| {
        scans.par_iter_mut().enumerate().for_each(|(j, s)| batch.iter().for_each(|r| s.see(cell(r, j + offset).as_deref())));
    }, read(0.0))?;
    if dropped > kept {
        return Err("Casi todas las filas tienen más columnas que el encabezado, así que no se sabe qué dato va en cada una. Suele pasar cuando los montos llevan coma y el archivo también separa con comas: guardalo de nuevo separado por punto y coma, o como Excel.".into());
    }
    if rejoined > 0 {
        let rows = if rejoined == 1 { "una fila".into() } else { format!("{rejoined} filas") };
        notes.push(format!("En {rows} la coma de un monto lo partía en dos columnas: lo volví a juntar."));
    }
    if let Some((line, text)) = example {
        let rows = if dropped == 1 { "Quedó afuera una fila".into() } else { format!("Quedaron afuera {dropped} filas") };
        notes.push(format!("{rows} con más columnas que el encabezado: no se sabe qué dato va en cada una. {} la {line} del archivo ({text}).", if dropped == 1 { "Es" } else { "La primera es" }));
    }

    let mut cols: Vec<Fill> = scans.iter().map(Scan::fill).collect();
    let mut labels: Vec<String> = Vec::new();
    each_batch(&mut start()?, |r| shape.tidy(r, &mut 0), |batch| {
        if offset == 1 {
            labels.extend(batch.iter().map(|r| field(r, 0).unwrap_or_default().into_owned()));
        }
        cols.par_iter_mut().enumerate().for_each(|(j, c)| batch.iter().for_each(|r| c.push(cell(r, j + offset).as_deref())));
    }, read(1.0))?;
    let index = (offset == 1).then_some(labels);
    Ok((fmt, Table { names, columns: cols.into_iter().map(Fill::finish).collect(), index, notes }))
}

/// Una celda de Excel con datos (lo que pandas no toma como vacío).
fn excel_filled(cell: &calamine::Data) -> bool {
    use calamine::Data as D;
    match cell {
        D::Empty | D::Error(_) => false,
        D::String(s) => !NA.contains(&s.as_str()),
        _ => true,
    }
}

/// Una celda de Excel como texto, como la entrega `pd.read_excel` antes de decidir el tipo de la
/// columna (que sigue las mismas reglas que el CSV). Una fecha suelta entre textos queda como texto ISO.
fn excel_cell(cell: &calamine::Data) -> Option<Cow<'_, str>> {
    use calamine::Data as D;
    if !excel_filled(cell) {
        return None;
    }
    Some(match cell {
        D::String(s) | D::DateTimeIso(s) | D::DurationIso(s) => Cow::Borrowed(s.as_str()),
        D::Int(i) => i.to_string().into(),
        // Excel guarda todo número como decimal: los enteros se leen como enteros (como openpyxl).
        D::Float(f) if f.fract() == 0.0 && f.abs() < 9e15 => (*f as i64).to_string().into(),
        D::Float(f) => f.to_string().into(),
        D::Bool(b) => Cow::Borrowed(if *b { "True" } else { "False" }),
        D::DateTime(d) => d.as_datetime()?.to_string().into(),
        D::Empty | D::Error(_) => return None,
    })
}

/// Una columna de Excel: fecha si todas sus celdas con datos son fechas; si no, el tipo con las
/// reglas del CSV.
fn excel_column<'a>(cells: impl Iterator<Item = &'a calamine::Data> + Clone) -> Column {
    use calamine::Data as D;
    let dates: Option<Vec<Option<i64>>> = cells
        .clone()
        .map(|c| match c {
            D::DateTime(d) => d.as_datetime().and_then(|t| t.and_utc().timestamp_nanos_opt()).map(Some),
            _ if !excel_filled(c) => Some(None),
            _ => None,
        })
        .collect();
    if let Some(v) = dates.filter(|v| v.iter().any(Option::is_some)) {
        return Column::Time(v);
    }
    let mut scan = Scan::default();
    cells.clone().for_each(|c| scan.see(excel_cell(c).as_deref()));
    let mut fill = scan.fill();
    cells.for_each(|c| fill.push(excel_cell(c).as_deref()));
    fill.finish()
}

/// Lee una hoja de un Excel (.xlsx, .xlsm, .xls, .ods; sin hoja pedida, la primera, como la web) como
/// `read_excel_table` del motor de Python: el encabezado es la primera fila con datos (se saltean filas vacías y títulos de arriba),
/// las columnas vacías de la izquierda no cuentan, y cada columna toma el tipo con las reglas del CSV.
pub fn read_excel(path: &Path, sheet: Option<&str>) -> Result<ExcelTable, String> {
    use calamine::Reader;
    let mut book = open_book(path)?;
    let sheets = book.sheet_names();
    let name = match sheet {
        Some(s) if sheets.iter().any(|n| n == s) => s.to_string(),
        Some(s) => return Err(format!("El Excel no tiene una hoja \"{s}\".")),
        None => sheets.first().cloned().ok_or(EMPTY)?,
    };
    let range = book.worksheet_range(&name).map_err(|e| excel_error(&e))?;
    // Desde la columna A, como pandas (calamine empieza en la primera columna usada).
    let pad = range.start().map_or(0, |(_, c)| c as usize);
    let blank = calamine::Data::Empty;
    let rows: Vec<&[calamine::Data]> = range.rows().collect();
    let cell = |i: usize, j: usize| if j < pad { &blank } else { rows[i].get(j - pad).unwrap_or(&blank) };
    let width = pad + range.width();
    let filled: Vec<usize> = (0..rows.len()).filter(|&i| rows[i].iter().any(excel_filled)).collect();
    // Los campos de las primeras filas con datos, hasta la última celda llena (regla de títulos).
    let fields: Vec<Vec<String>> = filled.iter().take(15).map(|&i| {
        let end = (0..width).rposition(|j| excel_filled(cell(i, j))).map_or(0, |e| e + 1);
        (0..end).map(|j| excel_cell(cell(i, j)).unwrap_or_default().into_owned()).collect()
    }).collect();
    let titles = title_rows(&fields);
    let top = *filled.get(titles).ok_or(EMPTY)?;
    let row = |i: usize| -> Vec<String> { (0..width).map(|j| excel_cell(cell(i, j)).unwrap_or_default().into_owned()).collect() };
    let first: Vec<Vec<String>> = filled[titles..].iter().take(BELOW + 2).map(|&i| row(i)).collect();
    // Con doble encabezado, los datos empiezan después de la segunda fila.
    let (head, header) = if is_double_header(&first) { (filled[titles + 1], joined_header(&first[0], &first[1])) } else { (top, row(top)) };
    let (names, mut notes) = column_names(&header);
    notes.extend((head != top).then(|| DOUBLE.to_string()));
    // pandas no cuenta las filas vacías del final de la hoja.
    let end = filled.last().map_or(head, |&i| i).max(head) + 1;
    let mut table = Table { columns: (0..width).map(|j| excel_column((head + 1..end).map(|i| cell(i, j)))).collect(), names, index: None, notes };
    // Columnas vacías a la izquierda (sin encabezado ni datos debajo): no son parte de la tabla.
    for _ in header.iter().take_while(|h| h.is_empty()) {
        if !all_empty(&table.columns[0]) {
            break;
        }
        table.names.remove(0);
        table.columns.remove(0);
    }
    Ok(ExcelTable { sheets, sheet: name, table })
}

fn excel_error(e: &dyn std::fmt::Display) -> String {
    format!("No pude abrirlo como Excel ({e}). Probá guardarlo de nuevo como .xlsx o .csv.")
}

/// Un Excel moderno (.xlsx, .xlsm) protegido con contraseña no es un zip: Excel lo guarda cifrado dentro
/// de un contenedor de los de antes (que empieza con estos bytes).
const OLE: [u8; 8] = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
const PROTECTED: &str = "Está protegido con contraseña. Abrilo en Excel, sacale la contraseña (Archivo → Información → Proteger libro) y guardalo de nuevo.";

/// Por qué no se puede abrir un Excel, en palabras: protegido con contraseña, o no es un Excel válido.
fn book_error(path: &Path, e: &dyn std::fmt::Display) -> String {
    let modern = matches!(path.extension().and_then(|x| x.to_str()).map(str::to_lowercase).as_deref(), Some("xlsx" | "xlsm"));
    let mut head = [0u8; 8];
    let ole = File::open(path).and_then(|mut f| f.read_exact(&mut head)).is_ok() && head == OLE;
    if (modern && ole) || e.to_string().to_lowercase().contains("password") {
        PROTECTED.into()
    } else {
        excel_error(e)
    }
}

/// Cuánto puede ocupar un Excel ya descomprimido (un .xlsx es un zip): uno armado para inflarse al
/// abrirlo, o uno enorme de verdad, se corta antes de leerlo.
const UNPACKED_MAX_BYTES: u128 = 4_000_000_000;

fn open_book(path: &Path) -> Result<calamine::Sheets<BufReader<File>>, String> {
    let unpacked = File::open(path).ok().and_then(|f| zip::ZipArchive::new(BufReader::new(f)).ok()).and_then(|z| z.decompressed_size());
    if unpacked.is_some_and(|n| n > UNPACKED_MAX_BYTES) {
        return Err(format!("Este Excel ocupa más de {} GB al abrirlo. {}", UNPACKED_MAX_BYTES / 1_000_000_000, crate::sheet::TOO_BIG));
    }
    calamine::open_workbook_auto(path).map_err(|e| book_error(path, &e))
}

/// Las hojas de un Excel, sin leerlas.
pub fn excel_sheets(path: &Path) -> Result<Vec<String>, String> {
    use calamine::Reader;
    Ok(open_book(path)?.sheet_names())
}

/// Lo que se lee de un Excel: sus hojas, la que se leyó y su tabla.
pub struct ExcelTable {
    pub sheets: Vec<String>,
    pub sheet: String,
    pub table: Table,
}

fn all_empty(c: &Column) -> bool {
    match c {
        Column::Time(v) => v.iter().all(Option::is_none),
        Column::Float(v) => v.iter().all(|x| x.is_nan()),
        Column::Text(d) => d.values().iter().all(Option::is_none),
        Column::Bool(v) => v.iter().all(Option::is_none),
        Column::Int(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn un_excel_protegido_o_roto_lo_dice_en_palabras() {
        let dir = std::env::temp_dir().join("mio_excel_roto_test");
        std::fs::create_dir_all(&dir).unwrap();
        let locked = dir.join("protegido.xlsx");
        std::fs::write(&locked, [OLE.as_slice(), &[0u8; 512]].concat()).unwrap();
        assert_eq!(excel_sheets(&locked).unwrap_err(), PROTECTED);
        let broken = dir.join("roto.xlsx");
        std::fs::write(&broken, b"esto no es un excel").unwrap();
        let e = excel_sheets(&broken).unwrap_err();
        assert!(e.starts_with("No pude abrirlo como Excel") && e.ends_with("como .xlsx o .csv."), "{e}");
    }
}
