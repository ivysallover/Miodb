//! Proyectos guardados: cada planilla analizada queda en la carpeta de datos de la app (un proyecto por
//! planilla, por hoja de un Excel, por grupo de planillas unidas o por lo elegido de una base, con el
//! análisis de cada columna que se miró), así abrirla de nuevo muestra el análisis sin volver a
//! calcularlo. Si alguno de los archivos cambió (otro tamaño u otra fecha de modificación), lo guardado no
//! vale y se analiza de nuevo.
//!
//! Cada proyecto son hasta tres archivos: `<id>.json`, la ficha para la lista (chica: listar no lee los
//! análisis); `<id>.analisis`, los análisis por columna y los de antes, comprimidos; y `<id>.vistas`, lo de
//! toda la planilla, también comprimido. Los proyectos de antes (todo en `<id>.json`, sin comprimir) se
//! siguen leyendo y pasan al formato nuevo la próxima vez que se guardan.

use crate::origin::Origin;
use flate2::{read::GzDecoder, write::GzEncoder, Compression};
use mio_engine::changes;
use mio_engine::sheet::ENGINE_VERSION;
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use serde_json::{Map, Value};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

/// Lo que se muestra de un proyecto en la lista.
#[derive(Serialize, Deserialize, Clone)]
pub struct Meta {
    pub id: String,
    /// El archivo (el primero, si son varias planillas unidas; `base://<id>` si es de una base).
    pub path: String,
    /// Todos los archivos, si son varias planillas unidas (si es una sola, vacío).
    #[serde(default)]
    pub archivos: Vec<String>,
    /// Con varias planillas, lo que se eligió al revisar la unión (`combine::Choices`), si no es lo sugerido.
    #[serde(default)]
    pub union: Option<Value>,
    /// Los arreglos de la limpieza que se eligieron al revés de lo que hace MIO (`Origin::changed`).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub limpieza: Vec<String>,
    pub name: String,
    /// El nombre que le puso la persona ("Ventas 2025"), si le puso uno: se muestra en lugar del archivo.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub titulo: Option<String>,
    /// La hoja, en un Excel; de una base, lo elegido.
    pub hoja: Option<String>,
    pub bytes: u64,
    /// Fecha de modificación del archivo cuando se analizó (segundos desde 1970; con varios, la más nueva).
    pub modified: u64,
    pub saved_at: u64,
    pub filas: u64,
    pub columnas: u64,
    pub calidad: i64,
    /// La última columna analizada.
    pub analizado: String,
    /// Con qué versión del motor se calculó (`ENGINE_VERSION`); los de antes de que existiera, 0.
    #[serde(default)]
    pub motor: u32,
}

/// Los análisis de un proyecto (`<id>.analisis`).
#[derive(Serialize, Deserialize, Default)]
struct Body {
    /// Lo que devolvió el análisis, por columna analizada.
    #[serde(default)]
    analyses: Map<String, Value>,
    /// Los análisis de antes de que cambiara el archivo, para decir qué cambió en las columnas que se
    /// miren ahora (`changes.rs`): solo su resumen (`changes::summary`), que alcanza para comparar.
    #[serde(default)]
    previous: Option<Previous>,
}

#[derive(Serialize, Deserialize)]
struct Previous {
    saved_at: u64,
    analyses: Map<String, Value>,
}

struct Saved {
    meta: Meta,
    body: Body,
}

/// La ficha (`<id>.json`). Los proyectos de antes traen ahí también los análisis.
#[derive(Deserialize)]
struct Card {
    meta: Meta,
    #[serde(flatten)]
    legacy: Body,
}

/// Solo la ficha, sin armar los análisis en memoria (para la lista).
#[derive(Serialize, Deserialize)]
struct JustMeta {
    meta: Meta,
}

/// Lo que se calcula de toda la planilla, guardado aparte del análisis: mientras no cambien los archivos ni
/// el motor, entrar a esas pantallas no vuelve a leerla.
#[derive(Serialize, Deserialize, Default)]
struct Views {
    bytes: u64,
    modified: u64,
    motor: u32,
    #[serde(default)]
    limpieza: Vec<String>,
    #[serde(default)]
    overview: Option<Value>,
    #[serde(default)]
    fields: Option<Value>,
}

/// Qué se guarda de toda la planilla.
#[derive(Clone, Copy)]
pub enum View {
    Overview,
    Fields,
}

