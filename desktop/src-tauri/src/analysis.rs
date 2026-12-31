//! Abrir y analizar: lo guardado si sigue valiendo; si no, leer, analizar, decir qué cambió desde la vez
//! anterior y guardarlo (`projects.rs`). Lo que recibe la pantalla sale de acá.

use crate::projects::Projects;
use crate::session::{in_background, load, logged, prepare, untouched, Current, Filtered, Loaded, Open, Untouched};
use mio_engine::changes::{self, compare};
use mio_engine::review::{review, worth_a_look};
use mio_engine::sheet::{Sheet, Source};
use serde_json::{json, Value};
use std::time::Instant;
use tauri::{AppHandle, Emitter, Manager};

/// Lo que sabe la app del archivo: su tamaño, las filas de título salteadas, en un Excel sus hojas y
/// la que se leyó, con varias planillas qué se hizo con cada una (`combinado`) y, de una base, si se
/// cortó en el tope y lo que no se pudo leer (`base`).
fn facts(s: &Sheet) -> Value {
    let (skipped, sheets, sheet, combined) = match &s.source {
        Source::Csv(f) => (f.skiprows, Vec::new(), None, Vec::new()),
        Source::Book { sheets, sheet } => (0, sheets.clone(), Some(sheet.clone()), Vec::new()),
        Source::Typed | Source::Base { .. } => (0, Vec::new(), None, Vec::new()),
        Source::Combined(steps) => (0, Vec::new(), None, steps.iter().map(|s| s.json()).collect()),
    };
    let base = match &s.source {
        Source::Base { truncated, limit, notes } => json!({ "cortada": truncated, "tope": limit, "avisos": notes }),
        _ => Value::Null,
    };
    json!({ "bytes": s.bytes, "filas_titulo": skipped, "hojas": sheets, "hoja": sheet, "combinado": combined, "base": base })
}

/// El análisis (con el formato de la web), el total de lo que se analizó (si es numérico, para
/// comparar con la próxima vez: `changes.rs`), lo que tardó y lo que sabe la app del archivo.
fn opened(s: &Sheet, analysis: Value, secs: f64) -> Value {
    let mut out = facts(s);
    out["total"] = json!(analysis["target_col"].as_str().and_then(|t| s.total(t)));
    out["analisis"] = analysis;
    out["segundos"] = json!(secs);
    out
}

/// La planilla leída y limpia, para elegir qué analizar: su nombre, filas, columnas y calidad, lo que
/// se puede analizar (`Sheet::choices`), cuántos arreglos conviene revisar y lo que sabe la app del archivo.
fn choosing(s: &Sheet) -> Value {
    let mut out = facts(s);
    out["nombre"] = json!(s.file);
    out["filas"] = json!(s.profile.n_rows);
    out["n_columnas"] = json!(s.columns().count());
    out["calidad"] = json!(s.profile.quality_score);
    out["columnas"] = s.choices();
    out["para_revisar"] = json!(worth_a_look(s));
    out
}

/// Lo guardado, marcado como tal para que la pantalla lo diga.
fn from_store(mut v: Value) -> Value {
    v["guardado"] = json!(true);
    v
}

/// Con el nombre que le puso la persona al proyecto, si le puso uno (la pantalla lo muestra en lugar del
/// archivo), y su id, para poder renombrarlo.
fn titled(mut v: Value, store: &Projects, current: &Current) -> Value {
    v["titulo"] = json!(store.title(&current.origin));
    v["proyecto"] = json!(current.origin.id());
    v
}

/// Lee la planilla (si hace falta) y analiza `column`, en un hilo aparte, avisando el avance.
async fn analyze(app: AppHandle, current: Current, column: String) -> Result<(Loaded, Value), String> {
    in_background(app, move |app, progress| {
        let t = Instant::now();
        let sheet = load(app, &current, progress)?;
        let active = sheet.active(app, &current)?;
        let mut out = opened(&active, active.analysis(Some(&column), progress)?, t.elapsed().as_secs_f64());
        if let Some(f) = &current.filter {
            out["filtro"] = json!({ "condiciones": f.conditions, "filas": active.frame.rows(), "filas_total": sheet.sheet.frame.rows() });
        }
        Ok((sheet, out))
    })
    .await
}

