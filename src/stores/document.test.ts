// @vitest-environment node

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic, createWorkbookFromSheet } from '@/domain/model/document'
import { findNode } from '@/domain/model/tree'

import {
  HISTORY_BYTE_BUDGET,
  HISTORY_MAX_STEPS,
  HISTORY_MIN_STEPS,
  useDocumentStore,
} from './document'

describe('document store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('adds a child and starts editing it', () => {
    const store = useDocumentStore()
    store.mutate((draft) => {
      draft.root.children = []
    })
    store.select(store.doc.root.id)

    store.addChildTo()

    const child = store.doc.root.children[0]
    expect(store.doc.root.children).toHaveLength(1)
    expect(store.selectedNodeId).toBe(child.id)
    expect(store.editingNodeId).toBe(child.id)
  })

  it('renames and removes a node, selecting its parent', () => {
    const store = useDocumentStore()
    store.mutate((draft) => {
      draft.root.children = []
    })
    store.select(store.doc.root.id)
    store.addChildTo()

    const childId = store.selectedNodeId as string
    store.rename(childId, '新标题')

    expect(findNode(store.doc.root, childId)?.title).toBe('新标题')
    expect(store.editingNodeId).toBeNull()

    store.remove(childId)

    expect(findNode(store.doc.root, childId)).toBeNull()
    expect(store.selectedNodeId).toBe(store.doc.root.id)
  })

  it('undoes and redoes a mutation', () => {
    const store = useDocumentStore()
    store.mutate((draft) => {
      draft.root.children = []
    })
    store.select(store.doc.root.id)
    store.addChildTo()
    const childId = store.doc.root.children[0].id

    expect(store.canUndo).toBe(true)

    store.undo()

    expect(store.doc.root.children).toHaveLength(0)
    expect(store.selectedNodeId).toBe(store.doc.root.id)
    expect(store.canRedo).toBe(true)

    store.redo()

    expect(store.doc.root.children[0]?.id).toBe(childId)
  })

  it('restores a renamed title on undo', () => {
    const store = useDocumentStore()
    const node = store.doc.root.children[0]
    const originalTitle = node.title

    store.rename(node.id, '修改后的标题')
    expect(findNode(store.doc.root, node.id)?.title).toBe('修改后的标题')

    store.undo()
    expect(findNode(store.doc.root, node.id)?.title).toBe(originalTitle)

    store.redo()
    expect(findNode(store.doc.root, node.id)?.title).toBe('修改后的标题')
  })

  it('clears the redo stack after a new mutation', () => {
    const store = useDocumentStore()
    const node = store.doc.root.children[0]

    store.rename(node.id, '第一次修改')
    store.undo()
    expect(store.canRedo).toBe(true)

    store.rename(node.id, '第二次修改')
    expect(store.canRedo).toBe(false)
  })

  it('changes structure and supports undoing it', () => {
    const store = useDocumentStore()

    store.setStructure('org-down')
    expect(store.doc.structure).toBe('org-down')

    store.undo()
    expect(store.doc.structure).toBe('logic-right')
  })

  it('toggles numbering per sheet and supports undoing it', () => {
    const store = useDocumentStore()

    store.setNumbering(true)
    expect(store.doc.numbering).toBe(true)

    store.undo()
    expect(store.doc.numbering).toBeUndefined()
  })

  it('changes theme and supports undoing it', () => {
    const store = useDocumentStore()

    store.setTheme('ocean')
    expect(store.doc.themeId).toBe('ocean')

    store.undo()
    expect(store.doc.themeId).toBe('classic')
  })

  it('updates, merges and resets node styles', () => {
    const store = useDocumentStore()
    const node = store.doc.root.children[0]

    store.updateNodeStyle(node.id, { fill: '#ff0000', fontSize: 20 })
    expect(findNode(store.doc.root, node.id)?.style).toMatchObject({
      fill: '#ff0000',
      fontSize: 20,
    })

    store.updateNodeStyle(node.id, { fontSize: 24 })
    expect(findNode(store.doc.root, node.id)?.style).toMatchObject({
      fill: '#ff0000',
      fontSize: 24,
    })

    store.updateNodeStyle(node.id, { fill: undefined })
    const style = findNode(store.doc.root, node.id)?.style
    expect(style?.fill).toBeUndefined()
    expect(style?.fontSize).toBe(24)

    store.resetNodeStyle(node.id)
    expect(findNode(store.doc.root, node.id)?.style).toBeUndefined()
  })

  it('undoes style changes and restores a reset style', () => {
    const store = useDocumentStore()
    const node = store.doc.root.children[0]

    store.updateNodeStyle(node.id, { shape: 'ellipse', lineStyle: 'dashed' })
    store.undo()
    expect(findNode(store.doc.root, node.id)?.style).toBeUndefined()

    store.updateNodeStyle(node.id, { shape: 'rect' })
    store.resetNodeStyle(node.id)
    expect(findNode(store.doc.root, node.id)?.style).toBeUndefined()

    store.undo()
    expect(findNode(store.doc.root, node.id)?.style?.shape).toBe('rect')
  })

  it('loads a workbook and resets editing state and history', () => {
    const store = useDocumentStore()
    store.rename(store.doc.root.id, 'changed')
    expect(store.revision).toBeGreaterThan(0)

    const next = createBlankSheet('Loaded')
    next.root.children.push(createTopic('child'))
    store.loadWorkbook(createWorkbookFromSheet(next))

    expect(store.doc).toStrictEqual(next)
    expect(store.selectedNodeId).toBe(next.root.id)
    expect(store.editingNodeId).toBeNull()
    expect(store.historyFor(next.id).undo).toHaveLength(0)
    expect(store.historyFor(next.id).redo).toHaveLength(0)
    expect(store.revision).toBe(0)
  })

  it('increments the revision for edits and history steps', () => {
    const store = useDocumentStore()
    const initial = store.revision

    store.rename(store.doc.root.id, 'changed')
    expect(store.revision).toBe(initial + 1)

    store.undo()
    expect(store.revision).toBe(initial + 2)

    store.redo()
    expect(store.revision).toBe(initial + 3)
  })

  it('keeps small edits up to the maximum step cap', () => {
    const store = useDocumentStore()

    for (let index = 0; index < HISTORY_MAX_STEPS + 20; index += 1) {
      store.mutate((draft) => {
        draft.title = `标题 ${index}`
      })
    }

    expect(store.historyFor(store.activeSheetId).undo).toHaveLength(HISTORY_MAX_STEPS)
  })

  it('evicts the oldest large edits once the byte budget is exceeded', () => {
    const store = useDocumentStore()

    for (let index = 0; index < HISTORY_MIN_STEPS + 10; index += 1) {
      store.mutate((draft) => {
        draft.root.meta = { blob: `${'x'.repeat(150_000)}${index}` }
      })
    }

    const history = store.historyFor(store.activeSheetId)
    expect(history.undo).toHaveLength(HISTORY_MIN_STEPS)
    expect(history.undoBytes).toBeGreaterThan(HISTORY_BYTE_BUDGET)
  })

  it('merges consecutive notes edits into one history entry', () => {
    const store = useDocumentStore()
    const nodeId = store.doc.root.id
    const originalNotes = findNode(store.doc.root, nodeId)?.notes
    const before = store.historyFor(store.activeSheetId).undo.length

    store.setNotes(nodeId, 'first')
    store.setNotes(nodeId, 'first updated')

    expect(store.historyFor(store.activeSheetId).undo.length).toBe(before + 1)

    store.undo()
    expect(findNode(store.doc.root, nodeId)?.notes).toBe(originalNotes)
  })

  it('adds, switches, renames, duplicates and removes sheets', () => {
    const store = useDocumentStore()
    const firstId = store.activeSheetId

    const secondId = store.addSheet()
    expect(store.sheets).toHaveLength(2)
    expect(store.activeSheetId).toBe(secondId)
    expect(store.doc.root.title).toBe('中心主题')

    store.renameSheet(secondId, '计划')
    expect(store.findSheet(secondId)?.title).toBe('计划')

    const copyId = store.duplicateSheet(secondId)
    expect(copyId).toBeTruthy()
    expect(store.sheets).toHaveLength(3)
    expect(store.activeSheetId).toBe(copyId)

    expect(store.removeSheet(copyId as string)).toBe(true)
    expect(store.sheets).toHaveLength(2)
    expect(store.activeSheetId).toBe(secondId)

    expect(store.removeSheet(secondId)).toBe(true)
    expect(store.activeSheetId).toBe(firstId)

    expect(store.removeSheet(firstId)).toBe(false)
    expect(store.sheets).toHaveLength(1)
  })

  it('keeps undo history isolated per sheet', () => {
    const store = useDocumentStore()
    store.mutate((draft) => {
      draft.root.children = []
    })
    store.select(store.doc.root.id)
    store.addChildTo()
    const firstId = store.activeSheetId
    expect(store.canUndo).toBe(true)

    const secondId = store.addSheet()
    expect(store.canUndo).toBe(false)

    store.mutate((draft) => {
      draft.root.children = []
    })
    store.select(store.doc.root.id)
    store.addChildTo()
    expect(store.doc.root.children).toHaveLength(1)

    store.switchSheet(firstId)
    expect(store.doc.root.children).toHaveLength(1)
    expect(store.canUndo).toBe(true)

    store.undo()
    expect(store.doc.root.children).toHaveLength(0)

    store.switchSheet(secondId)
    expect(store.doc.root.children).toHaveLength(1)
  })

  it('moves a sheet to a new index', () => {
    const store = useDocumentStore()
    const firstId = store.activeSheetId
    const secondId = store.addSheet()
    const thirdId = store.addSheet()

    expect(store.moveSheet(thirdId, 0)).toBe(true)
    expect(store.sheets.map((sheet) => sheet.id)).toEqual([thirdId, firstId, secondId])
  })

  it('loads the example into the current sheet only', () => {
    const store = useDocumentStore()
    const firstId = store.activeSheetId
    const secondId = store.addSheet()
    store.renameSheet(secondId, '计划')
    const secondRootId = store.doc.root.id
    store.addChildTo(secondRootId)

    const firstSheetBefore = JSON.parse(JSON.stringify(store.findSheet(firstId)))
    const secondTitle = store.findSheet(secondId)?.title

    store.loadExampleIntoCurrentSheet()

    expect(store.sheets).toHaveLength(2)
    expect(store.activeSheetId).toBe(secondId)
    expect(store.findSheet(secondId)?.title).toBe(secondTitle)
    expect(store.doc.root.title).toBe('Zmind')
    expect(store.doc.root.id).not.toBe(secondRootId)
    expect(store.doc.root.children.map((child) => child.title)).toEqual([
      '快速记录',
      '自动布局',
      '画布操作',
    ])
    expect(store.findSheet(firstId)).toEqual(firstSheetBefore)
    expect(store.selectedNodeId).toBe(store.doc.root.id)
    expect(store.editingNodeId).toBeNull()
    expect(store.canUndo).toBe(true)
  })
})

