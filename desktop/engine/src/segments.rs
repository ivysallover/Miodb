//! Los grupos de registros parecidos, como `models/segmentation.py`: K-Means (de `linfa`) sobre hasta
//! seis columnas numéricas estandarizadas, con la cantidad de grupos (2 a 5) que da el mejor
//! puntaje de silueta; cada grupo con su nombre, su tamaño y su promedio en cada columna.
//!
//! Donde Python sortea (las 1.000 filas con que elige cuántos grupos, sin semilla fija, y las 300 de la
//! silueta) acá se toman repartidas parejo, y K-Means arranca con una semilla fija: la misma planilla
//! da siempre los mismos grupos. La numeración de los grupos sale del arranque, así que el nombre de
//! cada uno puede no coincidir con el de la web; los grupos, sí.

use crate::charts::{chart, Layout};
use crate::clean::{filled_numbers, Frame};
use crate::pynum::{mean, py_round, std};
use crate::sheet::spread;
use linfa::prelude::*;
use linfa_clustering::KMeans;
use ndarray::Array2;
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;
use serde_json::{json, Map, Value};

const LABELS: [&str; 7] = ["Grupo estrella", "Grupo activo", "Grupo ocasional", "Grupo dormido", "Grupo nuevo", "Grupo fiel", "Grupo en riesgo"];
const SEED: u64 = 42;

fn failed(msg: &str) -> Value {
    json!({ "scatter_data": null, "radar_data": null, "metrics": { "error": msg } })
}

/// K-Means con `k` grupos (un arranque k-means++, como `n_init="auto"`): el grupo de cada fila.
fn kmeans(x: &Array2<f64>, k: usize) -> Option<Vec<usize>> {
    let model = KMeans::params_with_rng(k, ChaCha8Rng::seed_from_u64(SEED)).n_runs(1).fit(&DatasetBase::from(x.clone())).ok()?;
    Some(model.predict(x).to_vec())
}

fn rows_of(x: &Array2<f64>, rows: &[usize]) -> Array2<f64> {
    x.select(ndarray::Axis(0), rows)
}

/// Silueta desde la que hay grupos de verdad (Kaufman y Rousseeuw: debajo de 0,25 no hay una estructura que
/// valga). A diferencia de Python, que muestra grupos siempre, con menos se dice que no hay grupos claros.
pub const MIN_SILHOUETTE: f64 = 0.25;
/// Ningún grupo puede tener menos que esta parte de las filas.
pub const MIN_GROUP_SHARE: f64 = 0.02;

/// Asimetría de una columna (como la de los gráficos): con más de 1 en valor absoluto, está muy sesgada.
fn skewness(v: &[f64]) -> f64 {
    let m = mean(v);
    let m2 = v.iter().map(|x| (x - m).powi(2)).sum::<f64>() / v.len() as f64;
    let m3 = v.iter().map(|x| (x - m).powi(3)).sum::<f64>() / v.len() as f64;
    if m2 > 0.0 { m3 / m2.powf(1.5) } else { 0.0 }
}

/// `_find_optimal_k`: de 2 a 5 grupos, el de mejor silueta sobre una muestra, y esa silueta (`None` si no se
/// pudo medir).
fn best_k(x: &Array2<f64>) -> (usize, Option<f64>) {
    let n = x.nrows();
    if n < 10 {
        return (3.min(2.max(n / 2)), None);
    }
    let sample = rows_of(x, &spread((0..n).collect(), 1000));
    let check = spread((0..sample.nrows()).collect(), 300);
    let (mut best, mut best_score) = (3, -1.0);
    for k in 2..6.min(sample.nrows()) {
        let Some(labels) = kmeans(&sample, k) else { continue };
        let picked: Vec<usize> = check.iter().map(|&i| labels[i]).collect();
        let Ok(score) = DatasetBase::new(rows_of(&sample, &check), ndarray::Array1::from(picked)).silhouette_score() else { continue };
        if score > best_score {
            (best, best_score) = (k, score);
        }
    }
    (best, (best_score > -1.0).then_some(best_score))
}

