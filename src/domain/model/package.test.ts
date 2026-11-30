// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankWorkbook } from './document'
import {
  createRecoveryPackage,
  createWorkbookPackage,
  parseRecoveryPackage,
  parseWorkbookPackage,
} from './package'

describe('workbook package', () => {
  it('round-trips the document and assets through zip', () => {
    const workbook = createBlankWorkbook('Packaged')
    workbook.sheets[0].root.image = {
      src: 'asset:abc.png',
      width: 20,
      height: 10,
    }
    const asset = new Uint8Array([1, 2, 3, 4])

    const bytes = createWorkbookPackage(workbook, { 'asset:abc.png': asset })
    const parsed = parseWorkbookPackage(bytes)

    expect(parsed?.workbook.title).toBe('Packaged')
    expect(parsed?.workbook.sheets[0].root.image?.src).toBe('asset:abc.png')
    expect(Array.from(parsed?.assets['asset:abc.png'] ?? [])).toEqual([1, 2, 3, 4])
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

    const bytes = createRecoveryPackage(workbook, { 'asset:x.webp': asset }, {
      path: 'C:\\maps\\recovered.zmind',
      savedAt: '2026-11-30T00:00:00.000Z',
    })
    const parsed = parseRecoveryPackage(bytes)

    expect(parsed?.recovery.path).toBe('C:\\maps\\recovered.zmind')
    expect(parsed?.recovery.savedAt).toBe('2026-11-30T00:00:00.000Z')
    expect(Array.from(parsed?.assets['asset:x.webp'] ?? [])).toEqual([9, 8, 7])
  })

  it('rejects invalid data', () => {
    expect(parseWorkbookPackage(new TextEncoder().encode('not json'))).toBeNull()
    expect(parseWorkbookPackage(new Uint8Array([0x50, 0x4b, 0x00]))).toBeNull()
  })
})
