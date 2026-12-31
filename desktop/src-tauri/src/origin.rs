//! De dónde sale lo que se abrió: una planilla (con su hoja, en un Excel o una base SQLite), varias
//! planillas unidas, o lo elegido de una base de datos. Es lo que identifica a un proyecto guardado.

use crate::bases;
use serde_json::Value;
use std::time::UNIX_EPOCH;

/// El número que identifica a un proyecto, a partir de sus textos. Es la cuenta que hacía `rustc-hash` 2.1 con el
/// `Hash` de Rust, escrita acá: ninguna de las dos promete dar siempre lo mismo, y si una versión nueva cambiara,
/// todos los proyectos guardados quedarían huérfanos. No se cambia nunca.
struct ProjectId(u64);

impl ProjectId {
    fn number(&mut self, n: u64) {
        self.0 = self.0.wrapping_add(n).wrapping_mul(0xf1357aea2e62a9c5);
    }

    fn text(&mut self, s: &str) {
        self.number(bytes_hash(s.as_bytes()));
        self.number(0xff);
    }

    fn maybe(&mut self, s: Option<&str>) {
        self.number(s.is_some() as u64);
        if let Some(s) = s {
            self.text(s);
        }
    }

    fn hex(&self) -> String {
        format!("{:016x}", self.0.rotate_left(26))
    }
}

fn bytes_hash(b: &[u8]) -> u64 {
    let word = |at: usize| u64::from_le_bytes(b[at..at + 8].try_into().unwrap());
    let half = |at: usize| u32::from_le_bytes(b[at..at + 4].try_into().unwrap()) as u64;
    let mix = |x: u64, y: u64| {
        let full = x as u128 * y as u128;
        full as u64 ^ (full >> 64) as u64
    };
    let (mut s0, mut s1) = (0x243f6a8885a308d3, 0x13198a2e03707344);
    let len = b.len();
    match len {
        0 => (),
        1..4 => {
            s0 ^= b[0] as u64;
            s1 ^= (b[len - 1] as u64) << 8 | b[len / 2] as u64;
        }
        4..8 => {
            s0 ^= half(0);
            s1 ^= half(len - 4);
        }
        8..=16 => {
            s0 ^= word(0);
            s1 ^= word(len - 8);
        }
        _ => {
            for at in (0..len - 16).step_by(16) {
                (s0, s1) = (s1, mix(s0 ^ word(at), 0xa4093822299f31d0 ^ word(at + 8)));
            }
            s0 ^= word(len - 16);
            s1 ^= word(len - 8);
        }
    }
    mix(s0, s1) ^ len as u64
}

#[derive(Clone, PartialEq, Debug)]
pub enum Origin {
    /// Una planilla o varias para unir: sus rutas, la hoja (en un Excel) y, con varias, cómo unirlas
    /// (`combine::Choices`, como lo manda la pantalla; `None` = lo que sugiere MIO).
    /// `changed`: los arreglos de la limpieza que la persona eligió al revés (`clean::Fix::id`). No hacen a qué
    /// proyecto es: deshacer uno recalcula el mismo proyecto.
    Files { paths: Vec<String>, sheet: Option<String>, union: Option<Value>, changed: Vec<String> },
    /// Una conexión guardada (`bases.rs`) y lo elegido de ella (`Pick::to_json`, siempre escrito igual).
    Base { id: String, pick: String, changed: Vec<String> },
}

impl Origin {
    pub fn file(path: String, sheet: Option<String>) -> Origin {
        Origin::Files { paths: vec![path], sheet, union: None, changed: Vec::new() }
    }

    /// Los arreglos de la limpieza que la persona eligió al revés de MIO.
    pub fn changed(&self) -> &[String] {
        let (Origin::Files { changed, .. } | Origin::Base { changed, .. }) = self;
        changed
    }

    /// Lo mismo, con otra elección de la limpieza.
    pub fn cleaned_as(mut self, new: Vec<String>) -> Origin {
        let (Origin::Files { changed, .. } | Origin::Base { changed, .. }) = &mut self;
        *changed = new;
        self
    }

    pub fn is_base(&self) -> bool {
        matches!(self, Origin::Base { .. })
    }

