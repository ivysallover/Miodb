//! Lo que se sale de lo normal mirando TODAS las filas (el modelo de `anomalies.rs` mira una muestra):
//! - negativos y ceros sueltos en una columna que casi nunca los tiene;
//! - cuentas que no cierran: si `subtotal` = `cantidad` × `precio` en casi toda la planilla, las filas donde
//!   no da tienen un error de carga casi seguro (lo más preciso que hay);
//! - valores muchas veces más grandes o más chicos que lo normal, comparados con los de su grupo cuando hay
//!   uno que los explica (el precio de un producto contra los demás precios de ese producto) y descontado lo
//!   que se mueve todo el mes (la inflación). Lejos es a la vez muchas veces (el cero de más ya cuenta) y fuera
//!   de lo que varía la columna, medido con mediana y desvío mediano en escala logarítmica, que no se
//!   deforman con los mismos valores raros (el puntaje z robusto de Iglewicz y Hoaglin).
//!
//! Lo lejos se separa en lo que se junta en pocos días (puede ser real: una promoción), lo que parece un error
//! de tipeo (10, 100 o 1000 veces lo normal: un cero de más o la coma corrida) y el resto.
//!
//! Las devoluciones (una venta con el monto en negativo) no son errores: se cuentan aparte, con cuánto suman, y
//! ningún aviso las mira. Un total se compara por unidad si la planilla tiene la cantidad (diez cafés no son un café
//! con un cero de más), y algo muy bajo solo es raro contra su grupo (en la columna entera, es un producto barato).
//!
//! Con planillas chicas no corre: pocas filas no alcanzan para saber qué es normal.

use crate::anomalies::cell;
use crate::clean::{is_amount, median, name_words, Data, CATEGORICAL, DATE, NUMERIC};
use crate::dates::{month_start, DAY_NS};
use crate::explore::{labels, Labels};
use crate::fill::is_discount;
use crate::pynum::money;
use crate::sheet::{spread, Sheet};
use serde_json::{json, Map, Value};
use std::collections::BTreeSet;

/// Desde cuántas filas se busca.
const MIN_ROWS: usize = 500;
/// Desde cuántas se mira qué grupo explica cada columna, para que el modelo de `anomalies.rs` compare contra él.
const MIN_PEER_ROWS: usize = 50;
/// Un negativo o un cero es raro si no llega a esta parte de la columna.
pub(crate) const RARE: f64 = 0.02;
/// Veces de diferencia con lo normal a partir de las que un valor puede ser raro: el cero de más (×10) ya llega…
pub(crate) const FAR: f64 = 8.0;
/// …si además se sale de lo que varía la columna: puntaje z robusto (0,6745 × distancia / desvío mediano) de al
/// menos esto, el corte de Iglewicz y Hoaglin.
const ROBUST_Z: f64 = 3.5;
/// Con más columnas de números que estas, el corte sube: mirando 300 columnas, por azar casi todas las filas se
/// salen en alguna.
const FEW_COLUMNS: f64 = 5.0;
/// Si más de esta parte de un monto es negativa, los negativos son lo normal de esa columna y no devoluciones.
const RETURNS_MAX: f64 = 0.3;
/// Una cuenta se marca si no cierra en menos de esta parte de las filas (si falla en más, la cuenta no es tal).
const CUENTA_RARE: f64 = 0.05;
/// Un valor parece un error de tipeo si queda a menos de esto (en potencias de 10) de 10, 100 o 1000 veces lo
/// normal, para arriba o para abajo: 10^0,08 ≈ 20 % de margen.
const SLIP: f64 = 0.08;
/// Un día es un evento (una promoción) si junta al menos tantos valores lejos…
const EVENT_ROWS: usize = 3;
/// …y el azar casi nunca juntaría tantos: con errores repartidos al azar (Poisson, según cuántas filas tiene ese
/// día), la probabilidad de ver esa cantidad o más es menor que esto.
const EVENT_CHANCE: f64 = 1e-4;
/// Para elegir el grupo: cuántas filas se miran y cuántas columnas se prueban.
const PEER_SAMPLE: usize = 20_000;
const PEER_CANDIDATES: usize = 30;
/// Un grupo sirve si tiene al menos estos valores, y si baja la variación a menos de esta parte.
const PEER_MIN: usize = 5;
const PEER_GAIN: f64 = 0.7;
/// Cuántas filas se miran para saber qué es típico de una columna.
const STATS_SAMPLE: usize = 50_000;
/// Cuántas filas raras van a la pantalla: las que más cambian lo que se analiza.
const MAX_RECORDS: usize = 40;

