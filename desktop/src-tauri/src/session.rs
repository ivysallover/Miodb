//! Lo abierto en la ventana: de dónde sale (`Origin`), la planilla ya leída y el filtro, y cómo se lee
//! (de a una, avisando el avance, cortando si se cancela), en un hilo aparte para no trabar la ventana.

use crate::bases::Bases;
use crate::origin::{stamp_of, Origin};
use crate::projects::{Projects, Stamp, View};
use mio_engine::combine::{Choices, Part};
use mio_engine::database::{self, Pick};
use mio_engine::explore::Condition;
use mio_engine::progress::{Progress, Stage, CANCELLED};
use mio_engine::sheet::{Raw, Sheet};
use serde_json::{json, Value};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use tauri::{AppHandle, Emitter, Manager};

/// Lo abierto: de dónde sale y, si ya se leyó, la planilla (al abrir un proyecto guardado no se lee hasta
/// que se pide otra columna).
#[derive(Clone)]
pub struct Current {
    pub origin: Origin,
    pub loaded: Option<Loaded>,
    /// Si se está mirando solo una parte: lo que todo lo demás (análisis, vista general, exportar) usa.
    pub filter: Option<Filtered>,
}

/// Una planilla leída y cómo estaban los archivos al leerla (`Origin::stamp`): si cambiaron (se agregó el
/// mes nuevo y se guardó), ya no sirve y se lee de nuevo.
#[derive(Clone)]
pub struct Loaded {
    pub sheet: Arc<Sheet>,
    pub stamp: Stamp,
}

impl Loaded {
    fn fresh(&self, origin: &Origin) -> bool {
        same(self.stamp, origin.stamp())
    }

    /// Lo que se está mirando: toda la planilla o, con un filtro, sus filas. Si la planilla se volvió a leer porque
    /// cambió, el filtro se arma de nuevo sobre lo nuevo.
    pub fn active(&self, app: &AppHandle, current: &Current) -> Result<Arc<Sheet>, String> {
        let Some(old) = &current.filter else { return Ok(self.sheet.clone()) };
        let filter = old.over(self)?;
        if filter.stamp != old.stamp {
            if let Some(c) = app.state::<Open>().get().as_mut().filter(|c| c.origin == current.origin) {
                if let Some(f) = c.filter.as_mut().filter(|f| f.conditions == old.conditions) {
                    *f = filter.clone();
                }
            }
        }
        Ok(filter.sheet)
    }
}

/// Si los archivos siguen como al leerlos. Si ahora no se pueden mirar (se movieron, se desconectó el disco),
/// sirve lo que ya se leyó.
fn same(read: Stamp, now: Stamp) -> bool {
    now.is_none() || read == now
}

/// Las filas que quedaron con un filtro, y las condiciones como las mandó la pantalla.
#[derive(Clone)]
pub struct Filtered {
    pub conditions: Vec<Value>,
    pub sheet: Arc<Sheet>,
    /// Cómo estaban los archivos de la planilla que se filtró.
    stamp: Stamp,
}

impl Filtered {
    pub fn new(conditions: Vec<Value>, loaded: &Loaded) -> Result<Filtered, String> {
        let parsed = conditions.iter().map(Condition::from_json).collect::<Result<Vec<_>, _>>()?;
        Ok(Filtered { sheet: Arc::new(loaded.sheet.filtered(&parsed)?), conditions, stamp: loaded.stamp })
    }

    /// El mismo filtro sobre esta lectura de la planilla.
    fn over(&self, loaded: &Loaded) -> Result<Filtered, String> {
        if self.stamp == loaded.stamp { Ok(self.clone()) } else { Filtered::new(self.conditions.clone(), loaded) }
    }
}

impl Current {
    pub fn new(origin: Origin) -> Current {
        Current { origin, loaded: None, filter: None }
    }
}

#[derive(Default)]
pub struct Open(Mutex<Option<Current>>);

/// El candado de un estado de la app. Si un trabajo se cortó con el candado tomado, se sigue con lo que
/// había: lo que guardan (qué planilla está abierta) vale igual, y trabarse dejaría la app sin poder abrir nada.
fn held<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Open {
    pub fn get(&self) -> MutexGuard<'_, Option<Current>> {
        held(&self.0)
    }

    /// Lo abierto, o el pedido de abrir algo primero.
    pub fn current(&self) -> Result<Current, String> {
        self.get().clone().ok_or_else(|| "Primero abrí una planilla.".into())
    }

    pub fn set(&self, current: Current) {
        *self.get() = Some(current);
    }
}

