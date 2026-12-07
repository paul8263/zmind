import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic, createWorkbookFromSheet } from '@/domain/model/document'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'

import { useDocumentStore } from './document'
import { usePresentationStore } from './presentation'
import { useViewportStore } from './viewport'

function findTitle(root: TopicNode, title: string): TopicNode | null {
  if (root.title === title) return root
  for (const child of root.children) {
    const found = findTitle(child, title)
    if (found) return found
  }
  return null
}

function makeSheet(): MindMapSheet {
  const sheet = createBlankSheet('Demo', 'Root')
  const a = createTopic('A')
  const b = createTopic('B')
  a.children.push(createTopic('A1'))
  b.children.push(createTopic('B1'))
  sheet.root.children.push(a, b)
  return sheet
}

function loadSheet(sheet: MindMapSheet) {
  useDocumentStore().loadWorkbook(createWorkbookFromSheet(sheet))
}

describe('presentation store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('starts at the root and reveals one level at a time', async () => {
    const docStore = useDocumentStore()
    loadSheet(makeSheet())
    const store = usePresentationStore()

    await store.start()
    expect(store.active).toBe(true)
    expect(store.totalSteps).toBe(3)
    expect(store.stepIndex).toBe(0)
    expect(store.layoutSheet.root.collapsed).toBe(true)
    expect(docStore.doc.root.collapsed).toBe(false)

    store.next()
    expect(store.stepIndex).toBe(1)
    expect(store.layoutSheet.root.collapsed).toBe(false)
    expect(findTitle(store.layoutSheet.root, 'A')?.collapsed).toBe(true)
    expect(store.activeNodeId).toBe(findTitle(docStore.doc.root, 'A')?.id)

    store.next()
    expect(store.stepIndex).toBe(2)
    expect(findTitle(store.layoutSheet.root, 'A')?.collapsed).toBe(false)
  })

  it('clamps step navigation and cycles the focus within a level', async () => {
    const docStore = useDocumentStore()
    loadSheet(makeSheet())
    const store = usePresentationStore()

    await store.start()
    store.prev()
    expect(store.stepIndex).toBe(0)

    store.goToStep(99)
    expect(store.stepIndex).toBe(2)
    store.next()
    expect(store.stepIndex).toBe(2)

    store.goToStep(1)
    const a = findTitle(docStore.doc.root, 'A')
    const b = findTitle(docStore.doc.root, 'B')

    store.nextNode()
    expect(store.activeNodeId).toBe(b?.id)
    store.nextNode()
    expect(store.activeNodeId).toBe(a?.id)
    store.prevNode()
    expect(store.activeNodeId).toBe(b?.id)
    expect(store.focusMode).toBe('node')
  })

  it('restores the viewport and leaves the document untouched', async () => {
    const docStore = useDocumentStore()
    const sheet = makeSheet()
    loadSheet(sheet)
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

  it('reports the active focus index and current step', async () => {
    loadSheet(makeSheet())
    const store = usePresentationStore()

    await store.start()
    expect(store.currentStep?.revealDepth).toBe(0)
    expect(store.activeNodeIndex).toBe(0)

    store.goToStep(1)
    expect(store.currentStep?.focusIds).toHaveLength(2)
    expect(store.activeNodeIndex).toBe(0)
    store.nextNode()
    expect(store.activeNodeIndex).toBe(1)
  })
})