pub struct Projects {
    dir: PathBuf,
    /// De a uno al guardar: cada guardado lee lo que había y lo completa, y dos a la vez se pisarían.
    writing: Mutex<()>,
}

/// Tamaño y fecha de los archivos al leerlos (`Origin::stamp`). Se guarda con lo de ese momento y no con lo de
/// ahora: si la planilla cambió mientras se analizaba, la próxima vez no coincide y se lee de nuevo.
pub type Stamp = Option<(u64, u64)>;

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

/// Lee un archivo guardado, comprimido o no (los de antes no lo estaban).
fn read<T: DeserializeOwned>(path: &Path) -> Option<T> {
    let bytes = std::fs::read(path).ok()?;
    if bytes.starts_with(&[0x1f, 0x8b]) {
        let mut plain = Vec::new();
        GzDecoder::new(&bytes[..]).read_to_end(&mut plain).ok()?;
        return serde_json::from_slice(&plain).ok();
    }
    serde_json::from_slice(&bytes).ok()
}

/// Escribe aparte y reemplaza de una vez: un corte a mitad de camino no deja un archivo roto.
fn write(path: &Path, value: &impl Serialize, compress: bool) -> std::io::Result<()> {
    let json = serde_json::to_vec(value)?;
    let bytes = if compress {
        let mut gz = GzEncoder::new(Vec::with_capacity(json.len() / 8), Compression::fast());
        gz.write_all(&json)?;
        gz.finish()?
    } else {
        json
    };
    // Con un número propio: dos ventanas de MIO guardando lo mismo no escriben en el mismo archivo aparte.
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let own = format!("{}-{}", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed));
    let tmp = path.with_extension(format!("{}.{own}.tmp", path.extension().and_then(|e| e.to_str()).unwrap_or_default()));
    std::fs::write(&tmp, bytes)?;
    std::fs::rename(tmp, path)
}

fn not_found() -> std::io::Error {
    std::io::Error::new(std::io::ErrorKind::NotFound, "no encuentro ese proyecto.")
}

/// Un id de proyecto son 16 cifras hexadecimales (`Origin::id`). La ventana manda el id y con él se arma una
/// ruta: cualquier otra cosa (`../algo`) no es un proyecto, y no se toca nada fuera de la carpeta.
fn check_id(id: &str) -> std::io::Result<()> {
    let hex = |b: u8| matches!(b, b'0'..=b'9' | b'a'..=b'f');
    if id.len() == 16 && id.bytes().all(hex) { Ok(()) } else { Err(not_found()) }
}

/// Las extensiones de los archivos de un proyecto.
const EXTENSIONS: [&str; 3] = ["json", "analisis", "vistas"];

