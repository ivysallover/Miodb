//! La limpieza de la planilla, como `services/data_cleaning/pipeline.py` del motor de Python:
//! vacíos disfrazados, filas y columnas vacías, formato regional, textos, duplicados, montos,
//! números escritos como texto, fechas, tipo de cada columna, valores atípicos, imputación y
//! achicado de memoria. Se compara contra el resultado final de Python (ver `tests/`).

use crate::dates::{civil_from_days, days_from_civil, days_in_month};
use crate::dict::Dict;
use std::borrow::Cow;
use crate::reader::{Column, Table};
use regex::Regex;
use rustc_hash::{FxHashMap, FxHashSet};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::sync::OnceLock;
use unicode_normalization::char::is_combining_mark;
use unicode_normalization::{is_nfc_quick, IsNormalized, UnicodeNormalization};

/// Un valor de una columna de texto ("object" en pandas), que puede mezclar cosas.
#[derive(Debug, Clone, PartialEq)]
pub enum Obj {
    Null,
    Str(String),
    Bool(bool),
    Num(f64),
}

#[derive(Debug, Clone)]
pub enum Data {
    /// int64 (y los enteros achicados: int8/16/32). Sin vacíos.
    Int(Vec<i64>),
    /// float64; `NaN` = vacío
    Float(Vec<f64>),
    Bool(Vec<bool>),
    /// object: valores mezclados, como diccionario (cada valor distinto una vez)
    Obj(Dict<Obj>),
    /// datetime64[ns]: nanosegundos desde 1970-01-01
    Time(Vec<Option<i64>>),
}

#[derive(Debug, Clone)]
pub struct Col {
    pub name: String,
    /// El tipo como lo escribe pandas ("int64", "float64", "object", "datetime64[ns]"...).
    pub dtype: String,
    pub data: Data,
}

impl Col {
    pub(crate) fn len(&self) -> usize {
        match &self.data {
            Data::Int(v) => v.len(),
            Data::Float(v) => v.len(),
            Data::Bool(v) => v.len(),
            Data::Obj(v) => v.len(),
            Data::Time(v) => v.len(),
        }
    }
    pub(crate) fn is_null(&self, i: usize) -> bool {
        match &self.data {
            Data::Int(_) | Data::Bool(_) => false,
            Data::Float(v) => v[i].is_nan(),
            Data::Obj(d) => *d.get(i) == Obj::Null,
            Data::Time(v) => v[i].is_none(),
        }
    }
    pub(crate) fn null_count(&self) -> usize {
        match &self.data {
            Data::Obj(d) => d.values().iter().zip(d.counts()).filter(|(o, _)| **o == Obj::Null).map(|(_, n)| n).sum(),
            _ => (0..self.len()).filter(|&i| self.is_null(i)).count(),
        }
    }
    /// Los valores de esas filas, en ese orden.
    fn picked(&self, rows: &[usize]) -> Data {
        match &self.data {
            Data::Int(v) => Data::Int(rows.iter().map(|&i| v[i]).collect()),
            Data::Float(v) => Data::Float(rows.iter().map(|&i| v[i]).collect()),
            Data::Bool(v) => Data::Bool(rows.iter().map(|&i| v[i]).collect()),
            Data::Obj(d) => Data::Obj(d.keep(rows)),
            Data::Time(v) => Data::Time(rows.iter().map(|&i| v[i]).collect()),
        }
    }
    fn keep(&mut self, rows: &[usize]) {
        self.data = self.picked(rows);
    }
    /// Los valores como números (vacío = NaN), sin copiarlos si ya son decimales; `None` si la
    /// columna no es de números. Es la única conversión: gráficos, modelos y pronóstico la usan.
    pub fn numbers(&self) -> Option<Cow<'_, [f64]>> {
        match &self.data {
            Data::Int(v) => Some(Cow::Owned(v.iter().map(|x| *x as f64).collect())),
            Data::Float(v) => Some(Cow::Borrowed(v)),
            _ => None,
        }
    }

    pub(crate) fn is_numeric(&self) -> bool {
        matches!(self.data, Data::Int(_) | Data::Float(_) | Data::Bool(_))
    }
    /// Cantidad de valores distintos sin contar vacíos (`nunique`).
    pub(crate) fn nunique(&self) -> usize {
        match &self.data {
            Data::Int(v) => v.iter().collect::<FxHashSet<_>>().len(),
            Data::Float(v) => v.iter().filter(|x| !x.is_nan()).map(|x| x.to_bits()).collect::<FxHashSet<_>>().len(),
            Data::Bool(v) => v.iter().collect::<FxHashSet<_>>().len(),
            Data::Obj(d) => equal_to(d).iter().enumerate().filter(|&(u, &e)| u == e && d.values()[u] != Obj::Null).count(),
            Data::Time(v) => v.iter().flatten().collect::<FxHashSet<_>>().len(),
        }
    }
}

/// Identidad exacta de un objeto (para guardarlo una sola vez en el diccionario).
#[derive(Hash, PartialEq, Eq)]
enum Ident {
    Null,
    Str(String),
    Bool(bool),
    Num(u64),
}

fn ident(o: &Obj) -> Ident {
    match o {
        Obj::Null => Ident::Null,
        Obj::Str(s) => Ident::Str(s.clone()),
        Obj::Bool(b) => Ident::Bool(*b),
        Obj::Num(x) => Ident::Num(x.to_bits()),
    }
}

pub(crate) fn obj_dict(rows: impl IntoIterator<Item = Obj>) -> Dict<Obj> {
    Dict::build(rows, ident)
}

/// Para cada valor distinto del diccionario, el primero que Python considera igual (True == 1,
/// 1.0 == 1). Los textos ya son todos distintos entre sí; solo se juntan números y sí/no.
fn equal_to(d: &Dict<Obj>) -> Vec<usize> {
    let mut first: FxHashMap<u64, usize> = FxHashMap::default();
    d.values().iter().enumerate().map(|(u, o)| match o {
        Obj::Num(x) => *first.entry(x.to_bits()).or_insert(u),
        Obj::Bool(b) => *first.entry(if *b { 1.0f64 } else { 0.0 }.to_bits()).or_insert(u),
        Obj::Null | Obj::Str(_) => u,
    }).collect()
}

/// `str(x)` de Python para un número decimal.
pub(crate) fn py_float_str(x: f64) -> String {
    if x.is_nan() {
        "nan".into()
    } else if x.is_infinite() {
        if x > 0.0 { "inf".into() } else { "-inf".into() }
    } else if x.fract() == 0.0 && x.abs() < 1e16 {
        format!("{:.1}", x)
    } else {
        format!("{}", x)
    }
}

/// `astype(str)` de pandas sobre un objeto.
pub(crate) fn obj_str(o: &Obj) -> String {
    match o {
        Obj::Null => "nan".into(),
        Obj::Str(s) => s.clone(),
        Obj::Bool(b) => if *b { "True".into() } else { "False".into() },
        Obj::Num(x) => py_float_str(*x),
    }
}

/// La tabla en limpieza: columnas y el índice original de cada fila (como el de pandas).
#[derive(Debug, Clone)]
pub struct Frame {
    pub cols: Vec<Col>,
    pub index: Vec<usize>,
}

impl Frame {
    pub fn from_table(t: Table) -> Frame {
        let rows = t.rows();
        let cols = t.names.into_iter().zip(t.columns).map(|(name, c)| {
            let (dtype, data) = match c {
                Column::Int(v) => ("int64", Data::Int(v)),
                Column::Float(v) => ("float64", Data::Float(v)),
                Column::Bool(v) if v.iter().all(Option::is_some) => ("bool", Data::Bool(v.into_iter().flatten().collect())),
                Column::Bool(v) => ("object", Data::Obj(obj_dict(v.into_iter().map(|x| x.map_or(Obj::Null, Obj::Bool))))),
                Column::Text(d) => ("object", Data::Obj(d.convert(|x| x.map_or(Obj::Null, Obj::Str)))),
                Column::Time(v) => ("datetime64[ns]", Data::Time(v)),
            };
            Col { name, dtype: dtype.into(), data }
        }).collect();
        // Si pandas usó la primera columna como índice y son números, esos son los rótulos.
        let index = match t.index {
            Some(l) if l.iter().all(|s| s.trim().parse::<usize>().is_ok()) => l.iter().map(|s| s.trim().parse().unwrap()).collect(),
            _ => (0..rows).collect(),
        };
        Frame { cols, index }
    }
    pub fn rows(&self) -> usize {
        self.index.len()
    }
    pub(crate) fn keep_rows(&mut self, rows: &[usize]) {
        for c in &mut self.cols {
            c.keep(rows);
        }
        self.index = rows.iter().map(|&i| self.index[i]).collect();
    }
    /// Otra tabla con solo esas filas, sin copiar antes la tabla entera (para mirar una parte).
    pub(crate) fn select(&self, rows: &[usize]) -> Frame {
        Frame {
            cols: self.cols.iter().map(|c| Col { name: c.name.clone(), dtype: c.dtype.clone(), data: c.picked(rows) }).collect(),
            index: rows.iter().map(|&i| self.index[i]).collect(),
        }
    }
    pub fn col(&self, name: &str) -> Option<&Col> {
        self.cols.iter().find(|c| c.name == name)
    }
}

