//! Los gráficos automáticos, como `core/chart_generator.py` (`auto_charts`): la evolución en el
//! tiempo, promedios y cantidades por grupo, la distribución, cuartiles, correlaciones y la relación
//! más fuerte. Cada gráfico sale con el mismo formato que manda el motor de la web, así la pantalla
//! los dibuja con los mismos componentes.
//!
//! Dos diferencias a propósito, porque en Python son al azar: con más de 300 puntos, el gráfico de
//! relación toma 300 parejos en vez de 300 al azar, y con más de 25 valores raros en una caja se
//! muestran 25 parejos.

use crate::clean::{obj_str, quantile, to_datetime, Data, Frame, Obj, CATEGORICAL, DATE, NUMERIC};
use crate::dates::{month_start, timestamp, week_end, ymd, DAY_NS};
use crate::forecaster::{adds_up, aggregate};
use crate::profile::Profile;
use crate::prophet::Freq;
use crate::pynum::{cast, count_label, label, mean, np_round, pearson, py_round, std, Kahan};
use rustc_hash::FxHashMap;
use std::borrow::Cow;
use std::collections::BTreeMap;
use serde_json::{json, Map, Value};



// Columnas -------------------------------------------------------------------------------------

/// Los valores de una columna como números (`Col::numbers`); `None` si no es numérica.
fn numbers<'a>(f: &'a Frame, name: &str) -> Option<Cow<'a, [f64]>> {
    f.col(name)?.numbers()
}

fn is_int(f: &Frame, name: &str) -> bool {
    matches!(f.col(name).map(|c| &c.data), Some(Data::Int(_)))
}

/// Si la columna quedó en `float32`: pandas la promedia y la redondea en precisión simple.
fn is_f32(f: &Frame, name: &str) -> bool {
    f.col(name).is_some_and(|c| c.dtype == "float32")
}

/// Cada fila con el número de su grupo (`None` = vacío), el valor de cada grupo como lo escribe
/// pandas en la tabla del gráfico (texto, número, sí/no o fecha) y como lo escribe Python en un
/// texto (`str(valor)`).
struct Groups {
    /// El grupo de cada fila (`NONE` = vacío), en 4 bytes por fila.
    of_row: Vec<u32>,
    labels: Vec<Value>,
    names: Vec<String>,
}

const NONE: u32 = u32::MAX;

impl Groups {
    /// El grupo de cada fila (`None` = vacío).
    fn rows(&self) -> impl Iterator<Item = Option<usize>> + '_ {
        self.of_row.iter().map(|&k| (k != NONE).then_some(k as usize))
    }
}

/// La clave de un grupo: un número (los números y sí/no, como los compara pandas: True == 1) o un texto.
#[derive(Hash, PartialEq, Eq)]
enum Key {
    Num(u64),
    Str(String),
}

fn groups(f: &Frame, name: &str) -> Groups {
    let c = f.col(name).expect("columna del perfil");
    let mut at: FxHashMap<Key, u32> = FxHashMap::default();
    let (mut labels, mut names) = (Vec::new(), Vec::new());
    // El rótulo y el nombre se arman solo la primera vez que aparece cada grupo.
    let mut id = |key: Key, make: &dyn Fn() -> (Value, String)| -> u32 {
        let n = labels.len() as u32;
        *at.entry(key).or_insert_with(|| {
            let (label, name) = make();
            labels.push(label);
            names.push(name);
            n
        })
    };
    let num = |x: f64| obj_str(&Obj::Num(x));
    let py_bool = |b: bool| if b { "True" } else { "False" }.to_string();
    let bits = |x: f64| Key::Num(x.to_bits());
    let of_row = match &c.data {
        Data::Obj(d) => {
            let ids: Vec<u32> = d.values().iter().map(|o| match o {
                Obj::Null => NONE,
                Obj::Str(s) => id(Key::Str(s.clone()), &|| (json!(s), s.clone())),
                Obj::Bool(b) => id(bits(*b as u8 as f64), &|| (json!(b), py_bool(*b))),
                Obj::Num(x) => id(bits(*x), &|| (json!(x), num(*x))),
            }).collect();
            d.codes().iter().map(|&c| ids[c as usize]).collect()
        }
        Data::Int(v) => v.iter().map(|x| id(Key::Num(*x as u64), &|| (json!(x), x.to_string()))).collect(),
        Data::Float(v) => v.iter().map(|x| if x.is_nan() { NONE } else { id(bits(*x), &|| (json!(x), num(*x))) }).collect(),
        Data::Bool(v) => v.iter().map(|b| id(Key::Num(*b as u64), &|| (json!(b), py_bool(*b)))).collect(),
        Data::Time(v) => v.iter().map(|t| t.map_or(NONE, |ns| id(Key::Num(ns as u64), &|| (json!(ymd(ns.div_euclid(DAY_NS))), timestamp(ns))))).collect(),
    };
    Groups { of_row, labels, names }
}

/// Orden de pandas entre los valores de un grupo (números y sí/no entre sí, textos por código).
fn key_cmp(a: &Value, b: &Value) -> std::cmp::Ordering {
    match (sort_value(a), sort_value(b)) {
        (Some(x), Some(y)) => x.total_cmp(&y),
        _ => a.as_str().unwrap_or("").cmp(b.as_str().unwrap_or("")),
    }
}

