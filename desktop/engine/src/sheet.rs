//! Una planilla abierta: leída (CSV o Excel), limpia, con su perfil, y su análisis con el mismo
//! formato que devuelve el motor de la web (`analysis_pipeline`), así la pantalla lo muestra con los
//! mismos componentes. Es la entrada de la app de escritorio.

use crate::charts::auto_charts;
use crate::dates::{month_start, DAY_NS};
use crate::clean::{clean_with, median, Col, Data, Frame, Report, CATEGORICAL, DATE, NUMERIC};
use crate::anomalies::{anomalies, cell, cell_text};
use crate::drivers::feature_importance;
use crate::segments::segments;
use crate::forecaster::run_forecast;
use crate::profile::{profile, Profile};
use crate::problems::{self, Problem};
use crate::progress::{Progress, Stage, CANCELLED};
use crate::pynum::{count_label, format_number, np_sum};
use crate::combine::{combine_with, Choices, Part, Step};
use crate::explore::{fields, label, matching, Condition};
use crate::database::Read;
use crate::overview::overview;
use crate::variation::variation;
use crate::formats::{read_json, read_parquet, read_sqlite, sqlite_tables, JSON_EXTENSIONS, PARQUET_EXTENSIONS, SQLITE_EXTENSIONS};
use crate::reader::{excel_sheets, read_csv, read_excel, Format, Table};
use serde_json::{json, Value};
use std::path::Path;
use std::sync::OnceLock;

/// Extensiones que se leen como Excel; las de JSON, SQLite y Parquet están en `formats.rs`; el resto,
/// como texto separado (CSV, TSV, TXT).
pub const EXCEL_EXTENSIONS: [&str; 4] = ["xlsx", "xlsm", "xls", "ods"];

fn extension(path: &Path) -> String {
    path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}

/// Si el archivo se lee como Excel (por su extensión).
fn is_excel(path: &Path) -> bool {
    EXCEL_EXTENSIONS.contains(&extension(path).as_str())
}

fn is_sqlite(path: &Path) -> bool {
    SQLITE_EXTENSIONS.contains(&extension(path).as_str())
}

/// Las hojas de un Excel o las tablas de una base SQLite (`None` si el archivo tiene una sola tabla).
pub fn parts(path: &Path) -> Result<Option<Vec<String>>, String> {
    if is_excel(path) {
        excel_sheets(path).map(Some)
    } else if is_sqlite(path) {
        sqlite_tables(path).map(Some)
    } else {
        Ok(None)
    }
}

/// La versión de cómo se limpia y analiza: al subirla, lo guardado con la anterior se vuelve a calcular.
/// Hay que subirla cada vez que el mismo archivo pasa a dar otros números.
pub const ENGINE_VERSION: u32 = 11;

/// La hoja de un Excel (o la tabla de una base) que se abre si no se pide ninguna: la primera con datos.
/// Una portada vacía adelante no tiene que hacer creer que el archivo está vacío. De las que `known` dice que ya
/// se sabe que tienen datos, no se lee ninguna.
pub fn first_part(path: &Path, known: impl Fn(&str) -> bool) -> Result<Option<String>, String> {
    let Some(names) = parts(path)? else { return Ok(None) };
    let at = names.iter().position(|n| known(n) || read_part(path, n).is_ok_and(|t| t.rows() > 0)).unwrap_or(0);
    Ok(names.into_iter().nth(at))
}

/// Una hoja de un Excel o una tabla de una base SQLite.
fn read_part(path: &Path, name: &str) -> Result<Table, String> {
    if is_excel(path) { read_excel(path, Some(name)).map(|x| x.table) } else { read_sqlite(path, name) }
}

/// La hoja o tabla que se abre si no se pide ninguna (la primera con datos, o la primera) y cómo se leyó:
/// así quien la necesita leída no la lee dos veces (leer un Excel es lo que más tarda).
fn first_read<'n>(path: &Path, names: &'n [String]) -> Option<(&'n String, Result<Table, String>)> {
    let mut first = None;
    for name in names {
        let table = read_part(path, name);
        if table.as_ref().is_ok_and(|t| t.rows() > 0) {
            return Some((name, table));
        }
        first.get_or_insert((name, table));
    }
    first
}

/// Períodos que se proyectan (los mismos que la web).
const HORIZON: usize = 60;

/// Hasta `max` de `rows`, repartidas parejo: donde la web toma una muestra al azar, acá se toma una
/// fija, así la misma planilla da siempre lo mismo.
pub(crate) fn spread(rows: Vec<usize>, max: usize) -> Vec<usize> {
    if rows.len() <= max { rows } else { (0..max).map(|i| rows[i * rows.len() / max]).collect() }
}