/// Lo encontrado en toda la planilla, qué grupo explica cada columna de números (el precio, el producto) y qué
/// columnas salen de una cuenta: el modelo de `anomalies.rs` compara contra ese grupo y no mira esas columnas.
#[derive(Default)]
pub struct Found {
    pub problems: Vec<Problem>,
    pub peers: Vec<(String, String)>,
    pub derived: Vec<String>,
    /// Los totales que se comparan por unidad, con la columna de la cantidad.
    pub per_unit: Vec<(String, String)>,
    pub returns: Vec<Returns>,
}

/// Las devoluciones de una columna de plata: las filas con el monto en negativo y cuánto suman (sin el signo).
pub struct Returns {
    pub column: String,
    pub rows: Vec<usize>,
    pub total: f64,
    /// Las que solo tienen un monto que completó MIO: son devoluciones si la fila no resulta ser un error.
    doubtful: Vec<usize>,
}

impl Found {
    /// Si la fila es una devolución (en cualquiera de los montos).
    pub fn is_return(&self, row: usize) -> bool {
        self.returns.iter().any(|r| r.rows.binary_search(&row).is_ok())
    }

    /// Las devoluciones de lo que se analiza o, si ahí no hay, las de la columna con más.
    pub fn returns_of(&self, target: &str) -> Option<&Returns> {
        self.returns.iter().find(|r| r.column == target).or_else(|| self.returns.iter().max_by_key(|r| r.rows.len()))
    }
}

impl Returns {
    pub fn text(&self) -> String {
        let (k, one) = (self.rows.len(), self.rows.len() == 1);
        format!(
            "«{0}» tiene {k} {1} en negativo por {2}: {3} como {4}, ya {5} de «{0}».",
            self.column, if one { "fila" } else { "filas" }, money(self.total),
            if one { "la tomé" } else { "las tomé" }, if one { "devolución" } else { "devoluciones" }, if one { "restada" } else { "restadas" },
        )
    }
}

/// El corte del puntaje z según cuántas columnas se miran a la vez.
pub(crate) fn z_cut(columns: usize) -> f64 {
    (ROBUST_Z * ROBUST_Z + 2.0 * (columns as f64 / FEW_COLUMNS).max(1.0).ln()).sqrt()
}

/// Un monto de la venta (total, importe, `precio_total`), no lo que vale una unidad: un precio negativo es un error.
fn is_sale_amount(name: &str) -> bool {
    let words = name_words(name);
    let has = |k: &str| words.iter().any(|w| w.starts_with(k));
    is_amount(name) && !has("unit") && (has("total") || !(has("precio") || has("price")))
}

/// Un monto que en negativo es una devolución: el de la venta, y no su descuento (`total_con_descuento` sí).
fn can_be_returned(name: &str) -> bool {
    const AFTER: [&str; 7] = ["con", "sin", "menos", "neto", "with", "net", "after"];
    is_sale_amount(name) && (!is_discount(name) || name_words(name).iter().any(|w| AFTER.contains(&w.as_str())))
}

/// Un centavo en negativo en una columna de plata (`descuento_total` en −0,01) es un redondeo: ni devolución ni error.
pub(crate) fn is_rounding(name: &str, v: f64) -> bool {
    // Con lugar para lo que se corre un número de 32 bits.
    v < 0.0 && v > -0.015 && (is_amount(name) || is_discount(name) || name_words(name).iter().any(|w| ["iva", "impuesto", "impuestos", "tax", "redondeo"].contains(&w.as_str())))
}

/// La columna con cuántas unidades tiene cada venta, si hay una.
fn quantity_column(s: &Sheet) -> Option<String> {
    const NAMES: [&str; 8] = ["cantidad", "cant", "unidades", "qty", "quantity", "units", "kilos", "kg"];
    s.columns().filter(|c| c.numbers().is_some()).map(|c| c.name.clone())
        .find(|n| n.to_lowercase().split(|ch: char| !ch.is_alphanumeric()).any(|t| NAMES.contains(&t)))
}

