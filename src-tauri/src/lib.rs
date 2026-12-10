mod file_io;

use std::path::Path;
use std::sync::{Arc, Mutex, OnceLock};

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{Emitter, Manager, Runtime};

struct PendingOpenFile(Mutex<Option<String>>);
struct RecentFiles(Mutex<Vec<String>>);
struct MenuLocale(Mutex<String>);

fn file_stem(path: &str) -> String {
    Path::new(path)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or(path)
        .replace('&', "&&")
}

fn find_zmind_arg<I>(args: I) -> Option<String>
where
    I: IntoIterator<Item = String>,
{
    args.into_iter().find(|argument| {
        !argument.starts_with('-')
            && Path::new(argument)
                .extension()
                .and_then(|extension| extension.to_str())
                .is_some_and(|extension| extension.eq_ignore_ascii_case("zmind"))
    })
}

#[cfg(windows)]
fn system_ui_locale() -> String {
    use windows::Win32::Globalization::{
        GetUserDefaultUILanguage, LCIDToLocaleName, LOCALE_ALLOW_NEUTRAL_NAMES, MAX_LOCALE_NAME,
    };

    let lcid = unsafe { GetUserDefaultUILanguage() };
    let mut name = [0u16; MAX_LOCALE_NAME as usize];
    let length =
        unsafe { LCIDToLocaleName(lcid as u32, Some(&mut name), LOCALE_ALLOW_NEUTRAL_NAMES) };

    if length > 0 {
        String::from_utf16_lossy(&name[..length as usize - 1])
    } else {
        String::new()
    }
}

#[cfg(not(windows))]
fn system_ui_locale() -> String {
    String::new()
}

fn menu_locale_for(locale: &str) -> &'static str {
    if locale.to_ascii_lowercase().starts_with("zh") {
        "zh"
    } else {
        "en"
    }
}

fn system_menu_locale() -> &'static str {
    menu_locale_for(&system_ui_locale())
}