/// Filas que usan los modelos (qué lo mueve, valores raros, grupos), como la web: hasta 10.000.
fn model_rows(n: usize) -> Vec<usize> {
    spread((0..n).collect(), 10_000)
}

/// De dónde salió la tabla: un CSV (con cómo se leyó), una hoja de un Excel o una tabla de una base
/// SQLite (y las que tiene), un JSON o un Parquet (que traen sus tipos), o varias planillas unidas
/// (`combine.rs`, con lo que se hizo con cada una), o una base de datos (`database.rs`: si se cortó en el
/// tope y lo que no se pudo leer).
#[derive(Clone)]
pub enum Source {
    Csv(Format),
    Book { sheets: Vec<String>, sheet: String },
    Typed,
    Combined(Vec<Step>),
    Base { truncated: bool, limit: usize, notes: Vec<String> },
}

/// Un Excel y un JSON se leen enteros a memoria, donde ocupan varias veces lo que pesan en disco; un CSV
/// se lee de a partes y no tiene tope. Más que esto no entra en la memoria de una compu común.
const EXCEL_MAX_BYTES: u64 = 400_000_000;
const JSON_MAX_BYTES: u64 = 1_000_000_000;

pub(crate) const TOO_BIG: &str = "Es demasiado grande para leerlo de una vez en la memoria de esta compu. Guardalo como CSV: MIO lee los CSV de a partes, sin tope de tamaño.";

/// Corta antes de leer un archivo que no va a entrar en memoria.
fn fits(path: &Path, max: u64) -> Result<(), String> {
    if std::fs::metadata(path).is_ok_and(|m| m.len() > max) {
        return Err(format!("{} pesa más de {} MB. {TOO_BIG}", file_name(path), max / 1_000_000));
    }
    Ok(())
}

/// Lee una planilla tal cual (sin limpiar): en un Excel, la hoja pedida o la primera; en una base
/// SQLite, la tabla pedida o la primera.
fn read(path: &Path, sheet: Option<&str>, progress: &Progress) -> Result<(Source, Table), String> {
    let ext = extension(path);
    if is_excel(path) {
        progress.report(Stage::Reading, None)?;
        fits(path, EXCEL_MAX_BYTES)?;
        if sheet.is_none() {
            let sheets = excel_sheets(path)?;
            if let Some((name, table)) = first_read(path, &sheets) {
                return Ok((Source::Book { sheet: name.clone(), sheets: sheets.clone() }, table?));
            }
        }
        let x = read_excel(path, sheet)?;
        Ok((Source::Book { sheets: x.sheets, sheet: x.sheet }, x.table))
    } else if is_sqlite(path) {
        progress.report(Stage::Reading, None)?;
        let sheets = sqlite_tables(path)?;
        let (name, table) = match sheet {
            Some(s) if sheets.iter().any(|n| n == s) => (s.to_string(), read_sqlite(path, s)),
            Some(s) => return Err(format!("La base no tiene una tabla \"{s}\".")),
            None => match first_read(path, &sheets) {
                Some((name, table)) => (name.clone(), table),
                None => (sheets[0].clone(), read_sqlite(path, &sheets[0])),
            },
        };
        Ok((Source::Book { sheets, sheet: name }, table?))
    } else if JSON_EXTENSIONS.contains(&ext.as_str()) {
        progress.report(Stage::Reading, None)?;
        fits(path, JSON_MAX_BYTES)?;
        Ok((Source::Typed, read_json(path)?))
    } else if PARQUET_EXTENSIONS.contains(&ext.as_str()) {
        progress.report(Stage::Reading, None)?;
        Ok((Source::Typed, read_parquet(path)?))
    } else {
        let (fmt, table) = read_csv(path, progress)?;
        Ok((Source::Csv(fmt), table))
    }
}

fn file_name(path: &Path) -> String {
    path.file_name().map_or_else(String::new, |f| f.to_string_lossy().into_owned())
}

/// El tamaño del archivo; si no está o no se puede leer, dicho en castellano y sin el código del sistema.
fn size(path: &Path) -> Result<usize, String> {
    let name = file_name(path);
    let meta = std::fs::metadata(path).map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => format!("No encuentro {name} donde estaba: la moviste, le cambiaste el nombre o la borraste."),
        std::io::ErrorKind::PermissionDenied => format!("No tengo permiso para leer {name}. Revisá los permisos de la carpeta."),
        _ => format!("No pude abrir {name}: {e}"),
    })?;
    Ok(meta.len() as usize)
}