impl Projects {
    pub fn new(dir: PathBuf) -> std::io::Result<Projects> {
        std::fs::create_dir_all(&dir)?;
        // Un guardado que se cortó (la app se cerró a mitad de camino) deja solo su archivo aparte: se borra.
        for e in std::fs::read_dir(&dir)?.flatten() {
            if e.path().extension().is_some_and(|x| x == "tmp") {
                let _ = std::fs::remove_file(e.path());
            }
        }
        Ok(Projects { dir, writing: Mutex::default() })
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    fn one_at_a_time(&self) -> MutexGuard<'_, ()> {
        self.writing.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn file(&self, id: &str, ext: &str) -> PathBuf {
        self.dir.join(format!("{id}.{ext}"))
    }

    fn load(&self, id: &str) -> Option<Saved> {
        let card: Card = read(&self.file(id, "json"))?;
        let body = read(&self.file(id, "analisis")).unwrap_or(card.legacy);
        Some(Saved { meta: card.meta, body })
    }

    fn meta(&self, id: &str) -> Option<Meta> {
        read::<JustMeta>(&self.file(id, "json")).map(|c| c.meta)
    }

    /// El mismo origen, con la limpieza que se eligió la vez anterior.
    pub fn as_cleaned(&self, origin: Origin) -> Origin {
        let changed = self.card(&origin).map(|m| m.limpieza).unwrap_or_default();
        origin.cleaned_as(changed)
    }

    /// Los proyectos, del más reciente al más viejo.
    pub fn list(&self) -> Vec<Meta> {
        let mut out: Vec<Meta> = std::fs::read_dir(&self.dir)
            .into_iter()
            .flatten()
            .flatten()
            .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
            .filter_map(|e| read::<JustMeta>(&e.path()).map(|c| c.meta))
            .collect();
        out.sort_by_key(|m| std::cmp::Reverse(m.saved_at));
        out
    }

    /// Lo guardado, si ningún archivo ni el motor cambiaron desde entonces.
    fn valid(&self, origin: &Origin) -> Option<Saved> {
        let saved = self.load(&origin.id())?;
        (saved.meta.motor == ENGINE_VERSION && saved.meta.limpieza == origin.changed() && origin.stamp()? == (saved.meta.bytes, saved.meta.modified)).then_some(saved)
    }

    /// El análisis guardado de `column`, si ningún archivo cambió.
    pub fn cached(&self, origin: &Origin, column: &str) -> Option<Value> {
        self.valid(origin)?.body.analyses.remove(column)
    }

    /// El análisis de la última columna que se miró, si ningún archivo cambió: lo que se muestra al abrir.
    pub fn last(&self, origin: &Origin) -> Option<Value> {
        let mut saved = self.valid(origin)?;
        saved.body.analyses.remove(&saved.meta.analizado)
    }

    /// El análisis de la última columna que se miró, calculado con otra versión de MIO, si la planilla no
    /// cambió: se muestra hasta que la persona pida recalcularlo (con una planilla o una base grandes son horas).
    pub fn outdated(&self, origin: &Origin) -> Option<Value> {
        let mut saved = self.load(&origin.id())?;
        let same = saved.meta.limpieza == origin.changed() && origin.stamp()? == (saved.meta.bytes, saved.meta.modified);
        (saved.meta.motor != ENGINE_VERSION && same).then(|| saved.body.analyses.remove(&saved.meta.analizado)).flatten()
    }

    /// La ficha guardada (qué se miró, cuándo, cuántas filas), aunque lo guardado ya no valga.
    pub fn card(&self, origin: &Origin) -> Option<Meta> {
        self.meta(&origin.id())
    }

    /// Por qué un proyecto guardado se vuelve a calcular: `base` si es de una base de datos (se consulta
    /// cada vez), `motor` si se calculó con otra versión de MIO, `archivo` si la planilla cambió; `None` si
    /// está al día o no existe.
    pub fn stale(&self, origin: &Origin) -> Option<&'static str> {
        let meta = self.meta(&origin.id())?;
        if origin.is_base() {
            Some("base")
        } else if meta.motor != ENGINE_VERSION {
            Some("motor")
        } else {
            (origin.stamp() != Some((meta.bytes, meta.modified))).then_some("archivo")
        }
    }

    /// Si hay un análisis guardado y la planilla sigue igual: se puede mostrar sin leerla.
    pub fn saved(&self, origin: &Origin) -> bool {
        self.meta(&origin.id()).is_some_and(|m| origin.stamp() == Some((m.bytes, m.modified)))
    }

    /// La última columna que se miró, aunque el archivo haya cambiado desde entonces.
    pub fn analyzed(&self, origin: &Origin) -> Option<String> {
        self.meta(&origin.id()).map(|m| m.analizado)
    }

    /// El análisis de `column` de antes de que cambiara el archivo, y cuándo se hizo: el guardado, si el
    /// archivo cambió desde entonces; si no, el de la versión anterior. Con otro motor no hay con qué
    /// comparar: la diferencia sería el arreglo, no lo que pasó en los datos. Con otra limpieza, tampoco.
    pub fn before(&self, origin: &Origin, column: &str) -> Option<(Value, u64)> {
        let mut saved = self.load(&origin.id()).filter(|s| s.meta.motor == ENGINE_VERSION && s.meta.limpieza == origin.changed())?;
        if origin.stamp() != Some((saved.meta.bytes, saved.meta.modified)) {
            return Some((saved.body.analyses.remove(column)?, saved.meta.saved_at));
        }
        let mut previous = saved.body.previous?;
        Some((previous.analyses.remove(column)?, previous.saved_at))
    }

    /// Lo guardado de toda la planilla, si ningún archivo ni el motor cambiaron.
    pub fn view(&self, origin: &Origin, which: View) -> Option<Value> {
        let saved: Views = read(&self.file(&origin.id(), "vistas"))?;
        if saved.motor != ENGINE_VERSION || saved.limpieza != origin.changed() || origin.stamp()? != (saved.bytes, saved.modified) {
            return None;
        }
        match which {
            View::Overview => saved.overview,
            View::Fields => saved.fields,
        }
    }

