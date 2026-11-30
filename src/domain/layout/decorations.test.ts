// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import { resolveTheme } from '@/domain/theme'

import { layoutDocument } from './logical'

function makeSheet() {
  const sheet = createBlankSheet()
  const a = createTopic('A')
  const b = createTopic('B')
  const a1 = createTopic('A1')
  a.children.push(a1)
  sheet.root.children.push(a, b)
  return { sheet, a, b }
}

describe('layout decorations', () => {
  it('lays out boundaries, summaries and relationships', () => {
    const { sheet, a, b } = makeSheet()
    sheet.boundaries = [{ id: 'boundary-1', nodeIds: [a.id], label: 'Group' }]
    sheet.summaries = [{ id: 'summary-1', nodeIds: [a.id, b.id], title: 'Summary' }]
    sheet.relationships = [{ id: 'rel-1', fromId: a.id, toId: b.id, label: 'depends' }]

    const layout = layoutDocument(sheet, resolveTheme('classic'))

    expect(layout.boundaries).toHaveLength(1)
    expect(layout.summaries).toHaveLength(1)
    expect(layout.relationships).toHaveLength(1)
    expect(layout.summaries[0].path).toContain('H')
    expect(layout.relationships[0].path).toMatch(/^M .* C /)
    expect(layout.bounds.width).toBeGreaterThan(0)
  })

  it('includes decoration bounds in the layout bounds', () => {
    const { sheet, a } = makeSheet()
    sheet.summaries = [{ id: 'summary-1', nodeIds: [a.id], title: 'Summary' }]
    const base = layoutDocument(sheet, resolveTheme('classic'))
    const summary = base.summaries[0]

    expect(base.bounds.x + base.bounds.width).toBeGreaterThanOrEqual(
      summary.x + summary.width,
    )
  })

  it('ignores decorations whose nodes no longer exist', () => {
    const { sheet } = makeSheet()
    sheet.boundaries = [{ id: 'boundary-1', nodeIds: ['missing'] }]
    sheet.summaries = [{ id: 'summary-1', nodeIds: ['missing'], title: 'Summary' }]
    sheet.relationships = [{ id: 'rel-1', fromId: 'missing', toId: 'missing' }]

    const layout = layoutDocument(sheet, resolveTheme('classic'))

    expect(layout.boundaries).toHaveLength(0)
    expect(layout.summaries).toHaveLength(0)
    expect(layout.relationships).toHaveLength(0)
  })
})