fn re(cell: &'static OnceLock<Regex>, pat: &str) -> &'static Regex {
    cell.get_or_init(|| Regex::new(pat).unwrap())
}

// Patrones de `step03_locale_detector.py` / `step06_currency_sanitizer.py`.
const LATAM: &str = r"^[$€£¥]?\s*-?\d{1,3}(\.\d{3})*,\d{1,4}\s*%?$|^[$€£¥]?\s*-?\d+,\d{1,4}\s*%?$";
const US: &str = r"^[$€£¥]?\s*-?\d{1,3}(,\d{3})*\.\d{1,4}\s*%?$|^[$€£¥]?\s*-?\d+\.\d{1,4}\s*%?$";
static RE_LATAM: OnceLock<Regex> = OnceLock::new();
static RE_US: OnceLock<Regex> = OnceLock::new();
static RE_DMY: OnceLock<Regex> = OnceLock::new();
static RE_DATE_ANY: OnceLock<Regex> = OnceLock::new();
static RE_AMBIG: OnceLock<Regex> = OnceLock::new();
static RE_SPACES: OnceLock<Regex> = OnceLock::new();
static RE_HEADER_WS: OnceLock<Regex> = OnceLock::new();
static RE_SPLIT: OnceLock<Regex> = OnceLock::new();

const NULL_TOKENS: [&str; 22] = [
    "n/a", "na", "n.a.", "n/d", "s/d", "s.d.", "sin dato", "sin datos", "null", "none", "nan", "-", "--", "---", "?",
    "#n/a", "#na", "undefined", "desconocido", "vacio", "vacío", "",
];

/// Si un texto quiere decir que no hay dato ("s/d", "-", "N/A").
pub(crate) fn is_null_text(s: &str) -> bool {
    NULL_TOKENS.contains(&s.trim().to_lowercase().as_str())
}

/// Un arreglo que la persona puede deshacer (o, si MIO dejó algo como estaba, pedir): qué se hizo, dicho con la
/// misma frase que `actions`, y a cuántas filas o celdas toca.
#[derive(Debug, Clone, PartialEq)]
pub struct Fix {
    /// Qué arreglo es y de qué columna ("totales", "variantes:pago"): con esto se guarda lo elegido.
    pub id: String,
    pub count: usize,
    pub done: bool,
    pub text: String,
    pub examples: Vec<String>,
}

/// Como lo elegido de un arreglo, pero para dejar todo como vino en el archivo.
pub const UNTOUCHED: &str = "*";

/// Lo que la limpieza informa además de la tabla.
#[derive(Debug, Clone, Default)]
pub struct Report {
    pub original_rows: usize,
    pub nulls_detected: BTreeMap<String, usize>,
    pub rows_dropped: usize,
    pub empty_cols: Vec<String>,
    pub locale: String,
    pub dec_sep: char,
    pub dayfirst: bool,
    pub duplicates_removed: usize,
    /// Filas iguales a otra en todo que quedaron, porque ninguna columna identifica cada fila: pueden ser ventas iguales.
    pub duplicates_kept: usize,
    pub monetary: Vec<String>,
    pub coerced: Vec<String>,
    pub dates_parsed: Vec<String>,
    pub ambiguous_dates: BTreeMap<String, usize>,
    pub types: Vec<(String, String)>,
    pub outliers: BTreeMap<String, usize>,
    pub imputed: BTreeMap<String, usize>,
    /// Qué filas de cada columna se completaron (un bit por fila): no son datos para comparar contra ellos.
    pub filled_rows: BTreeMap<String, Vec<u64>>,
    /// Lo que se dedujo de la misma planilla (`fill.rs`): cuántas celdas, cómo y cuánto acierta.
    pub inferred: BTreeMap<String, (usize, String, f64)>,
    /// Las cuentas que se cumplen entre columnas (`fill.rs`), para encontrar las filas que no las cumplen.
    pub cuentas: Vec<crate::fill::Cuenta>,
    /// Fechas muy lejos del resto que dejaron de usarse: cuántas y de qué años.
    pub far_dates: BTreeMap<String, (usize, String)>,
    /// Lo que hubo que decidir al leer el archivo (`Table::notes`).
    pub notes: Vec<String>,
    /// Lo que hizo cada paso, con las mismas frases que el motor de la web (`actions`).
    pub actions: Vec<String>,
    /// Los arreglos que se pueden deshacer, en el orden en que se hacen, y los que la persona cambió (sus ids).
    pub fixes: Vec<Fix>,
    pub changed: Vec<String>,
}

impl Report {
    /// Anota un arreglo y devuelve si hay que hacerlo: lo de siempre (`usual`), salvo que la persona haya elegido
    /// lo contrario. Si queda como siempre, la frase va también en `actions`.
    fn fix(&mut self, id: String, count: usize, usual: bool, text: String, examples: Vec<String>) -> bool {
        let done = usual != self.changed.contains(&id) && !self.changed.iter().any(|c| c == UNTOUCHED);
        if done == usual {
            self.actions.push(text.clone());
        }
        self.fixes.push(Fix { id, count, done, text, examples });
        done
    }

    /// Si esa celda venía vacía y la completó la limpieza.
    pub fn was_filled(&self, col: &str, row: usize) -> bool {
        self.filled_rows.get(col).is_some_and(|b| b[row / 64] >> (row % 64) & 1 == 1)
    }

    /// Lo que sabe de cada fila, para `rows` de la tabla (al filtrar): los bits se corren a su nuevo lugar.
    pub fn keep_filled(&self, rows: &[usize]) -> BTreeMap<String, Vec<u64>> {
        self.filled_rows.iter().map(|(name, bits)| {
            let mut kept = vec![0u64; rows.len() / 64 + 1];
            for (at, &row) in rows.iter().enumerate() {
                if bits[row / 64] >> (row % 64) & 1 == 1 {
                    kept[at / 64] |= 1 << (at % 64);
                }
            }
            (name.clone(), kept)
        }).collect()
    }

    pub fn type_of(&self, col: &str) -> Option<&str> {
        self.types.iter().find(|(c, _)| c == col).map(|(_, t)| t.as_str())
    }
}

pub const NUMERIC: &str = "numérica";
pub const DATE: &str = "fecha";
pub const CATEGORICAL: &str = "categórica";
pub const TEXT: &str = "texto";
pub const ID: &str = "identificador";

/// Corre la limpieza completa.
pub fn clean(table: Table) -> (Frame, Report) {
    clean_with(table, &[], &mut |_, _| {})
}

/// La limpieza, avisando después de cada paso que cambia la tabla (nombre del paso como en las
/// fotos de Python: "1_nulos", "2_vacias", "4_textos"...). Sirve para encontrar dónde difiere. `changed` son
/// los arreglos que la persona eligió al revés de lo que hace MIO (`Fix::id`).
pub fn clean_with(mut table: Table, changed: &[String], snap: &mut dyn FnMut(&str, &Frame)) -> (Frame, Report) {
    let notes = std::mem::take(&mut table.notes);
    let mut f = Frame::from_table(table);
    let mut r = Report { original_rows: f.rows(), actions: notes.clone(), notes, changed: changed.to_vec(), ..Default::default() };
    step01_nulls(&mut f, &mut r);
    snap("1_nulos", &f);
    step02_empty(&mut f, &mut r);
    step02_totals(&mut f, &mut r);
    snap("2_vacias", &f);
    if f.rows() == 0 || f.cols.is_empty() {
        return (f, r);
    }
    step03_locale(&f, &mut r);
    step04_strings(&mut f);
    snap("4_textos", &f);
    step05_dedupe(&mut f, &mut r);
    snap("5_duplicados", &f);
    step06_currency(&mut f, &mut r);
    snap("6_montos", &f);
    step07_numeric(&mut f, &mut r);
    snap("7_numeros", &f);
    step08_dates(&mut f, &mut r);
    step08_far_dates(&mut f, &mut r);
    step08_infinite(&mut f, &mut r);
    snap("8_fechas", &f);
    step08_variants(&mut f, &mut r);
    snap("8_variantes", &f);
    step09_types(&f, &mut r);
    step10_outliers(&mut f, &mut r);
    snap("10_atipicos", &f);
    infer(&mut f, &mut r);
    step11_impute(&mut f, &mut r);
    snap("11_imputacion", &f);
    step12_downcast(&mut f, &mut r);
    snap("12_memoria", &f);
    (f, r)
}

// 1. Encabezados y vacíos disfrazados ------------------------------------------------------------

fn step01_nulls(f: &mut Frame, r: &mut Report) {
    let hw = re(&RE_HEADER_WS, r"[\r\n\t]+");
    let mut renamed = Vec::new();
    for c in &mut f.cols {
        let name = hw.replace_all(&c.name, " ").trim().to_string();
        if name != c.name {
            renamed.push(format!("'{}' -> '{name}'", c.name));
            c.name = name;
        }
        let Data::Obj(d) = &mut c.data else { continue };
        let null_like = |o: &Obj| {
            is_null_text(&obj_str(o))
        };
        let new_nulls: usize = d.values().iter().zip(d.counts()).filter(|(o, _)| **o != Obj::Null && null_like(o)).map(|(_, n)| n).sum();
        if new_nulls > 0 {
            r.nulls_detected.insert(c.name.clone(), new_nulls);
            // los demás quedan como estaban (pandas no los recorta en este caso)
            d.update(|o| (*o != Obj::Null && null_like(o)).then_some(Obj::Null), ident);
        } else {
            // recortados, y los True/False pasan a texto, como en pandas
            d.update(|o| match o {
                Obj::Null => None,
                Obj::Str(s) => (s.trim().len() != s.len()).then(|| Obj::Str(s.trim().to_string())),
                other => Some(Obj::Str(obj_str(other).trim().to_string())),
            }, ident);
        }
    }
    if !renamed.is_empty() {
        r.actions.push(format!("Se normalizaron encabezados con espacios o saltos: {}", renamed[..renamed.len().min(5)].join(", ")));
    }
    let total: usize = r.nulls_detected.values().sum();
    if total > 0 {
        r.actions.push(format!("Se convirtieron {total} celdas con valores 'N/A', '-', 's/d' o vacíos a NaN real."));
    }
}

// 2. Filas y columnas vacías ---------------------------------------------------------------------

fn step02_empty(f: &mut Frame, r: &mut Report) {
    let n = f.rows();
    let keep: Vec<usize> = (0..n).filter(|&i| !f.cols.iter().all(|c| c.is_null(i))).collect();
    r.rows_dropped = n - keep.len();
    if keep.len() != n {
        f.keep_rows(&keep);
    }
    let n = f.rows();
    r.empty_cols = f.cols.iter().filter(|c| c.null_count() == n).map(|c| c.name.clone()).collect();
    f.cols.retain(|c| c.null_count() != n);
    if r.rows_dropped > 0 {
        r.actions.push(format!("Se eliminaron {} filas completamente vacías.", r.rows_dropped));
    }
    if !r.empty_cols.is_empty() {
        let list: Vec<String> = r.empty_cols.iter().map(|c| format!("'{c}'")).collect();
        r.actions.push(format!("Se eliminaron {} columna(s) completamente vacías: [{}].", r.empty_cols.len(), list.join(", ")));
    }
}

/// "TOTAL", "Subtotal Norte", "Total general": la fila que suma las de arriba.
static RE_TOTAL: OnceLock<Regex> = OnceLock::new();

/// Las filas de totales y subtotales que dejan las planillas hechas a mano o exportadas: sumarlas contaría
/// todo dos veces. Una fila lo es si alguna celda dice "total" (o "subtotal") y le faltan datos al resto,
/// como pasa siempre (una sucursal que se llama "Total" en una fila completa no se toca).
fn step02_totals(f: &mut Frame, r: &mut Report) {
    let total = re(&RE_TOTAL, r"(?i)^\s*(sub\s*-?\s*)?totale?s?(\s+general)?(\s*:|\s+\S.*)?\s*$|^\s*(suma|sumas)\s*:?\s*$");
    let n = f.rows();
    let says: Vec<Vec<bool>> = f.cols.iter().map(|c| match &c.data {
        Data::Obj(d) => d.values().iter().map(|o| matches!(o, Obj::Str(s) if total.is_match(s))).collect(),
        _ => Vec::new(),
    }).collect();
    let mut examples = Vec::new();
    let keep: Vec<usize> = (0..n).filter(|&i| {
        let hit = f.cols.iter().zip(&says).find_map(|(c, s)| match &c.data {
            Data::Obj(d) if s[d.codes()[i] as usize] => Some(obj_str(d.get(i))),
            _ => None,
        });
        let Some(label) = hit else { return true };
        let missing = f.cols.iter().any(|c| c.is_null(i));
        if missing && examples.len() < 3 && !examples.contains(&label) {
            examples.push(label);
        }
        !missing
    }).collect();
    let gone = n - keep.len();
    let shown: Vec<String> = examples.iter().map(|e| format!("'{}'", e.trim())).collect();
    let text = format!("Se sacaron {gone} filas de totales o subtotales ({}): sumarlas contaría todo dos veces.", shown.join(", "));
    if gone > 0 && r.fix("totales".into(), gone, true, text, Vec::new()) {
        f.keep_rows(&keep);
    }
}

// 3. Formato regional ----------------------------------------------------------------------------

fn step03_locale(f: &Frame, r: &mut Report) {
    let (latam_re, us_re) = (re(&RE_LATAM, LATAM), re(&RE_US, US));
    let dmy = re(&RE_DMY, r"^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})");
    let (mut latam, mut us, mut dayfirst_ev, mut monthfirst_ev) = (0, 0, 0, 0);
    let sample = f.rows().min(200);
    for c in &f.cols {
        let Data::Obj(d) = &c.data else { continue };
        for o in d.iter().take(sample).filter(|o| **o != Obj::Null).take(30) {
            let v = obj_str(o).trim().to_string();
            // "4.590" y "$ 4,590" no dicen nada: pueden ser miles o tres decimales.
            if doubtful(&bare_number(&v)) {
                continue;
            }
            if latam_re.is_match(&v) {
                latam += 1;
            } else if us_re.is_match(&v) {
                us += 1;
            }
            if let Some(m) = dmy.captures(&v) {
                let (p1, p2): (i64, i64) = (m[1].parse().unwrap(), m[2].parse().unwrap());
                if p1 > 12 && p2 <= 12 {
                    dayfirst_ev += 1;
                } else if p2 > 12 && p1 <= 12 {
                    monthfirst_ev += 1;
                }
            }
        }
    }
    let (locale, dec) = if us > latam { ("en-US", '.') } else { ("es-AR", ',') };
    r.locale = locale.into();
    r.dec_sep = dec;
    r.dayfirst = if monthfirst_ev > dayfirst_ev { false } else { locale == "es-AR" };
    let thousands = if dec == ',' { '.' } else { ',' };
    r.actions.push(format!("Locale detectado: {locale} (decimal: '{dec}', miles: '{thousands}', dayfirst: {}).", py_bool(r.dayfirst)));
}

// 4. Textos: acentos (NFC), espacios y acentos rotos -----------------------------------------------

/// "MuÃ±oz" → "Muñoz": texto UTF-8 que alguien leyó como Windows-1252. Solo si deshacerlo da UTF-8 válido.
fn fix_mojibake(s: &str) -> Option<String> {
    if !s.contains(['Ã', 'Â']) {
        return None;
    }
    let (bytes, _, unmappable) = encoding_rs::WINDOWS_1252.encode(s);
    if unmappable {
        return None;
    }
    std::str::from_utf8(&bytes).ok().map(str::to_string)
}

fn step04_strings(f: &mut Frame) {
    let ws = re(&RE_SPACES, r"[ \t]+");
    for c in &mut f.cols {
        let Data::Obj(d) = &mut c.data else { continue };
        d.update(|o| {
            let Obj::Str(s) = o else { return None };
            if let Some(fixed) = fix_mojibake(s) {
                return Some(Obj::Str(ws.replace_all(&fixed.nfc().collect::<String>(), " ").trim().to_string()));
            }
            // Lo común es un texto ya prolijo: se revisa sin copiarlo.
            let tidy = is_nfc_quick(s.chars()) == IsNormalized::Yes && !s.contains("  ") && !s.contains('\t') && s.trim().len() == s.len();
            if tidy {
                return None;
            }
            let new = ws.replace_all(&s.nfc().collect::<String>(), " ").trim().to_string();
            (new != *s).then_some(Obj::Str(new))
        }, ident);
    }
}

// 5. Duplicados exactos --------------------------------------------------------------------------

/// Una columna lista para comparar filas: cada valor da un número, igual para dos valores que
/// pandas considera iguales (en objetos, el del primer valor igual: `equal_to`). Una fecha vacía es
/// `u64::MAX`, que sería 1 ns antes de 1970: ninguna fecha leída tiene esa precisión.
struct Comparable<'a> {
    col: &'a Col,
    ids: Vec<usize>,
}