/// Una planilla leída tal cual, antes de limpiarla: con ella se puede limpiar de nuevo, deshaciendo algún arreglo,
/// sin volver a leer el archivo.
#[derive(Clone)]
pub struct Raw {
    pub file: String,
    pub bytes: usize,
    pub source: Source,
    pub table: Table,
}

impl Raw {
    /// Lee un archivo; en un Excel, `sheet` elige la hoja (sin elegir, la primera con datos).
    pub fn open(path: &Path, sheet: Option<&str>, progress: &Progress) -> Result<Raw, String> {
        let bytes = size(path)?;
        let (source, table) = read(path, sheet, progress)?;
        Ok(Raw { file: file_name(path), bytes, source, table })
    }

    /// Une las planillas leídas (`combine.rs`: apila las que tienen las mismas columnas y cruza las
    /// demás con la principal, respetando `choices`).
    pub fn from_parts(parts: Vec<Part>, bytes: usize, choices: &Choices) -> Raw {
        let n = parts.len();
        let c = combine_with(parts, choices);
        let file = match n - 1 {
            0 => c.main.clone(),
            1 => format!("{} y 1 más", c.main),
            n => format!("{} y {n} más", c.main),
        };
        Raw { file, bytes, source: Source::Combined(c.steps), table: c.table }
    }

    /// Lo traído de una base de datos (hasta `limit` filas).
    pub fn from_base(name: String, read: Read, limit: usize) -> Raw {
        Raw { file: name, bytes: 0, source: Source::Base { truncated: read.truncated, limit, notes: read.notes }, table: read.table }
    }

    /// Limpia y perfila. `changed` son los arreglos que la persona eligió al revés (`clean::Fix::id`).
    pub fn into_sheet(self, changed: &[String], progress: &Progress) -> Result<Sheet, String> {
        progress.report(Stage::Cleaning, None)?;
        let (frame, report) = clean_with(self.table, changed, &mut |_, _| {});
        if frame.rows() == 0 {
            return Err("La planilla no tiene datos: todas las celdas están vacías.".into());
        }
        let profile = profile(&frame);
        Ok(Sheet { file: self.file, bytes: self.bytes, source: self.source, frame, report, profile, overview: OnceLock::new(), fields: OnceLock::new(), problems: OnceLock::new() })
    }
}

pub struct Sheet {
    pub file: String,
    pub bytes: usize,
    pub source: Source,
    pub frame: Frame,
    pub report: Report,
    pub profile: Profile,
    /// La vista general y lo que se puede elegir de cada columna, ya calculados: entrar de nuevo a una
    /// pantalla no vuelve a mirar toda la planilla.
    overview: OnceLock<Value>,
    fields: OnceLock<Value>,
    problems: OnceLock<problems::Found>,
}

impl Sheet {
    /// Lee, limpia y perfila la planilla igual que el motor de la web, avisando cada etapa. En un
    /// Excel, `sheet` elige la hoja (sin elegir, la primera); en un CSV no se usa.
    pub fn open(path: &Path, sheet: Option<&str>, progress: &Progress) -> Result<Sheet, String> {
        Raw::open(path, sheet, progress)?.into_sheet(&[], progress)
    }

    /// Lee varias planillas tal cual (de cada Excel, la primera hoja), para unirlas; con lo que pesan juntas.
    /// Se leen a la vez (cada una en su hilo): es la etapa que más tarda, y una no espera a la otra. El
    /// avance es el de todas juntas (cuántas ya se leyeron); si una falla, se dice la primera en el orden elegido.
    pub fn read_parts(paths: &[&Path], progress: &Progress) -> Result<(Vec<Part>, usize), String> {
        use rayon::prelude::*;
        progress.report(Stage::Reading, Some(0.0))?;
        let quiet = progress.silent();
        // Contar y avisar juntos: así el avance nunca va para atrás aunque dos terminen a la vez.
        let done = std::sync::Mutex::new(0usize);
        let read: Vec<Result<(usize, Part), String>> = paths
            .par_iter()
            .map(|path| {
                let bytes = size(path)?;
                let (_, table) = read(path, None, &quiet).map_err(|e| if e == CANCELLED { e } else { format!("{}: {e}", file_name(path)) })?;
                let mut n = done.lock().unwrap_or_else(|e| e.into_inner());
                *n += 1;
                progress.report(Stage::Reading, Some(*n as f64 / paths.len() as f64))?;
                drop(n);
                Ok((bytes, Part { file: file_name(path), table }))
            })
            .collect();
        let mut parts = Vec::with_capacity(paths.len());
        let mut bytes = 0;
        for r in read {
            let (b, part) = r?;
            bytes += b;
            parts.push(part);
        }
        Ok((parts, bytes))
    }

