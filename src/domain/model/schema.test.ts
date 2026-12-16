// @vitest-environment node

import { describe, expect, it } from 'vitest'

import {
  createBlankSheet,
  createBlankWorkbook,
  createDemoSheet,
  createWorkbookFromSheet,
} from './document'
import {
  formatWorkbookParseError,
  parseWorkbook,
  safeParseWorkbook,
  WorkbookParseError,
} from './schema'

describe('mind map workbook schema', () => {
  it('parses a blank workbook', () => {
    const workbook = createBlankWorkbook()

    expect(parseWorkbook(workbook)).toEqual(workbook)
  })

  it('migrates a version 3 workbook to version 4', () => {
    const workbook = { ...createBlankWorkbook(), schemaVersion: 3 }

    expect(parseWorkbook(workbook).schemaVersion).toBe(4)
  })

  it('parses a workbook with multiple sheets', () => {
    const workbook = createBlankWorkbook()
    const sheet = createDemoSheet()
    workbook.sheets.push(sheet)
    workbook.activeSheetId = sheet.id

    const parsed = parseWorkbook(workbook)

    expect(parsed.sheets).toHaveLength(2)
    expect(parsed.sheets[1].root.children).toHaveLength(3)
    expect(parsed.activeSheetId).toBe(sheet.id)
  })

  it('migrates a version 1 document to a single-sheet workbook', () => {
    const sheet = createDemoSheet()
    const legacy = { schemaVersion: 1, ...sheet }

    const workbook = parseWorkbook(legacy)

    expect(workbook.schemaVersion).toBe(4)
    expect(workbook.title).toBe(sheet.title)
    expect(workbook.sheets).toHaveLength(1)
    expect(workbook.sheets[0]).toEqual(sheet)
    expect(workbook.activeSheetId).toBe(sheet.id)
  })

  it('parses topic markers', () => {
    const workbook = createBlankWorkbook()
    workbook.sheets[0].root.markers = [
      { type: 'priority', color: 'red', value: '1' },
      { type: 'progress', value: '50' },
    ]

    const parsed = parseWorkbook(workbook)

    expect(parsed.sheets[0].root.markers).toEqual([
      { type: 'priority', color: 'red', value: '1' },
      { type: 'progress', value: '50' },
    ])
  })

  it('parses notes and hyperlinks', () => {
    const workbook = createBlankWorkbook()
    workbook.sheets[0].root.notes = 'line one\nline two'
    workbook.sheets[0].root.hyperlink = 'https://example.com'

    const parsed = parseWorkbook(workbook)

    expect(parsed.sheets[0].root.notes).toBe('line one\nline two')
    expect(parsed.sheets[0].root.hyperlink).toBe('https://example.com')
  })

  it('parses relationship line types, anchors and controls', () => {
    const workbook = createBlankWorkbook()
    workbook.sheets[0].relationships = [
      {
        id: 'r1',
        fromId: workbook.sheets[0].root.id,
        toId: workbook.sheets[0].root.id,
        style: { line: 'bezier', arrow: 'both' },
        anchors: {
          from: { side: 'top', position: 0.25 },
          to: { side: 'bottom', position: 0.75 },
        },
        controls: {
          from: { dx: 40, dy: -20 },
          to: { dx: -40, dy: 20 },
        },
      },
    ]

    const parsed = parseWorkbook(workbook)

    expect(parsed.sheets[0].relationships[0]).toEqual(workbook.sheets[0].relationships[0])
  })

  it('rejects an out-of-range relationship anchor position', () => {
    const workbook = createBlankWorkbook()
    workbook.sheets[0].relationships = [
      {
        id: 'r1',
        fromId: workbook.sheets[0].root.id,
        toId: workbook.sheets[0].root.id,
        anchors: { from: { side: 'top', position: 1.5 } },
      },
    ]

    expect(() => parseWorkbook(workbook)).toThrow()
  })

  it('migrates v2 boundaries and summaries to nodeIds', () => {
    const workbook = createBlankWorkbook()
    const v2 = {
      ...workbook,
      schemaVersion: 2,
      sheets: [
        {
          ...workbook.sheets[0],
          boundaries: [{ id: 'b1', nodeId: 'n1', label: 'Group' }],
          summaries: [{ id: 's1', nodeId: 'n1', title: 'Summary' }],
        },
      ],
    }

    const parsed = parseWorkbook(v2)

    expect(parsed.schemaVersion).toBe(4)
    expect(parsed.sheets[0].boundaries).toEqual([{ id: 'b1', nodeIds: ['n1'], label: 'Group' }])
    expect(parsed.sheets[0].summaries).toEqual([{ id: 's1', nodeIds: ['n1'], title: 'Summary' }])
  })

  it('rejects markers with unknown colors', () => {
    const workbook = createBlankWorkbook()
    workbook.sheets[0].root.markers = [{ type: 'solid', color: 'pink' } as never]

    expect(safeParseWorkbook(workbook).success).toBe(false)
  })

  it('rejects invalid workbooks', () => {
    expect(safeParseWorkbook({}).success).toBe(false)
    expect(safeParseWorkbook({ schemaVersion: 4 }).success).toBe(false)

    const workbook = createWorkbookFromSheet(createBlankSheet())
    expect(safeParseWorkbook({ ...workbook, sheets: [] }).success).toBe(false)
    expect(() => parseWorkbook({})).toThrow()
  })

  it('reports schema issues with field paths and without input values', () => {
    const workbook = JSON.parse(JSON.stringify(createBlankWorkbook())) as Record<
      string,
      unknown
    >
    const sheets = workbook.sheets as Array<{ root: { title: unknown } }>
    sheets[0].root.title = 42

    const result = safeParseWorkbook(workbook)

    expect(result.success).toBe(false)
    if (result.success) return

    expect(result.error).toBeInstanceOf(WorkbookParseError)
    expect(result.error.kind).toBe('schema')
    expect(result.error.schemaVersion).toBe(4)
    expect(result.error.issues[0]?.path).toBe('sheets[0].root.title')

    const detail = formatWorkbookParseError(result.error)
    expect(detail).toContain('sheets[0].root.title')
    expect(detail).not.toContain('42')
  })

  it('reports unsupported schema versions explicitly', () => {
    const result = safeParseWorkbook({
      ...createBlankWorkbook(),
      schemaVersion: 99,
    })

    expect(result.success).toBe(false)
    if (result.success) return

    expect(result.error.kind).toBe('unsupported-version')
    expect(result.error.schemaVersion).toBe(99)
    expect(formatWorkbookParseError(result.error)).toContain('schemaVersion 99')
  })
})

describe('rich title schema', () => {
  it('round-trips title runs', () => {
    const sheet = createBlankSheet('Rich', 'Root')
    sheet.root.title = 'Bold red'
    sheet.root.titleRuns = [
      { text: 'Bold', bold: true },
      { text: ' red', color: '#ff0000', fontSize: 18 },
    ]
    const workbook = createWorkbookFromSheet(sheet)

    const parsed = parseWorkbook(JSON.parse(JSON.stringify(workbook)))

    expect(parsed.sheets[0].root.titleRuns).toEqual(sheet.root.titleRuns)
  })
})
