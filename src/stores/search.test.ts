// @vitest-environment node

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { createTopic } from '@/domain/model/document'
import { findNode } from '@/domain/model/tree'

import { useDocumentStore } from './document'
import { useSearchStore } from './search'
import { useUiStore } from './ui'

function makeTree() {
  const docStore = useDocumentStore()
  docStore.mutate((draft) => {
    draft.root.children = []
    const first = createTopic('Alpha keyword')
    const second = createTopic('Beta keyword')
    draft.root.children.push(first, second)
  })
  return docStore
}

describe('search store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useUiStore().setLocale('zh')
  })

  it('cycles through matches and wraps around', () => {
    const docStore = makeTree()
    const searchStore = useSearchStore()
    const matches = docStore.doc.root.children

    searchStore.openFind()
    searchStore.setQuery('keyword')
    expect(searchStore.matches).toHaveLength(2)

    searchStore.next()
    expect(docStore.selectedNodeId).toBe(matches[0].id)

    searchStore.next()
    expect(docStore.selectedNodeId).toBe(matches[1].id)

    searchStore.next()
    expect(docStore.selectedNodeId).toBe(matches[0].id)
  })

  it('replaces the current title only', () => {
    const docStore = makeTree()
    const searchStore = useSearchStore()

    searchStore.openFind()
    searchStore.setQuery('keyword')
    searchStore.setReplacement('term')
    expect(searchStore.replaceCurrent()).toBe(true)

    expect(findNode(docStore.doc.root, docStore.doc.root.children[0].id)?.title).toBe('Alpha term')
    expect(findNode(docStore.doc.root, docStore.doc.root.children[1].id)?.title).toBe('Beta keyword')
  })

  it('replaces all titles in one undoable step', () => {
    const docStore = makeTree()
    const searchStore = useSearchStore()

    searchStore.openFind()
    searchStore.setQuery('keyword')
    searchStore.setReplacement('term')
    expect(searchStore.replaceAll()).toBe(true)

    expect(docStore.doc.root.children.map((node) => node.title)).toEqual([
      'Alpha term',
      'Beta term',
    ])

    docStore.undo()
    expect(docStore.doc.root.children.map((node) => node.title)).toEqual([
      'Alpha keyword',
      'Beta keyword',
    ])
  })
})