impl<'a> Comparable<'a> {
    fn new(col: &'a Col) -> Self {
        let ids = match &col.data {
            Data::Obj(d) => equal_to(d),
            _ => Vec::new(),
        };
        Comparable { col, ids }
    }

    fn key(&self, i: usize) -> u64 {
        match &self.col.data {
            Data::Int(v) => (v[i] as f64).to_bits(),
            Data::Float(v) => if v[i].is_nan() { f64::NAN.to_bits() } else { v[i].to_bits() },
            Data::Bool(v) => v[i] as u64,
            Data::Time(v) => v[i].map_or(u64::MAX, |x| x as u64),
            Data::Obj(d) => self.ids[d.codes()[i] as usize] as u64,
        }
    }
}

/// Una fila, comparada columna por columna sin copiarla.
struct Row<'a> {
    cols: &'a [Comparable<'a>],
    i: usize,
}

impl std::hash::Hash for Row<'_> {
    fn hash<H: std::hash::Hasher>(&self, h: &mut H) {
        self.cols.iter().for_each(|c| c.key(self.i).hash(h));
    }
}

impl PartialEq for Row<'_> {
    fn eq(&self, other: &Self) -> bool {
        self.cols.iter().all(|c| c.key(self.i) == c.key(other.i))
    }
}

impl Eq for Row<'_> {}

/// Las filas que no repiten a una anterior (`~duplicated()`).
pub(crate) fn first_rows(f: &Frame) -> Vec<usize> {
    let cols: Vec<Comparable> = f.cols.iter().map(Comparable::new).collect();
    // Con el lugar reservado de entrada: si no, con un millón de filas el conjunto se rehace una veintena de veces.
    let mut seen = FxHashSet::with_capacity_and_hasher(f.rows(), Default::default());
    (0..f.rows()).filter(|&i| seen.insert(Row { cols: &cols, i })).collect()
}

/// Nombres de columnas que identifican cada fila (un ticket, una factura, un id).
const ROW_KEYS: [&str; 19] = ["id", "ticket", "factura", "comprobante", "nro", "numero", "número", "pedido", "orden", "order", "invoice",
    "transaccion", "transacción", "operacion", "operación", "folio", "remito", "boleta", "uuid"];

/// Los que nombran una venta: con el número de línea, identifican cada fila de un detalle.
const SALE_KEYS: [&str; 13] = ["ticket", "factura", "comprobante", "pedido", "orden", "order", "invoice", "transaccion", "transacción", "operacion",
    "operación", "remito", "boleta"];
const LINE_KEYS: [&str; 5] = ["linea", "línea", "line", "renglon", "renglón"];
/// Lo que nombra a la fila misma y no a otra cosa: `id_venta` dice cuál venta es; `cliente_id` o `producto_id` dicen
/// de quién es o qué es, y con casi todos distintos no prueban que dos filas iguales sean la misma.
const ROW_WORDS: [&str; 16] = ["id", "nro", "numero", "número", "de", "venta", "ventas", "sale", "fila", "row", "registro", "record", "movimiento", "pago",
    "cobro", "recibo"];
/// Una clave identifica cada fila si es distinta en al menos esta parte de las filas distintas: un ticket mal
/// tipeado no quita que los demás digan cuál es cada venta.
const KEY_UNIQUE: f64 = 0.99;

/// Las filas que dicen cuál venta son, o `None` si la planilla no trae una clave: una columna que se llama como un
/// ticket, una factura o un id (y no es un monto con centavos, como el ticket promedio) o, en un detalle, el ticket
/// con su número de línea. La clave se elige mirando las filas distintas (`rows`), pero vale fila por fila: vacía, o
/// compartida por filas distintas (el cliente 0 del mostrador), no dice cuál es.
fn identified_rows(f: &Frame, rows: &[usize]) -> Option<Vec<bool>> {
    let cents = |c: &Col| matches!(&c.data, Data::Float(v) if v.iter().any(|x| x.is_finite() && x.fract() != 0.0));
    let named = |keys: &'static [&'static str]| f.cols.iter().filter(move |c| name_words(&c.name).iter().any(|w| keys.contains(&w.as_str())) && !cents(c));
    // «línea» puede ser también una línea de productos: vale si son números.
    let numbered = |c: &&Col| match &c.data {
        Data::Int(_) | Data::Float(_) => true,
        Data::Obj(d) => d.values().iter().all(|o| match o {
            Obj::Str(s) => s.trim().bytes().all(|b| b.is_ascii_digit()),
            _ => true,
        }),
        _ => false,
    };
    let of_the_row = |c: &&Col| {
        let words = name_words(&c.name);
        let has = |keys: &[&str]| words.iter().any(|w| keys.contains(&w.as_str()));
        has(&SALE_KEYS) || has(&["folio", "uuid"]) || words.iter().all(|w| ROW_WORDS.contains(&w.as_str()))
    };
    let singles = named(&ROW_KEYS).filter(of_the_row).map(|c| vec![c]);
    let lines: Vec<&Col> = named(&LINE_KEYS).filter(numbered).collect();
    let pairs = named(&SALE_KEYS).flat_map(|c| lines.iter().map(move |&l| vec![c, l]));
    let mut identified: Option<Vec<bool>> = None;
    for key in singles.chain(pairs) {
        let cols: Vec<Comparable> = key.iter().map(|&c| Comparable::new(c)).collect();
        let mut times: FxHashMap<Row, usize> = FxHashMap::default();
        for &i in rows {
            *times.entry(Row { cols: &cols, i }).or_default() += 1;
        }
        if (times.len() as f64) < KEY_UNIQUE * rows.len() as f64 {
            continue;
        }
        let known = identified.get_or_insert_with(|| vec![false; f.rows()]);
        for (i, known) in known.iter_mut().enumerate() {
            *known |= !key.iter().any(|c| c.is_null(i)) && times[&Row { cols: &cols, i }] == 1;
        }
    }
    identified
}

/// Dos filas iguales en todo son la misma cargada dos veces solo si la fila dice cuál venta es: sin número de
/// ticket, dos cafés iguales el mismo día son dos ventas, y borrarlos baja el total.
fn step05_dedupe(f: &mut Frame, r: &mut Report) {
    let first = first_rows(f);
    let repeated = f.rows() - first.len();
    if repeated == 0 {
        return;
    }
    let identified = identified_rows(f, &first);
    let why = if identified.is_some() { "su número está vacío o se repite en ventas distintas" } else { "ninguna columna identifica cada fila" };
    let mut is_first = vec![false; f.rows()];
    first.iter().for_each(|&i| is_first[i] = true);
    let known = |i: usize| identified.as_ref().is_some_and(|k| k[i]);
    let twice = (0..f.rows()).filter(|&i| !is_first[i] && known(i)).count();
    let alike = repeated - twice;
    // Las que dicen cuál venta son se sacan; las otras se dejan, y la persona puede pedir que se saquen.
    let drop_twice = twice > 0 && r.fix("repetidas".into(), twice, true, format!("Se eliminaron {twice} filas duplicadas exactas."), Vec::new());
    let drop_alike = alike > 0 && r.fix("iguales".into(), alike, false, format!("Se conservaron {alike} filas duplicadas exactas: {why}."), Vec::new());
    let keep: Vec<usize> = (0..f.rows()).filter(|&i| is_first[i] || !(if known(i) { drop_twice } else { drop_alike })).collect();
    r.duplicates_removed = f.rows() - keep.len();
    r.duplicates_kept = if drop_alike { 0 } else { alike };
    if drop_alike {
        r.actions.push(format!("Se sacaron {alike} filas iguales a otra en todo, como elegiste."));
    }
    if r.duplicates_removed > 0 {
        f.keep_rows(&keep);
    }
}

// 6. Montos y porcentajes ------------------------------------------------------------------------

/// `float(s)` de Python (acepta signo, exponente, inf, nan y guiones bajos entre dígitos).
fn py_float(s: &str) -> Option<f64> {
    let t = s.trim();
    if t.is_empty() {
        return None;
    }
    let lower = t.to_ascii_lowercase();
    let body = lower.trim_start_matches(['+', '-']);
    if ["inf", "infinity", "nan"].contains(&body) {
        let v = if body == "nan" { f64::NAN } else { f64::INFINITY };
        return Some(if lower.starts_with('-') { -v } else { v });
    }
    let no_us = t.replace('_', "");
    if t.contains('_') && (t.starts_with('_') || t.ends_with('_') || t.contains("__")) {
        return None;
    }
    if !no_us.bytes().all(|b| b.is_ascii_digit() || matches!(b, b'.' | b'e' | b'E' | b'+' | b'-')) {
        return None;
    }
    no_us.parse::<f64>().ok()
}

/// Monedas escritas con letras, adelante o atrás del número.
static RE_CODE: OnceLock<Regex> = OnceLock::new();