/// Muestra lo guardado de `column` si la planilla no cambió; si no, la analiza (con lo que cambió desde
/// el análisis anterior de esa columna, si lo hay) y lo guarda. Con un filtro no se guarda nada: el
/// proyecto es la planilla entera.
pub async fn show(app: AppHandle, current: Current, column: String, open: &Open, store: &Projects) -> Result<Value, String> {
    if current.filter.is_some() {
        let (sheet, out) = analyze(app, current.clone(), column).await?;
        let out = titled(out, store, &current);
        open.set(Current { loaded: Some(sheet), ..current });
        return Ok(out);
    }
    if let Some(v) = store.cached(&current.origin, &column) {
        open.set(current.clone());
        prepare(&app, &current);
        return Ok(titled(from_store(v), store, &current));
    }
    let (sheet, mut out) = analyze(app.clone(), current.clone(), column.clone()).await?;
    if let Some((before, since)) = store.before(&current.origin, &column) {
        out["cambios"] = compare(&before, &out, since);
    }
    // De una base no queda nada en la compu: se guarda solo el resumen para decir qué cambió la próxima vez.
    let kept = if current.origin.is_base() { changes::summary(&out) } else { out.clone() };
    // Si no se puede guardar (disco lleno, sin permiso), lo analizado se muestra igual y la pantalla lo avisa.
    if let Err(e) = logged("guardar", store.save(&current.origin, sheet.stamp, &column, &kept).map_err(|e| format!("No pude guardar el proyecto: {e}"))) {
        out["sin_guardar"] = json!(e);
    }
    let out = titled(out, store, &current);
    let current = Current { loaded: Some(sheet), ..current };
    open.set(current.clone());
    prepare(&app, &current);
    Ok(out)
}

/// Al abrir: si el proyecto está guardado y ningún archivo cambió, lo último que se miró, sin leer la
/// planilla (`{listo}`). Si se calculó con otra versión de MIO, lo mismo, marcado `desactualizado`: se
/// recalcula cuando la persona lo pide. De una base, antes de consultarla de nuevo se pregunta
/// (`{consultar}`: qué se miró, cuándo y cuántas filas). Si la planilla cambió (el mes nuevo), lo mismo
/// analizado de nuevo, con lo que cambió; si es la primera vez, la lee y la limpia, y la pantalla pregunta
/// qué analizar (`{elegir}`).
pub async fn start(app: AppHandle, current: Current, open: &Open, store: &Projects) -> Result<Value, String> {
    app.state::<Untouched>().forget();
    let current = Current { origin: store.as_cleaned(current.origin), ..current };
    if let Some(v) = store.last(&current.origin) {
        open.set(current.clone());
        prepare(&app, &current);
        return Ok(json!({ "listo": titled(from_store(v), store, &current) }));
    }
    if let Some(mut v) = store.outdated(&current.origin) {
        // Sin preparar nada en segundo plano: leer la planilla es justo lo que la persona puede no querer ahora.
        open.set(current.clone());
        v["desactualizado"] = json!(true);
        return Ok(json!({ "listo": titled(from_store(v), store, &current) }));
    }
    if let (true, Some(card)) = (current.origin.is_base(), store.card(&current.origin)) {
        open.set(current.clone());
        return Ok(json!({ "consultar": { "columna": card.analizado, "desde": card.saved_at, "filas": card.filas, "nombre": card.titulo.unwrap_or(card.name) } }));
    }
    if let Some(column) = store.analyzed(&current.origin) {
        // La pantalla dice por qué vuelve a analizar algo que ya estaba guardado.
        if let Some(why) = store.stale(&current.origin) {
            let _ = app.emit("motivo", why);
        }
        return Ok(json!({ "listo": show(app, current, column, open, store).await? }));
    }
    ask(app, current, open).await
}