describe('document markers', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('adds, replaces and removes markers per category', () => {
    const store = useDocumentStore()
    const nodeId = store.doc.root.id

    store.toggleMarker(nodeId, { type: 'priority', color: 'red', value: '1' })
    expect(store.doc.root.markers).toEqual([{ type: 'priority', color: 'red', value: '1' }])

    store.toggleMarker(nodeId, { type: 'priority', color: 'orange', value: '2' })
    expect(store.doc.root.markers).toEqual([{ type: 'priority', color: 'orange', value: '2' }])

    store.toggleMarker(nodeId, { type: 'flag', color: 'red' })
    expect(store.doc.root.markers).toHaveLength(2)

    store.removeMarker(nodeId, 'flag')
    expect(store.doc.root.markers).toEqual([{ type: 'priority', color: 'orange', value: '2' }])

    store.clearMarkers(nodeId)
    expect(store.doc.root.markers).toBeUndefined()
  })

  it('undoes and redoes marker changes', () => {
    const store = useDocumentStore()
    const nodeId = store.doc.root.id

    store.toggleMarker(nodeId, { type: 'progress', value: '50' })
    expect(store.doc.root.markers).toEqual([{ type: 'progress', value: '50' }])

    store.undo()
    expect(store.doc.root.markers).toBeUndefined()

    store.redo()
    expect(store.doc.root.markers).toEqual([{ type: 'progress', value: '50' }])
  })
})

