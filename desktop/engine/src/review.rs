//! Revisar la limpieza antes de analizar: cada arreglo que hizo MIO, a cuántas filas toca, cuánto mueve el total
//! y si la persona lo dejó o lo deshizo. El total que se compara es el de una columna de números: como viene en el
//! archivo (sin ningún arreglo), como queda ahora y como quedaría con cada arreglo al revés.
//!
//! Nada se estima: cada total sale de limpiar de nuevo la planilla leída (`Raw`) con esa elección.

use crate::clean::{Fix, NUMERIC, UNTOUCHED};
use crate::progress::Progress;
use crate::sheet::{Raw, Sheet};
use rayon::prelude::*;
use serde_json::{json, Value};

/// Desde cuántas filas se prueba un arreglo por vez: a la vez son varias copias de la planilla en memoria.
const MANY_ROWS: usize = 500_000;

/// Qué arreglo es y de qué columna: "variantes:pago" es `("variantes", Some("pago"))`.
fn parts(id: &str) -> (&str, Option<&str>) {
    id.split_once(':').map_or((id, None), |(kind, column)| (kind, Some(column)))
}

/// Si un arreglo puede mover el total de `target`: los que sacan filas, y los que completan esa columna.
fn moves(id: &str, target: &str) -> bool {
    match parts(id) {
        ("totales" | "repetidas" | "iguales", _) => true,
        ("deducir" | "descuento", column) => column == Some(target),
        _ => false,
    }
}

/// Cuántas filas quedan y cuánto suma `target`.
fn sums(s: &Sheet, target: Option<&str>) -> Value {
    json!({ "filas": s.frame.rows(), "total": target.and_then(|t| s.total(t)) })
}

/// La limpieza de `raw` con lo que la persona cambió (`changed`), mirando el total de `target` (si no se pide
/// ninguna, la que se analizaría primero).
pub fn review(raw: &Raw, changed: &[String], target: Option<&str>, progress: &Progress) -> Result<Value, String> {
    let quiet = progress.silent();
    let cleaned = |changed: &[String]| raw.clone().into_sheet(changed, &quiet);
    let now = cleaned(changed)?;
    // Una categoría no suma nada: se mira el número que MIO sugiere.
    let numeric = |c: &String| now.profile.kind(c) == Some(NUMERIC);
    let column = Some(now.target(target)).filter(numeric).or_else(|| Some(now.target(None)).filter(numeric));
    let target = column.as_deref();

    // Cada arreglo que puede mover el total, al revés de como está; y primero de todo, el archivo sin tocar.
    let fixes = &now.report.fixes;
    let tried: Vec<&Fix> = fixes.iter().filter(|f| target.is_some_and(|t| moves(&f.id, t))).collect();
    let flipped = |id: &String| -> Vec<String> {
        let mut c: Vec<String> = changed.iter().filter(|x| *x != id).cloned().collect();
        if c.len() == changed.len() {
            c.push(id.clone());
        }
        c
    };
    let elections: Vec<Vec<String>> = std::iter::once(vec![UNTOUCHED.to_string()]).chain(tried.iter().map(|f| flipped(&f.id))).collect();
    let measure = |c: &Vec<String>| cleaned(c).map(|s| sums(&s, target));
    let totals: Vec<Value> = if raw.table.rows() > MANY_ROWS {
        elections.iter().map(measure).collect::<Result<_, _>>()?
    } else {
        elections.par_iter().map(measure).collect::<Result<_, _>>()?
    };

    let listed: Vec<Value> = fixes.iter().map(|f| {
        let (kind, column) = parts(&f.id);
        let otherwise = tried.iter().position(|t| t.id == f.id).map(|i| &totals[i + 1]);
        json!({ "id": f.id, "tipo": kind, "columna": column, "cuantas": f.count, "hecho": f.done, "texto": f.text, "ejemplos": f.examples, "al_reves": otherwise })
    }).collect();
    Ok(json!({
        "columna": target,
        "columnas": now.profile.of_kind(NUMERIC),
        "archivo": totals[0],
        "ahora": sums(&now, target),
        "arreglos": listed,
        "otros": now.report.actions.iter().filter(|a| !fixes.iter().any(|f| f.text == **a)).collect::<Vec<_>>(),
        "cambios": changed,
    }))
}