/// Un valor de una tabla como número para ordenar (para pandas, sí/no es 1/0).
fn sort_value(v: &Value) -> Option<f64> {
    v.as_f64().or_else(|| v.as_bool().map(|b| b as u8 as f64))
}

/// `df[name].nunique()`.
fn nunique(f: &Frame, name: &str) -> usize {
    let g = groups(f, name);
    let mut seen = vec![false; g.labels.len()];
    g.rows().flatten().for_each(|i| seen[i] = true);
    seen.iter().filter(|s| **s).count()
}

/// Un grupo con su número (cantidad de filas o promedio).
struct Stat {
    label: Value,
    name: String,
    value: f64,
}

impl Stat {
    /// El grupo como lo escribe Python al leerlo de una fila de promedios (`agg.iloc[0][col]`): esa
    /// fila mezcla el grupo con un decimal, así que un grupo entero sale como decimal ("0.0").
    fn row_name(&self) -> String {
        if self.label.is_i64() || self.label.is_u64() { obj_str(&Obj::Num(self.label.as_f64().unwrap())) } else { self.name.clone() }
    }
}

/// `value_counts()`: filas por grupo, de más a menos (empates en orden de aparición).
fn value_counts(f: &Frame, name: &str) -> Vec<Stat> {
    let g = groups(f, name);
    let mut n = vec![0usize; g.labels.len()];
    g.rows().flatten().for_each(|i| n[i] += 1);
    let mut out: Vec<Stat> = g.labels.into_iter().zip(g.names).zip(n)
        .filter(|(_, n)| *n > 0)
        .map(|((label, name), n)| Stat { label, name, value: n as f64 })
        .collect();
    out.sort_by(|a, b| b.value.total_cmp(&a.value));
    out
}

/// `df.groupby(by)[col].mean()` de mayor a menor (los grupos sin datos al final) y después
/// `.round(decimals)`, en la precisión de la columna.
fn mean_by(f: &Frame, by: &str, col: &str, decimals: i32) -> Vec<Stat> {
    let g = groups(f, by);
    let vals = numbers(f, col).unwrap_or_default();
    let vals: &[f64] = &vals;
    let single = is_f32(f, col);
    let mut acc = vec![Kahan::default(); g.labels.len()];
    let mut present = vec![false; g.labels.len()];
    for (row, k) in g.rows().enumerate() {
        if let Some(k) = k {
            present[k] = true;
            if !vals[row].is_nan() {
                acc[k].add(vals[row], single);
            }
        }
    }
    let mut out: Vec<Stat> = g.labels.into_iter().zip(g.names).enumerate()
        .filter(|(k, _)| present[*k])
        .map(|(k, (label, name))| Stat { label, name, value: acc[k].mean(single) })
        .collect();
    out.sort_by(|a, b| key_cmp(&a.label, &b.label)); // groupby ordena por grupo...
    out.sort_by(|a, b| match (a.value.is_nan(), b.value.is_nan()) {
        (false, false) => b.value.total_cmp(&a.value), // ...y después por el promedio, de mayor a menor
        (x, y) => x.cmp(&y),
    });
    out.iter_mut().for_each(|s| s.value = np_round(s.value, decimals, single));
    out
}

/// Asimetría de Fisher-Pearson (`scipy.stats.skew`).
fn skewness(v: &[f64]) -> f64 {
    let m = mean(v);
    let m2 = v.iter().map(|x| (x - m).powi(2)).sum::<f64>() / v.len() as f64;
    let m3 = v.iter().map(|x| (x - m).powi(3)).sum::<f64>() / v.len() as f64;
    m3 / m2.powf(1.5)
}

// El formato de cada gráfico ---------------------------------------------------------------------

/// Cómo se dibuja un gráfico (`layout_directives` del motor de la web); lo que no se dice, en falso.
pub(crate) struct Layout<'a> {
    pub kind: &'a str,
    pub x: &'a str,
    pub y: &'a str,
    pub log: bool,
    pub gaps: bool,
    pub high_cardinality: bool,
    pub bands: bool,
    pub trendline: Option<Value>,
}

impl<'a> Layout<'a> {
    pub(crate) fn new(kind: &'a str, x: &'a str, y: &'a str) -> Self {
        Layout { kind, x, y, log: false, gaps: false, high_cardinality: false, bands: false, trendline: None }
    }
}

/// Un gráfico con el formato del motor de la web (`ChartSchema`): qué es, cómo se dibuja y sus datos.
/// Todos los gráficos del análisis salen de acá.
pub(crate) fn chart(id: &str, title: &str, insight: &str, metric: &str, layout: Layout, dims: &[&str], source: Vec<Value>) -> Value {
    let mut directives = json!({
        "chart_type": layout.kind, "x_axis_type": layout.x, "y_axis_type": layout.y, "is_log_scale": layout.log,
        "has_time_gaps": layout.gaps, "high_cardinality": layout.high_cardinality, "show_confidence_bands": layout.bands,
    });
    if let Some(t) = layout.trendline {
        directives["trendline"] = t;
    }
    json!({
        "chart_id": id,
        "metadata": { "title": title, "insight_subtitle": insight, "source_metric": metric },
        "layout_directives": directives,
        "dataset": { "dimensions": dims, "source": source },
    })
}