/// Las devoluciones de cada monto. Si el monto sale de una cuenta que en esa fila no cierra, es un error de carga y
/// no una devolución (una nota de crédito, que da la cuenta con el signo cambiado, sí lo es: `broken_sums`).
fn returns(s: &Sheet, broken: &[Problem]) -> Vec<Returns> {
    s.profile.of_kind(NUMERIC).into_iter().filter(|n| can_be_returned(n)).filter_map(|column| {
        let v = s.frame.col(&column)?.numbers()?;
        let wrong: BTreeSet<usize> = broken.iter().filter(|p| p.column == column).flat_map(|p| p.rows.iter().copied()).collect();
        let present = v.iter().filter(|x| x.is_finite()).count();
        // Un monto que completó MIO no prueba nada: con la cantidad mal cargada en negativo, la cuenta también da
        // negativo. Si la planilla no trae más escritas que completadas, queda en duda (lo decide `settle`).
        let (filled, written): (Vec<usize>, Vec<usize>) = (0..v.len()).filter(|&i| v[i] < 0.0 && !is_rounding(&column, v[i]) && !wrong.contains(&i)).partition(|&i| s.report.was_filled(&column, i));
        let (mut rows, mut doubtful) = (written, filled);
        if rows.len() > doubtful.len() {
            rows.append(&mut doubtful);
            rows.sort_unstable();
        }
        let all = rows.len() + doubtful.len();
        if all == 0 || all as f64 > RETURNS_MAX * present as f64 {
            return None;
        }
        Some(Returns { column, rows, total: 0.0, doubtful })
    }).collect()
}

/// Las devoluciones que quedan una vez que se sabe qué está mal: sin las mal cargadas (`wrong`) y con las que
/// estaban en duda y no salieron con la cantidad en negativo. Así ninguna fila queda sin decirse.
fn settle(s: &Sheet, returns: &mut Vec<Returns>, problems: &[Problem], wrong: &BTreeSet<usize>) {
    let negative: BTreeSet<usize> = problems.iter().filter(|p| p.kind == "negativo").flat_map(|p| p.rows.iter().copied()).collect();
    for r in returns.iter_mut() {
        r.rows.extend(std::mem::take(&mut r.doubtful).into_iter().filter(|i| !negative.contains(i)));
        r.rows.retain(|i| !wrong.contains(i));
        r.rows.sort_unstable();
        let v = s.frame.col(&r.column).and_then(|c| c.numbers()).unwrap_or_default();
        r.total = r.rows.iter().map(|&i| -v[i]).sum();
    }
    returns.retain(|r| !r.rows.is_empty());
}

/// Un problema encontrado: en qué columna, qué es, en qué filas y cómo se dice.
pub struct Problem {
    pub column: String,
    pub kind: &'static str,
    pub rows: Vec<usize>,
    /// Qué parte de su monto cambia cada fila si se corrige (1 = todo); infinito si hoy no suma nada (un cero).
    pub change: Vec<f64>,
    pub text: String,
}

/// La variación típica de valores positivos alrededor de su mediana, en escala logarítmica.
fn spread_of(logs: &[f64]) -> (f64, f64) {
    let mid = median(logs.to_vec());
    (mid, median(logs.iter().map(|x| (x - mid).abs()).collect()))
}

/// El grupo que mejor explica una columna: el que más baja su variación, si la baja de verdad.
fn best_peers(s: &Sheet, values: &[f64], own: &str, groups: &[(String, Labels)]) -> (Option<usize>, f64) {
    let rows = spread((0..values.len()).filter(|&i| values[i] > 0.0 && !s.report.was_filled(own, i)).collect(), PEER_SAMPLE);
    let logs: Vec<f64> = rows.iter().map(|&i| values[i].ln()).collect();
    let (_, overall) = spread_of(&logs);
    if overall == 0.0 {
        return (None, 0.0);
    }
    let mut best: Option<(f64, usize)> = None;
    for (at, (name, l)) in groups.iter().enumerate().filter(|(_, (n, _))| n != own) {
        let mut by_group: Vec<Vec<f64>> = vec![Vec::new(); l.names.len()];
        for (&i, &x) in rows.iter().zip(&logs) {
            if !s.report.was_filled(name, i) {
                by_group[l.of_row[i] as usize].push(x);
            }
        }
        let mut devs = Vec::with_capacity(rows.len());
        let mut grouped = 0;
        for g in by_group.iter().filter(|g| g.len() >= PEER_MIN) {
            let mid = median(g.clone());
            grouped += g.len();
            devs.extend(g.iter().map(|x| (x - mid).abs()));
        }
        // Tienen que caer en un grupo real la mayoría de las filas (y no ser uno solo).
        if grouped * 2 < rows.len() || l.names.len() < 2 {
            continue;
        }
        let within = median(devs);
        if best.as_ref().is_none_or(|(b, _)| within < *b) {
            best = Some((within, at));
        }
    }
    best.filter(|(within, _)| *within < PEER_GAIN * overall).map_or((None, overall), |(within, at)| (Some(at), within))
}