    /// Guarda lo calculado de toda la planilla, leída cuando estaba como dice `read_at` (lo otro que estuviera
    /// guardado y siga valiendo, queda).
    pub fn save_view(&self, origin: &Origin, read_at: Stamp, which: View, value: &Value) -> std::io::Result<()> {
        let _one = self.one_at_a_time();
        let file = self.file(&origin.id(), "vistas");
        let (bytes, modified) = read_at.unwrap_or_default();
        let mut saved: Views = read(&file).filter(|v: &Views| v.motor == ENGINE_VERSION && v.limpieza == origin.changed() && (v.bytes, v.modified) == (bytes, modified)).unwrap_or_default();
        (saved.bytes, saved.modified, saved.motor) = (bytes, modified, ENGINE_VERSION);
        saved.limpieza = origin.changed().to_vec();
        match which {
            View::Overview => saved.overview = Some(value.clone()),
            View::Fields => saved.fields = Some(value.clone()),
        }
        write(&file, &saved, true)
    }

    /// Guarda el análisis de `column`, de la planilla como estaba al leerla (`read_at`). Si el archivo cambió, lo
    /// de antes queda resumido para decir qué cambió.
    pub fn save(&self, origin: &Origin, read_at: Stamp, column: &str, opened: &Value) -> std::io::Result<()> {
        let _one = self.one_at_a_time();
        let id = origin.id();
        let (bytes, modified) = read_at.unwrap_or_default();
        let Body { mut analyses, previous } = match self.load(&id).filter(|s| s.meta.motor == ENGINE_VERSION && s.meta.limpieza == origin.changed()) {
            Some(s) if (s.meta.bytes, s.meta.modified) == (bytes, modified) => s.body,
            // Lo guardado pasa a ser lo de antes, resumido (sin sus propios cambios, que ya no dicen nada).
            Some(s) => {
                let analyses = s.body.analyses.iter().map(|(k, v)| (k.clone(), changes::summary(v))).collect();
                Body { analyses: Map::new(), previous: Some(Previous { saved_at: s.meta.saved_at, analyses }) }
            }
            None => Body::default(),
        };
        let a = &opened["analisis"];
        let target = a["target_col"].as_str().unwrap_or_default().to_string();
        if target != column {
            analyses.insert(target.clone(), opened.clone());
        }
        analyses.insert(column.to_string(), opened.clone());
        let (path, archivos, union, hoja) = origin.listed();
        let titulo = self.meta(&id).and_then(|m| m.titulo);
        let meta = Meta {
            id: id.clone(),
            titulo,
            name: a["filename"].as_str().map_or_else(|| Path::new(&path).file_name().map_or_else(|| path.clone(), |f| f.to_string_lossy().into_owned()), str::to_string),
            path,
            archivos,
            union,
            limpieza: origin.changed().to_vec(),
            hoja,
            bytes,
            modified,
            saved_at: now(),
            filas: a["profile"]["n_rows"].as_u64().unwrap_or(0),
            columnas: a["profile"]["n_cols"].as_u64().unwrap_or(0),
            calidad: a["profile"]["quality_score"].as_i64().unwrap_or(0),
            analizado: target,
            motor: ENGINE_VERSION,
        };
        // Primero los análisis y después la ficha: la ficha es la que dice si lo guardado vale.
        write(&self.file(&id, "analisis"), &Body { analyses, previous }, true)?;
        write(&self.file(&id, "json"), &JustMeta { meta }, false)
    }

    /// Le pone al proyecto un nombre propio (vacío: vuelve a mostrarse el del archivo). Los análisis no se
    /// tocan; si es un proyecto de antes, con los análisis en la ficha, primero pasan a su archivo.
    pub fn rename(&self, id: &str, titulo: &str) -> std::io::Result<()> {
        check_id(id)?;
        let _one = self.one_at_a_time();
        let card: Card = read(&self.file(id, "json")).ok_or_else(not_found)?;
        if !self.file(id, "analisis").exists() {
            write(&self.file(id, "analisis"), &card.legacy, true)?;
        }
        let t = titulo.trim();
        let meta = Meta { titulo: (!t.is_empty()).then(|| t.chars().take(120).collect()), ..card.meta };
        write(&self.file(id, "json"), &JustMeta { meta }, false)
    }

    /// El nombre propio del proyecto, si tiene.
    pub fn title(&self, origin: &Origin) -> Option<String> {
        self.meta(&origin.id())?.titulo
    }