fn build_menu<R: Runtime>(
    app: &tauri::AppHandle<R>,
    locale: &str,
    recent: &[String],
) -> tauri::Result<Menu<R>> {
    let english = locale == "en";
    let file_label = if english { "File" } else { "文件" };
    let new_label = if english { "New" } else { "新建" };
    let open_label = if english { "Open…" } else { "打开…" };
    let save_label = if english { "Save" } else { "保存" };
    let save_as_label = if english {
        "Save As…"
    } else {
        "另存为…"
    };
    let exit_label = if english { "Exit" } else { "退出" };
    let edit_label = if english { "Edit" } else { "编辑" };
    let undo_label = if english { "Undo" } else { "撤销" };
    let redo_label = if english { "Redo" } else { "重做" };
    let cut_label = if english { "Cut" } else { "剪切" };
    let copy_label = if english { "Copy" } else { "复制" };
    let paste_label = if english { "Paste" } else { "粘贴" };
    let duplicate_label = if english { "Duplicate" } else { "创建副本" };
    let find_label = if english { "Find…" } else { "查找…" };
    let replace_label = if english { "Replace…" } else { "替换…" };
    let recent_label = if english {
        "Recent Files"
    } else {
        "最近文件"
    };
    let no_recent_label = if english {
        "No recent files"
    } else {
        "暂无最近文件"
    };
    let clear_recent_label = if english {
        "Clear Recent Files"
    } else {
        "清除最近文件"
    };
    let help_label = if english { "Help" } else { "帮助" };
    let quick_start_label = if english {
        "Quick Start"
    } else {
        "快速入门"
    };
    let about_label = if english {
        "About Zmind"
    } else {
        "关于 Zmind"
    };

    let new_item = MenuItem::with_id(app, "new", new_label, true, Some("CmdOrCtrl+N"))?;
    let open_item = MenuItem::with_id(app, "open", open_label, true, Some("CmdOrCtrl+O"))?;
    let save_item = MenuItem::with_id(app, "save", save_label, true, Some("CmdOrCtrl+S"))?;
    let save_as_item = MenuItem::with_id(
        app,
        "save-as",
        save_as_label,
        true,
        Some("CmdOrCtrl+Shift+S"),
    )?;
    let file_separator = PredefinedMenuItem::separator(app)?;
    let exit_item = MenuItem::with_id(app, "exit", exit_label, true, None::<&str>)?;
    let undo_item = MenuItem::with_id(app, "undo", undo_label, true, Some("CmdOrCtrl+Z"))?;
    let redo_item = MenuItem::with_id(app, "redo", redo_label, true, Some("CmdOrCtrl+Shift+Z"))?;
    let cut_item = MenuItem::with_id(app, "cut", cut_label, true, Some("CmdOrCtrl+X"))?;
    let copy_item = MenuItem::with_id(app, "copy", copy_label, true, Some("CmdOrCtrl+C"))?;
    let paste_item = MenuItem::with_id(app, "paste", paste_label, true, Some("CmdOrCtrl+V"))?;
    let duplicate_item =
        MenuItem::with_id(app, "duplicate", duplicate_label, true, Some("CmdOrCtrl+D"))?;
    let find_item = MenuItem::with_id(app, "find", find_label, true, Some("CmdOrCtrl+F"))?;
    let replace_item = MenuItem::with_id(app, "replace", replace_label, true, Some("CmdOrCtrl+H"))?;
    let edit_separator_one = PredefinedMenuItem::separator(app)?;
    let edit_separator_two = PredefinedMenuItem::separator(app)?;
    let quick_start_item =
        MenuItem::with_id(app, "quick-start", quick_start_label, true, None::<&str>)?;
    let about_item = MenuItem::with_id(app, "about", about_label, true, None::<&str>)?;

    let recent_menu = Submenu::new(app, recent_label, true)?;
    if recent.is_empty() {
        recent_menu.append(&MenuItem::with_id(
            app,
            "recent-empty",
            no_recent_label,
            false,
            None::<&str>,
        )?)?;
    } else {
        for (index, path) in recent.iter().take(8).enumerate() {
            let label = format!("{}. {}", index + 1, file_stem(path));
            recent_menu.append(&MenuItem::with_id(
                app,
                format!("recent-{index}"),
                label.as_str(),
                true,
                None::<&str>,
            )?)?;
        }
    }
    recent_menu.append(&PredefinedMenuItem::separator(app)?)?;
    recent_menu.append(&MenuItem::with_id(
        app,
        "recent-clear",
        clear_recent_label,
        true,
        None::<&str>,
    )?)?;

    let file_menu = Submenu::with_items(
        app,
        file_label,
        true,
        &[
            &new_item,
            &open_item,
            &save_item,
            &save_as_item,
            &recent_menu,
            &file_separator,
            &exit_item,
        ],
    )?;
    let edit_menu = Submenu::with_items(
        app,
        edit_label,
        true,
        &[
            &undo_item,
            &redo_item,
            &edit_separator_one,
            &cut_item,
            &copy_item,
            &paste_item,
            &duplicate_item,
            &edit_separator_two,
            &find_item,
            &replace_item,
        ],
    )?;
    let help_menu = Submenu::with_items(app, help_label, true, &[&quick_start_item, &about_item])?;

    Menu::with_items(app, &[&file_menu, &edit_menu, &help_menu])
}

#[tauri::command]
fn read_document(path: String) -> Result<Response, String> {
    Ok(Response::new(file_io::read_document_bytes(&path)?))
}

fn request_path(request: &Request<'_>) -> Result<String, String> {
    let path = request
        .headers()
        .get("x-zmind-path")
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| "Missing file path".to_string())?;
    percent_encoding::percent_decode_str(path)
        .decode_utf8()
        .map(|value| value.into_owned())
        .map_err(|_| "Invalid document path".to_string())
}

#[tauri::command]
fn write_document(request: Request<'_>) -> Result<(), String> {
    let path = request_path(&request)?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected a binary document payload".to_string());
    };

    file_io::write_document_bytes(&path, bytes)
}

