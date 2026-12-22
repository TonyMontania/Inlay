use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request, Response};

const IMAGE_EXT: &[&str] = &["jpg", "jpeg", "png", "webp", "bmp", "gif", "avif"];
const MAX_DEPTH: usize = 4;

fn is_image(p: &Path) -> bool {
    p.extension().and_then(|e| e.to_str()).map(|e| IMAGE_EXT.contains(&e.to_ascii_lowercase().as_str())).unwrap_or(false)
}

/// Folders where "Tidy folders" puts the scans it could not recognise, in each language of the
/// app; they are never read as part of the album.
const UNRECOGNIZED: &[&str] = &["Unrecognized", "Sin reconocer"];

fn is_set_aside(p: &Path) -> bool {
    p.file_name().map(|n| n.to_string_lossy()).is_some_and(|n| UNRECOGNIZED.iter().any(|u| n.eq_ignore_ascii_case(u)))
}

/// Image files below `dir`, as "/"-separated paths relative to it.
fn images_in(dir: &Path) -> Vec<String> {
    fn walk(base: &Path, dir: &Path, depth: usize, out: &mut Vec<String>) {
        let Ok(rd) = std::fs::read_dir(dir) else { return };
        let mut entries: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|e| e.path())).collect();
        entries.sort();
        for p in entries {
            if p.is_dir() {
                if depth < MAX_DEPTH && !is_set_aside(&p) {
                    walk(base, &p, depth + 1, out);
                }
            } else if is_image(&p) {
                if let Ok(rel) = p.strip_prefix(base) {
                    out.push(rel.to_string_lossy().replace('\\', "/"));
                }
            }
        }
    }
    let mut out = Vec::new();
    walk(dir, dir, 0, &mut out);
    out
}

fn has_direct_images(dir: &Path) -> bool {
    std::fs::read_dir(dir).map(|rd| rd.filter_map(|e| e.ok()).any(|e| is_image(&e.path()))).unwrap_or(false)
}

fn subdirs(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = std::fs::read_dir(dir)
        .map(|rd| rd.filter_map(|e| e.ok().map(|e| e.path())).filter(|p| p.is_dir() && !is_set_aside(p)).collect())
        .unwrap_or_default();
    v.sort();
    v
}

#[derive(Serialize)]
struct Album {
    path: String,
    name: String,
    files: Vec<String>,
}

/// Image files of one album folder.
#[tauri::command(async)]
fn list_images(dir: String) -> Vec<String> {
    images_in(Path::new(&dir))
}

/// Albums under a collection folder: each subfolder with scans is an album.
/// "Artist/Album" layouts are followed one level down.
#[tauri::command(async)]
fn list_albums(root: String) -> Vec<Album> {
    let root = PathBuf::from(root);
    let mut out = Vec::new();
    let mut push = |p: &Path, name: String| {
        let files = images_in(p);
        if !files.is_empty() {
            out.push(Album { path: p.to_string_lossy().into_owned(), name, files });
        }
    };
    if has_direct_images(&root) {
        let name = root.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        push(&root, name);
        return out;
    }
    for d in subdirs(&root) {
        let dname = d.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let inner = subdirs(&d);
        // A folder of albums (artist folder): no images of its own, subfolders that have them
        // and do not look like scan subfolders (CD1, Booklet, Scans…).
        let looks_like_parts = inner.iter().any(|s| {
            let n = s.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
            ["cd", "disc", "disk", "booklet", "scan", "art", "cover", "obi", "dvd", "bd"].iter().any(|k| n.starts_with(k))
        });
        if !has_direct_images(&d) && !inner.is_empty() && !looks_like_parts {
            for a in inner {
                let aname = a.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                push(&a, format!("{dname} — {aname}"));
            }
        } else {
            push(&d, dname);
        }
    }
    out
}

/// A path inside the album folder: relative, no "..", no drive or root.
fn inside(base: &Path, rel: &str) -> Result<PathBuf, String> {
    let p = Path::new(rel);
    let ok = !rel.is_empty() && p.components().all(|c| matches!(c, std::path::Component::Normal(_)));
    if !ok {
        return Err(format!("path not allowed: {rel}"));
    }
    Ok(base.join(p))
}

/// `path`, or the first of "name (2).ext", "name (3).ext"… that is not taken.
fn free_name(path: PathBuf) -> PathBuf {
    if !path.exists() {
        return path;
    }
    let stem = path.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let ext = path.extension().map(|s| format!(".{}", s.to_string_lossy())).unwrap_or_default();
    (2..).map(|n| path.with_file_name(format!("{stem} ({n}){ext}"))).find(|p| !p.exists()).unwrap_or(path)
}

