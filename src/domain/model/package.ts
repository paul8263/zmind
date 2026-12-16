import { strToU8, unzip, unzipSync, zip, zipSync } from 'fflate'

import type { MindMapTheme } from '../theme'
import { parseCustomThemes } from '../theme'
import type { MindMapWorkbook } from './types'
import { safeParseWorkbook, WorkbookParseError } from './schema'

export interface WorkbookPackage {
  workbook: MindMapWorkbook
  assets: Record<string, Uint8Array>
  themes: MindMapTheme[]
}

export type WorkbookPackageResult =
  | { ok: true; value: WorkbookPackage }
  | { ok: false; error: WorkbookParseError }

export interface RecoveryMetadata {
  path: string | null
  savedAt: string
}

export interface RecoveryPackage extends WorkbookPackage {
  recovery: RecoveryMetadata
}

const DOCUMENT_ENTRY = 'document.json'
const RECOVERY_ENTRY = 'recovery.json'
const THEMES_ENTRY = 'themes.json'
const ASSET_PREFIX = 'assets/'

function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

function decodeText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes)
}

type ParsedDocument =
  | { workbook: MindMapWorkbook }
  | { error: WorkbookParseError }

function parseDocument(text: string): ParsedDocument {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return {
      error: new WorkbookParseError('invalid-json', 'The document is not valid JSON', {
        issues: [
          {
            path: 'document',
            code: 'invalid_json',
            message: 'The document JSON could not be parsed',
          },
        ],
      }),
    }
  }

  const parsed = safeParseWorkbook(data)
  return parsed.success ? { workbook: parsed.data } : { error: parsed.error }
}

function parseThemes(bytes: Uint8Array | undefined): MindMapTheme[] {
  if (!bytes) return []

  try {
    return parseCustomThemes(JSON.parse(decodeText(bytes)))
  } catch {
    return []
  }
}

function archiveError(message: string): WorkbookParseError {
  return new WorkbookParseError('archive', message, {
    issues: [
      {
        path: 'archive',
        code: 'invalid_archive',
        message: 'The document archive could not be read',
      },
    ],
  })
}

function parsePackageEntries(
  entries: Record<string, Uint8Array>,
): WorkbookPackageResult {
  const documentBytes = entries[DOCUMENT_ENTRY]
  if (!documentBytes) {
    return {
      ok: false,
      error: new WorkbookParseError(
        'archive',
        'The document archive is missing document.json',
        {
          issues: [
            {
              path: DOCUMENT_ENTRY,
              code: 'missing_entry',
              message: 'Required entry is missing',
            },
          ],
        },
      ),
    }
  }

  const document = parseDocument(decodeText(documentBytes))
  if ('error' in document) return { ok: false, error: document.error }

  return {
    ok: true,
    value: {
      workbook: document.workbook,
      assets: readAssets(entries),
      themes: parseThemes(entries[THEMES_ENTRY]),
    },
  }
}

export function parseWorkbookPackageResult(
  input: ArrayBuffer | Uint8Array,
): WorkbookPackageResult {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)

  if (!isZip(bytes)) {
    const document = parseDocument(decodeText(bytes))
    if ('error' in document) return { ok: false, error: document.error }

    return {
      ok: true,
      value: { workbook: document.workbook, assets: {}, themes: [] },
    }
  }

  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes)
  } catch {
    return { ok: false, error: archiveError('The document archive could not be read') }
  }

  return parsePackageEntries(entries)
}

export function parseWorkbookPackage(
  input: ArrayBuffer | Uint8Array,
): WorkbookPackage | null {
  const result = parseWorkbookPackageResult(input)
  return result.ok ? result.value : null
}

export function parseWorkbookPackageAsync(
  input: ArrayBuffer | Uint8Array,
): Promise<WorkbookPackageResult> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)

  if (!isZip(bytes)) {
    return Promise.resolve(parseWorkbookPackageResult(bytes))
  }

  if (typeof Worker === 'undefined') {
    try {
      return Promise.resolve(parseWorkbookPackageResult(bytes))
    } catch {
      return Promise.resolve({
        ok: false,
        error: archiveError('The document archive could not be read'),
      })
    }
  }

  return new Promise((resolve) => {
    unzip(bytes, (error, entries) => {
      if (error) {
        resolve({
          ok: false,
          error: archiveError('The document archive could not be read'),
        })
        return
      }

      resolve(parsePackageEntries(entries))
    })
  })
}

function packageEntries(
  workbook: MindMapWorkbook,
  assets: Record<string, Uint8Array>,
  themes: MindMapTheme[],
): Record<string, Uint8Array> {
  const entries: Record<string, Uint8Array> = {
    [DOCUMENT_ENTRY]: strToU8(JSON.stringify(workbook)),
    [THEMES_ENTRY]: strToU8(JSON.stringify(themes)),
  }

  for (const [src, bytes] of Object.entries(assets)) {
    const name = src.startsWith('asset:') ? src.slice('asset:'.length) : src
    if (!name) continue
    entries[`${ASSET_PREFIX}${name}`] = bytes
  }

  return entries
}