/// Solo el número: sin moneda (`$`, `ARS`, `U$S`), sin `%`, sin espacios ni apóstrofos de miles
/// (`1'234.56`), y con el signo adelante aunque venga entre paréntesis (`(1.234,56)`) o atrás (`1.234,56-`).
fn currency_codes() -> &'static Regex {
    re(&RE_CODE, r"(?i)^(ARS|AR\$|USD|US\$|U\$S|U\$D|EUR|BRL|R\$|CLP|UYU|MXN|PEN|COP)\s*|\s*(ARS|USD|EUR|BRL|CLP|UYU|MXN|PEN|COP)$")
}

fn bare_number(s: &str) -> String {
    let t = currency_codes().replace_all(s.trim(), "");
    let mut out: String = t.chars().filter(|ch| !(matches!(ch, '$' | '€' | '£' | '¥' | '%' | '\'' | '’') || ch.is_whitespace())).collect();
    let negative = (out.starts_with('(') && out.ends_with(')')) || (out.len() > 1 && out.ends_with('-') && !out.starts_with('-'));
    if negative {
        out = format!("-{}", out.trim_start_matches('(').trim_end_matches([')', '-']));
    }
    out
}

/// "4.590" o "12,345": una sola marca y tres cifras después, que pueden ser miles o decimales.
fn doubtful(t: &str) -> bool {
    let t = t.trim_start_matches(['-', '+']);
    t.split_once(['.', ',']).is_some_and(|(whole, rest)| (1..=3).contains(&whole.len()) && !whole.starts_with('0') && rest.len() == 3 && (whole.to_owned() + rest).bytes().all(|b| b.is_ascii_digit()))
}

/// Cómo leer los números de una columna. Cada columna (y cada valor) puede venir distinta aunque sea la
/// misma planilla: `1685,57` tiene coma decimal, `10876.19` punto, `$ 1.234,56` los dos. Solo `1.234` o
/// `1,234` son dudosos: se resuelven con lo que muestran los demás valores de la columna y, si ninguno
/// dice nada, con el formato regional de la planilla.
struct NumberReader {
    dot_decimal: bool,
    comma_decimal: bool,
    default_decimal: char,
}

impl NumberReader {
    fn new<'a>(values: impl Iterator<Item = &'a Obj>, default_decimal: char) -> Self {
        let (mut dot_decimal, mut comma_decimal) = (false, false);
        for o in values {
            if *o == Obj::Null {
                continue;
            }
            let t = bare_number(&obj_str(o));
            match (t.rfind('.'), t.rfind(',')) {
                (Some(d), Some(c)) => if d > c { dot_decimal = true } else { comma_decimal = true },
                // Una marca repetida ("1.234.567") separa miles: el decimal es la otra.
                (Some(_), None) if t.matches('.').count() > 1 => comma_decimal = true,
                (None, Some(_)) if t.matches(',').count() > 1 => dot_decimal = true,
                (Some(d), None) => dot_decimal |= t.len() - d - 1 != 3,
                (None, Some(c)) => comma_decimal |= t.len() - c - 1 != 3,
                (None, None) => {}
            }
        }
        NumberReader { dot_decimal, comma_decimal, default_decimal }
    }

    /// El texto listo para convertir, con punto decimal y sin separador de miles.
    fn normalize(&self, s: &str) -> String {
        let t = bare_number(s);
        if t.contains(['e', 'E']) {
            return t.replace(',', ".");
        }
        let (dots, commas) = (t.matches('.').count(), t.matches(',').count());
        // ¿La única marca que hay es el decimal? Con tres cifras después, según la columna.
        let decimal = |mark: char, this: bool, other: bool| {
            let after = t.len() - t.rfind(mark).unwrap_or(0) - 1;
            let whole = t.trim_start_matches(['-', '+']).split(mark).next().unwrap_or("");
            after != 3 || whole == "0" || this || (!other && self.default_decimal == mark)
        };
        match (dots, commas) {
            (0, 0) => t,
            (1, 0) if decimal('.', self.dot_decimal, self.comma_decimal) => t,
            (_, 0) => t.replace('.', ""),
            (0, 1) if decimal(',', self.comma_decimal, self.dot_decimal) => t.replace(',', "."),
            (0, _) => t.replace(',', ""),
            _ if t.rfind('.') > t.rfind(',') => t.replace(',', ""),
            _ => t.replace('.', "").replace(',', "."),
        }
    }
}

fn step06_currency(f: &mut Frame, r: &mut Report) {
    let pat = if r.dec_sep == ',' { re(&RE_LATAM, LATAM) } else { re(&RE_US, US) };
    for c in &mut f.cols {
        let Data::Obj(d) = &c.data else { continue };
        let sample: Vec<String> = d.iter().filter(|o| **o != Obj::Null).take(40).map(|o| obj_str(o).trim().to_string()).collect();
        if sample.is_empty() {
            continue;
        }
        let has_symbol = sample.iter().any(|s| s.contains(['$', '€', '£', '¥']) || currency_codes().is_match(s) && py_float(&bare_number(s).replace(['.', ','], "")).is_some());
        let has_pct = sample.iter().any(|s| s.contains('%'));
        let matches = sample.iter().filter(|s| pat.is_match(&bare_number(s))).count() as f64 / sample.len() as f64;
        if !(has_symbol || has_pct || matches > 0.6) {
            continue;
        }
        // Ninguna plata lleva tres decimales: en "$ 4.590" (o "$ 4,590") la marca es de miles.
        let reader = NumberReader::new(d.values().iter(), if has_symbol { ' ' } else { r.dec_sep });
        let converted: Vec<f64> = d.per_row(|o| if *o == Obj::Null { f64::NAN } else { py_float(&reader.normalize(&obj_str(o))).unwrap_or(f64::NAN) });
        let present = (c.len() - c.null_count()).max(1);
        let valid = converted.iter().filter(|x| !x.is_nan()).count();
        if valid as f64 / present as f64 > 0.6 {
            unread(r, &c.name, d, |o| py_float(&reader.normalize(&obj_str(o))).is_some_and(|x| !x.is_nan()));
            r.monetary.push(c.name.clone());
            r.actions.push(format!("Columna '{}': convertida de moneda/porcentaje a float64 usando separador decimal '{}'.", c.name, r.dec_sep));
            c.data = Data::Float(converted);
            c.dtype = "float64".into();
        }
    }
    r.monetary.sort();
}

/// Las celdas con algo escrito que no se pudo leer como número quedan vacías y no suman: se anota cuáles, porque
/// es lo primero que hay que mirar si el total no da. No es un arreglo que se pueda deshacer.
fn unread(r: &mut Report, name: &str, d: &Dict<Obj>, reads: impl Fn(&Obj) -> bool) {
    let lost: Vec<(&Obj, usize)> = d.values().iter().zip(d.counts()).filter(|(o, k)| *k > 0 && **o != Obj::Null && !reads(o)).collect();
    let count = lost.iter().map(|l| l.1).sum();
    if count > 0 {
        let examples = lost.iter().take(3).map(|(o, _)| obj_str(o)).collect();
        r.fixes.push(Fix { id: format!("ilegibles:{name}"), count, done: true, text: String::new(), examples });
    }
}

// 7. Números escritos como texto -----------------------------------------------------------------

/// `pd.to_numeric(errors="coerce")` sobre un texto: entero, decimal, inf o nada.
fn to_numeric(s: &str) -> Option<f64> {
    let t = s.trim();
    let lower = t.to_ascii_lowercase();
    let body = lower.trim_start_matches(['+', '-']);
    if ["inf", "infinity"].contains(&body) {
        return Some(if lower.starts_with('-') { f64::NEG_INFINITY } else { f64::INFINITY });
    }
    if body.is_empty() || !t.bytes().all(|b| b.is_ascii_digit() || matches!(b, b'.' | b'e' | b'E' | b'+' | b'-')) {
        return None;
    }
    t.parse::<f64>().ok().filter(|x| !x.is_nan())
}

fn is_int_text(s: &str) -> bool {
    let t = s.trim();
    let d = t.strip_prefix(['+', '-']).unwrap_or(t);
    !d.is_empty() && d.bytes().all(|b| b.is_ascii_digit())
}

static RE_UNIT: OnceLock<Regex> = OnceLock::new();

/// La unidad que viene pegada al número en casi todas las celdas (`kg`, `lt`, `un`), si es una sola.
fn common_unit(d: &Dict<Obj>) -> Option<String> {
    let with_unit = re(&RE_UNIT, r"^\s*-?[\d.,]+\s*([A-Za-z]{1,4})\.?\s*$");
    let mut seen: BTreeMap<String, usize> = BTreeMap::new();
    let mut present = 0;
    for (o, k) in d.values().iter().zip(d.counts()) {
        if let Obj::Str(s) = o {
            present += k;
            if let Some(m) = with_unit.captures(s) {
                *seen.entry(m[1].to_lowercase()).or_default() += k;
            }
        }
    }
    let (unit, k) = seen.into_iter().max_by_key(|(_, k)| *k)?;
    (k * 10 >= present * 9 && present > 0).then_some(unit)
}

fn step07_numeric(f: &mut Frame, r: &mut Report) {
    for c in &mut f.cols {
        if r.monetary.contains(&c.name) {
            continue;
        }
        let non_null = c.len() - c.null_count();
        let Data::Obj(d) = &c.data else { continue };
        if non_null == 0 {
            continue;
        }
        // Códigos con ceros adelante ("00123"): son códigos, y como número perderían los ceros.
        if d.values().iter().any(|o| matches!(o, Obj::Str(s) if s.len() > 1 && s.starts_with('0') && s.bytes().all(|b| b.is_ascii_digit()))) {
            continue;
        }
        // Una misma unidad pegada a casi todos ("3 kg", "12kg"): el número sin la unidad.
        let unit = common_unit(d);
        let strip = |s: String| match &unit {
            Some(u) => s.trim().strip_suffix(u.as_str()).or_else(|| s.trim().strip_suffix(&format!("{u}."))).map_or(s.clone(), |x| x.trim().to_string()),
            None => s,
        };
        let reader = NumberReader::new(d.values().iter(), r.dec_sep);
        let text = |o: &Obj| reader.normalize(&strip(obj_str(o)));
        let valid: usize = d.values().iter().zip(d.counts()).filter(|(o, _)| to_numeric(&text(o)).is_some()).map(|(_, n)| n).sum();
        if (valid as f64) / (non_null as f64) >= 0.75 {
            r.coerced.push(c.name.clone());
            if let Some(u) = &unit {
                r.actions.push(format!("Columna '{}': venía con la unidad «{u}» pegada; quedó el número.", c.name));
            }
            r.actions.push(format!("Columna '{}': convertida exitosamente a numérico ({:.1}% de valores parseables).", c.name, valid as f64 / non_null as f64 * 100.0));
            unread(r, &c.name, d, |o| to_numeric(&text(o)).is_some());
            let all_int = d.values().iter().all(|o| {
                let s = text(o);
                to_numeric(&s).is_some() && is_int_text(&s) && s.trim().parse::<i64>().is_ok()
            });
            (c.data, c.dtype) = if all_int {
                (Data::Int(d.per_row(|o| text(o).trim().parse::<i64>().unwrap_or(0))), "int64".into())
            } else {
                (Data::Float(d.per_row(|o| to_numeric(&text(o)).unwrap_or(f64::NAN))), "float64".into())
            };
        }
    }
}

// 8. Fechas --------------------------------------------------------------------------------------

#[derive(Clone, Copy, Debug, PartialEq)]
enum Part {
    Y,
    Y2,
    M,
    D,
}