/// Renames / moves files inside one album folder (never deletes). Moves go through temporary
/// names first, so swaps work; a name already taken gets " (2)", " (3)"… Returns the moves
/// actually made, [from, to], for undo.
#[tauri::command(async)]
fn move_files(base: String, moves: Vec<[String; 2]>) -> Result<Vec<[String; 2]>, String> {
    let base = PathBuf::from(base);
    // Check every path before touching anything.
    for [from, to] in &moves {
        inside(&base, from)?;
        inside(&base, to)?;
    }
    let mut staged: Vec<(PathBuf, PathBuf, String, String)> = Vec::new();
    // 1. Every source to a temporary name next to it.
    for (i, [from, to]) in moves.iter().enumerate() {
        if from == to {
            continue;
        }
        let src = inside(&base, from)?;
        if !src.is_file() {
            continue;
        }
        let tmp = free_name(src.with_file_name(format!(".inlay-move-{i}.tmp")));
        if let Err(e) = std::fs::rename(&src, &tmp) {
            for (s, t, _, _) in staged.iter().rev() {
                let _ = std::fs::rename(t, s);
            }
            return Err(format!("{from}: {e}"));
        }
        staged.push((src, tmp, from.clone(), to.clone()));
    }
    // 2. Temporary names to their places.
    let mut done = Vec::new();
    for (src, tmp, from, to) in staged {
        let dst = inside(&base, &to)?;
        if let Some(parent) = dst.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let dst = free_name(dst);
        match std::fs::rename(&tmp, &dst) {
            Ok(()) => {
                let rel = dst.strip_prefix(&base).map(|p| p.to_string_lossy().replace('\\', "/")).unwrap_or(to);
                done.push([from, rel]);
            }
            Err(_) => {
                // Put it back where it was rather than leave a temporary name.
                // Its old name may be taken by now (a swap): never write over another scan.
                let _ = std::fs::rename(&tmp, free_name(src));
            }
        }
    }
    Ok(done)
}

/// Reads a whole file and returns its bytes raw (not JSON).
#[tauri::command(async)]
fn read_file(path: String) -> Result<Response, String> {
    std::fs::read(&path).map(Response::new).map_err(|e| format!("{path}: {e}"))
}

/// A stamp per file from its modification time and size (0 when it is missing): lets the app
/// notice scans edited in another program and load them again.
#[tauri::command(async)]
fn file_stamps(paths: Vec<String>) -> Vec<u64> {
    paths
        .iter()
        .map(|p| {
            let Ok(m) = std::fs::metadata(p) else { return 0 };
            let ms = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64);
            ms.wrapping_mul(31).wrapping_add(m.len())
        })
        .collect()
}

/// Where saved data lives: an `inlay-data` folder next to the program, so it travels with the
/// portable build. Falls back to the user's own data folder when that one is not writable, and
/// always uses it on macOS, where writing inside the .app would break it.
fn data_dir() -> PathBuf {
    let beside = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.join("inlay-data")));
    if let Some(dir) = beside.filter(|_| !cfg!(target_os = "macos")) {
        if std::fs::create_dir_all(&dir).is_ok() {
            let probe = dir.join(".write-test");
            if std::fs::write(&probe, b"").is_ok() {
                let _ = std::fs::remove_file(probe);
                return dir;
            }
        }
    }
    let dir = user_data().unwrap_or_else(std::env::temp_dir).join("Inlay");
    let _ = std::fs::create_dir_all(&dir);
    dir
}

/// The system's folder for a user's app data.
fn user_data() -> Option<PathBuf> {
    let var = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from);
    if cfg!(windows) {
        var("LOCALAPPDATA")
    } else if cfg!(target_os = "macos") {
        var("HOME").map(|h| h.join("Library/Application Support"))
    } else {
        var("XDG_DATA_HOME").or_else(|| var("HOME").map(|h| h.join(".local/share")))
    }
}

fn store_path(name: &str) -> Result<PathBuf, String> {
    if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err(format!("invalid data file name: {name}"));
    }
    Ok(data_dir().join(format!("{name}.json")))
}

/// Reads a saved JSON document (album setups, settings); None when it does not exist yet.
#[tauri::command]
fn store_read(name: String) -> Result<Option<String>, String> {
    let path = store_path(&name)?;
    match std::fs::read_to_string(&path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("{}: {e}", path.display())),
    }
}

/// Saves a JSON document, writing a temporary file first so a crash never leaves it half written.
#[tauri::command]
fn store_write(name: String, text: String) -> Result<(), String> {
    let path = store_path(&name)?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, text).map_err(|e| format!("{}: {e}", tmp.display()))?;
    std::fs::rename(&tmp, &path).map_err(|e| format!("{}: {e}", path.display()))
}