/// Una tabla de un gráfico: columnas y filas, con los valores ya como los manda la web.
struct Source {
    dims: Vec<String>,
    rows: Vec<Vec<Value>>,
}

impl Source {
    fn records(&self) -> Vec<Value> {
        self.rows.iter().map(|r| Value::Object(self.dims.iter().cloned().zip(r.iter().cloned()).collect::<Map<_, _>>())).collect()
    }
}

/// Lo que dibuja el gráfico y lo que lo decide (`build_autoviz_payload`).
struct Spec<'a> {
    id: String,
    title: String,
    insight: String,
    kind: &'a str,
    /// Las columnas numéricas de la tabla de origen (si alguna es muy asimétrica y positiva, escala
    /// logarítmica) y las fechas (para los huecos).
    log_from: Vec<Cow<'a, [f64]>>,
    gaps_from: Option<Vec<i64>>,
    is_time: bool,
    trendline: Option<Value>,
}

/// `_detect_time_gaps`: algún salto entre fechas más de 1,5 veces el salto más común.
fn time_gaps(mut t: Vec<i64>) -> bool {
    t.sort_unstable();
    let deltas: Vec<i64> = t.windows(2).map(|w| w[1] - w[0]).collect();
    let mut counts: FxHashMap<i64, usize> = FxHashMap::default();
    deltas.iter().for_each(|d| *counts.entry(*d).or_default() += 1);
    let top = counts.values().copied().max().unwrap_or(0);
    let Some(mode) = counts.iter().filter(|(_, n)| **n == top).map(|(d, _)| *d).min() else { return false };
    deltas.iter().any(|d| (*d as f64) > mode as f64 * 1.5)
}

fn payload(spec: Spec, mut src: Source) -> Value {
    let mut kind = spec.kind;
    let high_cardinality = matches!(kind, "Donut" | "HorizontalBar") && src.rows.len() >= 5;
    if high_cardinality && kind == "Donut" {
        kind = "HorizontalBar";
    }
    let log = kind != "Scatter" && spec.log_from.iter().any(|v| {
        let v: Vec<f64> = v.iter().copied().filter(|x| !x.is_nan()).collect();
        !v.is_empty() && skewness(&v).abs() > 1.5 && v.iter().copied().fold(f64::INFINITY, f64::min) > 0.0
    });
    let gaps = spec.is_time && spec.gaps_from.is_some_and(time_gaps);
    let (x, y) = match kind {
        "HorizontalBar" => ("value", "category"),
        "Scatter" => ("value", "value"),
        _ if spec.is_time => ("time", "value"),
        _ => ("category", "value"),
    };
    if kind == "HorizontalBar" {
        // Por la primera columna numérica de la tabla (para pandas, sí/no también lo es).
        if let Some(j) = (0..src.dims.len()).find(|&j| !src.rows.is_empty() && src.rows.iter().all(|r| sort_value(&r[j]).is_some() || r[j].is_null())) {
            let key = |r: &Vec<Value>| sort_value(&r[j]).unwrap_or(f64::NEG_INFINITY);
            src.rows.sort_by(|a, b| key(b).total_cmp(&key(a)));
        }
    }
    let layout = Layout { log, gaps, high_cardinality, trendline: spec.trendline, ..Layout::new(kind, x, y) };
    let dims: Vec<&str> = src.dims.iter().map(String::as_str).collect();
    chart(&spec.id, &spec.title, &spec.insight, dims.last().copied().unwrap_or_default(), layout, &dims, src.records())
}

/// Un gráfico de barras de (grupo, valor): los primeros `head` grupos.
fn bars(spec: Spec, by: &str, metric: &str, stats: &[Stat], head: usize) -> Value {
    let rows = stats.iter().take(head).map(|s| vec![s.label.clone(), if s.value.is_nan() { Value::Null } else { json!(s.value) }]).collect();
    payload(spec, Source { dims: vec![by.into(), metric.into()], rows })
}

/// Cantidad de filas por grupo (`value_counts`), en barras o torta según cuántos grupos hay.
fn volume(f: &Frame, col: &str, id: String, title: String, insight: impl FnOnce(&[Stat]) -> String, head: usize) -> Value {
    let vc = value_counts(f, col);
    let kind = if vc.len() < 6 { "Donut" } else { "HorizontalBar" };
    // Las columnas numéricas de la tabla de cantidades: los grupos (si son números) y las cantidades.
    let keys: Option<Vec<f64>> = vc.iter().map(|s| sort_value(&s.label)).collect();
    let counts: Vec<f64> = vc.iter().map(|s| s.value).collect();
    let rows = vc.iter().take(head).map(|s| vec![s.label.clone(), json!(s.value as usize)]).collect();
    let insight = insight(&vc);
    let log_from = keys.into_iter().chain([counts]).map(Cow::Owned).collect();
    payload(Spec { id, title, insight, kind, log_from, gaps_from: None, is_time: false, trendline: None }, Source { dims: vec![col.into(), "Cantidad".into()], rows })
}