    /// Lee y une varias planillas con lo que MIO sugiere.
    pub fn open_many(paths: &[&Path], progress: &Progress) -> Result<Sheet, String> {
        let (parts, bytes) = Sheet::read_parts(paths, progress)?;
        Raw::from_parts(parts, bytes, &Choices::default()).into_sheet(&[], progress)
    }

    /// Las filas que cumplen `conditions`, como una planilla más: con su propio perfil, y el filtro en
    /// el nombre, así lo dicen la pantalla, el informe y el mail. La limpieza es la de toda la planilla:
    /// sus frases siguen, pero los números de filas y vacíos serían de otra tabla.
    pub fn filtered(&self, conditions: &[Condition]) -> Result<Sheet, String> {
        let rows = matching(self, conditions)?;
        if rows.is_empty() {
            return Err("Ninguna fila cumple ese filtro.".into());
        }
        let frame = self.frame.select(&rows);
        let report = Report { original_rows: rows.len(), duplicates_removed: 0, duplicates_kept: 0, rows_dropped: 0, nulls_detected: Default::default(), imputed: Default::default(), filled_rows: self.report.keep_filled(&rows), ..self.report.clone() };
        let profile = profile(&frame);
        Ok(Sheet { file: format!("{} · solo {}", self.file, label(conditions)), bytes: self.bytes, source: self.source.clone(), frame, report, profile, overview: OnceLock::new(), fields: OnceLock::new(), problems: OnceLock::new() })
    }

    /// Lo que se sale de lo normal en todas las filas (`problems.rs`).
    pub fn problems(&self) -> &[Problem] {
        &self.found().problems
    }

    fn found(&self) -> &problems::Found {
        self.problems.get_or_init(|| problems::find(self))
    }

    /// La vista general (`overview.rs`).
    pub fn overview(&self) -> &Value {
        self.overview.get_or_init(|| overview(self))
    }

    /// Lo que se puede elegir de cada columna (`explore::fields`).
    pub fn fields(&self) -> &Value {
        self.fields.get_or_init(|| fields(self))
    }

    /// Las columnas de la persona (sin las auxiliares que agrega la limpieza, que empiezan con `_`).
    pub fn columns(&self) -> impl Iterator<Item = &Col> {
        self.frame.cols.iter().filter(|c| !c.name.starts_with('_'))
    }

    /// Los valores de una columna numérica (vacío = NaN); `None` si la columna no lo es.
    fn numbers(&self, name: &str) -> Option<Vec<f64>> {
        if self.profile.kind(name) != Some(NUMERIC) {
            return None;
        }
        self.frame.col(name)?.numbers().map(|v| v.into_owned())
    }

    /// La suma de una columna numérica (sin los vacíos); `None` si la columna no lo es.
    pub fn total(&self, name: &str) -> Option<f64> {
        Some(self.numbers(name)?.iter().filter(|x| !x.is_nan()).sum())
    }

    /// Qué se analiza, como `_resolve_target`: la columna pedida (sin importar mayúsculas), si no la
    /// primera sugerida, si no la primera numérica, si no la primera que no es una fecha.
    pub fn target(&self, requested: Option<&str>) -> String {
        let numeric = self.profile.of_kind(NUMERIC);
        if let Some(want) = requested.map(|t| t.trim().to_lowercase()) {
            let same = |c: &&String| c.trim().to_lowercase() == want;
            let all: Vec<String> = self.frame.cols.iter().map(|c| c.name.clone()).collect();
            if let Some(c) = numeric.iter().find(same).or_else(|| all.iter().find(same)) {
                return c.clone();
            }
        }
        let not_date = || self.columns().map(|c| &c.name).find(|c| self.profile.kind(c) != Some(DATE));
        self.profile.suggested_targets.first().or(numeric.first()).or_else(not_date).unwrap_or(&self.frame.cols[0].name).clone()
    }