    /// El proyecto de este origen. Las planillas, en cualquier orden. Una sola (o una base) se identifica
    /// igual que antes de poder unir planillas: los proyectos guardados siguen valiendo.
    pub fn id(&self) -> String {
        let mut h = ProjectId(0);
        match self {
            Origin::Files { paths, sheet, union, .. } => {
                let mut sorted: Vec<&String> = paths.iter().collect();
                sorted.sort();
                if sorted.len() != 1 {
                    h.number(sorted.len() as u64);
                }
                sorted.iter().for_each(|p| h.text(p));
                h.maybe(sheet.as_deref());
                if sorted.len() != 1 {
                    h.maybe(union.as_ref().map(Value::to_string).as_deref());
                }
            }
            Origin::Base { id, pick, .. } => {
                h.text(&bases::source(id));
                h.maybe(Some(pick));
            }
        }
        h.hex()
    }

    /// Tamaño y fecha de modificación de los archivos, para saber si alguno cambió (la suma de los tamaños
    /// y la fecha más nueva: editar cualquiera cambia una de las dos). De una base, nunca: no hay archivo
    /// que mirar, así que lo guardado nunca está al día.
    pub fn stamp(&self) -> Option<(u64, u64)> {
        let Origin::Files { paths, .. } = self else { return None };
        stamp_of(paths)
    }

    /// Cuánto pesan los archivos (de una base, nada: no hay archivo).
    pub fn bytes(&self) -> u64 {
        self.stamp().map_or(0, |(bytes, _)| bytes)
    }

    /// Cómo se anota en la lista de proyectos: la ruta (la primera, con varias; `base://<id>` de una base),
    /// todas las rutas si son varias, cómo se unieron y la hoja (de una base, lo elegido).
    pub fn listed(&self) -> (String, Vec<String>, Option<Value>, Option<String>) {
        match self {
            Origin::Files { paths, sheet, union, .. } => {
                let many = if paths.len() > 1 { paths.clone() } else { Vec::new() };
                (paths.first().cloned().unwrap_or_default(), many, union.clone(), sheet.clone())
            }
            Origin::Base { id, pick, .. } => (bases::source(id), Vec::new(), None, Some(pick.clone())),
        }
    }
}

/// Tamaño y fecha de modificación de estos archivos (`Origin::stamp`); si falta alguno, `None`.
pub fn stamp_of(paths: &[String]) -> Option<(u64, u64)> {
    paths.iter().try_fold((0, 0), |(bytes, newest), path| {
        let m = std::fs::metadata(path).ok()?;
        let modified = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs();
        Some((bytes + m.len(), newest.max(modified)))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Los ids de los proyectos ya guardados, anotados: si alguno cambia, esos proyectos no se encuentran más.
    #[test]
    fn el_id_de_un_proyecto_no_cambia_nunca() {
        let many = |paths: &[&str], union: Option<Value>| Origin::Files { paths: paths.iter().map(|p| p.to_string()).collect(), sheet: None, union, changed: Vec::new() };
        for (origin, id) in [
            (Origin::file("/a/ventas.csv".into(), None), "1dd898cfc91e0662"),
            (Origin::file("/Users/ana/Documentos/ventas 2025.xlsx".into(), Some("Hoja2".into())), "9ac6531c4143a7dd"),
            (Origin::file("C:\\Usuarios\\José\\año.csv".into(), Some("".into())), "f438027b271a5c36"),
            (Origin::Base { id: "x1".into(), pick: r#"{"tabla":"ventas","esquema":null}"#.into(), changed: Vec::new() }, "7fc819b04c11e97c"),
            (many(&["/a/enero.csv", "/a/febrero.csv"], None), "114dd77c973b6199"),
            (many(&["/a", "/bc"], Some(serde_json::json!({ "fuera": ["/a"] }))), "c81427e4675e773f"),
        ] {
            assert_eq!(origin.id(), id, "{origin:?}");
        }
        let one = Origin::file("/a/ventas.csv".into(), None);
        assert_eq!(one.clone().cleaned_as(vec!["totales".into()]).id(), one.id(), "deshacer un arreglo no es otro proyecto");
        assert_eq!(many(&["/a", "/b"], None).id(), many(&["/b", "/a"], None).id(), "el orden de las planillas no importa");
    }

    #[test]
    fn de_una_base_no_hay_archivo_que_mirar() {
        assert!(Origin::Base { id: "x1".into(), pick: "{}".into(), changed: Vec::new() }.stamp().is_none());
    }
}
