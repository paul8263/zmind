// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createTopic } from '@/domain/model/document'

import { flattenOutline } from './flatten'

function makeTree() {
  const root = createTopic('Root')
  const a = createTopic('Alpha')
  const a1 = createTopic('Alpha child')
  const b = createTopic('Beta')
  a.children.push(a1)
  a1.notes = 'deep note'
  b.markers = [{ type: 'priority', value: '1' }]
  root.children.push(a, b)
  return { root, a, a1, b }
}

describe('flattenOutline', () => {
  it('respects collapsed nodes in the normal mode', () => {
    const { root, a } = makeTree()
    a.collapsed = true

    const rows = flattenOutline(root)

    expect(rows.map((row) => row.id)).toEqual([root.id, a.id, root.children[1].id])
    expect(rows[1].collapsed).toBe(true)
  })

  it('keeps matching nodes and their ancestors in search mode', () => {
    const { root, a, a1 } = makeTree()

    const rows = flattenOutline(root, { query: 'deep' })

    expect(rows.map((row) => row.id)).toEqual([root.id, a.id, a1.id])
    expect(rows[2].matched).toBe(true)
    expect(rows[0].matched).toBe(false)
  })

  it('searches localized marker labels', () => {
    const { root, b } = makeTree()

    const rows = flattenOutline(root, {
      query: 'priority',
      markerLabel: () => 'priority 1',
    })

    expect(rows.map((row) => row.id)).toEqual([root.id, b.id])
    expect(rows[1].matched).toBe(true)
  })

  it('returns the root when searching for an empty query', () => {
    const { root } = makeTree()

    expect(flattenOutline(root, { query: '   ' })).toHaveLength(4)
  })
})
