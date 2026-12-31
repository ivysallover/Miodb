//! Nada queda escrito sin que se use. Lo privado ya lo avisa el compilador (la CI corre clippy con `-D warnings`);
//! acá se miran las dos cosas que se le escapan: lo público que nadie llama y las librerías que nadie importa.

use regex::Regex;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

fn rust_files(dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for e in std::fs::read_dir(dir).unwrap().flatten() {
        let path = e.path();
        if path.is_dir() {
            out.extend(rust_files(&path));
        } else if path.extension().is_some_and(|x| x == "rs") {
            out.push(path);
        }
    }
    out
}

/// El código de una carpeta, sin comentarios.
fn code(dirs: &[PathBuf]) -> Vec<(PathBuf, String)> {
    let comment = Regex::new(r"//[^\n]*").unwrap();
    dirs.iter().filter(|d| d.is_dir()).flat_map(|d| rust_files(d)).map(|p| (p.clone(), comment.replace_all(&std::fs::read_to_string(&p).unwrap(), "").into_owned())).collect()
}

#[test]
fn todo_lo_publico_se_usa() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
    let (word, item) = (Regex::new(r"\w+").unwrap(), Regex::new(r"pub(?:\([^)]*\))? (?:async )?(?:fn|struct|enum|const|static|type|trait) (\w+)").unwrap());
    let all = code(&["engine/src", "engine/tests", "engine/examples", "src-tauri/src"].map(|d| root.join(d)));
    let mut times: HashMap<&str, usize> = HashMap::new();
    for (_, text) in &all {
        for w in word.find_iter(text) {
            *times.entry(w.as_str()).or_default() += 1;
        }
    }
    let dead: Vec<String> = all.iter().flat_map(|(path, text)| item.captures_iter(text).map(move |c| (path, c.get(1).unwrap().as_str())))
        .filter(|(_, name)| times[name] == 1)
        .map(|(path, name)| format!("{}: {name}", path.display())).collect();
    assert!(dead.is_empty(), "nadie usa:\n{}", dead.join("\n"));
}

#[test]
fn todas_las_librerias_se_usan() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
    let name = Regex::new(r"(?m)^([\w-]+) *=").unwrap();
    for package in ["engine", "src-tauri"] {
        let toml = std::fs::read_to_string(root.join(package).join("Cargo.toml")).unwrap();
        let text: String = code(&["src", "tests", "examples"].map(|d| root.join(package).join(d))).into_iter().map(|(_, t)| t).collect();
        for section in toml.split("\n[").filter(|s| s.starts_with("dependencies]") || s.starts_with("dev-dependencies]")) {
            for c in name.captures_iter(section) {
                let library = c[1].replace('-', "_");
                assert!(Regex::new(&format!(r"\b{library}\b")).unwrap().is_match(&text), "{package}: nadie usa {library}");
            }
        }
    }
}