/// Formatos que reconoce pandas al adivinar (los comunes en planillas).
fn formats(dayfirst: bool) -> Vec<(char, Vec<Part>, char)> {
    use Part::*;
    let dm = if dayfirst { vec![D, M] } else { vec![M, D] };
    let md = if dayfirst { vec![M, D] } else { vec![D, M] };
    let mut v = Vec::new();
    for sep in ['-', '/'] {
        v.push((sep, vec![Y, M, D], ' '));
        for order in [&dm, &md] {
            v.push((sep, [order.clone(), vec![Y]].concat(), ' '));
            v.push((sep, [order.clone(), vec![Y2]].concat(), ' '));
        }
    }
    v
}

/// Lee "AAAA-MM-DD", "DD/MM/AAAA" y similares con hora opcional "HH:MM[:SS]", con un formato dado.
fn parse_with(s: &str, sep: char, parts: &[Part], time: Option<usize>) -> Option<i64> {
    let (date, rest) = match s.split_once([' ', 'T']) {
        Some((d, r)) => (d, Some(r)),
        None => (s, None),
    };
    let fields: Vec<&str> = date.split(sep).collect();
    if fields.len() != 3 || date.contains(if sep == '-' { '/' } else { '-' }) {
        return None;
    }
    let (mut y, mut m, mut d) = (0i64, 0i64, 0i64);
    for (p, txt) in parts.iter().zip(&fields) {
        if txt.is_empty() || !txt.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let n: i64 = txt.parse().ok()?;
        match p {
            Part::Y if txt.len() == 4 => y = n,
            Part::Y2 if txt.len() == 2 => y = if n < 69 { 2000 + n } else { 1900 + n },
            Part::M if txt.len() <= 2 => m = n,
            Part::D if txt.len() <= 2 => d = n,
            _ => return None,
        }
    }
    let (mut h, mut mi, mut se) = (0i64, 0i64, 0i64);
    match (time, rest) {
        (None, None) => {}
        (Some(k), Some(t)) => {
            let tp: Vec<&str> = t.split(':').collect();
            if tp.len() != k || tp.iter().any(|x| x.is_empty() || x.len() > 2 || !x.bytes().all(|b| b.is_ascii_digit())) {
                return None;
            }
            h = tp[0].parse().ok()?;
            mi = tp[1].parse().ok()?;
            if k == 3 {
                se = tp[2].parse().ok()?;
            }
            if h > 23 || mi > 59 || se > 59 {
                return None;
            }
        }
        _ => return None,
    }
    if !(1..=12).contains(&m) || d < 1 || d > days_in_month(y, m) || !DATE_YEARS.contains(&y) {
        return None;
    }
    Some(((days_from_civil(y, m, d) * 86_400) + h * 3600 + mi * 60 + se) * 1_000_000_000)
}




type Fmt = (char, Vec<Part>, Option<usize>);

/// Si el texto se lee como fecha con alguno de los formatos comunes (día o mes primero, con hora o sin).
pub(crate) fn parses_as_date(s: &str) -> bool {
    date_like(s, &DateOrders { default_dayfirst: true, seen: HashMap::new() })
}

/// Si se lee como fecha escrita (no un número suelto: un teléfono de diez cifras no es una fecha, aunque
/// entre los segundos desde 1970 de una columna de fechas sí se lean).
fn date_like(s: &str, orders: &DateOrders) -> bool {
    !s.trim().bytes().all(|b| b.is_ascii_digit()) && any_date(s, orders).is_some()
}

/// Como `pd.to_datetime(..., dayfirst)`: el formato se adivina con la primera fecha y se aplica
/// estricto a todas (las que no encajan quedan vacías).
pub(crate) fn to_datetime(d: &Dict<Obj>, dayfirst: bool) -> Vec<Option<i64>> {
    let first = d.iter().find(|o| **o != Obj::Null).map(obj_str);
    let guess: Option<Fmt> = first.as_deref().and_then(|s| {
        for (sep, parts, _) in formats(dayfirst) {
            for time in [None, Some(2), Some(3)] {
                if parse_with(s, sep, &parts, time).is_some() {
                    return Some((sep, parts, time));
                }
            }
        }
        None
    });
    d.per_row(|o| match (&guess, o) {
        (Some((sep, parts, time)), o) if *o != Obj::Null => parse_with(&obj_str(o), *sep, parts, *time),
        _ => None,
    })
}

static RE_YMD: OnceLock<Regex> = OnceLock::new();
static RE_DMY_FULL: OnceLock<Regex> = OnceLock::new();
static RE_TIME: OnceLock<Regex> = OnceLock::new();

static RE_NAMED: OnceLock<Regex> = OnceLock::new();
static RE_MONTH_YEAR: OnceLock<Regex> = OnceLock::new();

/// "15-ene-2024", "15 de enero de 2024", "15 Jan 2024", "ene-24", "enero 2024".
fn named_regex() -> &'static Regex {
    re(&RE_NAMED, r"(?i)^(\d{1,2})[\s\-/.]+(?:de\s+)?([a-záéíóú]{3,10})\.?[\s\-/.]+(?:de\s+|del\s+)?(\d{2,4})(?:[ T,]+(.+))?$")
}
fn month_year_regex() -> &'static Regex {
    re(&RE_MONTH_YEAR, r"(?i)^([a-záéíóú]{3,10})\.?[\s\-/.]+(?:de\s+|del\s+)?(\d{2,4})$")
}

/// El número de un mes escrito con letras, en castellano o en inglés, entero o abreviado.
fn month_from_name(name: &str) -> Option<i64> {
    let n: String = name.to_lowercase().nfd().filter(|c| !is_combining_mark(*c)).collect();
    const NAMES: [(&str, &str); 12] = [("ene", "jan"), ("feb", "feb"), ("mar", "mar"), ("abr", "apr"), ("may", "may"), ("jun", "jun"), ("jul", "jul"), ("ago", "aug"), ("sep", "sep"), ("oct", "oct"), ("nov", "nov"), ("dic", "dec")];
    let key = n.get(..3)?;
    let found = NAMES.iter().position(|(es, en)| key == *es || key == *en).or_else(|| (key == "set").then_some(8))?;
    Some(found as i64 + 1)
}

fn year_of(text: &str) -> Option<i64> {
    let y: i64 = text.parse().ok()?;
    match text.len() {
        2 => Some(if y < 69 { 2000 + y } else { 1900 + y }),
        4 => Some(y),
        _ => None,
    }
}

fn ymd_regex() -> &'static Regex {
    re(&RE_YMD, r"^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](.+))?$")
}
fn dmy_regex() -> &'static Regex {
    re(&RE_DMY_FULL, r"^(\d{1,2})([-/.])(\d{1,2})[-/.](\d{2,4})(?:[ T](.+))?$")
}

/// Hora: "18:10", "18:10:02.5", "03:37 PM", con zona ("-03:00", "Z", que no cambia la hora escrita: es
/// la del lugar donde pasó). Devuelve los segundos desde la medianoche.
fn time_of_day(s: &str) -> Option<i64> {
    let m = re(&RE_TIME, r"(?i)^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(am|pm)?\s*(?:z|utc|[+-]\d{2}(?::?\d{2})?)?$").captures(s.trim())?;
    let (mut h, mi): (i64, i64) = (m[1].parse().ok()?, m[2].parse().ok()?);
    let se: i64 = m.get(3).map_or(Some(0), |x| x.as_str().parse().ok())?;
    if let Some(p) = m.get(4) {
        if !(1..=12).contains(&h) {
            return None;
        }
        h = h % 12 + if p.as_str().eq_ignore_ascii_case("pm") { 12 } else { 0 };
    }
    (h <= 23 && mi <= 59 && se <= 59).then_some(h * 3600 + mi * 60 + se)
}

/// Qué va primero, el día o el mes, en cada forma de escribir la fecha: dentro de una columna, `23/11/2025`
/// y `04/28/2024 03:37 PM` son formas distintas, cada una con su orden.
struct DateOrders {
    default_dayfirst: bool,
    /// Por (separador, con AM/PM): cuántas prueban día primero y cuántas mes primero.
    seen: HashMap<(char, bool), (usize, usize)>,
}

impl DateOrders {
    fn new<'a>(values: impl Iterator<Item = &'a Obj>, default_dayfirst: bool) -> Self {
        let mut seen: HashMap<(char, bool), (usize, usize)> = HashMap::new();
        for o in values {
            if *o == Obj::Null {
                continue;
            }
            let s = obj_str(o);
            let t = s.trim();
            let Some(m) = dmy_regex().captures(t) else { continue };
            let (a, b): (i64, i64) = (m[1].parse().unwrap_or(0), m[3].parse().unwrap_or(0));
            let e = seen.entry((m[2].chars().next().unwrap_or('/'), has_meridiem(t))).or_default();
            if a > 12 && b <= 12 {
                e.0 += 1;
            } else if b > 12 && a <= 12 {
                e.1 += 1;
            }
        }
        DateOrders { default_dayfirst, seen }
    }

    fn dayfirst(&self, sep: char, meridiem: bool) -> bool {
        match self.seen.get(&(sep, meridiem)) {
            Some((d, m)) if d != m => d > m,
            // Sin pruebas: con AM/PM es costumbre de Estados Unidos, mes primero.
            _ => !meridiem && self.default_dayfirst,
        }
    }
}

fn has_meridiem(s: &str) -> bool {
    let t = s.to_ascii_lowercase();
    t.ends_with(" am") || t.ends_with(" pm") || t.ends_with("am") && t.contains(':') || t.ends_with("pm") && t.contains(':')
}

/// Los años que entran en una fecha guardada en nanosegundos (como pandas): un "9999" queda vacío, no da la vuelta.
const DATE_YEARS: std::ops::RangeInclusive<i64> = 1678..=2261;

/// Una fecha escrita de cualquiera de las formas comunes, también mezcladas en la misma columna: ISO con
/// zona, día/mes/año, mes/día/año, con AM/PM o epoch (segundos o milisegundos desde 1970). Una fecha que
/// no existe (29 de febrero de 2027) queda vacía.
fn any_date(s: &str, orders: &DateOrders) -> Option<i64> {
    let t = s.trim();
    if t.bytes().all(|b| b.is_ascii_digit()) && matches!(t.len(), 9 | 10 | 12 | 13) {
        let n: i64 = t.parse().ok()?;
        let secs = if t.len() >= 12 { n / 1000 } else { n };
        let year = civil_from_days(secs.div_euclid(86_400)).0;
        return (1990..=2100).contains(&year).then_some(secs * 1_000_000_000);
    }
    let (y, mo, d, rest) = if let Some(m) = ymd_regex().captures(t) {
        (m[1].parse::<i64>().ok()?, m[2].parse::<i64>().ok()?, m[3].parse::<i64>().ok()?, m.get(4))
    } else if let Some(m) = named_regex().captures(t) {
        (year_of(&m[3])?, month_from_name(&m[2])?, m[1].parse::<i64>().ok()?, m.get(4))
    } else if let Some(m) = month_year_regex().captures(t) {
        // "enero 2024": el mes entero, como el primer día.
        (year_of(&m[2])?, month_from_name(&m[1])?, 1, None)
    } else {
        let m = dmy_regex().captures(t)?;
        let (a, b): (i64, i64) = (m[1].parse().ok()?, m[3].parse().ok()?);
        let sep = m[2].chars().next()?;
        let (d, mo) = if orders.dayfirst(sep, has_meridiem(t)) { (a, b) } else { (b, a) };
        let year: i64 = m[4].parse().ok()?;
        let year = match m[4].len() {
            2 => if year < 69 { 2000 + year } else { 1900 + year },
            4 => year,
            _ => return None,
        };
        (year, mo, d, m.get(5))
    };
    if !(1..=12).contains(&mo) || d < 1 || d > days_in_month(y, mo) || !DATE_YEARS.contains(&y) {
        return None;
    }
    let secs = rest.map_or(Some(0), |r| time_of_day(r.as_str()))?;
    Some((days_from_civil(y, mo, d) * 86_400 + secs) * 1_000_000_000)
}