    /// Lo que se puede analizar, para elegirlo antes del primer análisis: las columnas con números (las
    /// que sugiere MIO primero, en su orden) y después las categorías. De cada una, cuántos valores
    /// distintos tiene; de las numéricas, el total y, si hay fecha, la suma de cada mes (los
    /// últimos `MONTHS`; con menos de tres meses, nada).
    pub fn choices(&self) -> Value {
        const MONTHS: usize = 24;
        let p = &self.profile;
        let months: Option<Vec<Option<i64>>> = p.of_kind(DATE).first().and_then(|d| match &self.frame.col(d)?.data {
            Data::Time(t) => Some(t.iter().map(|x| x.map(|ns| month_start(ns.div_euclid(DAY_NS)))).collect()),
            _ => None,
        });
        let numeric = p.of_kind(NUMERIC);
        let categories = p.of_kind(CATEGORICAL);
        let order = p.suggested_targets.iter().chain(numeric.iter().filter(|c| !p.suggested_targets.contains(c))).chain(categories.iter());
        let columns: Vec<Value> = order
            .filter_map(|name| {
                let c = p.columns.iter().find(|c| &c.name == name)?;
                let mut out = json!({ "nombre": name, "tipo": c.kind, "distintos": c.n_unique, "sugerida": p.suggested_targets.contains(name) });
                if let Some(v) = self.numbers(name) {
                    out["total"] = json!(self.total(name));
                    if let Some(m) = &months {
                        let mut by_month = std::collections::BTreeMap::new();
                        for (month, x) in m.iter().zip(v.iter()) {
                            if let (Some(month), false) = (month, x.is_nan()) {
                                *by_month.entry(*month).or_insert(0.0) += x;
                            }
                        }
                        let sums: Vec<f64> = by_month.into_values().collect();
                        if sums.len() >= 3 {
                            out["meses"] = json!(sums[sums.len().saturating_sub(MONTHS)..]);
                        }
                    }
                }
                Some(out)
            })
            .collect();
        json!(columns)
    }

    /// Las filas donde `column` vale alguno de `values`, para ver de dónde sale un hallazgo ("Dónde está
    /// la diferencia"): de cada valor, cuántas filas son, la suma de `target` (si es numérica) y las
    /// primeras `limit`. Los valores se comparan como texto, como los muestran los gráficos (un 7.0 es "7").
    pub fn rows_where(&self, column: &str, values: &[String], target: &str, limit: usize) -> Result<Value, String> {
        let col = self.frame.col(column).ok_or_else(|| format!("La planilla no tiene la columna {column}."))?;
        let shown: Vec<&Col> = self.columns().collect();
        let sums = self.numbers(target);
        let groups: Vec<Value> = values
            .iter()
            .map(|value| {
                let rows: Vec<usize> = (0..self.frame.rows()).filter(|&i| cell_text(col, i) == *value).collect();
                let sum = sums.as_ref().map(|v| rows.iter().map(|&i| v[i]).filter(|x| !x.is_nan()).sum::<f64>());
                let sample: Vec<Vec<Value>> = rows.iter().take(limit).map(|&i| shown.iter().map(|c| cell(c, i)).collect()).collect();
                json!({ "valor": value, "filas": rows.len(), "suma": sum, "muestra": sample })
            })
            .collect();
        Ok(json!({ "columna": column, "objetivo": target, "columnas": shown.iter().map(|c| &c.name).collect::<Vec<_>>(), "grupos": groups }))
    }

    /// El pronóstico (con la guerra de modelos) de `value` a lo largo de `date`.
    fn forecast(&self, date: &str, value: &str) -> Value {
        let (Some(Data::Time(t)), Some(values)) = (self.frame.col(date).map(|c| &c.data), self.numbers(value)) else {
            return json!({ "chart_data": null, "metrics": {} });
        };
        let days: Vec<f64> = t.iter().map(|x| x.map_or(f64::NAN, |ns| ns.div_euclid(DAY_NS) as f64)).collect();
        // En la planilla un monto vacío queda vacío, pero la fila es una venta que pasó: para la serie se completa
        // con la mediana, que la deja más cerca de lo real que sacarla (`desktop/MEDICIONES.md`, 29/11/2026).
        let med = median(values.clone());
        let values: Vec<f64> = values.into_iter().map(|x| if x.is_nan() { med } else { x }).collect();
        // Si la predicción falla con una serie que nadie previó, se pierde la predicción, no todo el análisis.
        std::panic::catch_unwind(|| run_forecast(&days, &values, value, HORIZON))
            .unwrap_or_else(|_| json!({ "chart_data": null, "metrics": { "error": "No pude armar la predicción con esta serie." } }))
    }

