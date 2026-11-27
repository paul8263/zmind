// @vitest-environment node

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { createTopic } from '@/domain/model/document'
import { findNode } from '@/domain/model/tree'

import { useDocumentStore } from './document'

function emptyStore() {
  const store = useDocumentStore()
  store.mutate((draft) => {
    draft.root.children = []
  })
  return store
}

describe('document clipboard and notes', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('duplicates a node as its next sibling and selects the clone', () => {
    const store = emptyStore()
    const rootId = store.doc.root.id
    store.select(rootId)
    store.addChildTo()
    const id = store.selectedNodeId as string
    store.rename(id, 'A')

    expect(store.duplicateNode(id)).toBe(true)
    expect(store.doc.root.children).toHaveLength(2)
    expect(store.doc.root.children[1].id).not.toBe(id)
    expect(store.doc.root.children[1].title).toBe('A')
    expect(store.selectedNodeId).toBe(store.doc.root.children[1].id)
  })

  it('does not duplicate the root node', () => {
    const store = emptyStore()
    expect(store.duplicateNode(store.doc.root.id)).toBe(false)
  })

  it('pastes a forest into a collapsed target and expands it', () => {
    const store = emptyStore()
    const parent = createTopic('Parent')
    parent.collapsed = true
    store.mutate((draft) => {
      draft.root.children.push(parent)
    })

    const nodes = [createTopic('X'), createTopic('Y')]
    expect(store.pasteTopicForest(nodes, parent.id)).toBe(true)

    const updated = findNode(store.doc.root, parent.id)
    expect(updated?.collapsed).toBe(false)
    expect(updated?.children.map((child) => child.title)).toEqual(['X', 'Y'])
    expect(store.selectedNodeId).toBe(nodes[0].id)
  })

  it('does not paste an empty forest', () => {
    const store = emptyStore()
    expect(store.pasteTopicForest([], store.doc.root.id)).toBe(false)
  })

  it('reveals a node by expanding its ancestors as one undo step', () => {
    const store = emptyStore()
    const a = createTopic('A')
    const b = createTopic('B')
    const c = createTopic('C')
    b.children.push(c)
    a.children.push(b)
    a.collapsed = true
    b.collapsed = true
    store.mutate((draft) => {
      draft.root.children.push(a)
    })

    expect(store.revealNode(c.id)).toBe(true)
    expect(findNode(store.doc.root, a.id)?.collapsed).toBe(false)
    expect(findNode(store.doc.root, b.id)?.collapsed).toBe(false)

    store.undo()
    expect(findNode(store.doc.root, a.id)?.collapsed).toBe(true)
    expect(findNode(store.doc.root, b.id)?.collapsed).toBe(true)
  })

  it('merges consecutive note edits into one history entry', () => {
    const store = emptyStore()
    store.select(store.doc.root.id)
    store.addChildTo()
    const id = store.selectedNodeId as string

    store.setNotes(id, 'a')
    store.setNotes(id, 'ab')
    expect(findNode(store.doc.root, id)?.notes).toBe('ab')

    store.undo()
    expect(findNode(store.doc.root, id)?.notes).toBeUndefined()
  })

  it('stores and clears notes and hyperlinks', () => {
    const store = emptyStore()
    store.select(store.doc.root.id)
    store.addChildTo()
    const id = store.selectedNodeId as string

    store.setNotes(id, '  ')
    expect(findNode(store.doc.root, id)?.notes).toBeUndefined()

    store.setNotes(id, 'hello')
    store.setHyperlink(id, 'example.com')
    expect(findNode(store.doc.root, id)?.notes).toBe('hello')
    expect(findNode(store.doc.root, id)?.hyperlink).toBe('example.com')

    store.setHyperlink(id, null)
    expect(findNode(store.doc.root, id)?.hyperlink).toBeUndefined()
  })

  it('creates node hyperlinks with the current sheet id', () => {
    const store = emptyStore()
    store.select(store.doc.root.id)
    store.addChildTo()
    const id = store.selectedNodeId as string

    store.setNodeHyperlink(id, store.doc.root.id)
    expect(findNode(store.doc.root, id)?.hyperlink).toBe(
      `zmind://node/${store.doc.id}/${store.doc.root.id}`,
    )
  })

  it('replaces titles and falls back to an untitled name', () => {
    const store = emptyStore()
    store.select(store.doc.root.id)
    store.addChildTo()
    const id = store.selectedNodeId as string
    store.rename(id, 'Alpha keyword')

    expect(store.replaceTitles([{ nodeId: id, title: 'Beta' }])).toBe(true)
    expect(findNode(store.doc.root, id)?.title).toBe('Beta')

    store.replaceTitles([{ nodeId: id, title: '   ' }])
    expect(findNode(store.doc.root, id)?.title.trim()).not.toBe('')
  })
})