    pub fn remove(&self, id: &str) -> std::io::Result<()> {
        check_id(id)?;
        let _one = self.one_at_a_time();
        for ext in ["analisis", "vistas"] {
            let _ = std::fs::remove_file(self.file(id, ext));
        }
        std::fs::remove_file(self.file(id, "json"))
    }

    /// Los archivos de los proyectos guardados.
    fn files(&self) -> impl Iterator<Item = std::fs::DirEntry> {
        std::fs::read_dir(&self.dir).into_iter().flatten().flatten().filter(|e| e.path().extension().and_then(|x| x.to_str()).is_some_and(|x| EXTENSIONS.contains(&x)))
    }

    /// Cuánto ocupan, en bytes.
    pub fn size(&self) -> u64 {
        self.files().filter_map(|e| e.metadata().ok()).map(|m| m.len()).sum()
    }

    /// Borra todos (las planillas no se tocan).
    pub fn clear(&self) -> std::io::Result<()> {
        self.files().try_for_each(|e| std::fs::remove_file(e.path()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Una carpeta de prueba vacía y una planilla adentro.
    fn setup(name: &str) -> (Projects, PathBuf, Origin) {
        let dir = std::env::temp_dir().join(name);
        let _ = std::fs::remove_dir_all(&dir);
        let store = Projects::new(dir.join("proyectos")).unwrap();
        let sheet = dir.join("ventas.csv");
        std::fs::write(&sheet, "a,b\n1,2\n").unwrap();
        let origin = Origin::file(sheet.to_string_lossy().to_string(), None);
        (store, sheet, origin)
    }

    fn version(total: f64) -> Value {
        json!({ "total": total, "analisis": { "target_col": "b", "profile": { "n_rows": 1, "n_cols": 2, "quality_score": 60 } } })
    }

    /// Toda la planilla queda guardada mientras no cambie el archivo, sin pisar la otra parte.
    #[test]
    fn guarda_lo_de_toda_la_planilla_hasta_que_cambie_el_archivo() {
        let (store, sheet, path) = setup("mio_proyectos_vistas_test");
        assert!(store.view(&path, View::Overview).is_none());
        store.save_view(&path, path.stamp(), View::Overview, &json!({ "filas": 1 })).unwrap();
        store.save_view(&path, path.stamp(), View::Fields, &json!({ "columnas": [] })).unwrap();
        assert_eq!(store.view(&path, View::Overview).unwrap()["filas"], 1);
        assert!(store.view(&path, View::Fields).is_some(), "guardar una no pisa la otra");
        assert!(store.list().is_empty(), "no es un proyecto de la lista");
        assert!(store.size() > 0, "cuenta para lo que ocupa");
        std::fs::write(&sheet, "a,b\n1,2\n3,4\n").unwrap();
        assert!(store.view(&path, View::Overview).is_none(), "el archivo cambió");
        store.clear().unwrap();
        assert_eq!(store.size(), 0);
    }

    /// El nombre propio se guarda, sigue aunque se vuelva a analizar, no toca los análisis y vacío se borra.
    #[test]
    fn un_proyecto_se_puede_renombrar() {
        let (store, _, path) = setup("mio_proyectos_nombre_test");
        store.save(&path, path.stamp(), "b", &version(1.0)).unwrap();
        assert_eq!(store.title(&path), None);
        store.rename(&path.id(), "  Ventas 2025  ").unwrap();
        assert_eq!(store.title(&path).as_deref(), Some("Ventas 2025"));
        assert_eq!(store.list()[0].titulo.as_deref(), Some("Ventas 2025"));
        assert!(store.last(&path).is_some(), "los análisis siguen");
        store.save(&path, path.stamp(), "b", &version(2.0)).unwrap();
        assert_eq!(store.title(&path).as_deref(), Some("Ventas 2025"), "volver a analizar no lo pierde");
        store.rename(&path.id(), " ").unwrap();
        assert_eq!(store.title(&path), None);
        assert!(store.rename("no-existe", "x").is_err());
    }

    /// La ventana manda el id: con uno que no es de un proyecto no se borra ni se escribe nada fuera de la carpeta.
    #[test]
    fn un_id_que_no_es_de_un_proyecto_no_toca_otros_archivos() {
        let (store, _, path) = setup("mio_proyectos_id_test");
        store.save(&path, path.stamp(), "b", &version(1.0)).unwrap();
        let outside = store.dir().with_file_name("conexiones.json");
        std::fs::copy(store.file(&path.id(), "json"), &outside).unwrap();
        for id in ["../conexiones", "..", "", "0123456789ABCDEF", "0123456789abcdef0"] {
            assert!(store.remove(id).is_err() && store.rename(id, "x").is_err(), "{id}");
        }
        assert!(outside.exists());
        store.remove(&path.id()).unwrap();
        assert!(store.list().is_empty());
    }

    /// Si la planilla cambia mientras se analiza, lo guardado es de la de antes: no puede quedar como al día.
    #[test]
    fn lo_que_cambio_mientras_se_analizaba_no_queda_al_dia() {
        let (store, sheet, path) = setup("mio_proyectos_carrera_test");
        let read_at = path.stamp();
        std::fs::write(&sheet, "a,b\n1,2\n3,4\n").unwrap();
        store.save(&path, read_at, "b", &version(1.0)).unwrap();
        store.save_view(&path, read_at, View::Overview, &json!({ "filas": 1 })).unwrap();
        assert!(!store.saved(&path) && store.last(&path).is_none() && store.view(&path, View::Overview).is_none());
        assert_eq!(store.stale(&path), Some("archivo"));
        store.save(&path, path.stamp(), "b", &version(2.0)).unwrap();
        assert!(store.saved(&path));
    }

    /// Deshacer un arreglo es el mismo proyecto calculado de nuevo: lo de antes no se muestra ni se compara, y al
    /// abrirlo otra vez se acuerda de lo elegido.
    #[test]
    fn la_limpieza_elegida_queda_en_el_proyecto() {
        let (store, _, path) = setup("mio_proyectos_limpieza_test");
        store.save(&path, path.stamp(), "b", &version(1.0)).unwrap();
        store.save_view(&path, path.stamp(), View::Overview, &json!({ "filas": 1 })).unwrap();
        let undone = path.clone().cleaned_as(vec!["totales".into()]);
        assert!(store.last(&undone).is_none() && store.view(&undone, View::Overview).is_none());
        assert!(store.before(&undone, "b").is_none(), "la diferencia sería el arreglo");
        store.save(&undone, undone.stamp(), "b", &version(2.0)).unwrap();
        assert_eq!(store.list().len(), 1);
        assert!(store.last(&path).is_none());
        assert_eq!(store.as_cleaned(path), undone);
        assert_eq!(store.last(&undone), Some(version(2.0)));
    }

    /// La vista general y los campos se guardan desde dos hilos a la vez: quedan los dos.
    #[test]
    fn dos_guardados_a_la_vez_no_se_pisan() {
        let (store, _, path) = setup("mio_proyectos_a_la_vez_test");
        for _ in 0..20 {
            std::thread::scope(|s| {
                s.spawn(|| store.save_view(&path, path.stamp(), View::Overview, &json!({ "filas": 1 })).unwrap());
                s.spawn(|| store.save_view(&path, path.stamp(), View::Fields, &json!({ "columnas": [] })).unwrap());
            });
            assert!(store.view(&path, View::Overview).is_some() && store.view(&path, View::Fields).is_some());
            store.clear().unwrap();
        }
    }

    /// Lo calculado con un motor viejo no se muestra ni se compara: se vuelve a analizar lo mismo que se miraba.
    #[test]
    fn lo_guardado_con_otro_motor_se_vuelve_a_calcular() {
        let (store, _, path) = setup("mio_proyectos_motor_test");
        store.save(&path, path.stamp(), "b", &version(1.0)).unwrap();
        assert!(store.last(&path).is_some());

        let file = store.file(&path.id(), "json");
        let mut saved: Value = serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
        saved["meta"].as_object_mut().unwrap().remove("motor");
        std::fs::write(&file, saved.to_string()).unwrap();
        assert!(store.last(&path).is_none());
        assert_eq!(store.outdated(&path), Some(version(1.0)), "se puede mostrar hasta que se pida recalcular");
        assert!(store.cached(&path, "b").is_none());
        assert!(store.before(&path, "b").is_none());
        assert_eq!(store.stale(&path), Some("motor"));
        assert_eq!(store.analyzed(&path).as_deref(), Some("b"), "se sigue sabiendo qué se miraba");
        store.save(&path, path.stamp(), "b", &version(1.0)).unwrap();
        assert!(store.last(&path).is_some());
        assert!(store.outdated(&path).is_none(), "ya está al día");
    }

    #[test]
    fn guarda_y_vuelve_a_calcular_solo_si_el_archivo_cambia() {
        let (store, sheet, path) = setup("mio_proyectos_test");
        let opened = version(1.0);
        store.save(&path, path.stamp(), "B", &opened).unwrap();
        assert_eq!(store.cached(&path, "B"), Some(opened.clone()));
        assert_eq!(store.cached(&path, "b"), Some(opened.clone()), "también queda con el nombre de la columna analizada");
        assert_eq!(store.last(&path), Some(opened), "al abrir, lo último que se miró");
        let Origin::Files { paths, .. } = &path else { unreachable!() };
        assert_eq!(store.last(&Origin::file(paths[0].clone(), Some("Hoja2".into()))), None, "otra hoja es otro proyecto");
        assert_eq!(store.list()[0].name, "ventas.csv");
        assert_eq!(store.stale(&path), None);
        std::fs::write(&sheet, "a,b\n1,2\n3,4\n").unwrap(); // otro tamaño
        assert_eq!(store.last(&path), None);
        assert_eq!(store.stale(&path), Some("archivo"));
        assert!(store.outdated(&path).is_none(), "con la planilla cambiada no se muestra lo viejo");
        store.remove(&store.list()[0].id).unwrap();
        assert!(store.list().is_empty());
        assert_eq!(store.size(), 0, "no queda ningún archivo del proyecto");
    }

    /// Los proyectos de antes (todo en un `.json` sin comprimir) se siguen abriendo y, al guardar, pasan al
    /// formato nuevo: la ficha sola y los análisis comprimidos.
    #[test]
    fn lo_guardado_antes_se_sigue_leyendo() {
        let (store, _, path) = setup("mio_proyectos_viejo_test");
        store.save(&path, path.stamp(), "b", &version(1.0)).unwrap();
        let meta: Value = serde_json::from_slice(&std::fs::read(store.file(&path.id(), "json")).unwrap()).unwrap();
        std::fs::remove_file(store.file(&path.id(), "analisis")).unwrap();
        let old = json!({ "meta": meta["meta"], "analyses": { "b": version(1.0) }, "previous": null });
        std::fs::write(store.file(&path.id(), "json"), old.to_string()).unwrap();
        assert_eq!(store.last(&path), Some(version(1.0)));
        assert_eq!(store.list().len(), 1);

        store.save(&path, path.stamp(), "b", &version(1.0)).unwrap();
        let card = std::fs::read_to_string(store.file(&path.id(), "json")).unwrap();
        assert!(!card.contains("analyses"), "la ficha va sola: {card}");
        assert!(std::fs::read(store.file(&path.id(), "analisis")).unwrap().starts_with(&[0x1f, 0x8b]), "comprimido");
        assert_eq!(store.last(&path), Some(version(1.0)));
    }

    /// De una base no hay archivo que mirar: nunca queda al día (se vuelve a consultar), dice por qué y
    /// lo de la última vez queda para decir qué cambió.
    #[test]
    fn una_base_se_consulta_siempre_y_dice_que_cambio() {
        let dir = std::env::temp_dir().join("mio_proyectos_base_test");
        let _ = std::fs::remove_dir_all(&dir);
        let store = Projects::new(dir).unwrap();
        let source = Origin::Base { id: "abc123".into(), pick: r#"{"tabla":"ventas","esquema":null}"#.into(), changed: Vec::new() };
        let version = |total: f64| json!({ "total": total, "analisis": { "target_col": "monto", "profile": { "n_rows": 1, "n_cols": 2, "quality_score": 60 } } });
        store.save(&source, None, "monto", &version(5.0)).unwrap();
        assert!(store.last(&source).is_none() && store.cached(&source, "monto").is_none(), "no se muestra lo guardado: se consulta de nuevo");
        assert_eq!(store.stale(&source), Some("base"));
        assert!(store.outdated(&source).is_none(), "de una base no hay qué mostrar: se pregunta antes de consultar");
        assert_eq!(store.card(&source).map(|m| m.filas), Some(1));
        assert_eq!(store.analyzed(&source).as_deref(), Some("monto"));
        assert_eq!(store.before(&source, "monto").map(|b| b.0), Some(version(5.0)), "lo de la última vez, para decir qué cambió");
        let m = &store.list()[0];
        assert_eq!((m.path.as_str(), m.hoja.as_deref()), ("base://abc123", Some(r#"{"tabla":"ventas","esquema":null}"#)));
    }

    #[test]
    fn guarda_lo_de_antes_para_decir_que_cambio() {
        let (store, sheet, path) = setup("mio_proyectos_antes_test");
        store.save(&path, path.stamp(), "b", &version(2.0)).unwrap();
        assert_eq!(store.before(&path, "b"), None, "la primera vez no hay antes");

        std::fs::write(&sheet, "a,b\n1,2\n3,4\n").unwrap(); // entró el mes nuevo
        assert_eq!(store.analyzed(&path).as_deref(), Some("b"), "aunque cambió, se sabe qué se miraba");
        assert_eq!(store.before(&path, "b").map(|b| b.0), Some(version(2.0)), "lo guardado es lo de antes");
        let mut second = version(6.0);
        second["cambios"] = json!({ "filas": [1, 2] });
        store.save(&path, path.stamp(), "b", &second).unwrap();
        let before = store.before(&path, "b").unwrap().0;
        assert_eq!(before, changes::summary(&version(2.0)), "ya guardado lo nuevo, lo de antes queda aparte y resumido");
        assert_eq!(changes::compare(&before, &second, 0), changes::compare(&version(2.0), &second, 0), "y alcanza para decir qué cambió");
        assert_eq!(store.before(&path, "a"), None, "de otra columna no había nada");

        std::fs::write(&sheet, "a,b\n1,2\n3,4\n5,6\n").unwrap();
        store.save(&path, path.stamp(), "b", &version(12.0)).unwrap();
        let before = store.before(&path, "b").unwrap().0;
        assert_eq!((before["total"].as_f64(), before.get("cambios")), (Some(6.0), None), "lo de antes es la versión anterior, sin sus propios cambios");
    }

    #[test]
    fn varias_planillas_son_un_proyecto_y_vale_mientras_ninguna_cambie() {
        let dir = std::env::temp_dir().join("mio_proyectos_varias_test");
        let _ = std::fs::remove_dir_all(&dir);
        let store = Projects::new(dir.join("proyectos")).unwrap();
        let (a, b) = (dir.join("enero.csv"), dir.join("febrero.csv"));
        std::fs::write(&a, "x\n1\n").unwrap();
        std::fs::write(&b, "x\n2\n").unwrap();
        let files = |paths: Vec<&PathBuf>, union: Option<Value>| Origin::Files { paths: paths.iter().map(|p| p.to_string_lossy().to_string()).collect(), sheet: None, union, changed: Vec::new() };
        let opened = json!({ "analisis": { "filename": "enero.csv y 1 más", "target_col": "x", "profile": { "n_rows": 2, "n_cols": 2, "quality_score": 50 } } });
        let both = files(vec![&a, &b], None);
        store.save(&both, both.stamp(), "x", &opened).unwrap();
        assert_eq!(store.last(&files(vec![&b, &a], None)), Some(opened), "el orden de los archivos no importa");
        assert_eq!(store.last(&files(vec![&a], None)), None, "una sola es otro proyecto");
        let m = &store.list()[0];
        assert_eq!((m.name.as_str(), m.archivos.len()), ("enero.csv y 1 más", 2));
        let other = json!({ "fuera": ["febrero.csv"], "claves": {} });
        assert_eq!(store.last(&files(vec![&a, &b], Some(other))), None, "otra manera de unirlas es otro proyecto");
        std::fs::write(&b, "x\n2\n3\n").unwrap(); // cambia la segunda
        assert_eq!(store.last(&files(vec![&a, &b], None)), None);
    }

    #[test]
    fn borrar_todos_deja_las_planillas_y_lo_que_no_es_un_proyecto() {
        let dir = std::env::temp_dir().join("mio_proyectos_borrar_test");
        let _ = std::fs::remove_dir_all(&dir);
        let store = Projects::new(dir.clone()).unwrap();
        let sheet = dir.join("ventas.csv");
        std::fs::write(&sheet, "a,b\n1,2\n").unwrap();
        let path = sheet.to_string_lossy().to_string();
        for part in [None, Some("Hoja2".into())] {
            let origin = Origin::file(path.clone(), part);
            store.save(&origin, origin.stamp(), "b", &version(1.0)).unwrap();
        }
        assert_eq!(store.list().len(), 2);
        assert!(store.size() > 0);
        store.clear().unwrap();
        assert!(store.list().is_empty());
        assert_eq!(store.size(), 0);
        assert!(sheet.exists(), "la planilla no se toca");
        std::fs::write(dir.join("a_medias.analisis.tmp"), b"{").unwrap();
        Projects::new(dir.clone()).unwrap();
        assert!(!dir.join("a_medias.analisis.tmp").exists(), "un guardado cortado no queda");
    }
}