fn spec<'a>(id: impl Into<String>, title: String, insight: String, kind: &'a str, log_from: Vec<Cow<'a, [f64]>>) -> Spec<'a> {
    Spec { id: id.into(), title, insight, kind, log_from, gaps_from: None, is_time: false, trendline: None }
}

/// `_build_histogram`: 8 rangos iguales entre el mínimo y el máximo, como `np.histogram` (los bordes
/// y las cuentas, en la precisión de la columna).
fn histogram(f: &Frame, col: &str, id: &str) -> Option<Value> {
    let s: Vec<f64> = numbers(f, col)?.iter().copied().filter(|x| !x.is_nan()).collect();
    if s.len() < 10 {
        return None;
    }
    let (mut edges, mut counts) = bins(&s, is_f32(f, col));
    if counts.iter().max().is_some_and(|&top| top as f64 > 0.95 * s.len() as f64) {
        if let Some(tails) = tail_bins(&s) {
            (edges, counts) = tails;
        }
    }
    let labels: Vec<String> = (0..BINS).map(|i| format!("{} - {}", label(edges[i]), label(edges[i + 1]))).collect();
    let top = counts.iter().enumerate().fold(0, |best, (i, n)| if *n > counts[best] { i } else { best });
    let rows = labels.iter().zip(counts).map(|(l, n)| vec![json!(l), json!(n)]).collect();
    let freq: Vec<f64> = counts.iter().map(|n| *n as f64).collect();
    Some(payload(
        spec(id, format!("Distribucion de {col}"), format!("La mayoria de registros se concentra en el rango {}.", labels[top]), "HorizontalBar", vec![Cow::Owned(freq)]),
        Source { dims: vec!["Rango".into(), "Frecuencia".into()], rows },
    ))
}

const BINS: usize = 8;

/// Tramos para una columna con unos pocos valores gigantes, donde los rangos iguales meten casi todo en uno
/// (3.523 de 3.534 filas): rangos iguales en el tramo de los valores comunes (dentro de los cuartiles más 3
/// veces su distancia, el corte lejano de Tukey) y lo que queda afuera en un tramo propio a cada punta (si lo
/// hay). Los tramos de las puntas son más anchos, y su rótulo lo dice. `None` si en el tramo común todo vale
/// lo mismo.
fn tail_bins(s: &[f64]) -> Option<(Vec<f64>, [usize; BINS])> {
    let mut v = s.to_vec();
    v.sort_by(f64::total_cmp);
    let q = |p: f64| v[(p * (v.len() - 1) as f64).round() as usize];
    let (min, max) = (v[0], v[v.len() - 1]);
    let (q1, q3) = (q(0.25), q(0.75));
    // El tramo común va del valor más chico al más grande que quedan dentro de los cortes.
    let (fence_lo, fence_hi) = (q1 - 3.0 * (q3 - q1), q3 + 3.0 * (q3 - q1));
    let lo = *v.iter().find(|x| **x >= fence_lo)?;
    let hi = *v.iter().rev().find(|x| **x <= fence_hi)?;
    if hi <= lo {
        return None;
    }
    let (low_tail, high_tail) = (lo > min, hi < max);
    let inner = BINS - low_tail as usize - high_tail as usize;
    let step = (hi - lo) / inner as f64;
    let mut edges: Vec<f64> = Vec::with_capacity(BINS + 1);
    if low_tail {
        edges.push(min);
    }
    edges.extend((0..inner).map(|i| lo + i as f64 * step));
    edges.push(hi);
    if high_tail {
        edges.push(max);
    }
    let mut counts = [0usize; BINS];
    for x in s {
        // El tramo i va de edges[i] (incluido) a edges[i + 1]; el último incluye el máximo.
        let k = edges[1..BINS].partition_point(|e| e <= x);
        counts[k] += 1;
    }
    Some((edges, counts))
}

/// Los bordes y las cuentas de `np.histogram(s, bins=8)`, en la precisión de la columna: cada valor
/// va al rango que da la cuenta, corregido si quedó justo sobre un borde.
fn bins(s: &[f64], single: bool) -> (Vec<f64>, [usize; BINS]) {
    let c = |x: f64| cast(x, single);
    let (mut lo, mut hi) = s.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), x| (a.min(*x), b.max(*x)));
    if lo == hi {
        (lo, hi) = (c(lo - 0.5), c(hi + 0.5));
    }
    // `np.linspace` calcula en f64 y pasa los bordes a la precisión de la columna.
    let step = (hi - lo) / BINS as f64;
    let mut edges: Vec<f64> = (0..=BINS).map(|i| c(lo + i as f64 * step)).collect();
    edges[BINS] = hi;
    let norm = c(BINS as f64 / c(hi - lo));
    let mut counts = [0usize; BINS];
    for x in s {
        let mut k = (c(c(x - lo) * norm) as usize).min(BINS - 1);
        if *x < edges[k] {
            k -= 1;
        } else if k + 1 < BINS && *x >= edges[k + 1] {
            k += 1;
        }
        counts[k] += 1;
    }
    (edges, counts)
}