/// Las filas con valores muchas veces lejos de su grupo (o de la columna, si no hay grupo), en su mes. Devuelve
/// también contra qué grupo y desde cuántas veces de diferencia.
fn far_rows(s: &Sheet, values: &[f64], own: &str, all_groups: &[(String, Labels)], months: Option<&[Option<i64>]>, z: f64) -> (Vec<(usize, f64)>, Option<String>, f64) {
    // Lo que completó la limpieza no se compara ni sirve de comparación.
    let positive = |i: usize| values[i] > 0.0 && !s.report.was_filled(own, i);
    // Lo típico (la mediana y cuánto se aparta) sale de una muestra fija: con un millón de filas, ordenarlas
    // todas por cada columna no cambia el resultado y tarda mucho.
    let sample = spread((0..values.len()).filter(|&i| positive(i)).collect(), STATS_SAMPLE);
    if sample.is_empty() {
        return (Vec::new(), None, FAR);
    }
    let (global_mid, _) = spread_of(&sample.iter().map(|&i| values[i].ln()).collect::<Vec<_>>());
    let chosen = best_peers(s, values, own, all_groups).0.map(|at| &all_groups[at]);
    let peers = chosen.map(|(name, _)| name.clone());
    let groups = chosen.map(|(_, l)| l);
    let peer_filled = |i: usize| peers.as_ref().is_some_and(|p| s.report.was_filled(p, i));
    let mid_of_group: Vec<f64> = groups.map_or(Vec::new(), |l| {
        let mut by: Vec<Vec<f64>> = vec![Vec::new(); l.names.len()];
        for i in (0..values.len()).filter(|&i| positive(i) && !peer_filled(i)) {
            by[l.of_row[i] as usize].push(values[i].ln());
        }
        // Un grupo con muy pocos valores no dice qué es normal para él: esas filas no se juzgan (contra toda la
        // columna, un producto caro que se vendió una vez parecería raro).
        by.into_iter().map(|g| if g.len() >= PEER_MIN { median(g) } else { f64::NAN }).collect()
    });
    let mid = |i: usize| groups.map_or(global_mid, |l| mid_of_group[l.of_row[i] as usize]);
    // Lo que se movió todo ese mes (con inflación, los precios de diciembre contra los de enero): la mediana de
    // lo que se aparta cada fila de su grupo, por mes, sale de la cuenta.
    let month_shift: std::collections::BTreeMap<i64, f64> = months.map_or_else(Default::default, |m| {
        let mut by: std::collections::BTreeMap<i64, Vec<f64>> = Default::default();
        for &i in sample.iter().filter(|&&i| !peer_filled(i)) {
            if let Some(k) = m[i] {
                by.entry(k).or_default().push(values[i].ln() - mid(i));
            }
        }
        by.into_iter().filter(|(_, v)| v.len() >= PEER_MIN).map(|(k, v)| (k, median(v))).collect()
    });
    let away = |i: usize| values[i].ln() - mid(i) - months.and_then(|m| m[i]).and_then(|k| month_shift.get(&k)).copied().unwrap_or(0.0);
    let devs: Vec<f64> = sample.iter().copied().filter(|&i| !peer_filled(i)).map(|i| away(i).abs()).collect();
    let limit = FAR.ln().max(z / 0.6745 * median(devs));
    let rows = (0..values.len()).filter(|&i| positive(i) && !peer_filled(i) && (away(i) >= limit || (peers.is_some() && away(i) <= -limit))).map(|i| (i, away(i))).collect();
    (rows, peers, limit.exp())
}

/// Si una distancia a lo normal (logaritmo natural del cociente) es casi exactamente 10, 100 o 1000 veces.
fn slipped(away: f64) -> bool {
    let tens = away / std::f64::consts::LN_10;
    tens.round() != 0.0 && (tens - tens.round()).abs() < SLIP
}

/// La probabilidad de ver `k` o más con un promedio de `mean` (cola de Poisson).
fn poisson_tail(k: usize, mean: f64) -> f64 {
    let mut term = (-mean).exp();
    let mut below = 0.0;
    for j in 0..k {
        below += term;
        term *= mean / (j + 1) as f64;
    }
    (1.0 - below).max(0.0)
}

