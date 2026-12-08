// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { layoutDocument } from '@/domain/layout/logical'
import { createBlankSheet, createTopic } from '@/domain/model/document'
import { CLASSIC_THEME } from '@/domain/theme'

import { buildBranchSheet, collectSubtreeIds, scopeBounds } from './scope'

function makeSheet() {
  const sheet = createBlankSheet('Scope', 'Root')
  const first = createTopic('First')
  const second = createTopic('Second')
  const firstA = createTopic('First A')
  const secondA = createTopic('Second A')
  first.children.push(firstA)
  second.children.push(secondA)
  sheet.root.children.push(first, second)
  return { sheet, first, second, firstA, secondA }
}

describe('export scope', () => {
  it('collects the selected subtree only', () => {
    const { sheet, first, second, firstA } = makeSheet()

    const ids = collectSubtreeIds(sheet.root, first.id)!

    expect(ids.has(first.id)).toBe(true)
    expect(ids.has(firstA.id)).toBe(true)
    expect(ids.has(sheet.root.id)).toBe(false)
    expect(ids.has(second.id)).toBe(false)
  })

  it('computes the bounds of the scoped nodes', () => {
    const { sheet, first } = makeSheet()
    const ids = collectSubtreeIds(sheet.root, first.id)!
    const layout = layoutDocument(sheet, CLASSIC_THEME)

    const bounds = scopeBounds(layout, ids)!
    const firstNode = layout.byId.get(first.id)!

    expect(bounds.width).toBeGreaterThan(0)
    expect(bounds.x).toBeLessThanOrEqual(firstNode.x)
    expect(bounds.x + bounds.width).toBeGreaterThanOrEqual(firstNode.x + firstNode.width)
  })

  it('builds a branch sheet rooted at the selected node', () => {
    const { sheet, first, second, firstA } = makeSheet()
    sheet.relationships = [
      { id: 'inside', fromId: first.id, toId: firstA.id },
      { id: 'outside', fromId: first.id, toId: second.id },
    ]
    sheet.boundaries = [
      { id: 'inside', nodeIds: [first.id, firstA.id] },
      { id: 'outside', nodeIds: [second.id] },
    ]

    const branch = buildBranchSheet(sheet, first.id)!

    expect(branch.root.id).toBe(first.id)
    expect(branch.root.children.map((child) => child.id)).toEqual([firstA.id])
    expect(branch.relationships.map((relationship) => relationship.id)).toEqual(['inside'])
    expect(branch.boundaries.map((boundary) => boundary.id)).toEqual(['inside'])
  })
})