/// Una caja del gráfico (`_box_stats`): los cinco valores que la dibujan (mínimo y máximo sin raros,
/// cuartiles y mediana, redondeados), los raros, y la mediana y los cuartiles sin redondear (para el texto).
struct BoxStats {
    five: Vec<f64>,
    outliers: Vec<f64>,
    median: f64,
    q1: f64,
    q3: f64,
}

fn box_stats(mut vals: Vec<f64>) -> Option<BoxStats> {
    vals.retain(|x| !x.is_nan());
    if vals.len() < 3 {
        return None;
    }
    let mut v = vals.clone();
    let (q1, med, q3) = (quantile(&mut v, 0.25), quantile(&mut v, 0.5), quantile(&mut v, 0.75));
    let iqr = q3 - q1;
    let (mn, mx) = vals.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), x| (a.min(*x), b.max(*x)));
    let (low, high) = (mn.max(q1 - 1.5 * iqr), mx.min(q3 + 1.5 * iqr));
    let mut outliers: Vec<f64> = vals.iter().filter(|x| **x < low || **x > high).map(|x| py_round(*x, 4)).collect();
    if outliers.len() > 25 {
        let n = outliers.len();
        outliers = (0..25).map(|i| outliers[i * n / 25]).collect();
    }
    Some(BoxStats { five: [low, q1, med, q3, high].map(|x| py_round(x, 4)).to_vec(), outliers, median: med, q1, q3 })
}

/// `build_boxplot_payload`: cajas de `num` por los 8 grupos más grandes de `by` (o una sola caja).
fn boxplot(f: &Frame, num: &str, by: Option<&str>, id: String) -> Option<Value> {
    let vals = numbers(f, num)?;
    if vals.iter().filter(|x| !x.is_nan()).count() < 5 {
        return None;
    }
    let mut rows = Vec::new();
    let (title, insight);
    let by = by.filter(|b| nunique_where(f, b, &vals) >= 2);
    if let Some(by) = by {
        let g = groups(f, by);
        let top = value_counts_where(&g, &vals);
        for k in top.into_iter().take(8) {
            let group: Vec<f64> = g.rows().zip(vals.iter()).filter(|(r, x)| *r == Some(k) && !x.is_nan()).map(|(_, x)| *x).collect();
            if let Some(b) = box_stats(group) {
                rows.push((g.names[k].clone(), b.five, b.outliers));
            }
        }
        title = format!("Dispersion y Cuartiles: {num} por {by}");
        insight = match rows.iter().map(|r| r.1[2]).enumerate().fold(None, |best: Option<(usize, f64)>, (i, m)| match best {
            Some((_, bm)) if bm >= m => best,
            _ => Some((i, m)),
        }) {
            Some((i, m)) => format!("'{}' presenta la mediana mas alta ({}). Las cajas muestran el rango intercuartil (IQR) y los puntos rojos son valores atipicos.", rows[i].0, label(m)),
            None => format!("Distribucion de {num} por {by}."),
        };
    } else {
        let BoxStats { five, outliers, median, q1, q3 } = box_stats(vals.into_owned())?;
        rows.push((num.to_string(), five, outliers));
        title = format!("Dispersion y Cuartiles: {num}");
        insight = format!("Mediana en {} con rango central (IQR) de {} a {}.", label(median), label(q1), label(q3));
    }
    if rows.is_empty() {
        return None;
    }
    let layout = Layout { high_cardinality: rows.len() > 5, ..Layout::new("BoxPlot", "category", "value") };
    let source = rows.into_iter().map(|(c, b, o)| json!({ "categoria": c, "box": b, "outliers": o })).collect();
    Some(chart(&id, &title, &insight, num, layout, &["categoria", "box", "outliers"], source))
}

/// Grupos de las filas que tienen `vals` (`clean_df[by].nunique()` después de `dropna(subset=[num])`).
fn nunique_where(f: &Frame, by: &str, vals: &[f64]) -> usize {
    let g = groups(f, by);
    let mut seen = vec![false; g.labels.len()];
    g.rows().zip(vals).filter(|(_, x)| !x.is_nan()).filter_map(|(k, _)| k).for_each(|k| seen[k] = true);
    seen.iter().filter(|s| **s).count()
}

/// Los grupos ordenados por cantidad de filas con `vals`, de más a menos.
fn value_counts_where(g: &Groups, vals: &[f64]) -> Vec<usize> {
    let mut n = vec![0usize; g.labels.len()];
    g.rows().zip(vals).filter(|(_, x)| !x.is_nan()).filter_map(|(k, _)| k).for_each(|k| n[k] += 1);
    let mut order: Vec<usize> = (0..n.len()).filter(|&k| n[k] > 0).collect();
    order.sort_by(|a, b| n[*b].cmp(&n[*a]));
    order
}