/// De a una: si otra pantalla pide la planilla mientras se está leyendo, espera y usa la misma.
#[derive(Default)]
pub struct Reading(Mutex<()>);

/// Planillas leídas tal cual, con lo que pesan juntas.
pub type Read = Arc<(Vec<Part>, usize)>;

/// Las planillas leídas para unir, con sus rutas y cómo estaban los archivos: revisar la unión y
/// analizarla no las vuelve a leer.
#[derive(Default)]
pub struct Pending(Mutex<Option<(Vec<String>, Stamp, Read)>>);

/// Lo leído de lo que está abierto, sin limpiar: de qué proyecto es, cómo estaban los archivos y la planilla. Se
/// guarda mientras se revisa la limpieza, para no leer de nuevo con cada arreglo que se deshace, y siempre que
/// viene de una base, para no consultarla otra vez.
#[derive(Default)]
pub struct Untouched(Mutex<Option<(String, Stamp, Arc<Raw>)>>);

impl Untouched {
    pub fn forget(&self) {
        *held(&self.0) = None;
    }

    fn of(&self, origin: &Origin) -> Option<Arc<Raw>> {
        held(&self.0).as_ref().filter(|(id, stamp, _)| *id == origin.id() && same(*stamp, origin.stamp())).map(|(_, _, raw)| raw.clone())
    }

    fn keep(&self, origin: &Origin, stamp: Stamp, raw: &Arc<Raw>) {
        *held(&self.0) = Some((origin.id(), stamp, raw.clone()));
    }
}

/// Más filas que estas de una base no se dejan dos veces en memoria por si se revisa la limpieza.
const KEEP_ROWS: usize = 2_000_000;

/// Lo abierto sin limpiar, para revisar la limpieza (de lo ya leído, si está).
pub fn untouched(app: &AppHandle, origin: &Origin, progress: &Progress) -> Result<Arc<Raw>, String> {
    let kept = app.state::<Untouched>();
    if let Some(raw) = kept.of(origin) {
        return Ok(raw);
    }
    let stamp = origin.stamp();
    let raw = Arc::new(read(app, origin, progress)?);
    kept.keep(origin, stamp, &raw);
    Ok(raw)
}

/// Lee lo que dice el origen: el archivo, las planillas unidas o la consulta a la base.
fn read(app: &AppHandle, origin: &Origin, progress: &Progress) -> Result<Raw, String> {
    match origin {
        Origin::Base { id, pick, .. } => from_base(app, id, pick, progress),
        Origin::Files { paths, sheet, union, .. } => match &paths[..] {
            [one] => Raw::open(Path::new(one), sheet.as_deref(), progress),
            many => {
                let read = parts_of(many, &app.state::<Pending>(), progress)?;
                let choices = union.as_ref().map(Choices::from_json).unwrap_or_default();
                Ok(Raw::from_parts(read.0.clone(), read.1, &choices))
            }
        },
    }
}

/// Las planillas leídas, de lo ya leído si son las mismas y ninguna cambió; si no, las lee (avisando el avance).
pub fn parts_of(paths: &[String], pending: &Pending, progress: &Progress) -> Result<Read, String> {
    let stamp = stamp_of(paths);
    if let Some((p, s, parts)) = held(&pending.0).as_ref() {
        if p == paths && same(*s, stamp) {
            return Ok(parts.clone());
        }
    }
    let read = Arc::new(Sheet::read_parts(&paths.iter().map(Path::new).collect::<Vec<_>>(), progress)?);
    *held(&pending.0) = Some((paths.to_vec(), stamp, read.clone()));
    Ok(read)
}

/// Anota en el registro de esta compu (`carpeta_registro`) lo que falló, salvo cancelar, que no es una
/// falla. El registro no sale de la compu: sirve para ver qué pasó. A la pantalla va dicho en palabras.
pub fn logged<T>(what: &str, r: Result<T, String>) -> Result<T, String> {
    if let Err(e) = &r {
        if e != CANCELLED {
            log::error!("{what}: {e}");
        }
    }
    r.map_err(in_words)
}

