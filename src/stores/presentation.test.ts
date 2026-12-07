import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic, createWorkbookFromSheet } from '@/domain/model/document'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'

import { useDocumentStore } from './document'
import { usePresentationStore } from './presentation'
import { useViewportStore } from './viewport'

function makeSheet(): MindMapSheet {
  const sheet = createBlankSheet('Demo', 'Root')
  const a = createTopic('A')
  const a1 = createTopic('A1')
  const b = createTopic('B')
  const b1 = createTopic('B1')
  a.children.push(a1)
  b.children.push(b1)
  sheet.root.children.push(a, b)
  return sheet
}

function findTitle(root: TopicNode, title: string): TopicNode | null {
  if (root.title === title) return root
  for (const child of root.children) {
    const found = findTitle(child, title)
    if (found) return found
  }
  return null
}

function loadSheet(sheet: MindMapSheet) {
  useDocumentStore().loadWorkbook(createWorkbookFromSheet(sheet))
}

describe('presentation store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('starts on the root and expands only the active branch', async () => {
    const docStore = useDocumentStore()
    loadSheet(makeSheet())
    const store = usePresentationStore()

    await store.start()
    expect(store.active).toBe(true)
    expect(store.totalSteps).toBe(5)
    expect(store.stepIndex).toBe(0)
    expect(store.layoutSheet.root.collapsed).toBe(true)

    store.next()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A')?.id)
    expect(store.expandedIds).toEqual([docStore.doc.root.id])
    expect(store.layoutSheet.root.collapsed).toBe(false)
    expect(findTitle(store.layoutSheet.root, 'A')?.collapsed).toBe(true)
    expect(findTitle(store.layoutSheet.root, 'B')?.collapsed).toBe(true)

    store.next()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A1')?.id)
    expect(store.expandedIds).toEqual([docStore.doc.root.id, findTitle(docStore.doc.root, 'A')?.id])
    expect(findTitle(store.layoutSheet.root, 'A')?.collapsed).toBe(false)
    expect(findTitle(store.layoutSheet.root, 'B')?.collapsed).toBe(true)
    expect(docStore.doc.root.collapsed).toBe(false)
  })

  it('walks forward through siblings and branches', async () => {
    const docStore = useDocumentStore()
    loadSheet(makeSheet())
    const store = usePresentationStore()

    await store.start()
    store.next()
    store.next()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A1')?.id)

    store.next()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'B')?.id)
    expect(store.layoutSheet.root.children.length).toBe(2)

    store.next()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'B1')?.id)
    expect(store.expandedIds).toContain(findTitle(docStore.doc.root, 'B')?.id)
  })

  it('steps back by collapsing the active node and then focusing its parent', async () => {
    const docStore = useDocumentStore()
    loadSheet(makeSheet())
    const store = usePresentationStore()

    await store.start()
    store.next()
    store.next()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A1')?.id)

    store.prev()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A')?.id)
    expect(store.layoutSheet.root.children.length).toBe(2)

    store.prev()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A')?.id)
    expect(store.expandedIds).toEqual([docStore.doc.root.id])
    expect(findTitle(store.layoutSheet.root, 'A')?.collapsed).toBe(true)

    store.prev()
    expect(store.activeNodeId).toBe(docStore.doc.root.id)

    store.prev()
    expect(store.expandedIds).toEqual([])
    expect(store.layoutSheet.root.collapsed).toBe(true)

    store.prev()
    expect(store.expandedIds).toEqual([])
    expect(store.activeNodeId).toBe(docStore.doc.root.id)
  })

  it('cycles sibling focus without changing expansion', async () => {
    const docStore = useDocumentStore()
    loadSheet(makeSheet())
    const store = usePresentationStore()

    await store.start()
    store.next()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A')?.id)
    expect(store.focusCount).toBe(2)

    store.nextNode()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'B')?.id)
    expect(store.focusMode).toBe('node')
    expect(store.expandedIds).toEqual([docStore.doc.root.id])

    store.prevNode()
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A')?.id)

    store.restart()
    expect(store.activeNodeId).toBe(docStore.doc.root.id)
    expect(store.expandedIds).toEqual([])
  })

  it('collapses the previous sibling branch by default and keeps it when enabled', async () => {
    const docStore = useDocumentStore()
    loadSheet(makeSheet())
    const store = usePresentationStore()
    const root = docStore.doc.root
    const a = findTitle(root, 'A')
    const b = findTitle(root, 'B')

    await store.start()
    store.next()
    store.next()
    store.prev()
    store.nextNode()
    store.next()

    expect(store.activeNodeId).toBe(findTitle(root, 'B1')?.id)
    expect(store.expandedIds).not.toContain(a?.id)
    expect(findTitle(store.layoutSheet.root, 'A')?.collapsed).toBe(true)

    store.restart()
    store.next()
    store.next()
    store.prev()
    store.nextNode()
    store.toggleKeepExpanded()
    store.next()

    expect(store.keepExpanded).toBe(true)
    expect(store.expandedIds).toContain(a?.id)
    expect(findTitle(store.layoutSheet.root, 'A')?.collapsed).toBe(false)
    expect(store.expandedIds).toContain(b?.id)
  })

  it('restores the viewport and leaves the document untouched', async () => {
    const docStore = useDocumentStore()
    loadSheet(makeSheet())
    const store = usePresentationStore()
    const viewportStore = useViewportStore()
    const before = JSON.stringify(docStore.doc)

    viewportStore.set(42, -18, 1.4)
    await store.start()
    store.next()
    store.next()
    expect(JSON.stringify(docStore.doc)).toBe(before)

    await store.stop()
    expect(store.active).toBe(false)
    expect(viewportStore.x).toBe(42)
    expect(viewportStore.y).toBe(-18)
    expect(viewportStore.scale).toBe(1.4)
    expect(JSON.stringify(docStore.doc)).toBe(before)
  })

  it('exports the full branch walk script regardless of progress', async () => {
    loadSheet(makeSheet())
    const store = usePresentationStore()

    expect(store.exportSteps).toHaveLength(5)

    await store.start()
    expect(store.exportSteps).toHaveLength(5)
    store.next()
    expect(store.exportSteps).toHaveLength(5)
    expect(store.exportSteps[1].revealedIds).toHaveLength(2)
  })

  it('toggles the laser pointer and clears it on stop', async () => {
    loadSheet(makeSheet())
    const store = usePresentationStore()

    await store.start()
    store.toggleLaser()
    expect(store.laserActive).toBe(true)
    store.setLaser(false)
    expect(store.laserActive).toBe(false)

    store.toggleLaser()
    await store.stop()
    expect(store.laserActive).toBe(false)
  })
})