/// `build_correlation_heatmap`: correlaciones entre las numéricas que se mueven.
fn heatmap(f: &Frame, nums: &[String]) -> Option<Value> {
    let data: Vec<(String, Cow<[f64]>)> = nums.iter().filter_map(|c| numbers(f, c).map(|v| (c.clone(), v))).filter(|(_, v)| std(v) > 1e-6).collect();
    if data.len() < 2 {
        return None;
    }
    let mut data = data;
    if data.len() > 20 {
        data.sort_by(|a, b| std(&b.1).total_cmp(&std(&a.1)));
        data.truncate(20);
    }
    let n = data.len();
    let r: Vec<Vec<f64>> = (0..n).map(|i| (0..n).map(|j| if i == j { 1.0 } else { pearson(&data[i].1, &data[j].1) }).collect()).collect();
    let mut keep: Vec<usize> = (0..n).filter(|&i| (0..n).any(|j| j != i && r[i][j].abs() > 0.3)).collect();
    if keep.len() < 2 {
        keep = (0..n.min(10)).collect();
    }
    let mut source = Vec::new();
    for &i in &keep {
        for &j in &keep {
            if !r[i][j].is_nan() {
                source.push(json!({ "x": data[i].0, "y": data[j].0, "value": py_round(r[i][j], 3) }));
            }
        }
    }
    if source.is_empty() {
        return None;
    }
    let mut best = (0, 0, 0.0f64);
    for &i in &keep {
        for &j in &keep {
            if data[i].0 < data[j].0 && !r[i][j].is_nan() && r[i][j].abs() > best.2.abs() {
                best = (i, j, r[i][j]);
            }
        }
    }
    let insight = if best.2 != 0.0 {
        let strength = if best.2.abs() >= 0.7 { "muy fuerte" } else if best.2.abs() >= 0.5 { "fuerte" } else { "moderada" };
        let dir = if best.2 >= 0.0 { "positiva" } else { "negativa" };
        format!("Relacion {strength} {dir} de {:+.2} entre {} y {}.", best.2, data[best.0].0, data[best.1].0)
    } else {
        "Matriz de correlaciones entre variables numericas.".into()
    };
    let layout = Layout { high_cardinality: keep.len() > 8, ..Layout::new("CorrelationHeatmap", "category", "category") };
    Some(chart("correlation_heatmap", "Mapa de Correlaciones", &insight, "correlacion", layout, &["x", "y", "value"], source))
}

/// Las fechas de una columna, en días desde 1970 (como `pd.to_datetime(...).dt.normalize()`).
fn days(f: &Frame, name: &str) -> Vec<Option<i64>> {
    match &f.col(name).map(|c| &c.data) {
        Some(Data::Time(v)) => v.iter().map(|t| t.map(|ns| ns.div_euclid(DAY_NS))).collect(),
        Some(Data::Obj(d)) => to_datetime(d, false).into_iter().map(|t| t.map(|ns| ns.div_euclid(DAY_NS))).collect(),
        _ => vec![None; f.rows()],
    }
}

/// La evolución de `target` en el tiempo por día, semana (hasta el domingo) o mes. Una columna que se suma (lo
/// vendido) va sumada por período, como la agrupa la predicción (`forecaster::aggregate`, que deja afuera una
/// semana cortada en las puntas); otra (un precio, un stock), promediada. El título dice cuál de las dos.
fn time_series(f: &Frame, date: &str, target: &str) -> Option<Value> {
    let vals = numbers(f, target)?;
    let pts: Vec<(i64, f64)> = days(f, date).into_iter().zip(vals.iter()).filter_map(|(d, v)| Some((d?, *v)).filter(|(_, v)| !v.is_nan())).collect();
    if pts.len() < 5 {
        return None;
    }
    let (first, last) = pts.iter().fold((i64::MAX, i64::MIN), |(a, b), (d, _)| (a.min(*d), b.max(*d)));
    let n_dates = pts.iter().map(|(d, _)| *d).collect::<rustc_hash::FxHashSet<_>>().len();
    let span = last - first;
    let (period, freq, every): (fn(i64) -> i64, Freq, [&str; 2]) = if span > 1095 {
        (month_start, Freq::MonthStart, ["mensual", "mes"])
    } else if span > 90 || n_dates > 90 {
        (week_end, Freq::Week, ["semanal", "semana"])
    } else {
        (|d| d, Freq::Day, ["diario", "día"])
    };
    let total = adds_up(target);
    let (title, insight) = if total {
        let adj = if every[0] == "diario" { "diaria" } else { every[0] };
        (format!("Suma {adj} de {target}"), format!("Lo sumado de {target} en cada {}, igual que en la predicción.", every[1]))
    } else {
        (format!("Promedio {} de {target}", every[0]), format!("Promedio de {target} por {} para ver la tendencia.", every[1]))
    };
    let rows: Vec<Vec<Value>> = if total {
        let (ds, ys, _, _) = aggregate(&pts, freq, true);
        ds.iter().zip(ys).map(|(d, y)| vec![json!(ymd(*d as i64)), json!(np_round(y, 2, false))]).collect()
    } else {
        let single = is_f32(f, target);
        let mut by: BTreeMap<i64, Kahan> = BTreeMap::new();
        for (d, v) in &pts {
            by.entry(period(*d)).or_default().add(*v, single);
        }
        // El promedio por período sale en la precisión de la columna y el resultado ya es float64.
        by.iter().map(|(d, k)| vec![json!(ymd(*d)), json!(np_round(k.mean(single), 2, false))]).collect()
    };
    if rows.len() < 3 {
        return None;
    }
    let gaps = pts.iter().map(|(d, _)| *d).collect();
    Some(payload(
        Spec { id: "time_evo".into(), title, insight, kind: "LineChart",
            log_from: vec![Cow::Owned(pts.iter().map(|(_, v)| *v).collect())], gaps_from: Some(gaps), is_time: true, trendline: None },
        Source { dims: vec![date.into(), target.into()], rows },
    ))
}

