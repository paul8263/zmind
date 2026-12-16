import {
  applyPatches,
  enablePatches,
  produce,
  produceWithPatches,
  type Draft,
  type Patch,
} from 'immer'
import { defineStore } from 'pinia'
import { markRaw, toRaw } from 'vue'

enablePatches()

import {
  insertChild,
  insertNodesToTarget,
  insertSibling,
  moveNode,
  moveNodes,
  moveNodesToTarget,
  removeNodes,
  renameNode,
  toggleCollapse,
  type PlacementMode,
} from '@/domain/commands/tree'
import { cloneTopicForest, insertTopicForest } from '@/domain/commands/clipboard'
import { clearRunFormatting, normalizeTitleRuns, type RunFormat } from '@/domain/text/runs'
import {
  createBlankSheet,
  createDemoSheet,
  createId,
  createTopic,
  createWorkbookFromSheet,
} from '@/domain/model/document'
import {
  findAncestorIds,
  findNode,
  findParent,
  isDescendant,
  topLevelSelection,
  visibleTopicIds,
} from '@/domain/model/tree'
import type {
  Boundary,
  ImageRef,
  Marker,
  MarkerType,
  MindMapSheet,
  MindMapWorkbook,
  NodeStyle,
  Relationship,
  RelationshipAnchor,
  RelationshipControlOffset,
  RelationshipLineType,
  Structure,
  Summary,
  TopicNode,
} from '@/domain/model/types'
import { nodeHyperlink } from '@/domain/links'
import {
  PRIORITY_VALUES,
  PROGRESS_VALUES,
  priorityColor,
  sortMarkers,
  toggleMarkerInList,
} from '@/domain/markers/catalog'
import { translate } from '@/i18n'

import { useUiStore } from './ui'

type SheetMutator = (draft: Draft<MindMapSheet>) => void

interface HistoryEntry {
  patches: Patch[]
  inverse: Patch[]
  mergeKey?: string
  at: number
  bytes: number
}

interface MutateOptions {
  mergeKey?: string
  mergeWindow?: number
}

interface SheetHistory {
  undo: HistoryEntry[]
  redo: HistoryEntry[]
  undoBytes: number
}

interface SheetSelection {
  ids: string[]
  primaryId: string | null
  anchorId: string | null
}

export type SelectionKind = 'topics' | 'relationship' | 'boundary' | 'summary'

/**
 * Undo history is capped by estimated bytes rather than a fixed number of steps,
 * because a single structural edit can be much larger than a title rename. The
 * minimum keeps a useful undo depth for large edits; the maximum prevents
 * thousands of tiny entries from accumulating.
 */
export const HISTORY_BYTE_BUDGET = 8 * 1024 * 1024
export const HISTORY_MIN_STEPS = 20
export const HISTORY_MAX_STEPS = 500

function initialWorkbook(): MindMapWorkbook {
  return createWorkbookFromSheet(createDemoSheet(useUiStore().locale))
}

function newHistory(): SheetHistory {
  return { undo: [], redo: [], undoBytes: 0 }
}

function estimateValueBytes(value: unknown): number {
  if (value === null || value === undefined) return 4
  if (typeof value === 'string') return value.length * 2
  if (typeof value === 'number') return 8
  if (typeof value === 'boolean') return 4
  if (Array.isArray(value)) {
    let total = 8
    for (const item of value) total += estimateValueBytes(item)
    return total
  }
  if (typeof value === 'object') {
    let total = 8
    for (const [key, item] of Object.entries(value)) {
      total += key.length * 2 + estimateValueBytes(item)
    }
    return total
  }
  return 8
}

function estimatePatchBytes(patches: Patch[]): number {
  let total = 0
  for (const patch of patches) total += estimateValueBytes(patch)
  return total
}

function trimHistory(history: SheetHistory) {
  while (history.undo.length > HISTORY_MAX_STEPS) {
    const removed = history.undo.shift()
    if (removed) history.undoBytes -= removed.bytes
  }

  while (
    history.undo.length > HISTORY_MIN_STEPS &&
    history.undoBytes > HISTORY_BYTE_BUDGET
  ) {
    const removed = history.undo.shift()
    if (removed) history.undoBytes -= removed.bytes
  }
}

/** Outermost selected nodes, ordered by their visible pre-order position. */
function sortedTopLevelIds(root: TopicNode, nodeIds: readonly string[]): string[] {
  const candidates = nodeIds.filter((id) => id !== root.id)
  const topLevel = topLevelSelection(root, candidates)
  if (topLevel.length === 0) return []

  const order = new Map(visibleTopicIds(root).map((id, index) => [id, index]))
  return topLevel.slice().sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
}