#[tauri::command]
fn read_binary_file(path: String) -> Result<Response, String> {
    Ok(Response::new(file_io::read_binary_file_bytes(&path)?))
}

#[tauri::command]
fn read_import_file(path: String) -> Result<String, String> {
    file_io::read_import_file(&path)
}

#[tauri::command]
fn write_export(request: Request<'_>) -> Result<(), String> {
    let path = request_path(&request)?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected a binary export payload".to_string());
    };

    file_io::write_export(&path, bytes)
}

fn font_database() -> Arc<fontdb::Database> {
    static FONTDB: OnceLock<Arc<fontdb::Database>> = OnceLock::new();

    FONTDB
        .get_or_init(|| {
            let mut database = fontdb::Database::new();
            database.load_system_fonts();
            Arc::new(database)
        })
        .clone()
}

fn svg_to_pdf(svg: &str) -> Result<Vec<u8>, String> {
    let mut options = usvg::Options::default();
    options.fontdb = font_database();
    let tree = usvg::Tree::from_str(svg, &options).map_err(|error| error.to_string())?;
    svg2pdf::to_pdf(
        &tree,
        svg2pdf::ConversionOptions::default(),
        svg2pdf::PageOptions::default(),
    )
    .map_err(|error| error.to_string())
}

#[tauri::command]
fn open_export_path(path: String) -> Result<(), String> {
    tauri_plugin_opener::open_path(&path, None::<&str>).map_err(|error| error.to_string())
}

#[tauri::command]
fn reveal_export_path(path: String) -> Result<(), String> {
    tauri_plugin_opener::reveal_item_in_dir(&path).map_err(|error| error.to_string())
}