/// Lo que contesta el sistema ("Permission denied (os error 13)"), dicho en castellano. El número es el mismo en
/// cualquier idioma; en Windows son otros que en macOS y Linux.
fn in_words(e: String) -> String {
    const CAUSES: [(&[&str], &str); 4] = [
        (if cfg!(windows) { &["(os error 5)"] } else { &["(os error 1)", "(os error 13)"] }, "no tengo permiso. Probá en otra carpeta o revisá los permisos"),
        (if cfg!(windows) { &["(os error 39)", "(os error 112)"] } else { &["(os error 28)", "(os error 69)", "(os error 122)"] }, "no queda lugar en el disco"),
        (if cfg!(windows) { &["(os error 32)", "(os error 33)"] } else { &[] }, "lo está usando otro programa. Cerralo ahí (por ejemplo, en Excel) y probá de nuevo"),
        (if cfg!(windows) { &["(os error 2)", "(os error 3)"] } else { &["(os error 2)"] }, "no lo encuentro donde estaba"),
    ];
    let found = CAUSES.iter().find_map(|(texts, why)| Some((texts.iter().find_map(|t| e.find(t))?, why)));
    match found.and_then(|(at, why)| Some((e[..at].rfind([':', '('])?, why))) {
        Some((cut, why)) => format!("{}: {why}.", e[..cut].trim_end()),
        None => e,
    }
}

/// Un trabajo que se cortó por un error adentro de MIO: queda en el registro y la pantalla lo dice en palabras.
pub fn crashed(e: tauri::Error) -> String {
    log::error!("un trabajo se cortó: {e}");
    "Algo falló adentro de MIO con estos datos. Quedó anotado en el registro (Ajustes → Tus datos): si se repite, mandanos ese archivo.".into()
}

/// El turno de los trabajos (leer, unir, analizar): cancelar lo avanza, y un trabajo corta en su
/// próxima etapa apenas el turno ya no es el suyo. Así cancelar y empezar otro enseguida no deja al
/// anterior corriendo.
#[derive(Default)]
pub struct Turn(AtomicU64);

impl Turn {
    pub fn cancel(&self) {
        self.0.fetch_add(1, Ordering::Relaxed);
    }
}

/// Hace `work` avisando cada etapa a la ventana (evento `progreso`: {etapa, avance}) y cortando si la
/// persona cancela (`cancelar`).
pub fn with_progress<T>(app: &AppHandle, work: impl FnOnce(&Progress) -> Result<T, String>) -> Result<T, String> {
    let turn = &app.state::<Turn>().0;
    let mine = turn.load(Ordering::Relaxed);
    let stopped = || turn.load(Ordering::Relaxed) != mine;
    let tell = |stage: Stage, done: Option<f64>| {
        if !stopped() {
            let _ = app.emit("progreso", json!({ "etapa": stage.id(), "avance": done }));
        }
    };
    work(&Progress::cancellable(&tell, &stopped))
}

/// Hace `work` en un hilo aparte, avisando el avance; si se cae adentro, lo dice en palabras.
pub async fn in_background<T: Send + 'static>(app: AppHandle, work: impl FnOnce(&AppHandle, &Progress) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || with_progress(&app, |progress| work(&app, progress))).await.map_err(crashed)?
}

/// La planilla abierta, ya leída y limpia (si se abrió de lo guardado o el archivo cambió, la lee ahora).
pub fn load(app: &AppHandle, current: &Current, progress: &Progress) -> Result<Loaded, String> {
    if let Some(l) = current.loaded.as_ref().filter(|l| l.fresh(&current.origin)) {
        return Ok(l.clone());
    }
    let reading = app.state::<Reading>();
    let _one_at_a_time = held(&reading.0);
    let open = app.state::<Open>();
    if let Some(l) = open.get().as_ref().filter(|c| c.origin == current.origin).and_then(|c| c.loaded.clone()).filter(|l| l.fresh(&current.origin)) {
        return Ok(l);
    }
    // Antes de leer: si el archivo cambia mientras se lee, la próxima vez no coincide y se lee de nuevo.
    let stamp = current.origin.stamp();
    let kept = app.state::<Untouched>();
    let raw = match kept.of(&current.origin) {
        Some(raw) => Arc::unwrap_or_clone(raw),
        None => {
            let raw = read(app, &current.origin, progress)?;
            if current.origin.is_base() && raw.table.rows() <= KEEP_ROWS {
                kept.keep(&current.origin, stamp, &Arc::new(raw.clone()));
            }
            raw
        }
    };
    let loaded = Loaded { sheet: Arc::new(raw.into_sheet(current.origin.changed(), progress)?), stamp };
    remember(&open, current, loaded.clone());
    Ok(loaded)
}

