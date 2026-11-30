// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import type { Structure } from '@/domain/model/types'
import { resolveTheme } from '@/domain/theme'

import { layoutDocument } from './logical'
import { groupSummarySelection } from './summary-groups'

function makeSheet(structure: Structure = 'logic-right', count = 3) {
  const sheet = createBlankSheet()
  sheet.structure = structure
  const nodes = Array.from({ length: count }, (_, index) =>
    createTopic(String.fromCharCode(65 + index)),
  )
  sheet.root.children.push(...nodes)
  return { sheet, nodes, root: sheet.root }
}

function layoutFor(sheet: ReturnType<typeof makeSheet>['sheet']) {
  return layoutDocument(sheet, resolveTheme('classic'))
}

describe('summary selection grouping', () => {
  it('groups adjacent siblings and splits a gap', () => {
    const { sheet, nodes } = makeSheet()
    const layout = layoutFor(sheet)
    const [a, b, c] = nodes

    expect(groupSummarySelection(layout, [a.id, b.id], sheet.structure)).toEqual([
      [a.id, b.id],
    ])
    expect(groupSummarySelection(layout, [a.id, c.id], sheet.structure)).toEqual([
      [a.id],
      [c.id],
    ])
    expect(
      groupSummarySelection(layout, [a.id, b.id, c.id], sheet.structure),
    ).toEqual([[a.id, b.id, c.id]])
  })

  it('splits selected nodes from different parents', () => {
    const { sheet, nodes } = makeSheet()
    const [a, b] = nodes
    const a1 = createTopic('A1')
    const b1 = createTopic('B1')
    a.children.push(a1)
    b.children.push(b1)
    const layout = layoutFor(sheet)

    expect(groupSummarySelection(layout, [a1.id, b1.id], sheet.structure)).toEqual([
      [a1.id],
      [b1.id],
    ])
  })

  it('uses horizontal order for org-down', () => {
    const { sheet, nodes } = makeSheet('org-down')
    const layout = layoutFor(sheet)
    const [a, b, c] = nodes

    expect(groupSummarySelection(layout, [a.id, b.id], sheet.structure)).toEqual([
      [a.id, b.id],
    ])
    expect(groupSummarySelection(layout, [a.id, c.id], sheet.structure)).toEqual([
      [a.id],
      [c.id],
    ])
  })

  it('does not combine nodes on opposite sides of a mind-map', () => {
    const { sheet, nodes } = makeSheet('mind-map', 4)
    const layout = layoutFor(sheet)
    const [a, b, c] = nodes
    const root = layout.byId.get(sheet.root.id)!
    const centerX = root.x + root.width / 2
    const rightNodes = nodes.filter(
      (node) => (layout.byId.get(node.id)?.x ?? 0) >= centerX,
    )

    const crossSideGroups = groupSummarySelection(
      layout,
      [a.id, b.id],
      sheet.structure,
    )
    expect(crossSideGroups).toHaveLength(2)
    expect(crossSideGroups.flat().sort()).toEqual([a.id, b.id].sort())
    expect(rightNodes.length).toBeGreaterThanOrEqual(2)
    expect(
      groupSummarySelection(layout, [rightNodes[0].id, rightNodes[1].id], sheet.structure),
    ).toEqual([[rightNodes[0].id, rightNodes[1].id]])
    expect(c.id).toBeTruthy()
  })
})