/// Una fecha lejos de todo lo demás casi siempre es un error de carga (una venta en 2027, un nacimiento en
/// 1754), y arruina las series: si menos de esta parte de las fechas queda separada del resto…
const FAR_SHARE: f64 = 0.01;
/// …por al menos estos meses sin nada en el medio, deja de usarse. La fila sigue, con la fecha vacía.
const FAR_GAP_MONTHS: i64 = 6;
/// Con pocas fechas, un hueco no prueba nada.
const FAR_MIN_DATES: usize = 200;

pub(crate) fn month_number(ns: i64) -> i64 {
    let (y, m, _) = civil_from_days(ns.div_euclid(86_400_000_000_000));
    y * 12 + m
}

/// Los meses que quedan fuera del tramo principal de una columna de fechas (el que más fechas tiene).
fn far_months(values: &[Option<i64>]) -> BTreeSet<i64> {
    let present = values.iter().flatten().count();
    if present < FAR_MIN_DATES {
        return BTreeSet::new();
    }
    let mut per_month: BTreeMap<i64, usize> = BTreeMap::new();
    for ns in values.iter().flatten() {
        *per_month.entry(month_number(*ns)).or_default() += 1;
    }
    let mut stretches: Vec<(usize, Vec<i64>)> = Vec::new();
    let mut last = None;
    for (&month, &k) in &per_month {
        match stretches.last_mut() {
            Some(s) if last.is_some_and(|l: i64| month - l <= FAR_GAP_MONTHS) => {
                s.0 += k;
                s.1.push(month);
            }
            _ => stretches.push((k, vec![month])),
        }
        last = Some(month);
    }
    let main = stretches.iter().map(|s| s.0).max().unwrap_or(0);
    let others: usize = present - main;
    if stretches.len() < 2 || others as f64 >= FAR_SHARE * present as f64 {
        return BTreeSet::new();
    }
    let top = stretches.iter().position(|s| s.0 == main).unwrap_or(0);
    stretches.into_iter().enumerate().filter(|(i, _)| *i != top).flat_map(|(_, s)| s.1).collect()
}

fn step08_far_dates(f: &mut Frame, r: &mut Report) {
    for c in &mut f.cols {
        let Data::Time(v) = &mut c.data else { continue };
        let far = far_months(v);
        if far.is_empty() {
            continue;
        }
        let mut years = BTreeSet::new();
        let mut gone = 0;
        let mut without = v.clone();
        for x in &mut without {
            if let Some(ns) = *x {
                if far.contains(&month_number(ns)) {
                    years.insert(civil_from_days(ns.div_euclid(86_400_000_000_000)).0);
                    gone += 1;
                    *x = None;
                }
            }
        }
        let list: Vec<String> = years.iter().map(i64::to_string).collect();
        let shown = if list.len() > 4 { format!("{} a {}", list[0], list[list.len() - 1]) } else { list.join(", ") };
        let text = format!("Columna '{}': {gone} fechas muy lejos del resto ({shown}) quedaron vacías.", c.name);
        if r.fix(format!("lejos:{}", c.name), gone, true, text, Vec::new()) {
            *v = without;
            r.far_dates.insert(c.name.clone(), (gone, shown));
        }
    }
}

/// "inf" o un número que no entra en la compu no es un dato: queda vacío (si no, cualquier suma da infinito).
fn step08_infinite(f: &mut Frame, r: &mut Report) {
    for c in &mut f.cols {
        let Data::Float(v) = &mut c.data else { continue };
        let n = v.iter().filter(|x| x.is_infinite()).count();
        if n > 0 {
            v.iter_mut().filter(|x| x.is_infinite()).for_each(|x| *x = f64::NAN);
            r.actions.push(format!("Columna '{}': {n} valores infinitos o demasiado grandes quedaron vacíos.", c.name));
        }
    }
}

/// Un valor para comparar: sin acentos, en minúscula y solo letras y números.
fn variant_key(s: &str) -> String {
    s.nfd().filter(|c| !is_combining_mark(*c)).flat_map(char::to_lowercase).filter(|c| c.is_alphanumeric()).collect()
}

const YES: [&str; 7] = ["si", "s", "1", "true", "yes", "y", "verdadero"];
const NO: [&str; 6] = ["no", "n", "0", "false", "f", "falso"];

const MARKS: [&str; 7] = ["x", "si", "1", "true", "*", "✓", "✔"];

/// La marca de una columna para tildar (una "X" o nada): el vacío no falta, quiere decir que no.
fn marks(c: &Col) -> Option<String> {
    let Data::Obj(d) = &c.data else { return None };
    let present: Vec<&Obj> = d.values().iter().filter(|o| **o != Obj::Null).collect();
    let [Obj::Str(mark)] = present[..] else { return None };
    let has_empty = d.values().contains(&Obj::Null);
    if !has_empty || !(MARKS.contains(&variant_key(mark).as_str()) || MARKS.contains(&mark.trim())) {
        return None;
    }
    Some(mark.clone())
}

/// La misma cosa escrita distinto (`Débito`, `debito`, `DÉBITO`; `SKU-001`, `sku001`; `Si`, `1`, `true`)
/// cuenta como una sola, con la forma más común. Los números escritos como texto no se tocan.
fn step08_variants(f: &mut Frame, r: &mut Report) {
    for c in &mut f.cols {
        let (marked, rows) = (marks(c), c.len());
        let Data::Obj(d) = &mut c.data else { continue };
        if let Some(marked) = marked {
            let text = format!("Columna '{}': las celdas con «{marked}» quedaron como Sí y las vacías como No.", c.name);
            if r.fix(format!("marcas:{}", c.name), rows, true, text, Vec::new()) {
                d.update(|o| Some(Obj::Str(if *o == Obj::Null { "No" } else { "Sí" }.into())), ident);
            }
            continue;
        }
        let spelled: Vec<(String, String, usize)> = d.values().iter().zip(d.counts()).filter_map(|(o, k)| match o {
            Obj::Str(s) if !s.is_empty() => Some((s.clone(), variant_key(s), k)),
            _ => None,
        }).collect();
        let keys: HashSet<&str> = spelled.iter().map(|(_, k, _)| k.as_str()).collect();
        let yes_no = !keys.is_empty() && keys.iter().all(|k| YES.contains(k) || NO.contains(k)) && keys.iter().any(|k| YES.contains(k)) && keys.iter().any(|k| NO.contains(k));
        let group = |key: &str| -> String {
            if yes_no {
                return if YES.contains(&key) { "si".into() } else { "no".into() };
            }
            key.to_string()
        };
        let mut best: HashMap<String, (&str, usize, usize)> = HashMap::new();
        for (s, k, n) in &spelled {
            if !yes_no && (k.is_empty() || !k.chars().any(char::is_alphabetic)) {
                continue;
            }
            let e = best.entry(group(k)).or_insert((s.as_str(), *n, 0));
            e.2 += 1;
            if *n > e.1 || (*n == e.1 && s.as_str() < e.0) {
                (e.0, e.1) = (s.as_str(), *n);
            }
        }
        let many: usize = best.values().filter(|e| e.2 > 1).map(|e| e.2).sum();
        if many == 0 {
            continue;
        }
        let groups = best.values().filter(|e| e.2 > 1).count();
        let target: HashMap<String, String> = best.iter().filter(|(_, e)| e.2 > 1).map(|(g, e)| (g.clone(), e.0.to_string())).collect();
        // Qué se cambia por qué, para mostrarlo: «debito, DÉBITO → Débito».
        let mut renamed: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
        let mut cells = 0;
        for (s, k, n) in &spelled {
            if let Some(to) = target.get(&group(k)).filter(|to| to.as_str() != s) {
                renamed.entry(to.as_str()).or_default().push(s);
                cells += n;
            }
        }
        let examples = renamed.iter().take(3).map(|(to, from)| format!("{} → {to}", from.iter().take(3).copied().collect::<Vec<_>>().join(", "))).collect();
        let text = format!("Columna '{}': {many} formas de escribir {groups} {} se unificaron.", c.name, if groups == 1 { "valor" } else { "valores" });
        if r.fix(format!("variantes:{}", c.name), cells, true, text, examples) {
            d.update(|o| {
                let Obj::Str(s) = o else { return None };
                let to = target.get(&group(&variant_key(s)))?;
                (to != s).then(|| Obj::Str(to.clone()))
            }, ident);
        }
    }
}

/// El día 0 de Excel (30/12/1899) contado desde 1970.
const EXCEL_EPOCH_DAYS: i64 = -25_569;
/// Números de Excel que son fechas entre 1955 y 2099.
const EXCEL_DAYS: std::ops::RangeInclusive<f64> = 20_000.0..=73_050.0;

/// Una columna de números que se llama como una fecha y tiene números de fecha de Excel: sus fechas.
fn excel_serials(c: &Col) -> Option<Vec<Option<i64>>> {
    let name: String = c.name.to_lowercase().nfd().filter(|ch| !is_combining_mark(*ch)).collect();
    let dated = ["fecha", "date", "dia", "vto", "vencimiento", "emision", "alta", "entrega", "periodo"].iter().any(|k| name.contains(k));
    let values = c.numbers()?;
    let present: Vec<f64> = values.iter().copied().filter(|x| !x.is_nan()).collect();
    if !dated || present.is_empty() || !present.iter().all(|x| EXCEL_DAYS.contains(x)) {
        return None;
    }
    Some(values.iter().map(|x| (!x.is_nan()).then(|| ((EXCEL_EPOCH_DAYS + x.trunc() as i64) * 86_400 + (x.fract() * 86_400.0).round() as i64) * 1_000_000_000)).collect())
}

fn step08_dates(f: &mut Frame, r: &mut Report) {
    let any = re(&RE_DATE_ANY, r"^\d{4}[-/]\d{1,2}[-/]\d{1,2}|^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}");
    let amb = re(&RE_AMBIG, r"^(0?[1-9]|1[0-2])[/-](0?[1-9]|1[0-2])[/-]\d{2,4}");
    for c in &mut f.cols {
        if matches!(c.data, Data::Time(_)) {
            r.dates_parsed.push(c.name.clone());
            continue;
        }
        if let Some(days) = excel_serials(c) {
            let n = days.iter().flatten().count();
            c.data = Data::Time(days);
            c.dtype = "datetime64[ns]".into();
            r.dates_parsed.push(c.name.clone());
            r.actions.push(format!("Columna '{}': {n} fechas venían como número de Excel (días desde 1900) y se leyeron como fechas.", c.name));
            continue;
        }
        let non_null = c.len() - c.null_count();
        let Data::Obj(d) = &c.data else { continue };
        if non_null == 0 {
            continue;
        }
        let sample: Vec<String> = d.iter().filter(|o| **o != Obj::Null).take(30).map(|o| obj_str(o).trim().to_string()).collect();
        let guess = DateOrders { default_dayfirst: r.dayfirst, seen: HashMap::new() };
        let hits = sample.iter().filter(|s| any.is_match(s) || date_like(s, &guess)).count();
        if (hits as f64) / (sample.len() as f64) < 0.6 {
            continue;
        }
        let n_amb = sample.iter().filter(|s| amb.is_match(s)).count();
        if n_amb > 0 {
            r.ambiguous_dates.insert(c.name.clone(), n_amb);
        }
        let orders = DateOrders::new(d.values().iter(), r.dayfirst);
        let parsed = d.per_row(|o| if *o == Obj::Null { None } else { any_date(&obj_str(o), &orders) });
        let valid = parsed.iter().filter(|x| x.is_some()).count();
        if (valid as f64) / (non_null as f64) >= 0.7 {
            c.data = Data::Time(parsed);
            c.dtype = "datetime64[ns]".into();
            r.dates_parsed.push(c.name.clone());
            let df = py_bool(r.dayfirst);
            let amb = if n_amb > 0 { format!(" ({n_amb} fechas potencialmente ambiguas tratadas con dayfirst={df})") } else { String::new() };
            r.actions.push(format!("Columna '{}': parseada como fecha con dayfirst={df}{amb}.", c.name));
        }
    }
}

