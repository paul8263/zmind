// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankWorkbook } from './document'
import {
  createRecoveryPackage,
  createWorkbookPackage,
  parseRecoveryPackage,
  parseWorkbookPackage,
  parseWorkbookPackageResult,
} from './package'
import { formatWorkbookParseError } from './schema'
import type { MindMapTheme } from '../theme'

const CUSTOM_THEME: MindMapTheme = {
  id: 'custom-packaged',
  name: { zh: '打包主题', en: 'Packaged theme' },
  mode: 'light',
  canvasBg: '#ffffff',
  rootFill: '#111111',
  rootText: '#ffffff',
  branchText: '#ffffff',
  nodeFill: '#ffffff',
  nodeText: '#111111',
  branchPalette: ['#111111', '#222222'],
  builtin: false,
}

describe('workbook package', () => {
  it('round-trips the document, assets and custom themes through zip', () => {
    const workbook = createBlankWorkbook('Packaged')
    workbook.sheets[0].root.image = {
      src: 'asset:abc.png',
      width: 20,
      height: 10,
    }
    const asset = new Uint8Array([1, 2, 3, 4])

    const bytes = createWorkbookPackage(workbook, { 'asset:abc.png': asset }, [CUSTOM_THEME])
    const parsed = parseWorkbookPackage(bytes)

    expect(parsed?.workbook.title).toBe('Packaged')
    expect(parsed?.workbook.sheets[0].root.image?.src).toBe('asset:abc.png')
    expect(Array.from(parsed?.assets['asset:abc.png'] ?? [])).toEqual([1, 2, 3, 4])
    expect(parsed?.themes).toEqual([CUSTOM_THEME])
  })

  it('reads legacy JSON with a BOM', () => {
    const workbook = createBlankWorkbook('Legacy')
    const text = `\uFEFF${JSON.stringify(workbook)}`

    const parsed = parseWorkbookPackage(new TextEncoder().encode(text))

    expect(parsed?.workbook.title).toBe('Legacy')
    expect(parsed?.assets).toEqual({})
  })

  it('round-trips recovery metadata and assets', () => {
    const workbook = createBlankWorkbook('Recovered')
    const asset = new Uint8Array([9, 8, 7])

    const bytes = createRecoveryPackage(
      workbook,
      { 'asset:x.webp': asset },
      {
        path: 'C:\\maps\\recovered.zmind',
        savedAt: '2026-11-30T00:00:00.000Z',
      },
      [CUSTOM_THEME],
    )
    const parsed = parseRecoveryPackage(bytes)

    expect(parsed?.recovery.path).toBe('C:\\maps\\recovered.zmind')
    expect(parsed?.recovery.savedAt).toBe('2026-11-30T00:00:00.000Z')
    expect(Array.from(parsed?.assets['asset:x.webp'] ?? [])).toEqual([9, 8, 7])
    expect(parsed?.themes).toEqual([CUSTOM_THEME])
  })

  it('rejects invalid data', () => {
    expect(parseWorkbookPackage(new TextEncoder().encode('not json'))).toBeNull()
    expect(parseWorkbookPackage(new Uint8Array([0x50, 0x4b, 0x00]))).toBeNull()
  })

  it('reports invalid JSON with a readable error', () => {
    const result = parseWorkbookPackageResult(new TextEncoder().encode('not json'))

    expect(result.ok).toBe(false)
    if (result.ok) return

    expect(result.error.kind).toBe('invalid-json')
    expect(formatWorkbookParseError(result.error)).toContain('not valid JSON')
  })

  it('reports invalid archives with a readable error', () => {
    const result = parseWorkbookPackageResult(new Uint8Array([0x50, 0x4b, 0x00]))

    expect(result.ok).toBe(false)
    if (result.ok) return

    expect(result.error.kind).toBe('archive')
    expect(formatWorkbookParseError(result.error)).toContain('archive')
  })

  it('reports schema issue paths from a zip package', () => {
    const workbook = createBlankWorkbook('Broken')
    ;(workbook.sheets[0].root as unknown as { title: unknown }).title = 42
    const bytes = createWorkbookPackage(workbook, {})

    const result = parseWorkbookPackageResult(bytes)

    expect(result.ok).toBe(false)
    if (result.ok) return

    expect(result.error.kind).toBe('schema')
    expect(result.error.issues[0]?.path).toBe('sheets[0].root.title')
    expect(formatWorkbookParseError(result.error)).toContain('sheets[0].root.title')
  })
})