/// Separa las filas que caen en días que juntan muchos más valores lejos de lo que daría el azar (un evento), y
/// dice cuáles son esos días.
fn on_busy_days(rows: Vec<usize>, days: Option<&[Option<i64>]>) -> (Option<(Vec<usize>, String)>, Vec<usize>) {
    let Some(days) = days else { return (None, rows) };
    let mut per_day: std::collections::BTreeMap<i64, usize> = Default::default();
    rows.iter().filter_map(|&i| days[i]).for_each(|d| *per_day.entry(d).or_default() += 1);
    let mut sizes: std::collections::BTreeMap<i64, usize> = Default::default();
    days.iter().flatten().for_each(|&d| *sizes.entry(d).or_default() += 1);
    let (dated, far) = (sizes.values().sum::<usize>() as f64, per_day.values().sum::<usize>() as f64);
    let busy: Vec<i64> = per_day.into_iter()
        .filter(|(d, k)| *k >= EVENT_ROWS && poisson_tail(*k, far * sizes[d] as f64 / dated) < EVENT_CHANCE)
        .map(|(d, _)| d)
        .collect();
    if busy.is_empty() {
        return (None, rows);
    }
    let (on, off): (Vec<usize>, Vec<usize>) = rows.into_iter().partition(|&i| days[i].is_some_and(|d| busy.contains(&d)));
    let shown: Vec<String> = busy.iter().take(3).map(|&d| crate::dates::ymd(d).split('-').rev().collect::<Vec<_>>().join("/")).collect();
    let when = match busy.len() {
        1 => format!("el {}", shown[0]),
        k if k <= 3 => format!("en {} días ({})", k, shown.join(", ")),
        k => format!("en {} días (el primero, {})", k, shown[0]),
    };
    (Some((on, when)), off)
}

/// Las filas donde una cuenta que vale en la planilla no cierra (sin contar lo que completó la limpieza).
fn broken_sums(s: &Sheet) -> Vec<Problem> {
    let n = s.frame.rows();
    // `bruto` = `descuento` + `neto` y `neto` = `bruto` − `descuento` son la misma cuenta: se dice una vez.
    let mut seen: BTreeSet<Vec<&str>> = BTreeSet::new();
    s.report.cuentas.iter().filter(|c| {
        let mut cols: Vec<&str> = [Some(c.t.as_str()), Some(c.a.as_str()), Some(c.b.as_str()), c.d.as_deref()].into_iter().flatten().collect();
        cols.sort_unstable();
        seen.insert(cols)
    }).filter_map(|c| {
        let col = |name: &str| s.frame.col(name).and_then(|x| x.numbers()).map(|v| v.into_owned());
        let (t, a, b) = (col(&c.t)?, col(&c.a)?, col(&c.b)?);
        let d = c.d.as_deref().and_then(col);
        let names: Vec<&str> = [Some(c.t.as_str()), Some(c.a.as_str()), Some(c.b.as_str()), c.d.as_deref()].into_iter().flatten().collect();
        let rows: Vec<usize> = (0..n).filter(|&i| {
            let di = d.as_ref().map_or(0.0, |d| d[i]);
            [t[i], a[i], b[i], di].iter().all(|x| x.is_finite())
                && !names.iter().any(|name| s.report.was_filled(name, i))
                && !c.holds(t[i], a[i], b[i], di)
                // Una nota de crédito: cantidad y precio en positivo y el monto justo, en negativo.
                && !(t[i] < 0.0 && can_be_returned(&c.t) && c.holds(-t[i], a[i], b[i], di))
        }).collect();
        // Lo que cambia es la diferencia con lo que da la cuenta: 90.000 cargado como 90 pesa mucho más que un redondeo.
        let change = rows.iter().map(|&i| (c.apply(a[i], b[i], d.as_ref().map_or(0.0, |d| d[i])) - t[i]).abs() / t[i].abs()).collect();
        (!rows.is_empty() && (rows.len() as f64) < CUENTA_RARE * n as f64).then(|| Problem {
            text: format!("«{}» no da {} en {} filas, cuando en el resto sí.", c.t, c.text, rows.len()),
            column: c.t.clone(),
            kind: "cuenta",
            change,
            rows,
        })
    }).collect()
}

