// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import type { Structure, Summary } from '@/domain/model/types'
import { resolveTheme } from '@/domain/theme'

import { layoutDocument } from './logical'
import { buildSummaryLayoutPlan } from './summary-layout'

function makeSheet(structure: Structure = 'logic-right', count = 3) {
  const sheet = createBlankSheet()
  sheet.structure = structure
  const nodes = Array.from({ length: count }, (_, index) =>
    createTopic(String.fromCharCode(65 + index)),
  )
  sheet.root.children.push(...nodes)
  return { sheet, nodes, root: sheet.root }
}

function summary(nodeIds: string[], id = 'summary-1'): Summary {
  return { id, nodeIds, title: 'Summary' }
}

function layout(sheet: ReturnType<typeof makeSheet>['sheet']) {
  return layoutDocument(sheet, resolveTheme('classic'))
}

describe('summary layout plan', () => {
  it('moves summary siblings into one contiguous block', () => {
    const { sheet, nodes, root } = makeSheet()
    const [a, b, c] = nodes
    sheet.summaries = [summary([c.id, a.id])]

    const plan = buildSummaryLayoutPlan(sheet)
    const order = plan.childOrder.get(root.id)?.map((node) => node.id) ?? []

    expect(order).toEqual([a.id, c.id, b.id])
    expect(plan.blocksByParent.get(root.id)).toEqual([[a.id, c.id]])
  })

  it('merges overlapping summary blocks', () => {
    const { sheet, nodes, root } = makeSheet('logic-right', 4)
    const [a, b, c] = nodes
    sheet.summaries = [summary([a.id, b.id], 's1'), summary([b.id, c.id], 's2')]

    const plan = buildSummaryLayoutPlan(sheet)
    const order = plan.childOrder.get(root.id)?.map((node) => node.id) ?? []

    expect(order.slice(0, 3)).toEqual([a.id, b.id, c.id])
    expect(plan.blocksByParent.get(root.id)).toEqual([[a.id, b.id, c.id]])
  })

  it('ignores summaries that span different parents', () => {
    const { sheet, nodes, root } = makeSheet()
    const [a, b] = nodes
    const a1 = createTopic('A1')
    a.children.push(a1)
    sheet.summaries = [summary([a1.id, b.id])]

    const plan = buildSummaryLayoutPlan(sheet)

    expect(plan.childOrder.has(root.id)).toBe(false)
    expect(plan.blocksByParent.size).toBe(0)
  })

  it('keeps a summary group on one side in a mind-map', () => {
    const { sheet, nodes, root } = makeSheet('mind-map', 4)
    const [a, b] = nodes
    sheet.summaries = [summary([a.id, b.id])]

    const result = layout(sheet)
    const rootNode = result.byId.get(root.id)!
    const aNode = result.byId.get(a.id)!
    const bNode = result.byId.get(b.id)!
    const centerX = rootNode.x + rootNode.width / 2

    expect(aNode.x + aNode.width / 2 >= centerX).toBe(
      bNode.x + bNode.width / 2 >= centerX,
    )
  })

  it('releases the adjacency constraint after the summary is removed', () => {
    const { sheet, nodes, root } = makeSheet('mind-map', 4)
    const [a, b] = nodes
    sheet.summaries = [summary([a.id, b.id])]
    expect(buildSummaryLayoutPlan(sheet).blocksByParent.get(root.id)).toEqual([
      [a.id, b.id],
    ])

    sheet.summaries = []
    const plan = buildSummaryLayoutPlan(sheet)
    expect(plan.blocksByParent.size).toBe(0)
    expect(plan.childOrder.size).toBe(0)
  })

  it('draws a brace and stem to the summary node', () => {
    const { sheet, nodes } = makeSheet()
    const [a, b] = nodes
    sheet.summaries = [summary([a.id, b.id])]

    const result = layout(sheet)
    const summaryLayout = result.summaries[0]
    const groupNodes = [result.byId.get(a.id)!, result.byId.get(b.id)!]
    const groupRight = Math.max(...groupNodes.map((node) => node.x + node.width))

    expect(summaryLayout.side).toBe('right')
    expect(summaryLayout.x).toBeGreaterThan(groupRight)
    expect(summaryLayout.path).toContain('Q')
    expect(summaryLayout.path.match(/M /g)?.length).toBeGreaterThanOrEqual(2)
    expect(summaryLayout.bounds.width).toBeGreaterThan(0)
  })

  it('mirrors the brace for left and vertical layouts', () => {
    const left = makeSheet('logic-left')
    const [a, b] = left.nodes
    left.sheet.summaries = [summary([a.id, b.id])]
    const leftLayout = layout(left.sheet)
    const leftSummary = leftLayout.summaries[0]
    const groupLeft = Math.min(
      ...[a, b].map((node) => leftLayout.byId.get(node.id)?.x ?? 0),
    )
    expect(leftSummary.side).toBe('left')
    expect(leftSummary.x).toBeLessThan(groupLeft)

    const vertical = makeSheet('org-down')
    const [c, d] = vertical.nodes
    vertical.sheet.summaries = [summary([c.id, d.id])]
    const verticalSummary = layout(vertical.sheet).summaries[0]
    expect(verticalSummary.side).toBe('bottom')
  })
})