/// La numérica más relacionada con `target` y su gráfico de puntos con la recta (si |r| ≥ 0,18).
fn scatter(f: &Frame, target: &str, others: &[String]) -> Option<Value> {
    if others.is_empty() || f.rows() < 15 {
        return None;
    }
    let t = numbers(f, target)?;
    let cands: Vec<(String, Cow<[f64]>)> = others.iter().filter_map(|c| numbers(f, c).map(|v| (c.clone(), v))).filter(|(_, v)| std(v) > 1e-6).collect();
    // Las filas con todos los valores (`dropna()` sobre target y candidatas).
    let full: Vec<usize> = (0..f.rows()).filter(|&i| !t[i].is_nan() && cands.iter().all(|(_, v)| !v[i].is_nan())).collect();
    if cands.is_empty() || full.len() < 15 {
        return None;
    }
    let pick = |v: &[f64]| full.iter().map(|&i| v[i]).collect::<Vec<f64>>();
    let tt = pick(&t);
    let (best, r) = cands.iter().map(|(c, v)| (c, pearson(&pick(v), &tt))).filter(|(_, r)| !r.is_nan())
        .fold(None, |acc: Option<(&String, f64)>, (c, r)| match acc { Some((_, br)) if br.abs() >= r.abs() => acc, _ => Some((c, r)) })?;
    if r.abs() < 0.18 {
        return None;
    }
    let x = numbers(f, best)?;
    let mut pts: Vec<(f64, f64)> = x.iter().zip(t.iter()).filter(|(a, b)| !a.is_nan() && !b.is_nan()).map(|(a, b)| (*a, *b)).collect();
    if pts.len() > 300 {
        let n = pts.len();
        pts = (0..300).map(|i| pts[i * n / 300]).collect();
    }
    let (mx, my) = (mean(&pts.iter().map(|p| p.0).collect::<Vec<_>>()), mean(&pts.iter().map(|p| p.1).collect::<Vec<_>>()));
    let (sxy, sxx) = pts.iter().fold((0.0, 0.0), |(a, b), (px, py)| (a + (px - mx) * (py - my), b + (px - mx).powi(2)));
    let trend = (sxx > 0.0).then(|| {
        let m = sxy / sxx;
        let (lo, hi) = pts.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), p| (a.min(p.0), b.max(p.0)));
        json!({ "slope": py_round(m, 4), "intercept": py_round(my - m * mx, 4), "r": py_round(r, 2), "min_x": py_round(lo, 4), "max_x": py_round(hi, 4) })
    });
    let (dir, kind) = if r > 0.0 { ("aumentar", "directa") } else { ("disminuir", "inversa") };
    let (xi, yi) = (is_int(f, best), is_int(f, target));
    let cell = |v: f64, int: bool| if int { json!(v as i64) } else { json!(v) };
    let rows = pts.iter().map(|(a, b)| vec![cell(*a, xi), cell(*b, yi)]).collect();
    Some(payload(
        Spec { id: "scatter_corr".into(), title: format!("Relacion: {target} vs {best}"),
            insight: format!("A mayor {best}, tiende a {dir} {target} (relacion {kind} r={r:+.2})."), kind: "Scatter",
            log_from: Vec::new(), gaps_from: None, is_time: false, trendline: trend },
        Source { dims: vec![best.clone(), target.into()], rows },
    ))
}

/// Todos los gráficos de la planilla para `target`, en el orden de `auto_charts`.
/// Desde qué parte de la columna completada no se elige una categoría para comparar de entrada.
const MOSTLY_FILLED: f64 = 0.3;