#[tauri::command]
async fn export_svg_pdf(svg: String, path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let pdf = svg_to_pdf(&svg)?;
        file_io::write_export(&path, &pdf)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
fn read_recovery(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let data_dir = file_io::app_data_dir(&app)?;
    file_io::read_recovery_from(&data_dir)
}

#[tauri::command]
fn recovery_path(app: tauri::AppHandle) -> Result<String, String> {
    let data_dir = file_io::app_data_dir(&app)?;
    Ok(file_io::recovery_archive_path(&data_dir)
        .to_string_lossy()
        .into_owned())
}

#[tauri::command]
fn clear_recovery(app: tauri::AppHandle) -> Result<(), String> {
    let data_dir = file_io::app_data_dir(&app)?;
    file_io::clear_recovery_from(&data_dir)
}

#[tauri::command]
fn take_pending_open_file(state: tauri::State<'_, PendingOpenFile>) -> Option<String> {
    state.0.lock().ok().and_then(|mut pending| pending.take())
}

#[tauri::command]
fn set_menu_locale(app: tauri::AppHandle, locale: String) -> Result<(), String> {
    let recent = app
        .state::<RecentFiles>()
        .0
        .lock()
        .map(|items| items.clone())
        .unwrap_or_default();
    let changed = app
        .state::<MenuLocale>()
        .0
        .lock()
        .map(|current| *current != locale)
        .unwrap_or(true);
    if let Ok(mut current) = app.state::<MenuLocale>().0.lock() {
        *current = locale.clone();
    }
    if !changed {
        return Ok(());
    }
    let menu = build_menu(&app, &locale, &recent).map_err(|error| error.to_string())?;
    app.set_menu(menu).map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
fn set_recent_files(app: tauri::AppHandle, paths: Vec<String>) -> Result<(), String> {
    let recent: Vec<String> = paths.into_iter().take(8).collect();
    let changed = app
        .state::<RecentFiles>()
        .0
        .lock()
        .map(|current| *current != recent)
        .unwrap_or(true);
    if let Ok(mut current) = app.state::<RecentFiles>().0.lock() {
        *current = recent.clone();
    }
    if !changed {
        return Ok(());
    }

    let locale = app
        .state::<MenuLocale>()
        .0
        .lock()
        .map(|value| value.clone())
        .unwrap_or_else(|_| "en".to_string());
    let menu = build_menu(&app, &locale, &recent).map_err(|error| error.to_string())?;
    app.set_menu(menu).map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(path) = find_zmind_arg(argv) {
                let _ = app.emit("open-file", path);
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let pending = find_zmind_arg(std::env::args());
            app.manage(PendingOpenFile(Mutex::new(pending)));
            app.manage(RecentFiles(Mutex::new(Vec::new())));
            app.manage(MenuLocale(Mutex::new(system_menu_locale().to_string())));

            let menu = build_menu(app.handle(), system_menu_locale(), &[])?;
            app.handle().set_menu(menu)?;

            let window_handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(5));
                if let Some(window) = window_handle.get_webview_window("main") {
                    if !window.is_visible().unwrap_or(true) {
                        let _ = window.show();
                    }
                }
            });
            Ok(())
        })
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if let Some(index) = id
                .strip_prefix("recent-")
                .and_then(|value| value.parse::<usize>().ok())
            {
                let path = app
                    .state::<RecentFiles>()
                    .0
                    .lock()
                    .ok()
                    .and_then(|items| items.get(index).cloned());
                if let Some(path) = path {
                    let _ = app.emit("open-file", path);
                }
                return;
            }
            if id == "recent-empty" {
                return;
            }
            let _ = app.emit("menu-action", id.to_string());
        })
        .invoke_handler(tauri::generate_handler![
            read_document,
            write_document,
            read_binary_file,
            read_import_file,
            write_export,
            export_svg_pdf,
            open_export_path,
            reveal_export_path,
            read_recovery,
            recovery_path,
            clear_recovery,
            take_pending_open_file,
            set_menu_locale,
            set_recent_files
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::{menu_locale_for, svg_to_pdf};

    #[test]
    fn converts_svg_to_a_pdf_document() {
        let svg = r##"<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60" viewBox="0 0 120 60"><rect width="120" height="60" fill="#ffffff"/><text x="10" y="32" font-family="Microsoft YaHei" font-size="14"><tspan font-weight="700" fill="#ff0000">测试</tspan><tspan> Test</tspan></text></svg>"##;

        let pdf = svg_to_pdf(svg).expect("PDF conversion should succeed");

        assert!(pdf.starts_with(b"%PDF-"));
        assert!(pdf.len() > 100);
    }

    #[test]
    fn rejects_invalid_svg() {
        assert!(svg_to_pdf("not an svg").is_err());
    }

    #[test]
    fn converts_markers_outlined_text_and_images() {
        let svg = r##"<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60" viewBox="0 0 120 60"><defs><marker id="arrow" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L7 3.5L0 7Z" fill="#3B82F6"/></marker></defs><path d="M10 10L100 10" fill="none" stroke="#3B82F6" stroke-width="2" marker-end="url(#arrow)"/><text x="10" y="36" font-family="Microsoft YaHei" font-size="14" paint-order="stroke" stroke="#ffffff" stroke-width="4">中文标签</text><image x="80" y="40" width="8" height="8" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=="/></svg>"##;

        let pdf = svg_to_pdf(svg).expect("PDF conversion should succeed");

        assert!(pdf.starts_with(b"%PDF-"));
        assert!(pdf.len() > 100);
    }

    #[test]
    fn maps_chinese_systems_to_the_chinese_menu() {
        assert_eq!(menu_locale_for("zh-CN"), "zh");
        assert_eq!(menu_locale_for("zh-TW"), "zh");
        assert_eq!(menu_locale_for("zh-Hant-HK"), "zh");
        assert_eq!(menu_locale_for("ZH-CN"), "zh");
    }

    #[test]
    fn maps_other_systems_to_the_english_menu() {
        assert_eq!(menu_locale_for("en-US"), "en");
        assert_eq!(menu_locale_for("ja-JP"), "en");
        assert_eq!(menu_locale_for(""), "en");
    }

    #[cfg(windows)]
    #[test]
    fn reads_the_windows_ui_locale() {
        assert!(!super::system_ui_locale().is_empty());
    }
}