/// Writes raw bytes (e.g. a PNG screenshot) to the path given in the
/// percent-encoded `x-path` header. The body is sent raw, not as JSON.
#[tauri::command]
fn save_bytes(request: Request<'_>) -> Result<(), String> {
    let header = request.headers().get("x-path").ok_or("missing destination path")?.to_str().map_err(|e| e.to_string())?;
    let path = percent_encoding::percent_decode_str(header).decode_utf8().map_err(|e| e.to_string())?.into_owned();
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw bytes".into());
    };
    std::fs::write(&path, bytes).map_err(|e| format!("{path}: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            save_bytes,
            read_file,
            file_stamps,
            list_images,
            list_albums,
            store_read,
            store_write,
            move_files
        ])
        .run(tauri::generate_context!())
        .expect("error while starting Inlay");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(p: &Path) {
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, b"x").unwrap();
    }

    #[test]
    fn moves_and_swaps_without_losing_files() {
        let dir = std::env::temp_dir().join(format!("inlay-move-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("Scans")).unwrap();
        std::fs::write(dir.join("a.jpg"), b"A").unwrap();
        std::fs::write(dir.join("b.jpg"), b"B").unwrap();
        std::fs::write(dir.join("Scans/c.jpg"), b"C").unwrap();
        std::fs::write(dir.join("Front.jpg"), b"old").unwrap();
        let base = dir.to_string_lossy().into_owned();
        let m = |a: &str, b: &str| [a.to_string(), b.to_string()];
        let done =
            move_files(base.clone(), vec![m("a.jpg", "b.jpg"), m("b.jpg", "a.jpg"), m("Scans/c.jpg", "Front.jpg"), m("x.jpg", "../y.jpg")]);
        assert!(done.is_err(), "paths outside the folder are refused");
        let done = move_files(base, vec![m("a.jpg", "b.jpg"), m("b.jpg", "a.jpg"), m("Scans/c.jpg", "Front.jpg")]).unwrap();
        assert_eq!(std::fs::read(dir.join("b.jpg")).unwrap(), b"A");
        assert_eq!(std::fs::read(dir.join("a.jpg")).unwrap(), b"B");
        assert_eq!(std::fs::read(dir.join("Front (2).jpg")).unwrap(), b"C");
        assert_eq!(std::fs::read(dir.join("Front.jpg")).unwrap(), b"old");
        assert_eq!(done.len(), 3);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn skips_scans_set_aside_in_either_language() {
        let dir = std::env::temp_dir().join(format!("inlay-aside-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        touch(&dir.join("Front.jpg"));
        touch(&dir.join("Sin reconocer/a.jpg"));
        touch(&dir.join("Unrecognized/b.jpg"));
        assert_eq!(list_images(dir.to_string_lossy().into_owned()), ["Front.jpg"]);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_free_name_never_replaces_a_file() {
        let dir = std::env::temp_dir().join(format!("inlay-free-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        touch(&dir.join("Front.jpg"));
        touch(&dir.join("Front (2).jpg"));
        assert_eq!(free_name(dir.join("Front.jpg")), dir.join("Front (3).jpg"));
        assert_eq!(free_name(dir.join("Back.jpg")), dir.join("Back.jpg"));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn finds_albums_in_flat_and_artist_layouts() {
        let root = std::env::temp_dir().join(format!("inlay-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        // Flat album with scan subfolders.
        touch(&root.join("Album One/Front.jpg"));
        touch(&root.join("Album One/CD1/Disc.jpg"));
        touch(&root.join("Album One/Booklet/01.png"));
        // Artist folder holding two albums.
        touch(&root.join("Artist/First LP/Front.jpg"));
        touch(&root.join("Artist/Second LP/Scans/Back.jpg"));
        // Not an album.
        touch(&root.join("Notes/readme.txt"));

        let albums = list_albums(root.to_string_lossy().into_owned());
        let names: Vec<_> = albums.iter().map(|a| a.name.as_str()).collect();
        assert_eq!(names, ["Album One", "Artist — First LP", "Artist — Second LP"]);
        assert_eq!(albums[0].files, ["Booklet/01.png", "CD1/Disc.jpg", "Front.jpg"]);
        assert_eq!(albums[2].files, ["Scans/Back.jpg"]);

        // Opening one album folder directly lists it as the only album.
        let one = list_albums(root.join("Album One").to_string_lossy().into_owned());
        assert_eq!(one.len(), 1);
        std::fs::remove_dir_all(&root).unwrap();
    }
}