// 9. Tipo de cada columna ------------------------------------------------------------------------

/// Números que no son cantidades: coordenadas y códigos de barras. Sumarlos o correlacionarlos no dice nada.
pub(crate) const NOT_AMOUNTS: [&str; 10] = ["lat", "lon", "lng", "latitud", "longitud", "latitude", "longitude", "ean", "ean13", "gtin"];

/// Si el nombre dice que la columna es plata (un total, un monto, un precio): queda como número aunque tenga
/// pocos valores distintos (en un café, el total solo vale 900 o 1.500). Se miran palabras enteras. Un código
/// (`tipo_venta`, `venta_id`) nunca es plata; "de qué" (`punto_de_venta`, `mes_venta`) solo si va antes:
/// `total_mes`, `ventas_por_dia` y `venta_local` son plata.
pub(crate) fn is_amount(name: &str) -> bool {
    const STARTS: [&str; 9] = ["total", "subtotal", "monto", "importe", "precio", "facturad", "facturac", "ingreso", "venta"];
    const WORDS: [&str; 5] = ["amount", "price", "prices", "sales", "revenue"];
    const CODE: [&str; 23] = ["tipo", "canal", "forma", "medio", "modo", "estado", "clase", "categoria", "categoría", "condicion", "condición",
        "vendedor", "id", "cod", "codigo", "código", "nro", "numero", "número", "fecha", "type", "channel", "status"];
    const OF: [&str; 13] = ["punto", "pto", "zona", "sucursal", "local", "cantidad", "cant", "mes", "dia", "día", "anio", "año", "hora"];
    let words = name_words(name);
    let Some(plata) = words.iter().position(|w| WORDS.contains(&w.as_str()) || STARTS.iter().any(|k| w.starts_with(k))) else { return false };
    // "lista_precio" es cuál lista (1, 2 o 3); "precio_lista", un precio.
    !words.iter().any(|w| CODE.contains(&w.as_str())) && !words[..plata].iter().any(|w| OF.contains(&w.as_str()) || w == "lista")
}

/// Las palabras del nombre de una columna, en minúscula: `punto_de_venta`, `Punto de venta` y `PuntoDeVenta` dan lo mismo.
pub(crate) fn name_words(name: &str) -> Vec<String> {
    let mut out = vec![String::new()];
    let mut before_lower = false;
    for ch in name.chars() {
        if !ch.is_alphanumeric() || (ch.is_uppercase() && before_lower) {
            out.push(String::new());
        }
        if ch.is_alphanumeric() {
            out.last_mut().expect("siempre hay una").extend(ch.to_lowercase());
        }
        before_lower = ch.is_lowercase();
    }
    out.retain(|w| !w.is_empty());
    out
}

fn semantic_type(c: &Col, n_rows: usize, monetary: bool) -> &'static str {
    if monetary {
        return NUMERIC;
    }
    let name = c.name.to_lowercase();
    let tokens: HashSet<&str> = re(&RE_SPLIT, r"[\s_]+").split(&name).collect();
    const POSTAL: [&str; 16] = ["postal", "zip", "zipcode", "postcode", "cp", "cod_postal", "codigo_postal", "phone", "telefono",
        "teléfono", "celular", "fax", "dni", "ssn", "cuit", "cuil"];
    if POSTAL.iter().any(|k| name.contains(k)) || POSTAL.iter().any(|k| tokens.contains(k)) {
        return CATEGORICAL;
    }
    if NOT_AMOUNTS.iter().any(|k| tokens.contains(k)) {
        return CATEGORICAL;
    }
    const IDS: [&str; 8] = ["id", "cod", "codigo", "código", "code", "key", "uuid", "hash"];
    let n_unique = c.nunique();
    if IDS.iter().any(|k| tokens.contains(k)) && (n_unique as f64 / n_rows.max(1) as f64) > 0.90 {
        return ID;
    }
    if matches!(c.data, Data::Time(_)) {
        return DATE;
    }
    if matches!(c.data, Data::Bool(_)) {
        return CATEGORICAL; // sí/no es una categoría (arreglo también hecho en Python)
    }
    if c.is_numeric() {
        return if n_unique <= 5 && n_rows > 30 && !is_amount(&c.name) { CATEGORICAL } else { NUMERIC };
    }
    let present = c.len() - c.null_count();
    if present == 0 {
        return TEXT;
    }
    if (n_unique as f64 / present.max(1) as f64) < 0.40 || n_unique <= 40 { CATEGORICAL } else { TEXT }
}

fn step09_types(f: &Frame, r: &mut Report) {
    let n = f.rows();
    r.types = f.cols.iter().map(|c| (c.name.clone(), semantic_type(c, n, r.monetary.contains(&c.name)).to_string())).collect();
}

// 10. Valores atípicos (Tukey: se marcan, no se tocan) -------------------------------------------

/// El valor que quedaría en la posición `k` si `v` estuviera ordenado, sin ordenarlo todo.
fn nth(v: &mut [f64], k: usize) -> f64 {
    *v.select_nth_unstable_by(k, f64::total_cmp).1
}

/// Cuantil con interpolación lineal (como `Series.quantile`), de valores sin vacíos.
pub(crate) fn quantile(v: &mut [f64], q: f64) -> f64 {
    let pos = q * (v.len() - 1) as f64;
    let (lo, hi) = (pos.floor() as usize, pos.ceil() as usize);
    let a = nth(v, lo);
    let b = if hi == lo { a } else { nth(v, hi) };
    a + (b - a) * (pos - lo as f64)
}

fn floats_of(c: &Col) -> Vec<f64> {
    match &c.data {
        Data::Int(v) => v.iter().map(|x| *x as f64).collect(),
        Data::Float(v) => v.clone(),
        Data::Bool(v) => v.iter().map(|b| if *b { 1.0 } else { 0.0 }).collect(),
        Data::Obj(d) => d.per_row(|o| match o { Obj::Num(x) => *x, _ => f64::NAN }),
        Data::Time(v) => v.iter().map(|t| t.map_or(f64::NAN, |x| x as f64)).collect(),
    }
}

fn step10_outliers(f: &mut Frame, r: &mut Report) {
    let mut any = vec![false; f.rows()];
    for c in &f.cols {
        if r.type_of(&c.name) != Some(NUMERIC) {
            continue;
        }
        let vals = floats_of(c);
        let mut clean: Vec<f64> = vals.iter().copied().filter(|x| !x.is_nan()).collect();
        if clean.len() < 4 {
            continue;
        }
        let (q1, q3) = (quantile(&mut clean, 0.25), quantile(&mut clean, 0.75));
        let iqr = q3 - q1;
        if iqr == 0.0 {
            continue;
        }
        let (lo, hi) = (q1 - 1.5 * iqr, q3 + 1.5 * iqr);
        let mut n = 0;
        for (i, x) in vals.iter().enumerate() {
            if *x < lo || *x > hi {
                any[i] = true;
                n += 1;
            }
        }
        if n > 0 {
            r.outliers.insert(c.name.clone(), n);
        }
    }
    f.cols.push(Col { name: "_is_outlier".into(), dtype: "bool".into(), data: Data::Bool(any) });
}

/// Deduce lo vacío (`fill.rs`). Si la persona deshizo lo de una columna, sus celdas vuelven a quedar vacías.
fn infer(f: &mut Frame, r: &mut Report) {
    let undo = |c: &Col| r.changed.iter().any(|id| id == UNTOUCHED || id.strip_prefix("deducir:") == Some(&c.name)) && c.null_count() > 0;
    let before: Vec<(usize, Data)> = f.cols.iter().enumerate().filter(|(_, c)| undo(c)).map(|(j, c)| (j, c.data.clone())).collect();
    let said = r.actions.len();
    crate::fill::infer(f, r);
    // Sus frases (una columna puede tener más de una) pasan por `fix`: las de lo deshecho se van.
    let names: Vec<String> = r.inferred.keys().cloned().collect();
    for text in r.actions.split_off(said) {
        let Some(name) = names.iter().find(|name| text.starts_with(&format!("Columna '{name}': "))) else {
            r.actions.push(text);
            continue;
        };
        let id = format!("deducir:{name}");
        if let Some(done) = r.fixes.iter().find(|x| x.id == id).map(|x| x.done) {
            r.actions.extend(done.then_some(text));
            continue;
        }
        let count = r.filled_rows.get(name).map_or(0, |bits| bits.iter().map(|b| b.count_ones() as usize).sum());
        if !r.fix(id, count, true, text, Vec::new()) {
            r.inferred.remove(name);
            r.imputed.remove(name);
            r.filled_rows.remove(name);
        }
    }
    for (j, data) in before {
        f.cols[j].data = data;
    }
}

// 11. Imputación ---------------------------------------------------------------------------------

pub(crate) fn median(mut v: Vec<f64>) -> f64 {
    v.retain(|x| !x.is_nan());
    if v.is_empty() {
        return f64::NAN;
    }
    let n = v.len();
    if n % 2 == 1 { nth(&mut v, n / 2) } else { (nth(&mut v, n / 2 - 1) + nth(&mut v, n / 2)) / 2.0 }
}

/// Los valores de una columna numérica en las filas `rows`, con los vacíos completados con la mediana
/// (como `fillna(median())` antes de los modelos); `None` si la columna no es numérica.
pub(crate) fn filled_numbers(f: &Frame, name: &str, rows: &[usize]) -> Option<Vec<f64>> {
    let all = f.col(name)?.numbers()?;
    let v: Vec<f64> = rows.iter().map(|&i| all[i]).collect();
    let med = median(v.clone());
    Some(v.into_iter().map(|x| if x.is_nan() { med } else { x }).collect())
}

/// Cómo queda una categoría vacía: un grupo más, a la vista, así las sumas por grupo dan el total. Es uno de los
/// vacíos disfrazados (`NULL_TOKENS`): si la planilla exportada se vuelve a abrir, vuelve a ser un vacío.
pub const NO_DATA: &str = "Sin dato";