describe('summary groups', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('creates multiple summaries in one undo step', () => {
    const store = useDocumentStore()
    const a = createTopic('A')
    const b = createTopic('B')
    const c = createTopic('C')
    store.mutate((draft) => {
      draft.root.children = [a, b, c]
    })

    const ids = store.addSummaryGroups([[a.id, b.id], [c.id]])

    expect(ids).toHaveLength(2)
    expect(store.doc.summaries).toHaveLength(2)
    expect(store.doc.summaries[0].nodeIds).toEqual([a.id, b.id])
    expect(store.doc.summaries[1].nodeIds).toEqual([c.id])
    expect(store.selectedSummary?.id).toBe(ids[0])

    store.undo()
    expect(store.doc.summaries).toHaveLength(0)
  })
})

describe('relationship path editing', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  function createRelationship(store: ReturnType<typeof useDocumentStore>) {
    store.mutate((draft) => {
      draft.root.children = []
    })
    store.select(store.doc.root.id)
    store.addChildTo()
    const childId = store.selectedNodeId as string
    return store.addRelationship(store.doc.root.id, childId) as string
  }

  it('stores anchors and controls with one undo step per drag', () => {
    const store = useDocumentStore()
    const relationshipId = createRelationship(store)
    const historyBefore = store.historyFor(store.activeSheetId).undo.length

    store.setRelationshipAnchor(
      relationshipId,
      'from',
      { side: 'top', position: 0.25 },
      { mergeKey: 'drag-anchor' },
    )
    store.setRelationshipAnchor(
      relationshipId,
      'from',
      { side: 'top', position: 0.75 },
      { mergeKey: 'drag-anchor' },
    )
    store.setRelationshipControl(
      relationshipId,
      'from',
      { dx: 40, dy: -20 },
      { mergeKey: 'drag-control' },
    )

    const relationship = store.doc.relationships.find((item) => item.id === relationshipId)
    expect(relationship?.anchors?.from).toEqual({ side: 'top', position: 0.75 })
    expect(relationship?.controls?.from).toEqual({ dx: 40, dy: -20 })
    expect(store.historyFor(store.activeSheetId).undo.length).toBe(historyBefore + 2)

    store.undo()
    expect(
      store.doc.relationships.find((item) => item.id === relationshipId)?.controls?.from,
    ).toBeUndefined()
    expect(
      store.doc.relationships.find((item) => item.id === relationshipId)?.anchors?.from,
    ).toEqual({ side: 'top', position: 0.75 })

    store.undo()
    expect(
      store.doc.relationships.find((item) => item.id === relationshipId)?.anchors?.from,
    ).toBeUndefined()
  })

  it('switches line types and resets custom paths', () => {
    const store = useDocumentStore()
    const relationshipId = createRelationship(store)

    store.setRelationshipLineType(relationshipId, 'bezier')
    store.setRelationshipAnchor(relationshipId, 'to', { side: 'bottom', position: 0.5 })
    store.setRelationshipControl(relationshipId, 'to', { dx: 20, dy: 30 })

    expect(store.doc.relationships.find((item) => item.id === relationshipId)?.style?.line).toBe(
      'bezier',
    )

    store.resetRelationshipPath(relationshipId)

    const relationship = store.doc.relationships.find((item) => item.id === relationshipId)
    expect(relationship?.anchors).toBeUndefined()
    expect(relationship?.controls).toBeUndefined()
    expect(relationship?.style?.line).toBe('bezier')
  })

  it('updates both orthogonal controls in one mutation', () => {
    const store = useDocumentStore()
    const relationshipId = createRelationship(store)

    store.setRelationshipControls(
      relationshipId,
      {
        from: { dx: 40, dy: 0 },
        to: { dx: -40, dy: 0 },
      },
      { mergeKey: 'orthogonal-drag' },
    )

    const relationship = store.doc.relationships.find((item) => item.id === relationshipId)
    expect(relationship?.controls).toEqual({
      from: { dx: 40, dy: 0 },
      to: { dx: -40, dy: 0 },
    })

    store.undo()
    expect(
      store.doc.relationships.find((item) => item.id === relationshipId)?.controls,
    ).toBeUndefined()
  })

  it('removes relationship anchors when both endpoints are reset', () => {
    const store = useDocumentStore()
    const relationshipId = createRelationship(store)

    store.setRelationshipAnchor(relationshipId, 'from', { side: 'right', position: 0.5 })
    store.setRelationshipAnchor(relationshipId, 'to', { side: 'left', position: 0.5 })
    store.setRelationshipAnchor(relationshipId, 'from', null)
    store.setRelationshipAnchor(relationshipId, 'to', null)

    expect(
      store.doc.relationships.find((item) => item.id === relationshipId)?.anchors,
    ).toBeUndefined()
  })

  it('sets progress on a node in a non-active sheet and switches to it', () => {
    const store = useDocumentStore()
    const first = createBlankSheet('画布 1', '根主题 1')
    const second = createBlankSheet('画布 2', '根主题 2')
    const node = createTopic('任务')
    second.root.children.push(node)

    const workbook = createWorkbookFromSheet(first, '工作簿')
    workbook.sheets.push(second)
    store.loadWorkbook(workbook)

    expect(store.activeSheetId).toBe(first.id)
    expect(store.setNodeProgress(second.id, node.id, '50')).toBe(true)

    expect(store.activeSheetId).toBe(second.id)
    expect(findNode(store.doc.root, node.id)?.markers).toEqual([{ type: 'progress', value: '50' }])

    store.undo()
    expect(findNode(store.doc.root, node.id)?.markers).toBeUndefined()
  })

  it('uses the fixed color for each priority level', () => {
    const store = useDocumentStore()
    const sheet = createBlankSheet()
    const node = createTopic('任务')
    sheet.root.children.push(node)
    store.loadWorkbook(createWorkbookFromSheet(sheet))

    expect(store.setNodePriority(sheet.id, node.id, '2')).toBe(true)
    expect(
      findNode(store.doc.root, node.id)?.markers?.find((marker) => marker.type === 'priority'),
    ).toEqual({ type: 'priority', color: 'orange', value: '2' })

    expect(store.setNodePriority(sheet.id, node.id, '3')).toBe(true)
    expect(
      findNode(store.doc.root, node.id)?.markers?.find((marker) => marker.type === 'priority'),
    ).toEqual({ type: 'priority', color: 'yellow', value: '3' })

    expect(store.setNodePriority(sheet.id, node.id, null)).toBe(true)
    expect(findNode(store.doc.root, node.id)?.markers).toBeUndefined()
  })

  it('rejects invalid progress and priority values', () => {
    const store = useDocumentStore()
    const sheet = createBlankSheet()
    const node = createTopic('任务')
    sheet.root.children.push(node)
    store.loadWorkbook(createWorkbookFromSheet(sheet))

    expect(store.setNodeProgress(sheet.id, node.id, '99')).toBe(false)
    expect(store.setNodePriority(sheet.id, node.id, '8')).toBe(false)
    expect(store.setNodePriority(sheet.id, node.id, '10')).toBe(false)
    expect(findNode(store.doc.root, node.id)?.markers).toBeUndefined()
  })
})