/// Consulta lo elegido (`pick`) de la conexión `id`.
fn from_base(app: &AppHandle, id: &str, pick: &str, progress: &Progress) -> Result<Raw, String> {
    let bases = app.state::<Bases>();
    let saved = bases.get(id)?;
    let pick = Pick::from_json(&serde_json::from_str(pick).unwrap_or_default())?;
    let server = bases.server_of(&saved)?;
    let read = tauri::async_runtime::block_on(database::read(&server, &pick, saved.tope, progress))?;
    Ok(Raw::from_base(format!("{} · {}", saved.nombre, pick.label()), read, saved.tope))
}

/// Deja anotada la planilla leída, si lo abierto sigue siendo lo mismo (mientras se trabajaba pudo
/// abrirse otra o cambiar el filtro, que no hay que pisar).
pub fn remember(open: &Open, read: &Current, loaded: Loaded) {
    if let Some(c) = open.get().as_mut().filter(|c| c.origin == read.origin) {
        c.loaded = Some(loaded);
    }
}

/// Hace `work` con lo que se está mirando (la planilla o lo que quedó del filtro), ya leído y limpio (si
/// se abrió de lo guardado, la lee ahora, avisando el avance), en un hilo aparte; queda leída para lo
/// próximo (otra columna, exportar, las filas).
pub async fn with_sheet<T: Send + 'static>(app: AppHandle, open: &Open, work: impl FnOnce(&Sheet) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let current = open.current()?;
    let reading = current.clone();
    let (sheet, out) = in_background(app, move |app, progress| {
        let sheet = load(app, &reading, progress)?;
        let active = sheet.active(app, &reading)?;
        let out = work(&active)?;
        Ok((sheet, out))
    })
    .await?;
    remember(open, &current, sheet);
    Ok(out)
}

/// Hasta este tamaño la planilla se deja leída en segundo plano al abrirla: es un momento y Tabla dinámica y
/// Comparar quedan al instante. Más grande, se lee recién cuando hace falta.
const READ_AHEAD_BYTES: u64 = 50_000_000;

/// Deja listo en segundo plano lo que piden las otras pantallas: lo de toda la planilla, una sola vez (queda
/// guardado con el proyecto y abrirlo de nuevo no vuelve a calcular nada) y, si es chica, la planilla leída.
/// Si mientras tanto se abre otra, corta.
pub fn prepare(app: &AppHandle, current: &Current) {
    if current.filter.is_some() {
        return;
    }
    let store = app.state::<Projects>();
    let saved = store.view(&current.origin, View::Overview).is_some() && store.view(&current.origin, View::Fields).is_some();
    if saved && current.loaded.is_none() && current.origin.bytes() > READ_AHEAD_BYTES {
        return;
    }
    let (app, current) = (app.clone(), current.clone());
    tauri::async_runtime::spawn_blocking(move || {
        let open = app.state::<Open>();
        let stopped = || !open.get().as_ref().is_some_and(|c| c.origin == current.origin);
        let quiet = |_: Stage, _: Option<f64>| ();
        if let Ok(loaded) = load(&app, &current, &Progress::cancellable(&quiet, &stopped)) {
            if !saved {
                keep_view(&app, &current, loaded.stamp, View::Fields, loaded.sheet.fields());
                keep_view(&app, &current, loaded.stamp, View::Overview, loaded.sheet.overview());
            }
        }
    });
}

/// Guarda lo calculado de toda la planilla; si no se puede, solo se calculará de nuevo.
fn keep_view(app: &AppHandle, current: &Current, read_at: Stamp, which: View, value: &Value) {
    // De una base no se guarda nada (y abrirla consulta siempre: lo guardado no se usaría).
    if current.origin.is_base() {
        return;
    }
    if let Err(e) = app.state::<Projects>().save_view(&current.origin, read_at, which, value) {
        log::warn!("no pude guardar lo de toda la planilla: {e}");
    }
}