/// Qué hacer con lo que sigue vacío después de deducir lo que se podía (`fill.rs`). Solo se completa lo que no
/// es un invento: un descuento vacío en una columna sin ningún 0 escrito es "sin descuento", una categoría vacía
/// pasa a "Sin dato" y una fecha vacía entre dos filas del mismo día es ese día. Un número vacío queda vacío: la
/// mediana inflaba el total (1 de cada 5 montos vacíos: +14,6 %). La política, con sus fuentes, en `VACIOS.md`.
fn step11_impute(f: &mut Frame, r: &mut Report) {
    let primary_date = f.cols.iter().find(|c| r.type_of(&c.name) == Some(DATE)).map(|c| c.name.clone());
    let types = r.types.clone();
    for c in &mut f.cols {
        if c.name.starts_with('_') {
            continue;
        }
        let nulls = c.null_count();
        if nulls == 0 {
            continue;
        }
        let kind = types.iter().find(|(n, _)| *n == c.name).map_or(TEXT, |(_, t)| t.as_str());
        let empty: Vec<usize> = (0..c.len()).filter(|&i| c.is_null(i)).collect();
        let name = c.name.clone();
        match (kind, &mut c.data) {
            (NUMERIC | CATEGORICAL, Data::Float(v)) if crate::fill::is_discount(&name) && !v.contains(&0.0) => {
                let text = format!("Columna '{name}': {nulls} celdas vacías pasaron a 0: la columna no tiene ningún 0 escrito, así que vacío quiere decir sin descuento.");
                if r.fix(format!("descuento:{name}"), nulls, true, text, Vec::new()) {
                    empty.iter().for_each(|&i| v[i] = 0.0);
                    filled(r, &name, &empty, v.len());
                }
            }
            (CATEGORICAL, Data::Obj(d)) => {
                d.update(|o| (*o == Obj::Null).then(|| Obj::Str(NO_DATA.into())), ident);
                filled(r, &name, &empty, d.len());
                r.actions.push(format!("Columna '{name}': {nulls} celdas vacías quedaron como «{NO_DATA}»."));
            }
            (NUMERIC | CATEGORICAL, _) => r.actions.push(format!("Columna '{name}': {nulls} celdas vacías quedaron vacías.")),
            (DATE, Data::Time(v)) => {
                // Con las filas en orden de fecha, un vacío entre dos filas del mismo día es de ese día; entre dos días
                // distintos podría ser cualquiera de los del medio, y queda vacío.
                let sorted = primary_date.as_deref() == Some(name.as_str()) && {
                    let s: Vec<i64> = v.iter().flatten().copied().collect();
                    s.len() >= 5 && s.windows(2).all(|w| w[0] <= w[1])
                };
                let mut same_day = Vec::new();
                for run in empty.chunk_by(|a, b| b - a == 1) {
                    let (first, last) = (run[0], run[run.len() - 1]);
                    if sorted && first > 0 && last + 1 < v.len() && v[first - 1] == v[last + 1] {
                        same_day.extend_from_slice(run);
                    }
                }
                let text = format!("Columna '{name}': {} fechas vacías tomaron el día de las filas de al lado, que es el mismo.", same_day.len());
                if !same_day.is_empty() && r.fix(format!("dia:{name}"), same_day.len(), true, text, Vec::new()) {
                    // En orden: cada una toma la de arriba, que ya tiene la suya.
                    same_day.iter().for_each(|&i| v[i] = v[i - 1]);
                    filled(r, &name, &same_day, v.len());
                } else {
                    same_day.clear();
                }
                if nulls > same_day.len() {
                    r.actions.push(format!("Columna '{name}': {} fechas vacías quedaron vacías.", nulls - same_day.len()));
                }
            }
            (DATE, _) => {}
            _ => {
                // texto o identificador: el vacío pasa a "" (si era numérica, la columna queda mezclada)
                match &mut c.data {
                    Data::Obj(d) => d.update(|o| (*o == Obj::Null).then(|| Obj::Str(String::new())), ident),
                    Data::Float(v) => c.data = Data::Obj(obj_dict(v.iter().map(|x| if x.is_nan() { Obj::Str(String::new()) } else { Obj::Num(*x) }))),
                    _ => continue,
                }
                c.dtype = "object".into();
                r.imputed.insert(c.name.clone(), nulls);
            }
        }
    }
}

/// Anota qué celdas se completaron, para contarlas y para no compararlas como datos.
fn filled(r: &mut Report, name: &str, rows: &[usize], n: usize) {
    let bits = r.filled_rows.entry(name.to_string()).or_insert_with(|| vec![0u64; n / 64 + 1]);
    rows.iter().for_each(|&i| bits[i / 64] |= 1 << (i % 64));
    *r.imputed.entry(name.to_string()).or_default() += rows.len();
}

// 12. Achicar memoria ----------------------------------------------------------------------------

/// Solo los enteros: pasar un decimal a 32 bits le cambia el valor (un precio de 4330,14 se veía 4330.14013671875).
fn step12_downcast(f: &mut Frame, r: &mut Report) {
    let mut shrunk = 0;
    for c in &mut f.cols {
        if r.monetary.contains(&c.name) || r.type_of(&c.name) == Some(ID) {
            continue;
        }
        if let Data::Int(v) = &c.data {
            let (lo, hi) = (v.iter().min().copied().unwrap_or(0), v.iter().max().copied().unwrap_or(0));
            c.dtype = if lo >= i8::MIN as i64 && hi <= i8::MAX as i64 {
                "int8"
            } else if lo >= i16::MIN as i64 && hi <= i16::MAX as i64 {
                "int16"
            } else if lo >= i32::MIN as i64 && hi <= i32::MAX as i64 {
                "int32"
            } else {
                "int64"
            }.into();
            shrunk += 1;
        }
    }
    if shrunk > 0 {
        r.actions.push(format!("Se optimizó memoria mediante downcasting selectivo en {shrunk} columnas continuas no-sensibles (columnas monetarias e IDs blindadas en float64)."));
    }
}

/// `str(bool)` de Python.
fn py_bool(b: bool) -> &'static str {
    if b { "True" } else { "False" }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reader(values: &[&str], default_decimal: char) -> NumberReader {
        let objs: Vec<Obj> = values.iter().map(|s| Obj::Str(s.to_string())).collect();
        NumberReader::new(objs.iter(), default_decimal)
    }

    /// Cada valor con su formato: la coma decimal no multiplica por 100 ni la moneda divide por 1000,
    /// aunque la planilla en general use punto. Lo dudoso se resuelve con el resto de la columna.
    #[test]
    fn lee_cada_numero_con_su_formato() {
        let mixed = reader(&["10876.19", "1685,57", "$ 4.135,45", "$ 1,234.50"], '.');
        for (text, want) in [("1685,57", "1685.57"), ("10876.19", "10876.19"), ("$ 4.135,45", "4135.45"), ("$ 1,234.50", "1234.50"), ("0,5", "0.5")] {
            assert_eq!(mixed.normalize(text), want, "{text}");
        }
        assert_eq!(reader(&["1.234.567", "1.234"], ',').normalize("1.234"), "1234", "miles, en una columna con formato argentino");
        assert_eq!(reader(&["1.461", "2.5"], ',').normalize("1.461"), "1.461", "con 2.5 en la columna, el punto es decimal");
        assert_eq!(reader(&["1,234", "2,5"], '.').normalize("1,234"), "1.234", "con 2,5 en la columna, la coma es decimal");
        assert_eq!(reader(&["1,234"], '.').normalize("1,234"), "1234", "sin pistas, el formato de la planilla");
        assert_eq!(reader(&["21,0", "10,5"], '.').normalize("21,0"), "21.0");
        assert_eq!(reader(&["7,79E+12"], '.').normalize("7,79E+12"), "7.79E+12");
    }

    fn date(text: &str, orders: &DateOrders) -> Option<String> {
        any_date(text, orders).map(crate::dates::timestamp)
    }

    /// Todos los formatos en la misma columna, con el orden de día y mes de cada forma de escribir.
    #[test]
    fn lee_fechas_mezcladas() {
        let values: Vec<Obj> = ["23/11/2025 12:24", "04/28/2024 03:37 PM", "2025-09-24T18:10:02-03:00", "1731505641"].iter().map(|s| Obj::Str(s.to_string())).collect();
        let o = DateOrders::new(values.iter(), true);
        assert_eq!(date("23/11/2025 12:24", &o).unwrap(), "2025-11-23 12:24:00");
        assert_eq!(date("04/28/2024 03:37 PM", &o).unwrap(), "2024-04-28 15:37:00");
        assert_eq!(date("05/06/2024 12:00 AM", &o).unwrap(), "2024-05-06 00:00:00", "con AM/PM, mes primero; medianoche");
        assert_eq!(date("05/06/2024", &o).unwrap(), "2024-06-05 00:00:00", "sin AM/PM, día primero");
        assert_eq!(date("2025-09-24T18:10:02-03:00", &o).unwrap(), "2025-09-24 18:10:02", "la hora del lugar, como está escrita");
        assert_eq!(date("2024-01-05 08:00:00", &o).unwrap(), "2024-01-05 08:00:00");
        assert_eq!(date("1731505641", &o).unwrap(), "2024-11-13 13:47:21");
        assert_eq!(date("1731505641000", &o).unwrap(), "2024-11-13 13:47:21");
        assert_eq!(date("2027-02-29 10:00:00", &o), None, "un día que no existe");
        assert_eq!(date("123456789012345", &o), None);
    }

    /// Unas pocas fechas lejos del resto dejan de usarse; un hueco en una serie normal, no.
    #[test]
    fn separa_las_fechas_lejos_del_resto() {
        let day = |y, m| Some(days_from_civil(y, m, 15) * 86_400_000_000_000);
        let mut v: Vec<Option<i64>> = (0..1000).map(|i| day(2023 + i % 3, 1 + i % 12)).collect();
        v.extend([day(2027, 1), day(2027, 2), day(1754, 8)]);
        let far = far_months(&v);
        assert_eq!(far.len(), 3, "{far:?}");
        // Dos tramos parejos: los dos son la planilla.
        let parts: Vec<Option<i64>> = (0..1000).map(|i| day(if i % 2 == 0 { 2015 } else { 2025 }, 1 + i % 12)).collect();
        assert!(far_months(&parts).is_empty());
        assert!(far_months(&v[..50]).is_empty(), "con pocas fechas no se saca nada");
    }

    #[test]
    fn arregla_los_acentos_rotos() {
        assert_eq!(fix_mojibake("MuÃ±oz").as_deref(), Some("Muñoz"));
        assert_eq!(fix_mojibake("Muñoz"), None);
        assert_eq!(fix_mojibake("Ãlvaro"), None, "no hay manera de deshacerlo: queda como está");
    }

    fn unify(values: &[&str]) -> (Vec<String>, Report) {
        let mut f = Frame::from_table(Table { names: vec!["x".into()], columns: vec![Column::Text(Dict::build(values.iter().map(|s| Some(s.to_string())), |s| s.clone()))], ..Default::default() });
        let mut r = Report::default();
        step08_variants(&mut f, &mut r);
        let Data::Obj(d) = &f.cols[0].data else { panic!() };
        (d.iter().map(obj_str).collect(), r)
    }

    /// Lo escrito distinto queda como la forma más común; lo que solo se parece en números, no.
    #[test]
    fn unifica_lo_escrito_distinto() {
        let (v, r) = unify(&["Débito", "Débito", "debito", "DÉBITO", "Efectivo", "EFECTIVO", "Efectivo"]);
        assert_eq!(v, ["Débito", "Débito", "Débito", "Débito", "Efectivo", "Efectivo", "Efectivo"]);
        assert!(r.actions[0].contains("5 formas de escribir 2 valores"), "{:?}", r.actions);
        assert_eq!(unify(&["SKU-001", "SKU-001", "sku001", "SKU001"]).0, ["SKU-001"; 4]);
        let (yes_no, _) = unify(&["Si", "Si", "1", "true", "sí", "No", "No", "0", "false"]);
        assert_eq!(yes_no, ["Si", "Si", "Si", "Si", "Si", "No", "No", "No", "No"]);
        assert_eq!(unify(&["1.5", "15"]).0, ["1.5", "15"]);
        assert_eq!(unify(&["1", "2", "3"]).0, ["1", "2", "3"], "números sueltos no son sí y no");
    }

    #[test]
    fn los_objetos_se_comparan_como_en_python() {
        let d = obj_dict([Obj::Bool(true), Obj::Num(1.0), Obj::Str("1".into()), Obj::Null, Obj::Num(0.0), Obj::Bool(false)]);
        assert_eq!(equal_to(&d), vec![0, 0, 2, 3, 4, 4]); // True == 1 y False == 0; el texto "1" es otro valor
    }
}