pub fn auto_charts(f: &Frame, p: &Profile, target: &str, imputed: &BTreeMap<String, usize>) -> Vec<Value> {
    let mut charts: Vec<Value> = Vec::new();
    let mut add = |c: Option<Value>| {
        if let Some(c) = c {
            if !charts.iter().any(|x| x["chart_id"] == c["chart_id"]) {
                charts.push(c);
            }
        }
    };
    let (dates, cats, nums) = (p.of_kind(DATE), p.of_kind(CATEGORICAL), p.of_kind(NUMERIC));
    let numeric_target = nums.iter().any(|n| n == target);
    if nums.len() >= 3 {
        add(heatmap(f, &nums));
    }
    if let (Some(dc), true) = (dates.first(), numeric_target) {
        add(time_series(f, dc, target));
    }
    // Para comparar, primero las categorías con nombres: una que está completada en buena parte, el archivo de
    // origen o un número con pocos valores dicen menos.
    let mostly_filled = |c: &str| imputed.get(c).is_some_and(|k| *k as f64 > MOSTLY_FILLED * f.rows() as f64);
    let mut valid: Vec<&String> = cats.iter().filter(|c| (2..=30).contains(&nunique(f, c))).collect();
    valid.sort_by_key(|c| (mostly_filled(c), c.starts_with("archivo"), f.col(c).is_some_and(|x| x.numbers().is_some())));
    let chosen = valid.first().copied().or(cats.first());
    let second = valid.get(1).copied().or(cats.get(1));
    // La tabla de origen de un gráfico por grupo es la planilla: cuentan el grupo (si es numérico) y el valor.
    let log_of = |by: &str, metric: &str| numbers(f, by).into_iter().chain(numbers(f, metric)).collect::<Vec<_>>();

    if !numeric_target {
        // A. Lo que se analiza es una categoría.
        add(Some(volume(f, target, "cat_dist".into(), format!("Distribucion de {target}"),
            |vc| vc.first().map_or(String::new(), |s| format!("'{}' es la opcion mas comun con {} registros.", s.name, count_label(s.value as usize))), 15)));
        let mut boxes = Vec::new();
        for (i, nc) in nums.iter().enumerate() {
            let agg = mean_by(f, target, nc, 4);
            let Some(top) = agg.first() else { continue };
            let insight = format!("'{}' tiene el promedio mas alto con {}.", top.row_name(), label(top.value));
            add(Some(bars(spec(format!("cat_num_{nc}"), format!("Promedio de {nc} por {target}"), insight, "HorizontalBar", log_of(target, nc)), target, nc, &agg, 15)));
            if i < 2 {
                boxes.push(boxplot(f, nc, Some(target), format!("boxplot_{nc}_{target}")));
            }
        }
        boxes.into_iter().for_each(&mut add);
        if let Some(sc) = second.filter(|s| *s != target) {
            add(Some(volume(f, sc, "cat2_dist".into(), format!("Distribucion de {sc}"), |_| format!("Concentracion de registros por {sc}."), 15)));
        }
        if let Some(n0) = nums.first() {
            add(histogram(f, n0, &format!("hist_{n0}")));
        }
        return charts;
    }

    // B. Lo que se analiza es un número.
    let leads = |agg: &[Stat]| agg.first().map_or(String::new(), |s| format!("'{}' lidera con un promedio de {}.", s.row_name(), label(s.value)));
    match chosen.filter(|c| nunique(f, c) >= 2) {
        Some(cc) => {
            let agg = mean_by(f, cc, target, 4);
            add(Some(bars(spec("num_cat", format!("Promedio de {target} por {cc}"), leads(&agg), "HorizontalBar", log_of(cc, target)), cc, target, &agg, 15)));
            add(histogram(f, target, "dist_hist"));
            add(boxplot(f, target, Some(cc), format!("boxplot_{target}")));
        }
        None => {
            add(histogram(f, target, "dist_hist"));
            add(boxplot(f, target, None, format!("boxplot_{target}")));
        }
    }
    let others: Vec<String> = nums.iter().filter(|c| *c != target).cloned().collect();
    add(scatter(f, target, &others));
    if let Some(cc) = chosen {
        add(Some(volume(f, cc, format!("vol_{cc}"), format!("Volumen por {cc}"), |_| format!("Distribucion de registros por categoria en {cc}."), 10)));
    }
    if let Some(sc) = second.filter(|s| Some(*s) != chosen) {
        let agg = mean_by(f, sc, target, 4);
        add(Some(bars(spec("num_cat_second", format!("{target} por {sc}"), leads(&agg), "HorizontalBar", log_of(sc, target)), sc, target, &agg, 10)));
    }
    let mut boxes = Vec::new();
    for (i, nc) in others.iter().take(3).enumerate() {
        if let Some(cc) = chosen {
            let agg = mean_by(f, cc, nc, 4);
            add(Some(bars(spec(format!("sec_mean_{nc}"), format!("Promedio de {nc} por {cc}"), format!("Comparativa de {nc} entre los grupos de {cc}."), "HorizontalBar", log_of(cc, nc)), cc, nc, &agg, 10)));
        }
        if i == 0 {
            boxes.push(boxplot(f, nc, second.or(chosen).map(String::as_str), format!("boxplot_sec_{nc}")));
        }
    }
    boxes.into_iter().for_each(&mut add);
    charts
}

#[cfg(test)]
mod tests {
    use super::{bins, tail_bins, BINS};

    /// Con estos valores, 2.0 cae justo sobre un borde: numpy lo corrige al rango siguiente.
    #[test]
    fn el_histograma_cuenta_como_numpy() {
        let s = [7.7, 2.0, 3.0, 6.0, 3.6, 7.4, 5.9, 2.1, 6.1, 0.1, 1.1, 1.6];
        assert_eq!(bins(&s, false).1, [1, 2, 2, 2, 0, 0, 3, 2]);
    }

    #[test]
    fn unos_pocos_gigantes_no_meten_todo_en_un_tramo() {
        // 200 montos entre 100 y 299 y tres gigantes: con rangos iguales, 200 de 203 caen en el primero.
        let mut s: Vec<f64> = (0..200).map(|i| 100.0 + i as f64).collect();
        s.extend([50_000.0, 80_000.0, 120_000.0]);
        assert!(bins(&s, false).1[0] > 195);
        let (edges, counts) = tail_bins(&s).unwrap();
        assert_eq!(counts.iter().sum::<usize>(), s.len());
        assert_eq!((edges[0], edges[BINS]), (100.0, 120_000.0));
        assert!(counts.iter().all(|&n| n < 60), "{counts:?}");
    }
}