export const useDocumentStore = defineStore('document', {
  state: () => {
    const workbook = initialWorkbook()
    const activeSheet = workbook.sheets[0]

    return {
      workbook,
      activeSheetId: workbook.activeSheetId,
      selectedNodeId: activeSheet.root.id as string | null,
      selectedNodeIds: [activeSheet.root.id] as string[],
      selectionAnchorId: activeSheet.root.id as string | null,
      selectionKind: 'topics' as SelectionKind,
      selectedEntityId: null as string | null,
      editingNodeId: null as string | null,
      editingSource: 'canvas' as 'canvas' | 'outline',
      selectionBySheet: {
        [activeSheet.id]: {
          ids: [activeSheet.root.id],
          primaryId: activeSheet.root.id,
          anchorId: activeSheet.root.id,
        },
      } as Record<string, SheetSelection>,
      historyBySheet: {} as Record<string, SheetHistory>,
      revision: 0,
    }
  },
  getters: {
    doc(state): MindMapSheet {
      return (
        state.workbook.sheets.find((sheet) => sheet.id === state.activeSheetId) ??
        state.workbook.sheets[0]
      )
    },
    sheets(state): MindMapSheet[] {
      return state.workbook.sheets
    },
    selectedNode(): TopicNode | null {
      return this.selectedNodeId ? findNode(this.doc.root, this.selectedNodeId) : null
    },
    selectedNodes(): TopicNode[] {
      return this.selectedNodeIds
        .map((id) => findNode(this.doc.root, id))
        .filter((node): node is TopicNode => Boolean(node))
    },
    selectedRelationship(): Relationship | null {
      if (this.selectionKind !== 'relationship' || !this.selectedEntityId) return null
      return this.doc.relationships.find((item) => item.id === this.selectedEntityId) ?? null
    },
    selectedBoundary(): Boundary | null {
      if (this.selectionKind !== 'boundary' || !this.selectedEntityId) return null
      return this.doc.boundaries.find((item) => item.id === this.selectedEntityId) ?? null
    },
    selectedSummary(): Summary | null {
      if (this.selectionKind !== 'summary' || !this.selectedEntityId) return null
      return this.doc.summaries.find((item) => item.id === this.selectedEntityId) ?? null
    },
    selectionCount(): number {
      return this.selectedNodeIds.length
    },
    selectedNodeIdSet(state): Set<string> {
      return new Set(state.selectedNodeIds)
    },
    hasMultiSelection(): boolean {
      return this.selectedNodeIds.length > 1
    },
    canUndo(state): boolean {
      return (state.historyBySheet[state.activeSheetId]?.undo.length ?? 0) > 0
    },
    canRedo(state): boolean {
      return (state.historyBySheet[state.activeSheetId]?.redo.length ?? 0) > 0
    },
  },
  actions: {
    findSheet(id: string): MindMapSheet | undefined {
      return this.workbook.sheets.find((sheet) => sheet.id === id)
    },
    historyFor(id: string): SheetHistory {
      let history = this.historyBySheet[id]
      if (!history) {
        history = newHistory()
        this.historyBySheet[id] = history
      }
      return history
    },
    replaceSheet(id: string, sheet: MindMapSheet) {
      this.workbook.sheets = this.workbook.sheets.map((item) => (item.id === id ? sheet : item))
    },
    mutate(fn: SheetMutator, options: MutateOptions = {}): boolean {
      const sheet = this.doc
      const [next, patches, inverse] = produceWithPatches(toRaw(sheet), fn)
      if (patches.length === 0) return false

      const now = new Date().toISOString()
      this.replaceSheet(sheet.id, { ...next, updatedAt: now })
      this.workbook.updatedAt = now

      const history = this.historyFor(sheet.id)
      const nowMs = Date.now()
      const last = history.undo[history.undo.length - 1]
      const mergeWindow = options.mergeWindow ?? 1500
      const entryBytes = estimatePatchBytes(patches) + estimatePatchBytes(inverse)

      if (
        options.mergeKey &&
        last &&
        last.mergeKey === options.mergeKey &&
        history.redo.length === 0 &&
        nowMs - last.at <= mergeWindow
      ) {
        last.patches = [...last.patches, ...patches]
        last.inverse = [...inverse, ...last.inverse]
        last.at = nowMs
        last.bytes += entryBytes
        history.undoBytes += entryBytes
      } else {
        history.undo.push(
          markRaw({
            patches,
            inverse,
            mergeKey: options.mergeKey,
            at: nowMs,
            bytes: entryBytes,
          }),
        )
        history.undoBytes += entryBytes
      }

      trimHistory(history)
      history.redo = []
      this.revision += 1
      return true
    },
    undo() {
      const sheet = this.doc
      const history = this.historyFor(sheet.id)
      const entry = history.undo.pop()
      if (!entry) return
      history.undoBytes -= entry.bytes

      const now = new Date().toISOString()
      this.replaceSheet(
        sheet.id,
        produce(applyPatches(toRaw(sheet), entry.inverse), (draft) => {
          draft.updatedAt = now
        }),
      )
      this.workbook.updatedAt = now
      history.redo.push(entry)
      this.revision += 1
      this.afterHistoryStep()
    },
    redo() {
      const sheet = this.doc
      const history = this.historyFor(sheet.id)
      const entry = history.redo.pop()
      if (!entry) return
      history.undoBytes += entry.bytes

      const now = new Date().toISOString()
      this.replaceSheet(
        sheet.id,
        produce(applyPatches(toRaw(sheet), entry.patches), (draft) => {
          draft.updatedAt = now
        }),
      )
      this.workbook.updatedAt = now
      history.undo.push(entry)
      this.revision += 1
      this.afterHistoryStep()
    },
    loadWorkbook(workbook: MindMapWorkbook) {
      this.workbook = workbook
      const active = workbook.sheets.find((sheet) => sheet.id === workbook.activeSheetId)
      this.activeSheetId = active?.id ?? workbook.sheets[0].id
      this.workbook.activeSheetId = this.activeSheetId
      this.editingNodeId = null
      this.selectionBySheet = {}
      this.historyBySheet = {}
      this.revision = 0
      const rootId = this.doc.root.id
      this.setSelection([rootId], rootId, rootId)
    },
    loadExampleIntoCurrentSheet() {
      const demo = createDemoSheet(useUiStore().locale)
      const changed = this.mutate((draft) => {
        draft.root = demo.root
      })
      if (!changed) return

      this.editingNodeId = null
      this.setSelection([this.doc.root.id], this.doc.root.id, this.doc.root.id)
    },
    afterHistoryStep() {
      this.editingNodeId = null
      this.pruneSelection()
    },
    setSelection(ids: string[], primaryId?: string | null, anchorId?: string | null) {
      const seen = new Set<string>()
      const valid: string[] = []

      for (const id of ids) {
        if (seen.has(id) || !findNode(this.doc.root, id)) continue
        seen.add(id)
        valid.push(id)
      }

      const primary = primaryId && valid.includes(primaryId) ? primaryId : (valid[0] ?? null)
      const anchor = anchorId && valid.includes(anchorId) ? anchorId : primary

      this.selectedNodeIds = valid
      this.selectedNodeId = primary
      this.selectionAnchorId = anchor
      this.selectionKind = 'topics'
      this.selectedEntityId = null
      this.selectionBySheet[this.activeSheetId] = {
        ids: valid,
        primaryId: primary,
        anchorId: anchor,
      }

      if (this.editingNodeId && this.editingNodeId !== primary) {
        this.editingNodeId = null
      }
    },
    selectEntity(kind: Exclude<SelectionKind, 'topics'>, id: string) {
      const exists =
        kind === 'relationship'
          ? this.doc.relationships.some((item) => item.id === id)
          : kind === 'boundary'
            ? this.doc.boundaries.some((item) => item.id === id)
            : this.doc.summaries.some((item) => item.id === id)
      if (!exists) return

      this.selectedNodeIds = []
      this.selectedNodeId = null
      this.selectionAnchorId = null
      this.selectionKind = kind
      this.selectedEntityId = id
      this.editingNodeId = null
      this.selectionBySheet[this.activeSheetId] = {
        ids: [],
        primaryId: null,
        anchorId: null,
      }
    },
    select(id: string | null) {
      if (!id) {
        this.clearSelection()
        return
      }
      this.setSelection([id], id, id)
    },
    selectMany(ids: string[], primaryId?: string | null) {
      this.setSelection(ids, primaryId, primaryId)
    },
    toggleSelection(id: string) {
      if (!findNode(this.doc.root, id)) return

      if (this.selectedNodeIds.includes(id)) {
        const next = this.selectedNodeIds.filter((selected) => selected !== id)
        if (next.length === 0) {
          this.clearSelection()
          return
        }

        const primary = this.selectedNodeId === id ? next[next.length - 1] : this.selectedNodeId
        this.setSelection(next, primary, id)
        return
      }

      this.setSelection([...this.selectedNodeIds, id], id, id)
    },
    selectRangeTo(id: string, order?: string[]) {
      const ordered = order ?? visibleTopicIds(this.doc.root)
      const anchor = this.selectionAnchorId ?? this.selectedNodeId ?? id
      const start = ordered.indexOf(anchor)
      const end = ordered.indexOf(id)

      if (start < 0 || end < 0) {
        this.select(id)
        return
      }

      const [from, to] = start <= end ? [start, end] : [end, start]
      this.setSelection(ordered.slice(from, to + 1), id, anchor)
    },
    selectAll(order?: string[]) {
      const ids = order ?? visibleTopicIds(this.doc.root)
      if (ids.length === 0) return
      this.setSelection(ids, this.selectedNodeId ?? ids[0], this.selectionAnchorId ?? ids[0])
    },
    pruneSelection() {
      const entityStillExists =
        this.selectionKind === 'topics' ||
        (this.selectionKind === 'relationship' &&
          this.doc.relationships.some((item) => item.id === this.selectedEntityId)) ||
        (this.selectionKind === 'boundary' &&
          this.doc.boundaries.some((item) => item.id === this.selectedEntityId)) ||
        (this.selectionKind === 'summary' &&
          this.doc.summaries.some((item) => item.id === this.selectedEntityId))

      if (!entityStillExists) {
        this.selectionKind = 'topics'
        this.selectedEntityId = null
      }

      if (this.selectionKind !== 'topics') return

      const valid = this.selectedNodeIds.filter((id) => findNode(this.doc.root, id))
      if (valid.length === 0) {
        const rootId = this.doc.root.id
        this.setSelection([rootId], rootId, rootId)
        return
      }

      const primary =
        this.selectedNodeId && valid.includes(this.selectedNodeId) ? this.selectedNodeId : valid[0]
      const anchor =
        this.selectionAnchorId && valid.includes(this.selectionAnchorId)
          ? this.selectionAnchorId
          : primary
      this.setSelection(valid, primary, anchor)
    },
    clearSelection() {
      this.selectedNodeIds = []
      this.selectedNodeId = null
      this.selectionAnchorId = null
      this.selectionKind = 'topics'
      this.selectedEntityId = null
      this.selectionBySheet[this.activeSheetId] = {
        ids: [],
        primaryId: null,
        anchorId: null,
      }
      this.editingNodeId = null
    },
    startEditing(id: string, source: 'canvas' | 'outline' = 'canvas') {
      this.setSelection([id], id, id)
      this.editingNodeId = id
      this.editingSource = source
    },
    stopEditing() {
      this.editingNodeId = null
    },
    addChildTo(parentId?: string, source: 'canvas' | 'outline' = 'canvas') {
      const targetId = parentId ?? this.selectedNodeId ?? this.doc.root.id
      const uiStore = useUiStore()
      const node = createTopic(translate(uiStore.locale, 'topic.new'))
      let inserted = false

      this.mutate((draft) => {
        inserted = insertChild(draft, targetId, node)
      })

      if (inserted) {
        this.setSelection([node.id], node.id, node.id)
        this.editingNodeId = node.id
        this.editingSource = source
      }
    },
    addSiblingTo(nodeId?: string, source: 'canvas' | 'outline' = 'canvas') {
      const targetId = nodeId ?? this.selectedNodeId ?? this.doc.root.id

      if (targetId === this.doc.root.id) {
        this.addChildTo(targetId, source)
        return
      }

      const node = createTopic(translate(useUiStore().locale, 'topic.new'))
      let inserted = false

      this.mutate((draft) => {
        inserted = insertSibling(draft, targetId, node)
      })

      if (inserted) {
        this.setSelection([node.id], node.id, node.id)
        this.editingNodeId = node.id
        this.editingSource = source
      }
    },
    remove(nodeId?: string) {
      const targetId = nodeId ?? this.selectedNodeId
      if (!targetId) return
      this.removeSelected([targetId])
    },
    removeSelected(nodeIds?: string[]) {
      if (this.selectionKind !== 'topics') {
        const kind = this.selectionKind
        const id = this.selectedEntityId
        if (id) this.removeEntity(kind, id)
        return
      }

      const ids = nodeIds ?? this.selectedNodeIds
      if (ids.length === 0) return

      const removedIds = new Set<string>()
      const collect = (node: TopicNode) => {
        if (removedIds.has(node.id)) return
        removedIds.add(node.id)
        for (const child of node.children) collect(child)
      }
      for (const id of ids) {
        const node = findNode(this.doc.root, id)
        if (node) collect(node)
      }

      let parentId: string | null = null
      this.mutate((draft) => {
        parentId = removeNodes(draft, ids)
        draft.relationships = draft.relationships.filter(
          (relationship) =>
            !removedIds.has(relationship.fromId) && !removedIds.has(relationship.toId),
        )
        draft.boundaries = draft.boundaries
          .map((boundary) => ({
            ...boundary,
            nodeIds: boundary.nodeIds.filter((id) => !removedIds.has(id)),
          }))
          .filter((boundary) => boundary.nodeIds.length > 0)
        draft.summaries = draft.summaries
          .map((summary) => ({
            ...summary,
            nodeIds: summary.nodeIds.filter((id) => !removedIds.has(id)),
          }))
          .filter((summary) => summary.nodeIds.length > 0)
      })

      this.editingNodeId = null
      if (parentId) this.setSelection([parentId], parentId, parentId)
      else this.pruneSelection()
    },
    pasteTopicForest(nodes: TopicNode[], targetId?: string): boolean {
      if (nodes.length === 0) return false

      const target = targetId ?? this.selectedNodeId ?? this.doc.root.id
      if (!findNode(this.doc.root, target)) return false

      let inserted = 0
      this.mutate((draft) => {
        inserted = insertTopicForest(draft, target, Number.MAX_SAFE_INTEGER, nodes)
      })

      if (inserted === 0) return false

      this.setSelection(
        nodes.map((node) => node.id),
        nodes[0].id,
        nodes[0].id,
      )
      this.editingNodeId = null
      return true
    },
    duplicateNode(nodeId?: string): boolean {
      const targetId = nodeId ?? this.selectedNodeId
      if (!targetId) return false
      return this.duplicateNodes([targetId])
    },
    duplicateNodes(nodeIds?: string[]): boolean {
      const sorted = sortedTopLevelIds(this.doc.root, nodeIds ?? this.selectedNodeIds)
      if (sorted.length === 0) return false

      const clones: TopicNode[] = []

      this.mutate((draft) => {
        for (const id of sorted.slice().reverse()) {
          const node = findNode(draft.root, id)
          if (!node) continue
          const parent = findParent(draft.root, id)
          if (!parent) continue
          const index = parent.children.findIndex((child) => child.id === id)
          if (index < 0) continue

          const clone = cloneTopicForest([node])[0]
          parent.children.splice(index + 1, 0, clone)
          clones.unshift(clone)
        }
      })

      if (clones.length === 0) return false

      this.setSelection(
        clones.map((clone) => clone.id),
        clones[0].id,
        clones[0].id,
      )
      this.editingNodeId = null
      return true
    },
    duplicateInto(nodeId: string, parentId: string, index: number): boolean {
      if (nodeId === this.doc.root.id) return false
      if (nodeId === parentId || isDescendant(this.doc.root, nodeId, parentId)) return false

      const node = findNode(this.doc.root, nodeId)
      if (!node) return false

      const clone = cloneTopicForest([node])[0]
      let inserted = 0
      this.mutate((draft) => {
        inserted = insertTopicForest(draft, parentId, index, [clone])
      })

      if (inserted === 0) return false

      this.setSelection([clone.id], clone.id, clone.id)
      this.editingNodeId = null
      return true
    },
    duplicateManyInto(nodeIds: string[], parentId: string, index: number): boolean {
      const sorted = sortedTopLevelIds(this.doc.root, nodeIds)
      if (sorted.length === 0) return false

      if (sorted.some((id) => id === parentId || isDescendant(this.doc.root, id, parentId))) {
        return false
      }

      const clones = sorted
        .map((id) => findNode(this.doc.root, id))
        .filter((node): node is TopicNode => Boolean(node))
        .map((node) => cloneTopicForest([node])[0])

      if (clones.length === 0) return false

      let inserted = 0
      this.mutate((draft) => {
        inserted = insertTopicForest(draft, parentId, index, clones)
      })

      if (inserted === 0) return false

      this.setSelection(
        clones.map((clone) => clone.id),
        clones[0].id,
        clones[0].id,
      )
      this.editingNodeId = null
      return true
    },
    duplicateManyToTarget(nodeIds: string[], targetId: string, mode: PlacementMode): boolean {
      const sorted = sortedTopLevelIds(this.doc.root, nodeIds)
      if (sorted.length === 0) return false

      const clones = sorted
        .map((id) => findNode(this.doc.root, id))
        .filter((node): node is TopicNode => Boolean(node))
        .map((node) => cloneTopicForest([node])[0])

      if (clones.length === 0) return false

      let inserted = false
      this.mutate((draft) => {
        inserted = insertNodesToTarget(draft, clones, targetId, mode)
      })

      if (!inserted) return false

      this.setSelection(
        clones.map((clone) => clone.id),
        clones[0].id,
        clones[0].id,
      )
      this.editingNodeId = null
      return true
    },
    revealNode(nodeId: string): boolean {
      if (!findNode(this.doc.root, nodeId)) return false

      const ancestors = findAncestorIds(this.doc.root, nodeId)
      const collapsed = ancestors.filter((id) => findNode(this.doc.root, id)?.collapsed)
      if (collapsed.length === 0) return true

      this.mutate(
        (draft) => {
          for (const id of ancestors) {
            const ancestor = findNode(draft.root, id)
            if (ancestor) ancestor.collapsed = false
          }
        },
        { mergeKey: 'reveal', mergeWindow: 2000 },
      )

      return true
    },
    setNotes(nodeId: string, notes: string) {
      const next = notes.trim() ? notes : ''
      this.mutate(
        (draft) => {
          const node = findNode(draft.root, nodeId)
          if (!node) return

          if (next) node.notes = next
          else delete node.notes
        },
        { mergeKey: `notes:${nodeId}`, mergeWindow: 1500 },
      )
    },
    setHyperlink(nodeId: string, hyperlink: string | null) {
      const next = hyperlink?.trim() ?? ''
      this.mutate((draft) => {
        const node = findNode(draft.root, nodeId)
        if (!node) return

        if (next) node.hyperlink = next
        else delete node.hyperlink
      })
    },
    setNodeHyperlink(nodeId: string, targetNodeId: string) {
      this.setHyperlink(nodeId, nodeHyperlink(this.doc.id, targetNodeId))
    },
    setNodeImage(nodeId: string, image: ImageRef | null) {
      this.mutate((draft) => {
        const node = findNode(draft.root, nodeId)
        if (!node) return

        if (image) node.image = image
        else delete node.image
      })
    },
    replaceTitles(updates: Array<{ nodeId: string; title: string }>): boolean {
      if (updates.length === 0) return false

      const fallback = translate(useUiStore().locale, 'topic.untitled')
      return this.mutate((draft) => {
        for (const update of updates) {
          const node = findNode(draft.root, update.nodeId)
          if (!node) continue

          const next = update.title.trim() || fallback
          if (node.title !== next) node.title = next
        }
      })
    },
    rename(nodeId: string, title: string) {
      const nextTitle = title.trim() || translate(useUiStore().locale, 'topic.untitled')
      const current = findNode(this.doc.root, nodeId)
      const keepRuns = current?.title === nextTitle
      this.mutate((draft) => {
        renameNode(draft, nodeId, nextTitle)
        const node = findNode(draft.root, nodeId)
        if (!node) return
        if (keepRuns && current?.titleRuns) node.titleRuns = current.titleRuns
        else delete node.titleRuns
      })
      this.editingNodeId = null
    },
    updateTitle(
      nodeId: string,
      title: string,
      runs: import('@/domain/model/types').TextRun[] | undefined,
    ) {
      const nextTitle = title.trim() ? title : translate(useUiStore().locale, 'topic.untitled')
      const nextRuns = normalizeTitleRuns(nextTitle, runs)
      this.mutate((draft) => {
        const node = findNode(draft.root, nodeId)
        if (!node) return
        node.title = nextTitle
        if (nextRuns) node.titleRuns = nextRuns
        else delete node.titleRuns
      })
      this.editingNodeId = null
    },
    toggle(nodeId: string) {
      this.mutate((draft) => {
        toggleCollapse(draft, nodeId)
      })

      const node = findNode(this.doc.root, nodeId)
      if (node?.collapsed) {
        const hidden = this.selectedNodeIds.filter(
          (id) => id !== nodeId && isDescendant(this.doc.root, nodeId, id),
        )
        if (hidden.length > 0) this.setSelection([nodeId], nodeId, nodeId)
      }
    },
    setCollapsedAll(collapsed: boolean) {
      this.mutate((draft) => {
        const walk = (node: TopicNode) => {
          node.collapsed = collapsed && node.children.length > 0
          for (const child of node.children) walk(child)
        }
        walk(draft.root)
      })
    },
    collapseToDepth(depth: number) {
      const limit = Math.max(0, Math.floor(depth))
      this.mutate((draft) => {
        const walk = (node: TopicNode, level: number) => {
          node.collapsed = level >= limit && node.children.length > 0
          for (const child of node.children) walk(child, level + 1)
        }
        walk(draft.root, 0)
      })
    },
    move(nodeId: string, newParentId: string, index: number): boolean {
      let moved = false
      this.mutate((draft) => {
        moved = moveNode(draft, nodeId, newParentId, index)
      })

      if (moved) this.pruneSelection()
      return moved
    },
    moveMany(nodeIds: string[], newParentId: string, index: number): boolean {
      let moved = false
      this.mutate((draft) => {
        moved = moveNodes(draft, nodeIds, newParentId, index)
      })

      if (moved) this.pruneSelection()
      return moved
    },
    moveManyToTarget(nodeIds: string[], targetId: string, mode: PlacementMode): boolean {
      let moved = false
      this.mutate((draft) => {
        moved = moveNodesToTarget(draft, nodeIds, targetId, mode)
      })

      if (moved) this.pruneSelection()
      return moved
    },
    setStructure(structure: Structure) {
      if (this.doc.structure === structure) return

      this.mutate((draft) => {
        draft.structure = structure
      })
    },
    setNumbering(enabled: boolean) {
      if ((this.doc.numbering ?? false) === enabled) return

      this.mutate((draft) => {
        draft.numbering = enabled
      })
    },
    setTheme(themeId: string) {
      if (this.doc.themeId === themeId) return

      this.mutate((draft) => {
        draft.themeId = themeId
      })
    },
    updateNodeStyle(nodeId: string, patch: Partial<NodeStyle>) {
      this.updateNodeStyleMany([nodeId], patch)
    },
    updateNodeStyleMany(nodeIds: string[], patch: Partial<NodeStyle>) {
      if (nodeIds.length === 0) return
      this.mutate((draft) => {
        for (const nodeId of nodeIds) {
          const node = findNode(draft.root, nodeId)
          if (!node) continue

          const next = { ...(node.style ?? {}), ...patch } as NodeStyle
          for (const key of Object.keys(patch) as Array<keyof NodeStyle>) {
            if (patch[key] === undefined) delete next[key]
          }

          if (Object.keys(next).length > 0) node.style = next
          else delete node.style
        }
      })
    },
    updateTextStyleMany(
      nodeIds: string[],
      patch: Partial<NodeStyle>,
      runKeys: Array<keyof RunFormat>,
    ) {
      if (nodeIds.length === 0) return
      this.mutate((draft) => {
        for (const nodeId of nodeIds) {
          const node = findNode(draft.root, nodeId)
          if (!node) continue

          const next = { ...(node.style ?? {}), ...patch } as NodeStyle
          for (const key of Object.keys(patch) as Array<keyof NodeStyle>) {
            if (patch[key] === undefined) delete next[key]
          }

          if (Object.keys(next).length > 0) node.style = next
          else delete node.style

          const runs = clearRunFormatting(node.titleRuns, runKeys)
          if (runs) node.titleRuns = runs
          else delete node.titleRuns
        }
      })
    },
    resetNodeStyle(nodeId: string) {
      this.resetNodeStyleMany([nodeId])
    },
    resetNodeStyleMany(nodeIds: string[]) {
      if (nodeIds.length === 0) return
      this.mutate((draft) => {
        for (const nodeId of nodeIds) {
          const node = findNode(draft.root, nodeId)
          if (!node) continue
          delete node.style
          delete node.titleRuns
        }
      })
    },
    toggleMarker(nodeId: string, marker: Marker) {
      this.toggleMarkerMany([nodeId], marker)
    },
    toggleMarkerMany(nodeIds: string[], marker: Marker) {
      if (nodeIds.length === 0) return
      this.mutate((draft) => {
        for (const nodeId of nodeIds) {
          const node = findNode(draft.root, nodeId)
          if (!node) continue

          const next = toggleMarkerInList(node.markers ?? [], marker)
          if (next.length > 0) node.markers = next
          else delete node.markers
        }
      })
    },
    removeMarker(nodeId: string, type: MarkerType) {
      this.removeMarkerMany([nodeId], type)
    },
    removeMarkerMany(nodeIds: string[], type: MarkerType) {
      if (nodeIds.length === 0) return
      this.mutate((draft) => {
        for (const nodeId of nodeIds) {
          const node = findNode(draft.root, nodeId)
          if (!node) continue

          const next = (node.markers ?? []).filter((marker) => marker.type !== type)
          if (next.length > 0) node.markers = next
          else delete node.markers
        }
      })
    },
    clearMarkers(nodeId: string) {
      this.clearMarkersMany([nodeId])
    },
    clearMarkersMany(nodeIds: string[]) {
      if (nodeIds.length === 0) return
      this.mutate((draft) => {
        for (const nodeId of nodeIds) {
          const node = findNode(draft.root, nodeId)
          if (node?.markers?.length) delete node.markers
        }
      })
    },
    setNodeProgress(sheetId: string, nodeId: string, value: string | null): boolean {
      const sheet = this.findSheet(sheetId)
      if (!sheet || !findNode(sheet.root, nodeId)) return false
      if (value !== null && !PROGRESS_VALUES.includes(value as (typeof PROGRESS_VALUES)[number])) {
        return false
      }

      if (this.activeSheetId !== sheetId) this.switchSheet(sheetId)

      return this.mutate((draft) => {
        const node = findNode(draft.root, nodeId)
        if (!node) return

        const markers = (node.markers ?? []).filter((marker) => marker.type !== 'progress')
        if (value !== null) markers.push({ type: 'progress', value })

        const next = sortMarkers(markers)
        if (next.length > 0) node.markers = next
        else delete node.markers
      })
    },
    setNodePriority(sheetId: string, nodeId: string, value: string | null): boolean {
      const sheet = this.findSheet(sheetId)
      if (!sheet || !findNode(sheet.root, nodeId)) return false
      if (value !== null && !PRIORITY_VALUES.includes(value as (typeof PRIORITY_VALUES)[number])) {
        return false
      }

      if (this.activeSheetId !== sheetId) this.switchSheet(sheetId)

      return this.mutate((draft) => {
        const node = findNode(draft.root, nodeId)
        if (!node) return

        const markers = (node.markers ?? []).filter((marker) => marker.type !== 'priority')
        if (value !== null) {
          markers.push({ type: 'priority', color: priorityColor(value), value })
        }

        const next = sortMarkers(markers)
        if (next.length > 0) node.markers = next
        else delete node.markers
      })
    },
    addRelationship(fromId: string, toId: string, label?: string): string | null {
      if (fromId === toId) return null
      if (!findNode(this.doc.root, fromId) || !findNode(this.doc.root, toId)) return null

      const existing = this.doc.relationships.find(
        (relationship) =>
          (relationship.fromId === fromId && relationship.toId === toId) ||
          (relationship.fromId === toId && relationship.toId === fromId),
      )
      if (existing) {
        this.selectEntity('relationship', existing.id)
        return existing.id
      }

      const relationship: Relationship = {
        id: createId('relationship'),
        fromId,
        toId,
        ...(label?.trim() ? { label: label.trim() } : {}),
      }
      this.mutate((draft) => {
        draft.relationships.push(relationship)
      })
      this.selectEntity('relationship', relationship.id)
      return relationship.id
    },
    updateRelationship(
      id: string,
      patch: { label?: string; style?: Partial<NonNullable<Relationship['style']>> },
    ) {
      this.mutate((draft) => {
        const relationship = draft.relationships.find((item) => item.id === id)
        if (!relationship) return

        if ('label' in patch) {
          const label = patch.label?.trim()
          if (label) relationship.label = label
          else delete relationship.label
        }

        if (patch.style) {
          const next = { ...(relationship.style ?? {}), ...patch.style }
          for (const key of Object.keys(patch.style) as Array<
            keyof NonNullable<Relationship['style']>
          >) {
            if (patch.style[key] === undefined) delete next[key]
          }
          if (Object.keys(next).length > 0) relationship.style = next
          else delete relationship.style
        }
      })
    },
    removeRelationship(id: string) {
      this.removeEntity('relationship', id)
    },
    setRelationshipAnchor(
      id: string,
      endpoint: 'from' | 'to',
      anchor: RelationshipAnchor | null,
      options: MutateOptions = {},
    ) {
      return this.mutate((draft) => {
        const relationship = draft.relationships.find((item) => item.id === id)
        if (!relationship) return

        if (!anchor) {
          if (!relationship.anchors) return
          delete relationship.anchors[endpoint]
          if (!relationship.anchors.from && !relationship.anchors.to) {
            delete relationship.anchors
          }
          return
        }

        relationship.anchors = {
          ...(relationship.anchors ?? {}),
          [endpoint]: {
            side: anchor.side,
            position: Math.max(0, Math.min(1, anchor.position)),
          },
        }
      }, options)
    },
    setRelationshipControl(
      id: string,
      endpoint: 'from' | 'to',
      control: RelationshipControlOffset | null,
      options: MutateOptions = {},
    ) {
      return this.mutate((draft) => {
        const relationship = draft.relationships.find((item) => item.id === id)
        if (!relationship) return

        if (!control) {
          if (!relationship.controls) return
          delete relationship.controls[endpoint]
          if (!relationship.controls.from && !relationship.controls.to) {
            delete relationship.controls
          }
          return
        }

        relationship.controls = {
          ...(relationship.controls ?? {}),
          [endpoint]: { dx: control.dx, dy: control.dy },
        }
      }, options)
    },
    setRelationshipControls(
      id: string,
      controls: Relationship['controls'] | null,
      options: MutateOptions = {},
    ) {
      return this.mutate((draft) => {
        const relationship = draft.relationships.find((item) => item.id === id)
        if (!relationship) return

        if (!controls) {
          delete relationship.controls
          return
        }

        const next: NonNullable<Relationship['controls']> = {}
        if (controls.from) {
          next.from = { dx: controls.from.dx, dy: controls.from.dy }
        }
        if (controls.to) {
          next.to = { dx: controls.to.dx, dy: controls.to.dy }
        }
        if (next.from || next.to) relationship.controls = next
        else delete relationship.controls
      }, options)
    },
    setRelationshipLineType(id: string, line: RelationshipLineType) {
      this.updateRelationship(id, { style: { line } })
    },
    resetRelationshipPath(id: string) {
      this.mutate((draft) => {
        const relationship = draft.relationships.find((item) => item.id === id)
        if (!relationship) return
        delete relationship.anchors
        delete relationship.controls
      })
    },
    addBoundary(nodeIds: string[], label?: string): string | null {
      const ids = Array.from(new Set(nodeIds)).filter((id) => findNode(this.doc.root, id))
      if (ids.length === 0) return null

      const boundary: Boundary = {
        id: createId('boundary'),
        nodeIds: ids,
        ...(label?.trim() ? { label: label.trim() } : {}),
      }
      this.mutate((draft) => {
        draft.boundaries.push(boundary)
      })
      this.selectEntity('boundary', boundary.id)
      return boundary.id
    },
    updateBoundary(id: string, patch: { label?: string; color?: string }) {
      this.mutate((draft) => {
        const boundary = draft.boundaries.find((item) => item.id === id)
        if (!boundary) return

        if ('label' in patch) {
          const label = patch.label?.trim()
          if (label) boundary.label = label
          else delete boundary.label
        }
        if ('color' in patch) {
          const color = patch.color?.trim()
          if (color) boundary.color = color
          else delete boundary.color
        }
      })
    },
    removeBoundary(id: string) {
      this.removeEntity('boundary', id)
    },
    addSummaryGroups(groups: string[][]): string[] {
      const normalized = groups
        .map((group) => Array.from(new Set(group)).filter((id) => findNode(this.doc.root, id)))
        .filter((group) => group.length > 0)
      if (normalized.length === 0) return []

      const summaries: Summary[] = normalized.map((nodeIds) => ({
        id: createId('summary'),
        nodeIds,
        title: translate(useUiStore().locale, 'summary.default'),
      }))

      this.mutate((draft) => {
        draft.summaries.push(...summaries)
      })
      this.selectEntity('summary', summaries[0].id)
      return summaries.map((summary) => summary.id)
    },
    addSummary(nodeIds: string[], title?: string): string | null {
      const ids = Array.from(new Set(nodeIds)).filter((id) => findNode(this.doc.root, id))
      if (ids.length === 0) return null

      const summary: Summary = {
        id: createId('summary'),
        nodeIds: ids,
        title: title?.trim() || translate(useUiStore().locale, 'summary.default'),
      }
      this.mutate((draft) => {
        draft.summaries.push(summary)
      })
      this.selectEntity('summary', summary.id)
      return summary.id
    },
    updateSummary(id: string, patch: { title?: string; color?: string }) {
      this.mutate((draft) => {
        const summary = draft.summaries.find((item) => item.id === id)
        if (!summary) return

        if ('title' in patch) {
          summary.title = patch.title?.trim() || translate(useUiStore().locale, 'summary.default')
        }
        if ('color' in patch) {
          const color = patch.color?.trim()
          if (color) summary.color = color
          else delete summary.color
        }
      })
    },
    removeSummary(id: string) {
      this.removeEntity('summary', id)
    },
    removeEntity(kind: Exclude<SelectionKind, 'topics'>, id: string) {
      this.mutate((draft) => {
        if (kind === 'relationship') {
          draft.relationships = draft.relationships.filter((item) => item.id !== id)
        } else if (kind === 'boundary') {
          draft.boundaries = draft.boundaries.filter((item) => item.id !== id)
        } else {
          draft.summaries = draft.summaries.filter((item) => item.id !== id)
        }
      })

      if (this.selectedEntityId === id) {
        this.selectionKind = 'topics'
        this.selectedEntityId = null
        this.pruneSelection()
      }
    },
    defaultSheetTitle(index: number): string {
      return translate(useUiStore().locale, 'sheet.defaultName', { index })
    },
    addSheet(): string {
      const locale = useUiStore().locale
      const sheet = createBlankSheet(
        this.defaultSheetTitle(this.workbook.sheets.length + 1),
        translate(locale, 'file.centralTopic'),
      )

      this.workbook.sheets.push(sheet)
      this.workbook.updatedAt = new Date().toISOString()
      this.switchSheet(sheet.id)
      this.revision += 1
      return sheet.id
    },
    addSheetFrom(sheet: MindMapSheet): string {
      const next = this.findSheet(sheet.id) ? { ...sheet, id: createId('sheet') } : sheet

      this.workbook.sheets.push(next)
      this.workbook.updatedAt = new Date().toISOString()
      this.switchSheet(next.id)
      this.revision += 1
      return next.id
    },
    switchSheet(id: string) {
      if (id === this.activeSheetId) return

      const target = this.findSheet(id)
      if (!target) return

      this.selectionBySheet[this.activeSheetId] = {
        ids: [...this.selectedNodeIds],
        primaryId: this.selectedNodeId,
        anchorId: this.selectionAnchorId,
      }
      this.activeSheetId = id
      this.workbook.activeSheetId = id

      const remembered = this.selectionBySheet[id]
      const ids = remembered?.ids.filter((nodeId) => findNode(target.root, nodeId)) ?? []
      const rootId = target.root.id
      const primary =
        remembered?.primaryId && findNode(target.root, remembered.primaryId)
          ? remembered.primaryId
          : rootId
      const anchor =
        remembered?.anchorId && findNode(target.root, remembered.anchorId)
          ? remembered.anchorId
          : primary

      this.editingNodeId = null
      this.setSelection(ids.length > 0 ? ids : [rootId], primary, anchor)
    },
    renameSheet(id: string, title: string) {
      const sheet = this.findSheet(id)
      if (!sheet) return

      const index = this.workbook.sheets.findIndex((item) => item.id === id)
      const nextTitle = title.trim() || this.defaultSheetTitle(index + 1)
      if (sheet.title === nextTitle) return

      sheet.title = nextTitle
      this.workbook.updatedAt = new Date().toISOString()
      this.revision += 1
    },
    duplicateSheet(id: string): string | null {
      const sheet = this.findSheet(id)
      if (!sheet) return null

      const index = this.workbook.sheets.findIndex((item) => item.id === id)
      const copy: MindMapSheet = JSON.parse(JSON.stringify(toRaw(sheet)))
      copy.id = createId('sheet')
      copy.title = translate(useUiStore().locale, 'sheet.copyTitle', { name: sheet.title })

      this.workbook.sheets.splice(index + 1, 0, copy)
      this.workbook.updatedAt = new Date().toISOString()
      this.switchSheet(copy.id)
      this.revision += 1
      return copy.id
    },
    removeSheet(id: string): boolean {
      if (this.workbook.sheets.length <= 1) return false

      const index = this.workbook.sheets.findIndex((sheet) => sheet.id === id)
      if (index < 0) return false

      this.workbook.sheets.splice(index, 1)
      delete this.historyBySheet[id]
      delete this.selectionBySheet[id]

      if (this.activeSheetId === id) {
        const next = this.workbook.sheets[Math.min(index, this.workbook.sheets.length - 1)]
        this.activeSheetId = next.id
        this.workbook.activeSheetId = next.id
        const remembered = this.selectionBySheet[next.id]
        const ids = remembered?.ids.filter((nodeId) => findNode(next.root, nodeId)) ?? []
        const rootId = next.root.id
        const primary =
          remembered?.primaryId && findNode(next.root, remembered.primaryId)
            ? remembered.primaryId
            : rootId
        const anchor =
          remembered?.anchorId && findNode(next.root, remembered.anchorId)
            ? remembered.anchorId
            : primary
        this.editingNodeId = null
        this.setSelection(ids.length > 0 ? ids : [rootId], primary, anchor)
      }

      this.workbook.updatedAt = new Date().toISOString()
      this.revision += 1
      return true
    },
    moveSheet(id: string, index: number): boolean {
      const from = this.workbook.sheets.findIndex((sheet) => sheet.id === id)
      if (from < 0) return false

      const target = Math.max(0, Math.min(index, this.workbook.sheets.length - 1))
      if (from === target) return false

      const [sheet] = this.workbook.sheets.splice(from, 1)
      this.workbook.sheets.splice(target, 0, sheet)
      this.workbook.updatedAt = new Date().toISOString()
      this.revision += 1
      return true
    },
  },
})