/// Lo que se sale de lo normal, de la columna con más filas raras a la que menos.
pub fn find(s: &Sheet) -> Found {
    let n = s.frame.rows();
    let mut out = if n < MIN_ROWS { Vec::new() } else { broken_sums(s) };
    let mut found = Found { returns: returns(s, &out), ..Found::default() };
    if n < MIN_PEER_ROWS {
        settle(s, &mut found.returns, &[], &BTreeSet::new());
        return found;
    }
    let enough = n >= MIN_ROWS;
    let quantity = quantity_column(s);
    let count = |k: usize| k.to_string();
    // El mes de cada fila, si la planilla tiene fecha: lo normal se mide dentro del mismo mes.
    let days: Option<Vec<Option<i64>>> = s.profile.of_kind(DATE).first().and_then(|d| match &s.frame.col(d)?.data {
        Data::Time(t) => Some(t.iter().map(|x| x.map(|ns| ns.div_euclid(DAY_NS))).collect()),
        _ => None,
    });
    let months: Option<Vec<Option<i64>>> = days.as_ref().map(|d| d.iter().map(|x| x.map(month_start)).collect());
    // Las columnas candidatas a grupo, una sola vez: se prueban contra cada número.
    let groups: Vec<(String, Labels)> = s.profile.of_kind(CATEGORICAL).into_iter().take(PEER_CANDIDATES).filter_map(|n| {
        let l = labels(s.frame.col(&n)?);
        Some((n, l))
    }).collect();
    // Lo que sale de una cuenta (`subtotal` = `cantidad` × `precio`) no se mira solo: un subtotal alto es una
    // cantidad grande, y si está mal, la cuenta no cierra y ya se dijo.
    let derived: BTreeSet<&str> = s.report.cuentas.iter().map(|c| c.t.as_str()).collect();
    let looked: Vec<String> = s.profile.of_kind(NUMERIC).into_iter().filter(|n| !derived.contains(n.as_str())).collect();
    let z = z_cut(looked.len());
    // Las devoluciones mal cargadas (un cero de más): son errores, no se suman con las otras.
    let mut wrong_returns: BTreeSet<usize> = BTreeSet::new();
    // El signo se mira también en una cantidad de pocos valores distintos (de a 1 a 4), que quedó para agrupar.
    let few_units = quantity.iter().filter(|q| s.profile.kind(q) == Some(CATEGORICAL)).cloned();
    for name in looked.iter().cloned().chain(few_units) {
        let Some(values) = s.frame.col(&name).and_then(|c| c.numbers()) else { continue };
        let negative: Vec<usize> = (0..n).filter(|&i| values[i] < 0.0 && !is_rounding(&name, values[i]) && !found.is_return(i)).collect();
        if enough && !negative.is_empty() && (negative.len() as f64) < RARE * n as f64 {
            out.push(Problem { text: format!("«{name}» tiene {} valores negativos, y casi nunca los tiene.", count(negative.len())), column: name, kind: "negativo", change: vec![2.0; negative.len()], rows: negative });
        }
    }
    for name in looked {
        let Some(mut values) = s.frame.col(&name).and_then(|c| c.numbers()).map(|v| v.into_owned()) else { continue };
        let zero: Vec<usize> = (0..n).filter(|&i| values[i] == 0.0).collect();
        if enough && !zero.is_empty() && (zero.len() as f64) < RARE * n as f64 {
            out.push(Problem { text: format!("«{name}» está en cero en {} filas, y casi nunca lo está.", count(zero.len())), column: name.clone(), kind: "cero", change: vec![f64::INFINITY; zero.len()], rows: zero });
        }
        // Una devolución se compara por su valor, sin el signo.
        let returned: BTreeSet<usize> = found.returns.iter().filter(|r| r.column == name).flat_map(|r| r.rows.iter().copied()).collect();
        returned.iter().for_each(|&i| values[i] = values[i].abs());
        // Un total grande por llevar muchas unidades no es raro: si por unidad varía bastante menos, se mira por unidad.
        let mut said = format!("«{name}»");
        if let Some(q) = quantity.as_ref().filter(|q| **q != name && is_sale_amount(&name)) {
            if let Some(units) = s.frame.col(q).and_then(|c| c.numbers()) {
                let each: Vec<f64> = (0..n).map(|i| {
                    let u = if returned.contains(&i) { units[i].abs() } else { units[i] };
                    if u > 0.0 { values[i] / u } else { f64::NAN }
                }).collect();
                if best_peers(s, &each, &name, &groups).1 < PEER_GAIN * best_peers(s, &values, &name, &groups).1 {
                    values = each;
                    said = format!("«{name}» por unidad");
                    found.per_unit.push((name.clone(), q.clone()));
                }
            }
        }
        let (mut far, peers, times) = far_rows(s, &values, &name, &groups, months.as_deref(), z);
        // Devolver menos de lo que vale una venta es normal: una devolución parcial no es un error.
        far.retain(|(i, away)| *away > 0.0 || !returned.contains(i));
        found.peers.extend(peers.clone().map(|p| (name.clone(), p)));
        let few = !far.is_empty() && (far.len() as f64) < RARE * n as f64;
        if few {
            wrong_returns.extend(far.iter().map(|(i, _)| *i).filter(|i| returned.contains(i)));
        }
        if enough && few {
            let against = peers.map_or_else(|| "el resto de la columna".to_string(), |p| format!("los demás de su «{p}»"));
            let month = if months.is_some() { " en el mismo mes" } else { "" };
            // Primero lo que se junta en pocos días (aunque sea 100 veces lo normal, una promoción no es un tipeo).
            let away: std::collections::BTreeMap<usize, f64> = far.into_iter().collect();
            let change = |rows: &[usize]| rows.iter().map(|i| (1.0 - (-away[i]).exp()).abs()).collect::<Vec<_>>();
            let (events, rest) = on_busy_days(away.keys().copied().collect(), days.as_deref());
            let (slips, loose): (Vec<usize>, Vec<usize>) = rest.into_iter().partition(|i| slipped(away[i]));
            if !slips.is_empty() {
                let rows = slips;
                out.push(Problem { text: format!("{said} tiene {} valores 10, 100 o 1000 veces lejos de lo normal, comparados con {against}{month}: parecen errores de tipeo (un cero de más o la coma corrida).", count(rows.len())), column: name.clone(), kind: "tipeo", change: change(&rows), rows });
            }
            if let Some((rows, busy)) = events {
                out.push(Problem { text: format!("{said} tiene {} valores muy altos o muy bajos que se juntan {busy}: puede ser algo real, como una promoción.", count(rows.len())), column: name.clone(), kind: "evento", change: change(&rows), rows });
            }
            if !loose.is_empty() {
                out.push(Problem { text: format!("{said} tiene {} valores a más de {times:.0} veces de lo normal, comparados con {against}{month}: pueden ser errores de carga o ventas fuera de lo común.", count(loose.len())), column: name.clone(), kind: "lejos", change: change(&loose), rows: loose });
            }
        }
    }
    settle(s, &mut found.returns, &out, &wrong_returns);
    out.sort_by_key(|p| std::cmp::Reverse(p.rows.len()));
    found.derived = derived.into_iter().map(str::to_string).collect();
    found.problems = out;
    found
}