/// Lee y limpia la planilla y devuelve lo que se puede analizar, para que la pantalla lo pregunte (`{elegir}`).
async fn ask(app: AppHandle, current: Current, open: &Open) -> Result<Value, String> {
    let reading = current.clone();
    let sheet = in_background(app.clone(), move |app, progress| load(app, &reading, progress)).await?;
    let out = json!({ "elegir": choosing(&sheet.sheet) });
    let current = Current { loaded: Some(sheet), ..current };
    open.set(current.clone());
    prepare(&app, &current);
    Ok(out)
}

/// Cada arreglo de la limpieza de lo abierto, con cuánto mueve el total de `target` (`review.rs`). `changed` es lo
/// que se está probando; sin eso, lo elegido hasta ahora. No cambia nada hasta `clean_as`.
pub async fn review_cleaning(app: AppHandle, changed: Option<Vec<String>>, target: Option<String>, open: &Open) -> Result<Value, String> {
    let origin = open.current()?.origin;
    let changed = changed.unwrap_or_else(|| origin.changed().to_vec());
    in_background(app, move |app, progress| review(untouched(app, &origin, progress)?.as_ref(), &changed, target.as_deref(), progress)).await
}

/// Limpia lo abierto con lo elegido y lo analiza de nuevo (`{listo}`) o, si todavía no se analizó nada (`column`
/// vacía), vuelve a preguntar qué analizar (`{elegir}`). Si había un filtro, se saca: era sobre la otra limpieza.
pub async fn clean_as(app: AppHandle, changed: Vec<String>, column: Option<String>, open: &Open, store: &Projects) -> Result<Value, String> {
    let current = Current::new(open.current()?.origin.cleaned_as(changed));
    match column {
        Some(column) => Ok(json!({ "listo": show(app, current, column, open, store).await? })),
        None => ask(app, current, open).await,
    }
}

/// Se queda con las filas que cumplen `conditions` (sin ninguna, con toda la planilla) y analiza `column` sobre ellas.
pub async fn apply_filter(app: AppHandle, conditions: Vec<Value>, column: String, open: &Open, store: &Projects) -> Result<Value, String> {
    let current = open.current()?;
    if conditions.is_empty() {
        return show(app, Current { filter: None, ..current }, column, open, store).await;
    }
    let reading = current.clone();
    let (sheet, filtered) = in_background(app.clone(), move |app, progress| {
        let sheet = load(app, &reading, progress)?;
        let filtered = Filtered::new(conditions, &sheet)?;
        Ok((sheet, filtered))
    })
    .await?;
    show(app, Current { loaded: Some(sheet), filter: Some(filtered), ..current }, column, open, store).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use mio_engine::progress::Progress;

    /// Lo que recibe la pantalla (`src/pages/EscritorioPage.tsx`): el análisis y los datos del archivo.
    #[test]
    fn la_pantalla_recibe_el_analisis_y_el_archivo() {
        let dir = std::env::temp_dir().join("mio_desktop_test");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("ventas.csv");
        std::fs::write(&path, "fecha;ventas;sucursal\n01/01/2024;$ 1.200,50;Norte\n02/01/2024;$ 980,00;Sur\n03/01/2024;s/d;Norte\n").unwrap();
        let s = Sheet::open(&path, None, &Progress::NONE).unwrap();
        let out = opened(&s, s.analysis(None, &Progress::NONE).unwrap(), 0.5);
        assert_eq!(out["analisis"]["target_col"], "ventas", "{out}");
        assert_eq!(out["analisis"]["filename"], "ventas.csv");
        assert!(out["bytes"].as_u64().unwrap() > 0);
        assert_eq!(out["filas_titulo"], 0);
        assert_eq!(out["hojas"], json!([]));
        assert_eq!(out["combinado"], json!([]));
        assert_eq!(from_store(out)["guardado"], true);
        // Antes del primer análisis, lo que se puede elegir.
        let c = choosing(&s);
        assert_eq!((&c["nombre"], &c["filas"], &c["n_columnas"]), (&json!("ventas.csv"), &json!(3), &json!(3)));
        assert_eq!(c["columnas"][0]["nombre"], "ventas");
    }
}