/// Cuántos de los arreglos pueden mover un total: si hay alguno, conviene revisarlos antes de analizar.
pub fn worth_a_look(s: &Sheet) -> usize {
    s.report.fixes.iter().filter(|f| matches!(parts(&f.id).0, "totales" | "repetidas" | "iguales" | "deducir" | "descuento" | "ilegibles")).count()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::progress::Progress;

    fn raw(name: &str, csv: &str) -> Raw {
        let dir = std::env::temp_dir().join("mio_revisar_limpieza_test");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(name);
        std::fs::write(&path, csv).unwrap();
        Raw::open(&path, None, &Progress::NONE).unwrap()
    }

    fn look(raw: &Raw, changed: &[&str]) -> Value {
        review(raw, &changed.iter().map(|c| c.to_string()).collect::<Vec<_>>(), Some("total"), &Progress::NONE).unwrap()
    }

    fn fix<'v>(v: &'v Value, id: &str) -> &'v Value {
        v["arreglos"].as_array().unwrap().iter().find(|f| f["id"] == id).unwrap_or_else(|| panic!("falta {id}: {v:#}"))
    }

    /// Un mes de un café: el ticket 7 está cargado dos veces, hay dos ventas iguales sin ticket y un total al pie.
    fn cafe() -> String {
        let mut csv = String::from("fecha,ticket,producto,total\n\
            2025-03-01,1,cafe,1500\n2025-03-01,2,cafe,1500\n2025-03-01,3,Café,900\n2025-03-01,4,té,900\n\
            2025-03-01,5,cafe,1500\n2025-03-01,6,cafe,900\n2025-03-01,7,té,1500\n2025-03-01,7,té,1500\n\
            2025-03-01,,cafe,1500\n2025-03-01,,cafe,1500\n");
        for ticket in 8..308 {
            csv += &format!("2025-03-{:02},{ticket},cafe,100\n", 2 + ticket % 28);
        }
        csv + "TOTAL,,,43200\n"
    }

    /// El total de MIO es la suma a mano, y deshaciendo cada arreglo se vuelve al total del archivo.
    #[test]
    fn deshaciendo_cada_arreglo_se_vuelve_al_total_del_archivo() {
        let raw = raw("cafe.csv", &cafe());
        let v = look(&raw, &[]);
        assert_eq!((&v["archivo"]["total"], &v["archivo"]["filas"]), (&json!(86_400.0), &json!(311)), "{v:#}");
        assert_eq!((&v["ahora"]["total"], &v["ahora"]["filas"]), (&json!(41_700.0), &json!(309)), "sin el TOTAL ni la repetida: {v:#}");
        assert_eq!(fix(&v, "totales")["al_reves"]["total"], 84_900.0);
        assert_eq!(fix(&v, "repetidas")["al_reves"]["total"], 43_200.0);
        let alike = fix(&v, "iguales");
        assert_eq!((&alike["hecho"], &alike["cuantas"], &alike["al_reves"]["total"]), (&json!(false), &json!(1), &json!(40_200.0)));
        let names = fix(&v, "variantes:producto");
        assert_eq!((&names["al_reves"], &names["ejemplos"]), (&Value::Null, &json!(["Café → cafe"])));

        let undone = look(&raw, &["totales", "repetidas"]);
        assert_eq!(undone["ahora"], undone["archivo"], "{undone:#}");
        assert_eq!(fix(&undone, "repetidas")["hecho"], false);
        let without = look(&raw, &["iguales"]);
        assert_eq!((&without["ahora"]["total"], &fix(&without, "iguales")["hecho"]), (&json!(40_200.0), &json!(true)));
    }

    /// Un monto que MIO dedujo vuelve a quedar vacío, y uno que no se pudo leer se dice cuál es.
    #[test]
    fn lo_deducido_se_deshace_y_lo_ilegible_se_muestra() {
        let mut csv = String::from("id,cantidad,precio,total\n");
        for i in 0..600 {
            let (n, price) = (1 + i % 17, 100 + (i % 7) * 10);
            let total = if i == 50 { String::new() } else if i == 90 { "a confirmar".into() } else { (n * price).to_string() };
            csv += &format!("{i},{n},{price},{total}\n");
        }
        let all: f64 = (0..600).map(|i| ((1 + i % 17) * (100 + (i % 7) * 10)) as f64).sum();
        let raw = raw("deducir.csv", &csv);
        let v = look(&raw, &[]);
        assert_eq!(v["ahora"]["total"], all, "las dos se despejan de cantidad por precio: {v:#}");
        assert_eq!(fix(&v, "ilegibles:total")["ejemplos"], json!(["a confirmar"]));
        let value = |i: i32| ((1 + i % 17) * (100 + (i % 7) * 10)) as f64;
        assert_eq!(fix(&v, "deducir:total")["al_reves"]["total"], all - value(50) - value(90));
        let undone = look(&raw, &["deducir:total"]);
        assert_eq!(undone["ahora"]["total"], v["archivo"]["total"]);
        assert_eq!(fix(&undone, "deducir:total")["cuantas"], 2);
    }

    /// Lo que se unificó y las fechas lejanas también se deshacen, aunque no muevan el total.
    #[test]
    fn lo_que_no_mueve_el_total_tambien_se_deshace() {
        let raw = raw("variantes.csv", &cafe());
        let names = |changed: &[String]| raw.clone().into_sheet(changed, &Progress::NONE).unwrap().frame.col("producto").unwrap().nunique();
        assert_eq!((names(&[]), names(&["variantes:producto".into()])), (2, 3));
    }
}