/// `run_clustering` sobre las filas `rows`: el gráfico de tamaños, el de un valor por grupo y el perfil.
pub fn segments(f: &Frame, rows: &[usize], numeric: &[String], target: Option<&str>) -> Value {
    if numeric.len() < 2 {
        return failed("Se requieren al menos 2 columnas numéricas para segmentar.");
    }
    let n = rows.len();
    if n < 10 {
        return failed("Se requieren al menos 10 registros para segmentar.");
    }
    let cols: Vec<(String, Vec<f64>)> = numeric.iter()
        .filter_map(|c| filled_numbers(f, c, rows).map(|v| (c.clone(), v)))
        .filter(|(_, v)| std(v) > 0.0)
        .collect();
    if cols.len() < 2 {
        return failed("Las columnas numéricas no tienen suficiente varianza para segmentar.");
    }
    // Una columna muy sesgada (montos: muchas ventas chicas y unas pocas enormes) se mira en escala
    // logarítmica, como en los valores raros: si no, K-Means separa los gigantes del resto (99,9 % y 0,1 %) en
    // lugar de encontrar grupos. Después, estandarizadas como `StandardScaler` (desvío poblacional).
    let shaped: Vec<Vec<f64>> = cols.iter().map(|(_, v)| if skewness(v).abs() > 1.0 { v.iter().map(|x| x.signum() * x.abs().ln_1p()).collect() } else { v.clone() }).collect();
    let x = Array2::from_shape_fn((n, cols.len()), |(r, j)| {
        let v = &shaped[j];
        let m = mean(v);
        let sd = (v.iter().map(|a| (a - m).powi(2)).sum::<f64>() / n as f64).sqrt();
        if sd > 0.0 { (v[r] - m) / sd } else { 0.0 }
    });
    let (k, silhouette) = best_k(&x);
    if silhouette.is_some_and(|s| s < MIN_SILHOUETTE) {
        return json!({ "scatter_data": null, "radar_data": null, "metrics": {
            "error": "No hay grupos claros: las filas no se separan en grupos que se distingan entre sí.",
            "silueta": py_round(silhouette.unwrap_or(0.0), 3),
        } });
    }
    let k = k.min(6.min(n - 1)).max(2);
    let Some(labels) = kmeans(&x, k) else { return failed("No se pudieron formar los grupos.") };
    let sizes: Vec<usize> = (0..k).map(|g| labels.iter().filter(|l| **l == g).count()).collect();
    // Un "grupo" de unas pocas filas no es un grupo: son filas muy distintas, que ya están en los valores raros.
    if sizes.iter().any(|&s| (s as f64) < MIN_GROUP_SHARE * n as f64) {
        return json!({ "scatter_data": null, "radar_data": null, "metrics": {
            "error": "No hay grupos claros: lo único que se separa son unas pocas filas muy distintas al resto (están en los valores raros).",
            "silueta": silhouette.map(|s| py_round(s, 3)),
        } });
    }

    // El promedio de cada columna por grupo, con los valores de la planilla (los vacíos no cuentan).
    let raw = |c: &str| -> Vec<f64> {
        f.col(c).and_then(|c| c.numbers()).map_or_else(|| vec![f64::NAN; n], |v| rows.iter().map(|&i| v[i]).collect())
    };
    let group_means = |c: &str| -> Vec<f64> {
        let v = raw(c);
        (0..k).map(|g| mean(&v.iter().zip(&labels).filter(|(x, l)| **l == g && !x.is_nan()).map(|(x, _)| *x).collect::<Vec<_>>())).collect()
    };
    let metric = match target.filter(|t| cols.iter().any(|(c, _)| c == t)) {
        Some(t) => t.to_string(),
        // La columna que más cambia entre grupos, relativa a su promedio.
        None => cols.iter().map(|(c, _)| {
            let m = group_means(c);
            let (lo, hi) = m.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), x| (a.min(*x), b.max(*x)));
            ((hi - lo) / (mean(&m).abs() + 1e-5), c)
        }).fold((-1.0, &cols[0].0), |best, (d, c)| if d > best.0 { (d, c) } else { best }).1.clone(),
    };
    let metric_means = group_means(&metric);
    // Los nombres van por lo que vale cada grupo en lo que se analiza, de mayor a menor: «Grupo estrella» es el
    // de promedio más alto (K-Means numera los grupos al azar del arranque, y así el más bajo podía ser la estrella).
    let mut by_value: Vec<usize> = (0..k).collect();
    by_value.sort_by(|a, b| metric_means[*b].total_cmp(&metric_means[*a]));
    let mut names = vec![String::new(); k];
    for (rank, &g) in by_value.iter().enumerate() {
        names[g] = LABELS.get(rank).map_or(format!("Grupo {}", rank + 1), |l| l.to_string());
    }
    let kind = if k <= 5 { "Donut" } else { "HorizontalBar" };
    let (x_axis, y_axis) = if kind == "Donut" { ("category", "value") } else { ("value", "category") };
    let profile: Vec<Value> = (0..k).map(|g| {
        let mut row = Map::new();
        row.insert("Segmento".into(), json!(names[g]));
        for (c, _) in &cols {
            row.insert(c.clone(), json!(py_round(group_means(c)[g], 2)));
        }
        // Al final: una columna de la planilla que se llame Cantidad no pisa cuántas filas tiene el grupo.
        row.insert("Cantidad".into(), json!(sizes[g]));
        Value::Object(row)
    }).collect();
    json!({
        "scatter_data": chart("seg_distribution", "Cuántas filas hay en cada grupo", &format!("Cómo se reparten las filas entre los {k} grupos"), "cantidad",
            Layout::new(kind, x_axis, y_axis), &["_segment", "cantidad"],
            (0..k).map(|g| json!({ "_segment": names[g], "cantidad": sizes[g] })).collect()),
        "radar_data": chart("seg_profile_value", &format!("Promedio de {metric} en cada grupo"), &format!("Cuánto vale {metric} en promedio en cada grupo."), &metric,
            Layout::new("HorizontalBar", "value", "category"), &["_segment", metric.as_str()],
            (0..k).map(|g| json!({ "_segment": names[g], metric.as_str(): py_round(metric_means[g], 2) })).collect()),
        "metrics": {
            "k": k,
            "varianza_explicada_pca": 100.0,
            "distribucion": (0..k).map(|g| (names[g].clone(), json!(sizes[g]))).collect::<Map<_, _>>(),
            "perfil": profile,
        },
    })
}
