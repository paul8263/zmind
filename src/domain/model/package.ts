import { strToU8, unzipSync, zipSync } from 'fflate'

import type { MindMapWorkbook } from './types'
import { safeParseWorkbook } from './schema'

export interface WorkbookPackage {
  workbook: MindMapWorkbook
  assets: Record<string, Uint8Array>
}

export interface RecoveryMetadata {
  path: string | null
  savedAt: string
}

export interface RecoveryPackage extends WorkbookPackage {
  recovery: RecoveryMetadata
}

const DOCUMENT_ENTRY = 'document.json'
const RECOVERY_ENTRY = 'recovery.json'
const ASSET_PREFIX = 'assets/'

function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

function decodeText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes)
}

function parseDocument(text: string): MindMapWorkbook | null {
  try {
    const parsed = safeParseWorkbook(JSON.parse(text))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function parseWorkbookPackage(
  input: ArrayBuffer | Uint8Array,
): WorkbookPackage | null {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)

  if (!isZip(bytes)) {
    const workbook = parseDocument(decodeText(bytes))
    return workbook ? { workbook, assets: {} } : null
  }

  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes)
  } catch {
    return null
  }

  const documentBytes = entries[DOCUMENT_ENTRY]
  if (!documentBytes) return null

  const workbook = parseDocument(decodeText(documentBytes))
  if (!workbook) return null

  const assets: Record<string, Uint8Array> = {}
  for (const [name, content] of Object.entries(entries)) {
    if (!name.startsWith(ASSET_PREFIX) || content.length === 0) continue
    assets[`asset:${name.slice(ASSET_PREFIX.length)}`] = content
  }

  return { workbook, assets }
}

function packageEntries(
  workbook: MindMapWorkbook,
  assets: Record<string, Uint8Array>,
): Record<string, Uint8Array> {
  const entries: Record<string, Uint8Array> = {
    [DOCUMENT_ENTRY]: strToU8(JSON.stringify(workbook)),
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
): Uint8Array {
  return zipSync(packageEntries(workbook, assets), { level: 6 })
}

export function createRecoveryPackage(
  workbook: MindMapWorkbook,
  assets: Record<string, Uint8Array>,
  recovery: RecoveryMetadata,
): Uint8Array {
  return zipSync(
    {
      ...packageEntries(workbook, assets),
      [RECOVERY_ENTRY]: strToU8(JSON.stringify(recovery)),
    },
    { level: 6 },
  )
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

  const documentBytes = entries[DOCUMENT_ENTRY]
  const recoveryBytes = entries[RECOVERY_ENTRY]
  if (!documentBytes || !recoveryBytes) return null

  const workbook = parseDocument(decodeText(documentBytes))
  if (!workbook) return null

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

  return { workbook, assets: readAssets(entries), recovery }
}

export function decodePackageText(text: string): WorkbookPackage | null {
  const workbook = parseDocument(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  return workbook ? { workbook, assets: {} } : null
}