function readAssets(entries: Record<string, Uint8Array>): Record<string, Uint8Array> {
  const assets: Record<string, Uint8Array> = {}
  for (const [name, content] of Object.entries(entries)) {
    if (!name.startsWith(ASSET_PREFIX) || content.length === 0) continue
    assets[`asset:${name.slice(ASSET_PREFIX.length)}`] = content
  }
  return assets
}

export function createWorkbookPackage(
  workbook: MindMapWorkbook,
  assets: Record<string, Uint8Array>,
  themes: MindMapTheme[] = [],
): Uint8Array {
  return zipSync(packageEntries(workbook, assets, themes), { level: 6 })
}

export function createWorkbookPackageAsync(
  workbook: MindMapWorkbook,
  assets: Record<string, Uint8Array>,
  themes: MindMapTheme[] = [],
): Promise<Uint8Array> {
  const entries = packageEntries(workbook, assets, themes)

  if (typeof Worker === 'undefined') {
    try {
      return Promise.resolve(zipSync(entries, { level: 6 }))
    } catch (error) {
      return Promise.reject(error)
    }
  }

  return new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => {
      if (error) reject(error)
      else resolve(data)
    })
  })
}

export function createRecoveryPackage(
  workbook: MindMapWorkbook,
  assets: Record<string, Uint8Array>,
  recovery: RecoveryMetadata,
  themes: MindMapTheme[] = [],
): Uint8Array {
  return zipSync(recoveryEntries(workbook, assets, recovery, themes), { level: 6 })
}

function recoveryEntries(
  workbook: MindMapWorkbook,
  assets: Record<string, Uint8Array>,
  recovery: RecoveryMetadata,
  themes: MindMapTheme[],
): Record<string, Uint8Array> {
  return {
    ...packageEntries(workbook, assets, themes),
    [RECOVERY_ENTRY]: strToU8(JSON.stringify(recovery)),
  }
}

/**
 * Autosave runs on the main thread after short idle periods. Use the async zip
 * API so compression can happen off the UI thread, and a low level because
 * recovery snapshots are temporary data where speed matters more than size.
 */
export function createRecoveryPackageAsync(
  workbook: MindMapWorkbook,
  assets: Record<string, Uint8Array>,
  recovery: RecoveryMetadata,
  themes: MindMapTheme[] = [],
): Promise<Uint8Array> {
  const entries = recoveryEntries(workbook, assets, recovery, themes)

  if (typeof Worker === 'undefined') {
    try {
      return Promise.resolve(zipSync(entries, { level: 1 }))
    } catch (error) {
      return Promise.reject(error)
    }
  }

  return new Promise((resolve, reject) => {
    zip(entries, { level: 1 }, (error, data) => {
      if (error) reject(error)
      else resolve(data)
    })
  })
}

function parseRecoveryEntries(
  entries: Record<string, Uint8Array>,
): RecoveryPackage | null {
  const documentBytes = entries[DOCUMENT_ENTRY]
  const recoveryBytes = entries[RECOVERY_ENTRY]
  if (!documentBytes || !recoveryBytes) return null

  const document = parseDocument(decodeText(documentBytes))
  if ('error' in document) return null
  const workbook = document.workbook

  let recovery: RecoveryMetadata
  try {
    const parsed = JSON.parse(decodeText(recoveryBytes)) as Partial<RecoveryMetadata>
    if (typeof parsed.savedAt !== 'string') return null
    recovery = {
      path: typeof parsed.path === 'string' ? parsed.path : null,
      savedAt: parsed.savedAt,
    }
  } catch {
    return null
  }

  return {
    workbook,
    assets: readAssets(entries),
    themes: parseThemes(entries[THEMES_ENTRY]),
    recovery,
  }
}

export function parseRecoveryPackage(
  input: ArrayBuffer | Uint8Array,
): RecoveryPackage | null {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (!isZip(bytes)) return null

  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes)
  } catch {
    return null
  }

  return parseRecoveryEntries(entries)
}

export function parseRecoveryPackageAsync(
  input: ArrayBuffer | Uint8Array,
): Promise<RecoveryPackage | null> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (!isZip(bytes)) return Promise.resolve(null)

  if (typeof Worker === 'undefined') {
    try {
      return Promise.resolve(parseRecoveryPackage(bytes))
    } catch {
      return Promise.resolve(null)
    }
  }

  return new Promise((resolve) => {
    unzip(bytes, (error, entries) => {
      resolve(error ? null : parseRecoveryEntries(entries))
    })
  })
}

export function decodePackageText(text: string): WorkbookPackage | null {
  const document = parseDocument(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  return 'error' in document
    ? null
    : { workbook: document.workbook, assets: {}, themes: [] }
}