describe('rich title runs', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('stores title runs with the title', () => {
    const store = useDocumentStore()
    const node = store.doc.root.children[0]

    store.updateTitle(node.id, 'Bold red', [
      { text: 'Bold', bold: true },
      { text: ' red', color: '#ff0000' },
    ])

    const updated = findNode(store.doc.root, node.id)
    expect(updated?.title).toBe('Bold red')
    expect(updated?.titleRuns).toEqual([
      { text: 'Bold', bold: true },
      { text: ' red', color: '#ff0000' },
    ])
  })

  it('clears runs when the title changes through a plain rename', () => {
    const store = useDocumentStore()
    const node = store.doc.root.children[0]
    store.updateTitle(node.id, 'Styled', [{ text: 'Styled', bold: true }])

    store.rename(node.id, 'Plain')

    const updated = findNode(store.doc.root, node.id)
    expect(updated?.title).toBe('Plain')
    expect(updated?.titleRuns).toBeUndefined()
  })

  it('clears run overrides when formatting the whole topic', () => {
    const store = useDocumentStore()
    const node = store.doc.root.children[0]
    store.updateTitle(node.id, 'Styled', [{ text: 'Styled', bold: true, color: '#ff0000' }])

    store.updateTextStyleMany([node.id], { textColor: '#00ff00' }, ['color'])

    const updated = findNode(store.doc.root, node.id)
    expect(updated?.style?.textColor).toBe('#00ff00')
    expect(updated?.titleRuns).toEqual([{ text: 'Styled', bold: true }])
  })
})