/// Una fila para la tabla de valores raros, con el mismo formato que las del modelo.
fn record(s: &Sheet, table: &[String], row: usize, problem: &Problem) -> Value {
    let mut m: Map<String, Value> = table.iter().filter_map(|c| Some((c.clone(), cell(s.frame.col(c)?, row)))).collect();
    m.insert("_is_anomaly".into(), json!(true));
    m.insert("_anomaly_features".into(), json!([problem.column]));
    m.insert("_top_anomaly_feature".into(), json!(problem.column));
    m.insert("_anomaly_reason".into(), json!(problem.text));
    m.insert("_anomaly_details".into(), json!({}));
    Value::Object(m)
}

/// Suma lo encontrado en toda la planilla a lo que encontró el modelo: las cuentas pasan a ser de todas las filas
/// (sin contar dos veces una fila), a la pantalla van las que más cambian `target` y las devoluciones se dicen aparte.
pub fn merge(s: &Sheet, odd: &mut Value, found: &Found, target: &str) {
    let model_rows: Vec<usize> = odd["_rows"].as_array().map_or(Vec::new(), |a| a.iter().filter_map(|x| x.as_u64().map(|x| x as usize)).collect());
    if let Some(o) = odd.as_object_mut() {
        o.remove("_rows");
    }
    let returned = found.returns_of(target);
    if found.problems.is_empty() && model_rows.is_empty() && returned.is_none() {
        return;
    }
    let table: Vec<String> = s.columns().map(|c| c.name.clone()).collect();
    let amounts = s.frame.col(target).and_then(|c| c.numbers()).map(|v| v.into_owned()).unwrap_or_default();
    let typical = median(spread((0..amounts.len()).collect(), STATS_SAMPLE).into_iter().map(|i| amounts[i].abs()).filter(|x| x.is_finite()).collect());
    // Cuánto cambia lo que se analiza si la fila se corrige: un cero, lo que suma una fila cualquiera.
    let weight = |row: usize, change: f64| match amounts.get(row).map(|x| x.abs()) {
        Some(x) if x.is_finite() && change.is_finite() => x * change,
        Some(_) if typical.is_finite() => typical,
        _ => 0.0,
    };

    let m = &mut odd["metrics"];
    if !m.is_object() {
        *m = json!({});
    }
    // Cada fila una sola vez, por el primer problema que la nombra; si ninguno, por lo que dijo el modelo.
    let mut seen: BTreeSet<usize> = BTreeSet::new();
    let mut listed: Vec<(f64, usize, Option<&Problem>)> = Vec::new();
    for p in &found.problems {
        listed.extend(p.rows.iter().zip(&p.change).filter(|(r, _)| seen.insert(**r)).map(|(&r, &c)| (weight(r, c), r, Some(p))));
    }
    listed.extend(model_rows.iter().filter(|r| seen.insert(**r)).map(|&r| (weight(r, 1.0), r, None)));
    listed.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
    let of_model = m["anomaly_records"].as_array().cloned().unwrap_or_default();
    let records: Vec<Value> = listed.iter().take(MAX_RECORDS).filter_map(|(_, row, p)| match p {
        Some(p) => Some(record(s, &table, *row, p)),
        None => of_model.get(model_rows.iter().position(|r| r == row)?).cloned(),
    }).collect();
    let mut details: Vec<Value> = found.problems.iter().map(|p| json!(p.text)).collect();
    if let Some(before) = m["anomalias_detalle"].as_array() {
        details.extend(before.iter().cloned());
    }
    m["n_anomalias"] = json!(listed.len());
    m["pct_anomalias"] = json!((listed.len() as f64 / s.frame.rows() as f64 * 10_000.0).round() / 100.0);
    m["anomaly_records"] = json!(records);
    m["anomalias_detalle"] = json!(details);
    m["table_columns"] = json!(table);
    m["problemas"] = json!(found.problems.iter().map(|p| json!({ "columna": p.column, "tipo": p.kind, "filas": p.rows.len(), "texto": p.text })).collect::<Vec<_>>());
    if let Some(r) = returned {
        m["devoluciones"] = json!({ "columna": r.column, "filas": r.rows.len(), "suma": r.total, "texto": r.text() });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::progress::Progress;

    #[test]
    fn que_columnas_son_un_monto_de_la_venta() {
        for name in ["total", "subtotal", "Precio total", "total_neto", "total_con_descuento", "importe"] {
            assert!(can_be_returned(name), "{name}");
        }
        for name in ["descuento_total", "Total descuento", "total_bonificacion", "precio_unitario", "cantidad"] {
            assert!(!can_be_returned(name), "{name}");
        }
        assert!(is_rounding("descuento_total", -0.01f32 as f64) && is_rounding("iva_total", -0.01));
        assert!(!is_rounding("descuento_total", -10.0) && !is_rounding("lat", -0.01));
    }

    /// Precios parecidos por producto (un producto caro y uno barato), con un precio ×100, un cero y una
    /// cantidad negativa: los encuentra sin marcar los precios altos que son normales de su producto.
    #[test]
    fn encuentra_lo_raro_comparando_con_su_grupo() {
        let dir = std::env::temp_dir().join("mio_problemas_test");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("v.csv");
        let mut csv = String::from("pedido,producto,precio,cantidad\n");
        for i in 0..1000 {
            let (p, base) = if i % 2 == 0 { ("Barato", 100.0) } else { ("Caro", 9000.0) };
            let price = match i {
                500 => base * 100.0,
                600 => 0.0,
                _ => base * (1.0 + (i % 7) as f64 * 0.03),
            };
            csv.push_str(&format!("P{i},{p},{price},{}\n", if i == 700 { -3 } else { 1 + i % 40 }));
        }
        std::fs::write(&path, csv).unwrap();
        let s = Sheet::open(&path, None, &Progress::NONE).unwrap();
        let p = find(&s).problems;
        let of = |column: &str, kind: &str| p.iter().find(|x| x.column == column && x.kind == kind).map(|x| x.rows.clone());
        assert_eq!(of("precio", "tipeo").unwrap(), vec![500], "{:?}", p.iter().map(|x| &x.text).collect::<Vec<_>>());
        assert_eq!(of("precio", "cero").unwrap(), vec![600]);
        assert_eq!(of("cantidad", "negativo").unwrap(), vec![700]);
        assert!(p.iter().find(|x| x.kind == "tipeo").unwrap().text.contains("producto"));

        let a = s.analysis(None, &Progress::NONE).unwrap();
        let m = &a["anomalies"]["metrics"];
        assert!(m["n_anomalias"].as_u64().unwrap() >= 3);
        assert!(m["anomaly_records"][0]["_anomaly_reason"].is_string());
        assert!(a["anomalies"]["_rows"].is_null(), "lo interno no llega a la pantalla");
    }
}
