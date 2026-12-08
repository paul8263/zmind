import { invoke, isTauri } from '@tauri-apps/api/core'
import { open, save } from '@tauri-apps/plugin-dialog'

export interface FileDialogOptions {
  title: string
  filterName: string
  extensions?: string[]
}

export function isDesktop(): boolean {
  return isTauri()
}

export async function openFileDialog(options: FileDialogOptions): Promise<string | null> {
  const selected = await open({
    title: options.title,
    multiple: false,
    directory: false,
    filters: [{ name: options.filterName, extensions: options.extensions ?? ['zmind'] }],
  })

  return typeof selected === 'string' ? selected : null
}

export async function saveFileDialog(
  options: FileDialogOptions & { defaultPath: string },
): Promise<string | null> {
  const selected = await save({
    title: options.title,
    defaultPath: options.defaultPath,
    filters: [{ name: options.filterName, extensions: options.extensions ?? ['zmind'] }],
  })

  return selected ?? null
}

export function readDocumentFile(path: string): Promise<ArrayBuffer> {
  return invoke<ArrayBuffer>('read_document', { path })
}

export function writeDocumentFile(path: string, contents: Uint8Array): Promise<void> {
  return invoke<void>('write_document', contents, {
    headers: { 'x-zmind-path': encodeURIComponent(path) },
  })
}

export function readImportFile(path: string): Promise<string> {
  return invoke<string>('read_import_file', { path })
}

export function readBinaryFile(path: string): Promise<ArrayBuffer> {
  return invoke<ArrayBuffer>('read_binary_file', { path })
}

export function writeExportFile(path: string, contents: Uint8Array): Promise<void> {
  return invoke<void>('write_export', contents, {
    headers: { 'x-zmind-path': encodeURIComponent(path) },
  })
}

export function exportSvgPdf(path: string, svg: string): Promise<void> {
  return invoke<void>('export_svg_pdf', { path, svg })
}

export function openExportPath(path: string): Promise<void> {
  return invoke<void>('open_export_path', { path })
}

export function revealExportPath(path: string): Promise<void> {
  return invoke<void>('reveal_export_path', { path })
}

export async function readRecovery(): Promise<ArrayBuffer | string | null> {
  const path = await invoke<string>('recovery_path')
  try {
    return await readDocumentFile(path)
  } catch {
    return invoke<string | null>('read_recovery')
  }
}

export async function writeRecovery(contents: Uint8Array): Promise<void> {
  const path = await invoke<string>('recovery_path')
  return writeDocumentFile(path, contents)
}

export function clearRecovery(): Promise<void> {
  return invoke<void>('clear_recovery')
}

export function takePendingOpenFile(): Promise<string | null> {
  return invoke<string | null>('take_pending_open_file')
}

export function setMenuLocale(locale: 'zh' | 'en'): Promise<void> {
  return invoke<void>('set_menu_locale', { locale })
}

export function setRecentFiles(paths: string[]): Promise<void> {
  return invoke<void>('set_recent_files', { paths })
}