    /// Los números clave de `target` (`kpis`): registros, columnas y, si es numérica, total, promedio,
    /// máximo y mínimo, sumados como pandas (enteros exactos; decimales con la suma de numpy).
    fn kpis(&self, target: &str) -> Value {
        let p = &self.profile;
        let mut kpis = json!({ "Registros": count_label(p.n_rows), "Columnas": self.columns().count() });
        let Some(v) = self.numbers(target).map(|v| v.into_iter().filter(|x| !x.is_nan()).collect::<Vec<f64>>()).filter(|v| !v.is_empty()) else {
            return kpis;
        };
        let col = self.frame.col(target).expect("columna del perfil");
        let sum = if matches!(col.data, Data::Int(_)) { v.iter().sum::<f64>() } else { np_sum(&v) };
        let mean = np_sum(&v) / v.len() as f64;
        kpis["Total"] = json!(format_number(sum));
        kpis["Promedio"] = json!(format_number(mean));
        kpis["Maximo"] = json!(format_number(v.iter().copied().fold(f64::NEG_INFINITY, f64::max)));
        kpis["Minimo"] = json!(format_number(v.iter().copied().fold(f64::INFINITY, f64::min)));
        kpis
    }

    /// El análisis completo de `requested` (o de lo que sugiere el perfil), con el formato de la web,
    /// avisando cada etapa.
    pub fn analysis(&self, requested: Option<&str>, progress: &Progress) -> Result<Value, String> {
        let target = self.target(requested);
        let p = &self.profile;
        let numeric = p.of_kind(NUMERIC);
        let dates = p.of_kind(DATE);
        let numeric_target = numeric.contains(&target);
        let rows = model_rows(self.frame.rows());

        progress.report(Stage::Charts, None)?;
        let charts = auto_charts(&self.frame, p, &target, &self.report.imputed);

        progress.report(Stage::Drivers, None)?;
        let drivers = if numeric_target {
            let others: Vec<String> = numeric.iter().filter(|c| **c != target).cloned().collect();
            feature_importance(&self.frame, &rows, &target, &others)
        } else {
            json!({ "chart_importance": null, "chart_shap": null, "metrics": {} })
        };

        progress.report(Stage::Anomalies, None)?;
        let types: Vec<(String, &str)> = p.columns.iter().map(|c| (c.name.clone(), c.kind)).collect();
        let mut odd = anomalies(&self.frame, &rows, &numeric, numeric_target.then_some(target.as_str()), dates.first().map(String::as_str), &types, self.found());
        problems::merge(self, &mut odd, self.problems());

        progress.report(Stage::Groups, None)?;
        let groups = if numeric.len() >= 2 {
            segments(&self.frame, &rows, &numeric[..numeric.len().min(6)], Some(target.as_str()))
        } else {
            json!({ "scatter_data": null, "radar_data": null, "metrics": {} })
        };

        progress.report(Stage::Forecast, None)?;
        let forecast = match (dates.first(), numeric_target) {
            (Some(d), true) => self.forecast(d, &target),
            _ => json!({ "chart_data": null, "metrics": {} }),
        };

        Ok(json!({
            "filename": self.file,
            "target_col": target,
            "profile": p.to_json(),
            "cleaning_report": {
                "actions": self.report.actions,
                "duplicates_removed": self.report.duplicates_removed,
                "nulls_imputed": self.report.imputed,
            },
            "kpis": self.kpis(&target),
            "charts": charts,
            "forecast": forecast,
            "feature_importance": drivers,
            "anomalies": odd,
            "segmentation": groups,
            "variation": variation(self, &target),
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Varias planillas se leen a la vez, pero quedan en el orden elegido, el avance es el de todas
    /// juntas (siempre para adelante) y, si una falla, se dice cuál.
    #[test]
    fn lee_varias_a_la_vez_en_orden() {
        let dir = std::env::temp_dir().join("mio_read_parts_test");
        std::fs::create_dir_all(&dir).unwrap();
        let paths: Vec<_> = (1..=6).map(|m| {
            let p = dir.join(format!("ventas_{m:02}.csv"));
            let rows: String = (0..200).map(|i| format!("{:02}/{m:02}/2025;{}\n", i % 28 + 1, i * m)).collect();
            std::fs::write(&p, format!("fecha;ventas\n{rows}")).unwrap();
            p
        }).collect();
        let refs: Vec<&Path> = paths.iter().map(|p| p.as_path()).collect();
        let seen = std::sync::Mutex::new(Vec::new());
        let tell = |_: Stage, done: Option<f64>| seen.lock().unwrap().push(done.unwrap_or(0.0));
        let (parts, bytes) = Sheet::read_parts(&refs, &Progress::new(&tell)).unwrap();
        let files: Vec<_> = parts.iter().map(|p| p.file.as_str()).collect();
        assert_eq!(files, ["ventas_01.csv", "ventas_02.csv", "ventas_03.csv", "ventas_04.csv", "ventas_05.csv", "ventas_06.csv"]);
        assert_eq!(bytes, paths.iter().map(|p| std::fs::metadata(p).unwrap().len() as usize).sum::<usize>());
        let seen = seen.into_inner().unwrap();
        assert!(seen.windows(2).all(|w| w[0] <= w[1]), "{seen:?}");
        assert_eq!(seen.last(), Some(&1.0));
        let missing = dir.join("no_esta.csv");
        let err = Sheet::read_parts(&[refs[0], missing.as_path(), refs[1]], &Progress::NONE).err().unwrap();
        assert!(err.contains("no_esta.csv"), "{err}");
    }

    /// Montos argentinos como texto, una fila duplicada y una celda "s/d": la planilla sale limpia,
    /// el análisis elige las ventas, trae los gráficos y el pronóstico corre la competencia.
    #[test]
    fn abre_limpia_y_analiza() {
        let dir = std::env::temp_dir().join("mio_sheet_test");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("ventas.csv");
        let mut csv = String::from("fecha;ventas;id_venta;sucursal\n");
        for i in 0..150 {
            let (d, m) = (i % 28 + 1, i / 28 + 1);
            let monto = if i == 7 { "s/d".to_string() } else { format!("$ {},{:02}", 200 + i * 2 + (i % 7) * 10, i % 100) };
            csv.push_str(&format!("{:02}/{:02}/2024;{};C{:04};{}\n", d, m, monto, 1000 + i, if i % 2 == 0 { "Norte" } else { "Sur" }));
        }
        csv.push_str("01/01/2024;$ 200,00;C1000;Norte\n");
        std::fs::write(&path, csv).unwrap();
        let s = Sheet::open(&path, None, &Progress::NONE).unwrap();
        assert_eq!(s.frame.rows(), 150);
        assert_eq!(s.report.duplicates_removed, 1);
        let a = s.analysis(None, &Progress::NONE).unwrap();
        assert_eq!(a["target_col"], "ventas");
        assert!(a["cleaning_report"]["actions"].as_array().unwrap().iter().any(|x| x.as_str().unwrap().contains("duplicadas")));
        assert!(a["charts"].as_array().unwrap().iter().any(|c| c["chart_id"] == "time_evo"));
        // Ventas al azar: compiten los modelos, y si ninguno le gana a lo obvio, se dice en lugar de mostrar uno.
        let m = &a["forecast"]["metrics"];
        assert!(m["competencia"]["ranking"].as_array().unwrap().len() >= 3, "{m}");
        assert!(m["error"].is_null() || a["forecast"]["chart_data"].is_null(), "{m}");
        assert_eq!(s.analysis(Some("VENTAS"), &Progress::NONE).unwrap()["target_col"], "ventas");

        // Para elegir: las ventas primero (sugeridas), con su total repartido en los meses; la
        // sucursal como categoría; el código de la venta, no.
        let choices = s.choices();
        let c = choices.as_array().unwrap();
        assert_eq!((&c[0]["nombre"], &c[0]["sugerida"]), (&json!("ventas"), &json!(true)));
        let months: f64 = c[0]["meses"].as_array().unwrap().iter().map(|m| m.as_f64().unwrap()).sum();
        assert!((months - c[0]["total"].as_f64().unwrap()).abs() < 1e-6 && c[0]["meses"].as_array().unwrap().len() == 6, "{}", c[0]);
        assert!(c.iter().any(|x| x["nombre"] == "sucursal" && x["tipo"] == CATEGORICAL && x["total"].is_null()));
        assert!(c.iter().all(|x| x["nombre"] != "id_venta"));

        // De dónde sale "Dónde está la diferencia": las filas de cada sucursal, con su suma.
        let r = s.rows_where("sucursal", &["Norte".into(), "Oeste".into()], "ventas", 3).unwrap();
        let (norte, oeste) = (&r["grupos"][0], &r["grupos"][1]);
        assert_eq!((&norte["filas"], norte["muestra"].as_array().unwrap().len()), (&json!(75), 3));
        let all: f64 = s.total("ventas").unwrap();
        let sur = s.rows_where("sucursal", &["Sur".into()], "ventas", 0).unwrap()["grupos"][0]["suma"].as_f64().unwrap();
        assert!((norte["suma"].as_f64().unwrap() + sur - all).abs() < 1e-6, "las dos sucursales suman el total");
        assert_eq!((&oeste["filas"], &oeste["suma"]), (&json!(0), &json!(0.0)), "un valor que no está: cero filas");
        assert!(s.rows_where("region", &[], "ventas", 3).is_err());
    }

    /// Un archivo que no va a entrar en memoria se corta antes de leerlo, y dice qué hacer.
    #[test]
    fn un_archivo_demasiado_grande_se_dice_antes_de_leerlo() {
        let path = std::env::temp_dir().join("mio_sheet_grande.json");
        std::fs::write(&path, "[{\"a\": 1}, {\"a\": 2}]").unwrap();
        assert!(fits(&path, 1_000).is_ok());
        let e = fits(&path, 5).unwrap_err();
        assert!(e.contains("mio_sheet_grande.json") && e.contains("CSV"), "{e}");
        assert!(fits(Path::new("/no/existe.json"), 5).is_ok(), "si no está, lo dice el lector");
    }

    /// Abrir y analizar avisan las etapas en orden, y la lectura avanza hasta el final del archivo.
    #[test]
    fn avisa_por_donde_va() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden/csv_analisis/ventas_semanales.csv");
        let seen = std::sync::Mutex::new(Vec::new());
        let listener = |stage: Stage, done: Option<f64>| seen.lock().unwrap().push((stage, done));
        let progress = Progress::new(&listener);
        let s = Sheet::open(&path, None, &progress).unwrap();
        s.analysis(None, &progress).unwrap();
        let seen = seen.into_inner().unwrap();
        let mut stages: Vec<Stage> = seen.iter().map(|(s, _)| *s).collect();
        stages.dedup();
        assert_eq!(stages, [Stage::Reading, Stage::Cleaning, Stage::Charts, Stage::Drivers, Stage::Anomalies, Stage::Groups, Stage::Forecast]);
        assert_eq!(seen.iter().filter_map(|(s, d)| (*s == Stage::Reading).then_some(*d)).next_back(), Some(Some(1.0)));
    }

    /// Un Excel con título y filas vacías arriba: toma el encabezado real y las fechas como fechas.
    #[test]
    fn abre_un_excel_con_titulo_arriba() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden/xlsx/titulo_corrido.xlsx");
        let s = Sheet::open(&path, None, &Progress::NONE).unwrap();
        assert!(matches!(&s.source, Source::Book { sheets, sheet } if sheet == "Sheet" && sheets == &["Sheet", "otra"]));
        // La otra hoja tiene solo un encabezado; una que no existe se avisa.
        assert!(Sheet::open(&path, Some("otra"), &Progress::NONE).is_err_and(|e| e.contains("no tiene datos")));
        assert!(Sheet::open(&path, Some("ventas 2023"), &Progress::NONE).is_err_and(|e| e.contains("no tiene una hoja")));
        assert_eq!(s.columns().map(|c| c.name.as_str()).collect::<Vec<_>>(), ["fecha", "ventas", "region"]);
        assert_eq!(s.profile.of_kind(DATE), ["fecha"]);
        assert_eq!(s.target(None), "ventas");
    }

    /// Tres planillas: dos meses con las mismas columnas (se apilan) y los clientes (se cruzan).
    #[test]
    fn varias_planillas_se_unen_y_se_analizan_como_una() {
        let dir = std::env::temp_dir().join("mio_sheet_varias_test");
        std::fs::create_dir_all(&dir).unwrap();
        let (enero, febrero, clientes) = (dir.join("enero.csv"), dir.join("febrero.csv"), dir.join("clientes.csv"));
        std::fs::write(&enero, "fecha;cliente_id;ventas\n01/01/2025;1;$ 1.200,50\n02/01/2025;2;$ 980,00\n").unwrap();
        std::fs::write(&febrero, "fecha;cliente_id;ventas\n01/02/2025;1;$ 700,00\n02/02/2025;3;$ 50,00\n").unwrap();
        std::fs::write(&clientes, "id,segmento\n1,Mayorista\n2,Minorista\n").unwrap();
        let s = Sheet::open_many(&[clientes.as_path(), enero.as_path(), febrero.as_path()], &Progress::NONE).unwrap();
        assert_eq!(s.file, "enero.csv y 2 más");
        let Source::Combined(steps) = &s.source else { panic!("tienen que quedar unidas") };
        assert_eq!(steps.len(), 2, "{steps:?}");
        let a = s.analysis(None, &Progress::NONE).unwrap();
        assert_eq!(a["profile"]["n_rows"], 4, "ninguna venta se pierde, ni la del cliente 3 que no está en clientes.csv");
        assert_eq!(a["target_col"], "ventas");
        let names: Vec<&str> = s.columns().map(|c| c.name.as_str()).collect();
        assert!(names.contains(&"segmento") && names.contains(&"archivo"), "{names:?}");
    }
}