/// Lo de toda la planilla: lo guardado si sigue valiendo (sin leerla); si no, lo calcula y lo guarda. Con un
/// filtro, siempre de lo que quedó (`whole` pide lo de la planilla entera, aunque haya filtro).
pub async fn whole_sheet_view(app: AppHandle, open: &Open, which: View, whole: bool) -> Result<Value, String> {
    let current = open.current()?;
    let unfiltered = whole || current.filter.is_none();
    if unfiltered {
        if let Some(v) = app.state::<Projects>().view(&current.origin, which) {
            return Ok(v);
        }
    }
    let reading = if whole { Current { filter: None, ..current.clone() } } else { current.clone() };
    let (sheet, out) = in_background(app.clone(), move |app, progress| {
        let sheet = load(app, &reading, progress)?;
        let active = sheet.active(app, &reading)?;
        let out = match which {
            View::Overview => active.overview().clone(),
            View::Fields => active.fields().clone(),
        };
        Ok((sheet, out))
    })
    .await?;
    if unfiltered {
        keep_view(&app, &current, sheet.stamp, which, &out);
    }
    remember(open, &current, sheet);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn csv(dir: &Path, name: &str, body: &str) -> String {
        std::fs::create_dir_all(dir).unwrap();
        let path = dir.join(name);
        std::fs::write(&path, body).unwrap();
        path.to_string_lossy().into_owned()
    }

    /// Los errores del sistema se dicen en castellano; los de MIO quedan como están.
    #[cfg(unix)]
    #[test]
    fn los_errores_del_sistema_se_dicen_en_palabras() {
        let real = std::fs::read("/no/existe").unwrap_err();
        assert_eq!(in_words(format!("No pude abrir el JSON: {real}")), "No pude abrir el JSON: no lo encuentro donde estaba.");
        assert_eq!(in_words("No pude leer el archivo (Permission denied (os error 13)).".into()), "No pude leer el archivo: no tengo permiso. Probá en otra carpeta o revisá los permisos.");
        assert_eq!(in_words("No pude guardar el Excel: No space left on device (os error 28)".into()), "No pude guardar el Excel: no queda lugar en el disco.");
        assert_eq!(in_words("Elegí al menos dos planillas (o más).".into()), "Elegí al menos dos planillas (o más).");
    }

    /// Se agrega el mes nuevo y se guarda, sin cerrar MIO: lo ya leído no sirve más.
    #[test]
    fn una_planilla_que_cambio_se_vuelve_a_leer() {
        let dir = std::env::temp_dir().join("mio_session_test");
        let path = csv(&dir, "ventas.csv", "fecha,ventas\n2024-01-01,10\n");
        let origin = Origin::file(path.clone(), None);
        let loaded = Loaded { sheet: Arc::new(Sheet::open(Path::new(&path), None, &Progress::NONE).unwrap()), stamp: origin.stamp() };
        assert!(loaded.fresh(&origin));
        csv(&dir, "ventas.csv", "fecha,ventas\n2024-01-01,10\n2024-02-01,20\n");
        assert!(!loaded.fresh(&origin));
        std::fs::remove_file(&path).unwrap();
        assert!(loaded.fresh(&origin), "si el archivo ya no está, se sigue con lo leído");
    }

    /// Con un filtro puesto, el mes nuevo también entra: el filtro se arma sobre lo que se volvió a leer.
    #[test]
    fn el_filtro_se_arma_de_nuevo_si_la_planilla_cambio() {
        let dir = std::env::temp_dir().join("mio_session_filtro_test");
        let read = |body: &str| {
            let path = csv(&dir, "ventas.csv", body);
            Loaded { sheet: Arc::new(Sheet::open(Path::new(&path), None, &Progress::NONE).unwrap()), stamp: Origin::file(path, None).stamp() }
        };
        let before = read("fecha,zona,ventas\n2024-01-01,Sur,10\n2024-01-02,Norte,5\n");
        let filter = Filtered::new(vec![json!({ "columna": "zona", "valores": ["Sur"] })], &before).unwrap();
        assert_eq!(filter.sheet.frame.rows(), 1);
        assert!(Arc::ptr_eq(&filter.sheet, &filter.over(&before).unwrap().sheet), "sin cambios sirve el mismo");
        let after = read("fecha,zona,ventas\n2024-01-01,Sur,10\n2024-01-02,Norte,5\n2024-02-01,Sur,20\n");
        assert_eq!(filter.over(&after).unwrap().sheet.frame.rows(), 2);
    }

    /// Lo mismo con las planillas de una unión.
    #[test]
    fn una_planilla_de_la_union_que_cambio_se_vuelve_a_leer() {
        let dir = std::env::temp_dir().join("mio_session_union_test");
        let paths = vec![csv(&dir, "enero.csv", "fecha,ventas\n2024-01-01,10\n"), csv(&dir, "febrero.csv", "fecha,ventas\n2024-02-01,20\n")];
        let pending = Pending::default();
        let first = parts_of(&paths, &pending, &Progress::NONE).unwrap();
        assert!(Arc::ptr_eq(&first, &parts_of(&paths, &pending, &Progress::NONE).unwrap()), "sin cambios no se vuelve a leer");
        csv(&dir, "febrero.csv", "fecha,ventas\n2024-02-01,20\n2024-02-02,30\n");
        assert!(!Arc::ptr_eq(&first, &parts_of(&paths, &pending, &Progress::NONE).unwrap()));
    }
}
