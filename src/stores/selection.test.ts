// @vitest-environment node

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { createTopic } from '@/domain/model/document'
import { findNode } from '@/domain/model/tree'

import { useDocumentStore } from './document'

function setup() {
  const store = useDocumentStore()
  const root = store.doc.root
  const a = createTopic('A')
  const b = createTopic('B')
  const c = createTopic('C')
  a.children.push(createTopic('A1'))
  store.mutate((draft) => {
    draft.root.children = [a, b, c]
  })
  return { store, root, a, b, c }
}

describe('multi selection', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('selects, toggles and ranges', () => {
    const { store, root, a, b, c } = setup()

    store.selectMany([a.id, b.id])
    expect(store.selectedNodeIds).toEqual([a.id, b.id])
    expect(store.selectedNodeId).toBe(a.id)

    store.toggleSelection(c.id)
    expect(store.selectedNodeIds).toEqual([a.id, b.id, c.id])
    expect(store.selectedNodeId).toBe(c.id)

    store.toggleSelection(a.id)
    expect(store.selectedNodeIds).toEqual([b.id, c.id])

    store.select(root.id)
    store.selectRangeTo(c.id, [root.id, a.id, b.id, c.id])
    expect(store.selectedNodeIds).toEqual([root.id, a.id, b.id, c.id])
  })

  it('applies batch styles and markers', () => {
    const { store, a, b } = setup()

    store.updateNodeStyleMany([a.id, b.id], { fill: '#ff0000', fontWeight: 'bold' })
    expect(findNode(store.doc.root, a.id)?.style?.fill).toBe('#ff0000')
    expect(findNode(store.doc.root, b.id)?.style?.fontWeight).toBe('bold')

    store.toggleMarkerMany([a.id, b.id], { type: 'star', color: 'yellow' })
    expect(findNode(store.doc.root, a.id)?.markers).toEqual([
      { type: 'star', color: 'yellow' },
    ])
    expect(findNode(store.doc.root, b.id)?.markers).toHaveLength(1)
  })

  it('removes top-level selected nodes in one step', () => {
    const { store, root, a, b } = setup()

    store.selectMany([a.id, b.id])
    store.removeSelected()

    expect(store.doc.root.children.map((node) => node.title)).toEqual(['C'])
    expect(store.selectedNodeId).toBe(root.id)
    expect(store.canUndo).toBe(true)
  })

  it('duplicates the selection', () => {
    const { store, a, b } = setup()

    store.selectMany([a.id, b.id])
    expect(store.duplicateNodes()).toBe(true)

    expect(store.doc.root.children).toHaveLength(5)
    expect(store.selectedNodeIds).toHaveLength(2)
    expect(store.selectedNodeIds).not.toContain(a.id)
    expect(store.selectedNodeIds).not.toContain(b.id)
  })

  it('prunes missing ids after deletion', () => {
    const { store, a, b, c } = setup()

    store.selectMany([a.id, b.id, c.id])
    store.removeSelected([a.id])

    expect(store.selectedNodeIds).not.toContain(a.id)
    expect(store.selectedNodeIds).toEqual([rootId(store)])
  })

  it('removes decorations attached to deleted nodes', () => {
    const { store, a, b } = setup()

    store.addRelationship(a.id, b.id)
    store.addBoundary([a.id])
    store.addSummary([a.id])
    store.select(a.id)
    store.removeSelected()

    expect(store.doc.relationships).toHaveLength(0)
    expect(store.doc.boundaries).toHaveLength(0)
    expect(store.doc.summaries).toHaveLength(0)
  })

  it('moves multiple topics into a target', () => {
    const { store, a, b, c } = setup()

    expect(store.moveManyToTarget([a.id, b.id], c.id, 'child')).toBe(true)
    expect(store.doc.root.children.map((node) => node.id)).toEqual([c.id])
    expect(findNode(store.doc.root, c.id)?.children.map((node) => node.id)).toEqual([
      a.id,
      b.id,
    ])
  })

  it('rejects moving topics into their own descendants', () => {
    const { store, a } = setup()
    const childId = findNode(store.doc.root, a.id)?.children[0]?.id
    if (!childId) throw new Error('missing child')

    expect(store.moveManyToTarget([a.id], childId, 'child')).toBe(false)
  })
})

function rootId(store: ReturnType<typeof useDocumentStore>) {
  return store.doc.root.id
}
