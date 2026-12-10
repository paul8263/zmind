<script setup lang="ts">
import {
  BookOpen,
  Check,
  ClipboardPaste,
  Copy,
  CopyPlus,
  CornerDownRight,
  ExternalLink,
  Focus,
  GitBranch,
  Keyboard as KeyboardIcon,
  ListPlus,
  ListOrdered,
  Map as MapIcon,
  Maximize,
  Minimize,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  SquareDashed,
  StickyNote,
  Tags,
  TextQuote,
  Trash2,
  X,
} from '@lucide/vue'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  toRaw,
  watch,
  type Component,
} from 'vue'

import { Button } from '@/components/ui/button'
import { useLayout } from '@/composables/useLayout'
import { useNodeClipboard } from '@/composables/useNodeClipboard'
import { useNodeNavigation } from '@/composables/useNodeNavigation'
import { cullLayout } from '@/domain/layout/culling'
import { layoutRelationship } from '@/domain/layout/decorations'
import { resolveDropTarget, type DropTarget } from '@/domain/layout/drop'
import type { LayoutNode, LayoutResult, RelationshipLayout } from '@/domain/layout/logical'
import type { Rect } from '@/domain/layout/logical'
import { buildDropPreview, type DropPreview } from '@/domain/layout/preview'
import {
  snapAnchorToBorder,
  type RelationshipHandleKind,
} from '@/domain/layout/relationship-geometry'
import { groupSummarySelection } from '@/domain/layout/summary-groups'
import { resolveNodeStyle } from '@/domain/layout/style'
import { isDescendant, topLevelSelection } from '@/domain/model/tree'
import type { Relationship, RelationshipLineType } from '@/domain/model/types'
import type { TextRange } from '@/domain/search/search'
import { SHORTCUT_GROUPS } from '@/domain/shortcuts'
import { useI18n } from '@/i18n'
import { runCommand } from '@/lib/commandBus'
import {
  focusContextMenuItem,
  focusFirstContextMenuItem,
  positionContextMenu,
} from '@/lib/contextMenu'
import { hasOpenTransientOverlay } from '@/lib/transientOverlay'
import { useClipboardStore } from '@/stores/clipboard'
import { useDocumentStore } from '@/stores/document'
import { useFocusStore } from '@/stores/focus'
import { usePresentationStore } from '@/stores/presentation'
import { useSearchStore } from '@/stores/search'
import { useUiStore } from '@/stores/ui'
import { useViewportStore } from '@/stores/viewport'

import BoundaryLayer from './BoundaryLayer.vue'
import CanvasBreadcrumb from './CanvasBreadcrumb.vue'
import CanvasMinimap from './CanvasMinimap.vue'
import ConnectionLayer from './ConnectionLayer.vue'
import EmptyCanvasState from './EmptyCanvasState.vue'
import FocusStatusBar from '@/components/focus/FocusStatusBar.vue'
import GuideLayer from './GuideLayer.vue'
import RelationshipLabelEditor from './RelationshipLabelEditor.vue'
import RelationshipLayer from './RelationshipLayer.vue'
import SearchBar from '../search/SearchBar.vue'
import SummaryLayer from './SummaryLayer.vue'
import TopicNodeView from './TopicNodeView.vue'

interface DragState {
  nodeId: string
  nodeIds: string[]
  pointerId: number
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  worldX: number
  worldY: number
  active: boolean
  copy: boolean
  target: DropTarget | null
}

interface MarqueeState {
  pointerId: number
  startX: number
  startY: number
  currentX: number
  currentY: number
  additive: boolean
  baseIds: string[]
}

interface RelationshipDragState {
  relationshipId: string
  handle: RelationshipHandleKind
  pointerId: number
  lineType: RelationshipLineType
  changed: boolean
  preview: Relationship | null
}

type ContextMenuKind = 'node' | 'canvas'

interface ContextMenuState {
  kind: ContextMenuKind
  nodeId: string | null
  x: number
  y: number
}

interface ContextMenuItem {
  id: string
  label: string
  shortcut?: string
  icon: Component
  disabled?: boolean
  danger?: boolean
  checked?: boolean
  action: () => void
}

const docStore = useDocumentStore()
const focusStore = useFocusStore()
const presentationStore = usePresentationStore()
const uiStore = useUiStore()
const viewportStore = useViewportStore()
const clipboard = useNodeClipboard()
const clipboardStore = useClipboardStore()
const searchStore = useSearchStore()
const { openLink } = useNodeNavigation()
const { theme, layout } = useLayout()
const { t } = useI18n()

const EMPTY_RANGES: TextRange[] = []
const EMPTY_IDS = new Set<string>()

const containerRef = ref<HTMLDivElement | null>(null)
const drag = ref<DragState | null>(null)
const marquee = ref<MarqueeState | null>(null)
const relationshipDrag = ref<RelationshipDragState | null>(null)
const relationshipPreview = shallowRef<RelationshipLayout | null>(null)
const editingRelationshipId = ref<string | null>(null)
const dropPreview = shallowRef<DropPreview | null>(null)
const suspendedLayout = shallowRef<LayoutResult | null>(null)
let previewKey: string | null = null
const previewCache = new Map<string, DropPreview | null>()
const shortcutsOpen = ref(false)
const canvasSize = ref({ width: 0, height: 0 })
const contextMenu = ref<ContextMenuState | null>(null)
const contextMenuRef = ref<HTMLDivElement | null>(null)
const isOrgDown = computed(() => docStore.doc.structure === 'org-down')
const transformStyle = computed(() => ({
  transform: `translate(${viewportStore.x}px, ${viewportStore.y}px) scale(${viewportStore.scale})`,
}))
const interacting = ref(false)
let interactionTimer: ReturnType<typeof setTimeout> | null = null
watch(
  () => [viewportStore.x, viewportStore.y, viewportStore.scale],
  () => {
    interacting.value = true
    if (interactionTimer) clearTimeout(interactionTimer)
    interactionTimer = setTimeout(() => {
      interacting.value = false
      interactionTimer = null
    }, 200)
  },
)
const zoomPercent = computed(() => Math.round(viewportStore.scale * 100))
const visibleViewport = computed(() => {
  const { width, height } = canvasSize.value
  if (!width || !height) return null

  const scale = viewportStore.scale
  const margin = 200 / scale
  return {
    x: -viewportStore.x / scale - margin,
    y: -viewportStore.y / scale - margin,
    width: width / scale + margin * 2,
    height: height / scale + margin * 2,
  }
})
const minimapViewport = computed(() => {
  const { width, height } = canvasSize.value
  if (!width || !height) return null

  const scale = viewportStore.scale
  return {
    x: -viewportStore.x / scale,
    y: -viewportStore.y / scale,
    width: width / scale,
    height: height / scale,
  }
})
const activeLayout = computed(() => {
  if (uiStore.taskViewOpen && suspendedLayout.value) return suspendedLayout.value
  return dropPreview.value?.layout ?? layout.value
})
watch(
  () => uiStore.taskViewOpen,
  (open) => {
    if (open) {
      suspendedLayout.value = layout.value
      closeContextMenu()
    } else {
      suspendedLayout.value = null
    }
  },
  { immediate: true },
)
const dimmedIds = computed(() => {
  if (
    presentationStore.active ||
    uiStore.taskViewOpen ||
    !focusStore.active ||
    focusStore.display !== 'dim'
  ) {
    return null
  }

  const focusIds = focusStore.focusIds
  return new Set(layout.value.nodes.filter((node) => !focusIds.has(node.id)).map((node) => node.id))
})
const dimmedBoundaryIds = computed(() => {
  const ids = dimmedIds.value
  if (!ids) return null

  const focusIds = focusStore.focusIds
  return new Set(
    docStore.doc.boundaries
      .filter((boundary) => !boundary.nodeIds.some((id) => focusIds.has(id)))
      .map((boundary) => boundary.id),
  )
})
const dimmedSummaryIds = computed(() => {
  const ids = dimmedIds.value
  if (!ids) return null

  const focusIds = focusStore.focusIds
  return new Set(
    docStore.doc.summaries
      .filter((summary) => !summary.nodeIds.some((id) => focusIds.has(id)))
      .map((summary) => summary.id),
  )
})
const dimmedRelationshipIds = computed(() => {
  const ids = dimmedIds.value
  if (!ids) return null

  const focusIds = focusStore.focusIds
  return new Set(
    docStore.doc.relationships
      .filter(
        (relationship) => !focusIds.has(relationship.fromId) || !focusIds.has(relationship.toId),
      )
      .map((relationship) => relationship.id),
  )
})
const layerBounds = computed(() =>
  presentationStore.active
    ? activeLayout.value.bounds
    : (visibleViewport.value ?? activeLayout.value.bounds),
)
const renderLayout = computed(() => {
  if (presentationStore.focusAnimating) return activeLayout.value

  const viewport = visibleViewport.value
  if (!viewport) return activeLayout.value

  const culled = cullLayout(activeLayout.value, viewport)
  const editingId = docStore.editingNodeId
  if (editingId && !culled.nodes.some((node) => node.id === editingId)) {
    const editingNode = activeLayout.value.byId.get(editingId)
    if (editingNode) return { ...culled, nodes: [...culled.nodes, editingNode] }
  }
  return culled
})
const visibleNodes = computed(() => {
  const nodes = renderLayout.value.nodes
  const draggedIds = drag.value?.active ? drag.value.nodeIds : null
  if (!dropPreview.value || dropPreview.value.mode !== 'move' || !draggedIds?.length) return nodes
  const hidden = new Set(draggedIds)
  return nodes.filter((node) => !hidden.has(node.id))
})
const displayRelationships = computed(() => {
  const preview = relationshipPreview.value
  if (!preview) return renderLayout.value.relationships

  return renderLayout.value.relationships.map((relationship) =>
    relationship.id === preview.id ? preview : relationship,
  )
})
const isEmpty = computed(() => docStore.doc.root.children.length === 0 && !docStore.editingNodeId)
const contextNode = computed(() => {
  const state = contextMenu.value
  return state?.nodeId ? layout.value.byId.get(state.nodeId) : undefined
})
const contextMenuStyle = computed(() => ({
  left: `${contextMenu.value?.x ?? 0}px`,
  top: `${contextMenu.value?.y ?? 0}px`,
}))
const marqueeStyle = computed(() => {
  const state = marquee.value
  if (!state) return null

  const left = Math.min(state.startX, state.currentX)
  const top = Math.min(state.startY, state.currentY)
  const width = Math.abs(state.currentX - state.startX)
  const height = Math.abs(state.currentY - state.startY)

  return {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
  }
})
const searchOpen = computed(() => searchStore.open)
const selectedBoundaryId = computed(() =>
  presentationStore.active
    ? null
    : docStore.selectionKind === 'boundary'
      ? docStore.selectedEntityId
      : null,
)
const selectedRelationshipId = computed(() =>
  presentationStore.active
    ? null
    : docStore.selectionKind === 'relationship'
      ? docStore.selectedEntityId
      : null,
)
const editingRelationship = computed(() => {
  const id = editingRelationshipId.value
  if (!id || uiStore.taskViewOpen) return null
  return layout.value.relationships.find((item) => item.id === id) ?? null
})
const selectedSummaryId = computed(() =>
  presentationStore.active
    ? null
    : docStore.selectionKind === 'summary'
      ? docStore.selectedEntityId
      : null,
)
const activeSearchId = computed(() => (searchStore.open ? searchStore.activeMatchId : null))
const searchMatchIds = computed(() => (searchStore.open ? searchStore.matchIds : EMPTY_IDS))
const searchTitleRanges = computed(() =>
  searchStore.open ? searchStore.titleRangesById : new Map<string, TextRange[]>(),
)

function searchStateFor(id: string): 'none' | 'match' | 'active' {
  if (!searchOpen.value) return 'none'
  if (activeSearchId.value === id) return 'active'
  return searchMatchIds.value.has(id) ? 'match' : 'none'
}

function titleRangesFor(id: string): TextRange[] {
  return searchTitleRanges.value.get(id) ?? EMPTY_RANGES
}

const contextMenuItems = computed<ContextMenuItem[]>(() => {
  const state = contextMenu.value
  if (!state) return []

  if (state.kind === 'canvas') {
    const items: ContextMenuItem[] = [
      {
        id: 'paste',
        label: t('context.paste'),
        shortcut: 'Ctrl+V',
        icon: ClipboardPaste,
        disabled: !clipboardStore.hasContent,
        action: () => void clipboard.paste(),
      },
      {
        id: 'find',
        label: t('context.find'),
        shortcut: 'Ctrl+F',
        icon: Search,
        action: () => searchStore.openFind(),
      },
      {
        id: 'fit-selection',
        label: t('canvas.fitSelection'),
        icon: Focus,
        action: () => fitSelectionToView(),
      },
      {
        id: 'numbering',
        label: t('canvas.numbering'),
        icon: ListOrdered,
        checked: Boolean(docStore.doc.numbering),
        action: () => docStore.setNumbering(!docStore.doc.numbering),
      },
      {
        id: 'expand-all',
        label: t('canvas.expandAll'),
        icon: Maximize,
        action: () => docStore.setCollapsedAll(false),
      },
      {
        id: 'collapse-all',
        label: t('canvas.collapseAll'),
        icon: Minimize,
        action: () => docStore.setCollapsedAll(true),
      },
      {
        id: 'expand-depth-1',
        label: t('canvas.expandToDepth', { depth: 1 }),
        icon: ListPlus,
        action: () => docStore.collapseToDepth(1),
      },
      {
        id: 'expand-depth-2',
        label: t('canvas.expandToDepth', { depth: 2 }),
        icon: ListPlus,
        action: () => docStore.collapseToDepth(2),
      },
      {
        id: 'expand-depth-3',
        label: t('canvas.expandToDepth', { depth: 3 }),
        icon: ListPlus,
        action: () => docStore.collapseToDepth(3),
      },
      {
        id: 'fit',
        label: t('canvas.fit'),
        shortcut: 'Ctrl+0',
        icon: Maximize,
        action: fitToView,
      },
      {
        id: 'reset-zoom',
        label: t('canvas.zoomReset'),
        icon: RotateCcw,
        action: resetZoom,
      },
    ]

    if (focusStore.active) {
      items.push({
        id: 'exit-focus',
        label: t('context.exitFocus'),
        icon: X,
        action: () => focusStore.exit(),
      })
    }

    if (isEmpty.value) {
      items.push({
        id: 'add-first',
        label: t('empty.add'),
        icon: Plus,
        action: () => docStore.addChildTo(docStore.doc.root.id),
      })
    }

    return items
  }

  const node = contextNode.value
  if (!node) return []

  const isRoot = node.parentId === null
  const hasChildren = node.node.children.length > 0
  const hasLink = Boolean(node.node.hyperlink)
  const selectedIds = docStore.selectedNodeIds
  const canModifySelection = selectedIds.some((id) => id !== docStore.doc.root.id)

  const items: ContextMenuItem[] = [
    {
      id: 'edit',
      label: t('context.edit'),
      shortcut: 'F2',
      icon: Pencil,
      action: () => docStore.startEditing(node.id),
    },
    {
      id: 'add-child',
      label: t('context.addChild'),
      shortcut: 'Tab',
      icon: CornerDownRight,
      action: () => docStore.addChildTo(node.id),
    },
    {
      id: 'add-sibling',
      label: t('context.addSibling'),
      shortcut: 'Enter',
      icon: ListPlus,
      disabled: isRoot,
      action: () => docStore.addSiblingTo(node.id),
    },
    {
      id: 'copy',
      label: t('context.copy'),
      shortcut: 'Ctrl+C',
      icon: Copy,
      disabled: !canModifySelection,
      action: () => clipboard.copy(),
    },
    {
      id: 'cut',
      label: t('context.cut'),
      shortcut: 'Ctrl+X',
      icon: Scissors,
      disabled: !canModifySelection,
      action: () => clipboard.cut(),
    },
    {
      id: 'paste',
      label: t('context.paste'),
      shortcut: 'Ctrl+V',
      icon: ClipboardPaste,
      disabled: !clipboardStore.hasContent,
      action: () => void clipboard.paste(node.id),
    },
    {
      id: 'duplicate',
      label: t('context.duplicate'),
      shortcut: 'Ctrl+D',
      icon: CopyPlus,
      disabled: !canModifySelection,
      action: () => clipboard.duplicate(),
    },
    {
      id: 'focus-branch',
      label: t('context.focusBranch'),
      icon: Focus,
      action: () => {
        if (!docStore.selectedNodeIds.includes(node.id)) docStore.select(node.id)
        focusStore.enter('branch')
      },
    },
    {
      id: 'notes',
      label: t('context.notes'),
      icon: StickyNote,
      disabled: docStore.hasMultiSelection,
      action: () => {
        docStore.select(node.id)
        uiStore.openNotes()
      },
    },
    {
      id: 'relationship',
      label: t('context.relationship'),
      icon: GitBranch,
      disabled: selectedIds.length !== 2,
      action: () => {
        if (selectedIds.length === 2) {
          docStore.addRelationship(selectedIds[0], selectedIds[1])
          uiStore.inspectorOpen = true
        }
      },
    },
    {
      id: 'boundary',
      label: t('context.boundary'),
      icon: SquareDashed,
      disabled: selectedIds.length === 0,
      action: () => {
        if (selectedIds.length > 0) {
          docStore.addBoundary(selectedIds)
          uiStore.inspectorOpen = true
        }
      },
    },
    {
      id: 'summary',
      label: t('context.summary'),
      icon: TextQuote,
      disabled: selectedIds.length === 0,
      action: () => {
        if (selectedIds.length > 0) {
          const groups = groupSummarySelection(layout.value, selectedIds, docStore.doc.structure)
          if (groups.length > 0) {
            docStore.addSummaryGroups(groups)
            uiStore.inspectorOpen = true
          }
        }
      },
    },
  ]

  if (hasLink) {
    items.push({
      id: 'open-link',
      label: t('context.openLink'),
      icon: ExternalLink,
      action: () => onOpenLink(node.id),
    })
  }

  items.push(
    {
      id: 'markers',
      label: t('context.markers'),
      icon: Tags,
      action: () => {
        uiStore.openMarkers()
      },
    },
    {
      id: 'toggle',
      label: node.node.collapsed ? t('topic.expand') : t('topic.collapse'),
      shortcut: 'Space',
      icon: node.node.collapsed ? Plus : Minus,
      disabled: !hasChildren,
      action: () => docStore.toggle(node.id),
    },
    {
      id: 'delete',
      label: t('context.delete'),
      shortcut: 'Del',
      icon: Trash2,
      disabled: !canModifySelection,
      danger: true,
      action: () => docStore.removeSelected(),
    },
  )

  return items
})

const dragNode = computed(() => {
  const state = drag.value
  return state ? layout.value.byId.get(state.nodeId) : undefined
})

const selectedNodeIdSet = computed(() => docStore.selectedNodeIdSet)
const draggedNodeIdSet = computed(() => new Set(drag.value?.nodeIds ?? []))

const dropNode = computed(() => {
  const state = drag.value
  const target = state?.target
  return target ? layout.value.byId.get(target.nodeId) : undefined
})

const ghostStyle = computed(() => {
  const state = drag.value
  const node = dragNode.value
  if (!state || !node) return undefined

  const style = resolveNodeStyle(node.depth, node.branchColor, node.node.style, theme.value)

  return {
    left: `${state.worldX - state.offsetX}px`,
    top: `${state.worldY - state.offsetY}px`,
    width: `${node.width}px`,
    height: `${node.height}px`,
    padding: `${style.paddingY}px ${style.paddingX}px`,
    borderRadius:
      typeof style.borderRadius === 'number' ? `${style.borderRadius}px` : style.borderRadius,
    fontSize: `${style.fontSize}px`,
    fontWeight: style.fontWeight,
    lineHeight: style.lineHeight,
    borderColor: style.borderColor,
    background: style.fill,
    color: style.textColor,
  }
})

const dropPlaceholderStyle = computed(() => {
  const ghost = dropPreview.value?.ghost
  if (!ghost) return null

  return {
    left: `${ghost.x}px`,
    top: `${ghost.y}px`,
    width: `${ghost.width}px`,
    height: `${ghost.height}px`,
    borderRadius: `${ghost.visual.borderRadius}px`,
  }
})

const dropIndicator = computed(() => {
  if (dropPreview.value) return null

  const state = drag.value
  const node = dropNode.value
  const target = state?.target
  if (!node || !target) return null

  if (target.mode === 'child') {
    return {
      kind: 'child' as const,
      style: {
        left: `${node.x - 3}px`,
        top: `${node.y - 3}px`,
        width: `${node.width + 6}px`,
        height: `${node.height + 6}px`,
        borderRadius: `${node.visual.borderRadius + 3}px`,
      },
    }
  }

  if (isOrgDown.value) {
    return {
      kind: 'line' as const,
      style: {
        left: target.mode === 'before' ? `${node.x - 5}px` : `${node.x + node.width + 2}px`,
        top: `${node.y}px`,
        width: '3px',
        height: `${node.height}px`,
      },
    }
  }

  return {
    kind: 'line' as const,
    style: {
      left: `${node.x}px`,
      top: target.mode === 'before' ? `${node.y - 5}px` : `${node.y + node.height + 2}px`,
      width: `${node.width}px`,
      height: '3px',
    },
  }
})

let panning = false
let lastPointerX = 0
let lastPointerY = 0
let pendingPointerMove: PointerEvent | null = null
let pointerMoveFrame: number | null = null
interface PendingWheel {
  clientX: number
  clientY: number
  deltaX: number
  deltaY: number
  ctrlKey: boolean
  metaKey: boolean
}
let pendingWheel: PendingWheel | null = null
let wheelFrame: number | null = null
let hasFitted = false
let startupAutoFit = true
let startupAutoFitTimer: ReturnType<typeof setTimeout> | null = null
let resizeObserver: ResizeObserver | null = null

function stopStartupAutoFit() {
  startupAutoFit = false
  if (startupAutoFitTimer) {
    clearTimeout(startupAutoFitTimer)
    startupAutoFitTimer = null
  }
}

function containerSize() {
  const element = containerRef.value
  return {
    width: element?.clientWidth ?? 0,
    height: element?.clientHeight ?? 0,
  }
}

function measureContainer() {
  canvasSize.value = containerSize()
}

function nodeMemo(node: LayoutNode) {
  return [
    node.id,
    node.node.title,
    node.node.collapsed,
    node.node.children.length,
    node.node.style,
    node.node.markers,
    node.node.notes,
    node.node.hyperlink,
    node.node.image?.src,
    node.node.image?.width,
    node.node.image?.height,
    node.imageLayout,
    node.markerLayout,
    node.depth,
    node.x,
    node.y,
    node.width,
    node.height,
    node.branchColor,
    node.numberLabel,
    dimmedIds.value?.has(node.id) === true,
    selectedNodeIdSet.value.has(node.id),
    docStore.selectedNodeId === node.id,
    presentationStore.active,
    presentationStore.activeNodeId === node.id,
    docStore.editingNodeId === node.id && docStore.editingSource === 'canvas',
    drag.value?.active === true && draggedNodeIdSet.value.has(node.id),
    searchStateFor(node.id),
    titleRangesFor(node.id),
    uiStore.locale,
    theme.value,
  ]
}

function toWorld(clientX: number, clientY: number) {
  const rect = containerRef.value?.getBoundingClientRect()
  if (!rect) return { x: 0, y: 0 }

  return {
    x: (clientX - rect.left - viewportStore.x) / viewportStore.scale,
    y: (clientY - rect.top - viewportStore.y) / viewportStore.scale,
  }
}

function dropTargetKey(
  target: DropTarget | null,
  mode: 'move' | 'copy' = 'move',
  nodeIds: string[] = [],
): string | null {
  return target
    ? `${target.nodeId}|${target.newParentId}|${target.index}|${target.mode}|${mode}|${nodeIds.join(',')}`
    : null
}

function clearDropPreview() {
  dropPreview.value = null
  previewKey = null
  previewCache.clear()
}

function refreshDropPreview() {
  const state = drag.value
  const target = state?.target ?? null
  const mode = state?.copy ? 'copy' : 'move'
  const key = dropTargetKey(target, mode, state?.nodeIds ?? [])

  if (key === previewKey) return
  previewKey = key

  if (!state || !target || !key) {
    dropPreview.value = null
    return
  }

  if (previewCache.has(key)) {
    dropPreview.value = previewCache.get(key) ?? null
    return
  }

  const preview = buildDropPreview(toRaw(docStore.doc), theme.value, state.nodeIds, target, {
    mode,
  })
  previewCache.set(key, preview)
  dropPreview.value = preview
}

function fitBounds(bounds: Rect) {
  const { width, height } = containerSize()
  if (!width || !height) return

  const padding = 96
  const fitScale = Math.min(
    (width - padding * 2) / Math.max(bounds.width, 1),
    (height - padding * 2) / Math.max(bounds.height, 1),
    1,
  )
  const scale = Math.min(3, Math.max(0.2, fitScale))

  viewportStore.set(
    (width - bounds.width * scale) / 2 - bounds.x * scale,
    (height - bounds.height * scale) / 2 - bounds.y * scale,
    scale,
  )
  hasFitted = true
  containerRef.value?.focus({ preventScroll: true })
}

function fitToView() {
  fitBounds(layout.value.bounds)
}

function centerOnNode(node: LayoutNode) {
  const { width, height } = containerSize()
  if (!width || !height) return

  const scale = viewportStore.scale
  viewportStore.set(
    width / 2 - (node.x + node.width / 2) * scale,
    height / 2 - (node.y + node.height / 2) * scale,
    scale,
  )
}

function onBreadcrumbSelect(id: string) {
  docStore.select(id)
  const node = layout.value.byId.get(id)
  if (node) centerOnNode(node)
  containerRef.value?.focus({ preventScroll: true })
}

function onMinimapNavigate(x: number, y: number) {
  const { width, height } = containerSize()
  if (!width || !height) return

  const scale = viewportStore.scale
  viewportStore.set(width / 2 - x * scale, height / 2 - y * scale, scale)
}

function unionRect(nodes: LayoutNode[]): Rect | null {
  if (nodes.length === 0) return null

  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const node of nodes) {
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.width)
    maxY = Math.max(maxY, node.y + node.height)
  }

  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

let savedFocusView: { x: number; y: number; scale: number; sheetId: string } | null = null
let presentationResizeTimer: ReturnType<typeof setTimeout> | null = null

function fitFocusToView() {
  const ids = focusStore.focusIds
  const nodes = layout.value.nodes.filter((node) => ids.has(node.id))
  const bounds = unionRect(nodes)
  if (bounds) fitBounds(bounds)
}

watch(
  () => focusStore.active,
  (active) => {
    if (active) {
      savedFocusView = {
        x: viewportStore.x,
        y: viewportStore.y,
        scale: viewportStore.scale,
        sheetId: docStore.activeSheetId,
      }
      void nextTick(fitFocusToView)
      return
    }

    if (savedFocusView && savedFocusView.sheetId === docStore.activeSheetId) {
      viewportStore.set(savedFocusView.x, savedFocusView.y, savedFocusView.scale)
    }
    savedFocusView = null
  },
)

watch(
  () => [...focusStore.focusIds].sort().join('|'),
  () => {
    if (focusStore.active) void nextTick(fitFocusToView)
  },
)

watch(
  () => [focusStore.mode, focusStore.display],
  () => {
    if (focusStore.active) void nextTick(fitFocusToView)
  },
)

function fitPresentationBounds(bounds: Rect, duration = 320) {
  const { width, height } = containerSize()
  if (!width || !height) return

  const padding = 120
  const fitScale = Math.min(
    (width - padding * 2) / Math.max(bounds.width, 1),
    (height - padding * 2) / Math.max(bounds.height, 1),
    1.25,
  )
  const scale = Math.min(1.5, Math.max(0.2, fitScale))

  presentationStore.setFocusAnimating(true)
  viewportStore.animateTo(
    {
      x: (width - bounds.width * scale) / 2 - bounds.x * scale,
      y: (height - bounds.height * scale) / 2 - bounds.y * scale,
      scale,
    },
    duration,
    () => presentationStore.setFocusAnimating(false),
  )
  hasFitted = true
}

function focusPresentationNode(node: LayoutNode, duration = 280) {
  const { width, height } = containerSize()
  if (!width || !height) return

  const scale = Math.min(1.25, Math.max(0.6, viewportStore.scale))
  presentationStore.setFocusAnimating(true)
  viewportStore.animateTo(
    {
      x: width / 2 - (node.x + node.width / 2) * scale,
      y: height / 2 - (node.y + node.height / 2) * scale,
      scale,
    },
    duration,
    () => presentationStore.setFocusAnimating(false),
  )
}

function focusPresentationStep() {
  if (!presentationStore.active) return

  const { width, height } = containerSize()
  if (!width || !height) return

  if (presentationStore.focusMode === 'reveal') {
    const nodes = presentationStore.revealedIds
      .map((id) => layout.value.byId.get(id))
      .filter((node): node is LayoutNode => Boolean(node))
    const bounds = unionRect(nodes)
    if (bounds) {
      fitPresentationBounds(bounds)
      return
    }
  }

  if (presentationStore.activeNodeId) {
    const node = layout.value.byId.get(presentationStore.activeNodeId)
    if (node) {
      focusPresentationNode(node)
      return
    }
  }

  fitToView()
}

function schedulePresentationRefit() {
  if (presentationResizeTimer) clearTimeout(presentationResizeTimer)
  presentationResizeTimer = setTimeout(() => {
    presentationResizeTimer = null
    nextTick(() => requestAnimationFrame(focusPresentationStep))
  }, 150)
}

watch(
  () => presentationStore.focusToken,
  () => {
    if (!presentationStore.active) return
    nextTick(() => requestAnimationFrame(focusPresentationStep))
  },
)

watch(
  () => presentationStore.active,
  (active) => {
    if (!active) return
    hasFitted = true
    stopStartupAutoFit()
    closeContextMenu()
    searchStore.close()
    shortcutsOpen.value = false
    editingRelationshipId.value = null
    cancelDrag()
    stopRelationshipDrag(true)
    cancelMarquee()
    clearDropPreview()
  },
)

function fitSelectionToView() {
  if (docStore.selectionKind === 'boundary') {
    const boundary = layout.value.boundaries.find((item) => item.id === docStore.selectedEntityId)
    if (boundary) {
      fitBounds({
        x: boundary.x,
        y: boundary.y,
        width: boundary.width,
        height: boundary.height,
      })
      return
    }
  }

  if (docStore.selectionKind === 'summary') {
    const summary = layout.value.summaries.find((item) => item.id === docStore.selectedEntityId)
    if (summary) {
      fitBounds({
        x: summary.x,
        y: summary.y,
        width: summary.width,
        height: summary.height,
      })
      return
    }
  }

  if (docStore.selectionKind === 'relationship') {
    const relationship = layout.value.relationships.find(
      (item) => item.id === docStore.selectedEntityId,
    )
    if (relationship) {
      fitBounds(relationship.bounds)
      return
    }
  }

  const nodes: LayoutNode[] = []
  const seen = new Set<string>()
  const collect = (node: LayoutNode) => {
    if (seen.has(node.id)) return
    seen.add(node.id)
    nodes.push(node)
    for (const child of node.children) collect(child)
  }

  for (const id of docStore.selectedNodeIds) {
    const node = layout.value.byId.get(id)
    if (node) collect(node)
  }

  const bounds = unionRect(nodes)
  if (bounds) fitBounds(bounds)
  else fitToView()
}

function zoomAtCenter(factor: number) {
  const { width, height } = containerSize()
  viewportStore.zoomAt(width / 2, height / 2, factor)
  containerRef.value?.focus({ preventScroll: true })
}

function zoomIn() {
  zoomAtCenter(1.2)
}

function zoomOut() {
  zoomAtCenter(1 / 1.2)
}

function resetZoom() {
  zoomAtCenter(1 / viewportStore.scale)
}

function closeContextMenu() {
  contextMenu.value = null
}

function openContextMenu(kind: ContextMenuKind, nodeId: string | null, event: MouseEvent) {
  if (presentationStore.active) return
  if (shortcutsOpen.value || drag.value?.active) return

  const fallbackX = window.innerWidth / 2
  const fallbackY = window.innerHeight / 2
  contextMenu.value = {
    kind,
    nodeId,
    x: event.clientX || fallbackX,
    y: event.clientY || fallbackY,
  }

  nextTick(() => {
    const element = contextMenuRef.value
    if (!element || !contextMenu.value) return

    const position = positionContextMenu(element, contextMenu.value.x, contextMenu.value.y)
    if (position) {
      contextMenu.value.x = position.x
      contextMenu.value.y = position.y
    }
    focusFirstContextMenuItem(element, '[data-context-item]:not(:disabled)')
  })
}

function runContextItem(item: ContextMenuItem) {
  if (item.disabled) return
  closeContextMenu()
  item.action()
  nextTick(() => {
    if (!docStore.editingNodeId) containerRef.value?.focus({ preventScroll: true })
  })
}

function focusContextItem(direction: 1 | -1) {
  focusContextMenuItem(contextMenuRef.value, '[data-context-item]:not(:disabled)', direction)
}

function onCanvasContextMenu(event: MouseEvent) {
  const target = event.target
  const isControl =
    target instanceof HTMLElement &&
    Boolean(target.closest('button, input, textarea, select, [contenteditable="true"]'))

  event.preventDefault()
  if (isControl) return
  openContextMenu('canvas', null, event)
}

function onNodeContextMenu(id: string, event: MouseEvent) {
  event.preventDefault()
  if (!docStore.selectedNodeIds.includes(id)) docStore.select(id)
  openContextMenu('node', id, event)
}

function onWindowPointerDown(event: PointerEvent) {
  if (!contextMenu.value) return
  const menu = contextMenuRef.value
  if (menu && event.target instanceof Node && menu.contains(event.target)) return
  closeContextMenu()
}

function onWindowBlur() {
  closeContextMenu()
}

function applyWheel(wheel: PendingWheel) {
  const element = containerRef.value
  if (!element) return

  if (wheel.ctrlKey || wheel.metaKey) {
    const rect = element.getBoundingClientRect()
    const factor = Math.exp(-wheel.deltaY * 0.0015)
    viewportStore.zoomAt(wheel.clientX - rect.left, wheel.clientY - rect.top, factor)
    return
  }

  viewportStore.panBy(-wheel.deltaX, -wheel.deltaY)
}

function onWheel(event: WheelEvent) {
  if (presentationStore.active) return
  if (!containerRef.value) return

  closeContextMenu()

  const wheel: PendingWheel = {
    clientX: event.clientX,
    clientY: event.clientY,
    deltaX: event.deltaX,
    deltaY: event.deltaY,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
  }

  // Apply the first event immediately so a single wheel tick stays synchronous,
  // then merge the rest of a trackpad burst into one update per frame.
  if (wheelFrame !== null) {
    if (pendingWheel) {
      pendingWheel.deltaX += wheel.deltaX
      pendingWheel.deltaY += wheel.deltaY
      pendingWheel.clientX = wheel.clientX
      pendingWheel.clientY = wheel.clientY
      pendingWheel.ctrlKey = wheel.ctrlKey || pendingWheel.ctrlKey
      pendingWheel.metaKey = wheel.metaKey || pendingWheel.metaKey
    } else {
      pendingWheel = wheel
    }
    return
  }

  applyWheel(wheel)
  wheelFrame = requestAnimationFrame(() => {
    wheelFrame = null
    const pending = pendingWheel
    pendingWheel = null
    if (pending) applyWheel(pending)
  })
}

function dismissTransientOverlay(): boolean {
  // A select popup is browser-native, so the focused select is the only signal that it may be open.
  return hasOpenTransientOverlay() || document.activeElement instanceof HTMLSelectElement
}

function onBackgroundPointerDown(event: PointerEvent) {
  if (presentationStore.active) return
  closeContextMenu()
  if (event.button !== 0 && event.button !== 1) return
  if (
    docStore.editingNodeId ||
    editingRelationshipId.value ||
    drag.value ||
    relationshipDrag.value ||
    shortcutsOpen.value
  )
    return
  if (isEditableTarget(event.target)) return
  if (event.button === 0 && dismissTransientOverlay()) return

  const element = event.currentTarget as HTMLElement
  element.focus({ preventScroll: true })

  if (event.button === 0 && event.shiftKey) {
    const rect = element.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    marquee.value = {
      pointerId: event.pointerId,
      startX: x,
      startY: y,
      currentX: x,
      currentY: y,
      additive: event.ctrlKey || event.metaKey,
      baseIds: event.ctrlKey || event.metaKey ? [...docStore.selectedNodeIds] : [],
    }
    element.setPointerCapture(event.pointerId)
    return
  }

  if (event.button === 0) docStore.clearSelection()

  panning = true
  lastPointerX = event.clientX
  lastPointerY = event.clientY
  element.setPointerCapture(event.pointerId)
}

function updateMarquee(event: PointerEvent) {
  const state = marquee.value
  const element = containerRef.value
  if (!state || !element) return

  const rect = element.getBoundingClientRect()
  state.currentX = event.clientX - rect.left
  state.currentY = event.clientY - rect.top

  const start = toWorld(rect.left + state.startX, rect.top + state.startY)
  const current = toWorld(event.clientX, event.clientY)
  const left = Math.min(start.x, current.x)
  const top = Math.min(start.y, current.y)
  const right = Math.max(start.x, current.x)
  const bottom = Math.max(start.y, current.y)

  const hits = renderLayout.value.nodes
    .filter(
      (node) =>
        node.x <= right &&
        node.x + node.width >= left &&
        node.y <= bottom &&
        node.y + node.height >= top,
    )
    .map((node) => node.id)

  const ids = state.additive ? Array.from(new Set([...state.baseIds, ...hits])) : hits

  if (ids.length > 0) docStore.selectMany(ids, ids[0])
  else if (!state.additive) docStore.clearSelection()
}

function finishMarquee(): boolean {
  const state = marquee.value
  const element = containerRef.value
  if (!state) return false

  const moved = Math.hypot(state.currentX - state.startX, state.currentY - state.startY) >= 4
  if (!moved && !state.additive) docStore.clearSelection()

  marquee.value = null
  if (element?.hasPointerCapture(state.pointerId)) {
    element.releasePointerCapture(state.pointerId)
  }
  return true
}

function cancelMarquee() {
  const state = marquee.value
  if (!state) return

  marquee.value = null
  if (containerRef.value?.hasPointerCapture(state.pointerId)) {
    containerRef.value.releasePointerCapture(state.pointerId)
  }
}

function onNodeDragStart(id: string, event: PointerEvent) {
  if (presentationStore.active) return
  const node = layout.value.byId.get(id)
  if (!node?.parentId || docStore.editingNodeId || focusStore.active) return

  const selected = docStore.selectedNodeIds
  const topLevel = topLevelSelection(docStore.doc.root, selected)
  const nodeIds = topLevel.includes(id) && topLevel.length > 1 ? topLevel : [id]

  if (!selectedNodeIdSet.value.has(id) || !topLevel.includes(id)) docStore.select(id)

  closeContextMenu()
  clearDropPreview()
  const point = toWorld(event.clientX, event.clientY)
  drag.value = {
    nodeId: id,
    nodeIds,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    offsetX: point.x - node.x,
    offsetY: point.y - node.y,
    worldX: point.x,
    worldY: point.y,
    active: false,
    copy: false,
    target: null,
  }
  containerRef.value?.focus({ preventScroll: true })
}

function updateDrag(event: PointerEvent) {
  const state = drag.value
  if (!state) return

  const point = toWorld(event.clientX, event.clientY)
  state.worldX = point.x
  state.worldY = point.y
  state.copy = event.altKey

  if (!state.active) {
    const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY)
    if (distance < 4) return

    state.active = true
    containerRef.value?.setPointerCapture(state.pointerId)
  }

  state.target = resolveDropTarget(
    layout.value,
    state.nodeId,
    point.x,
    point.y,
    docStore.doc.structure,
  )

  if (
    state.target &&
    state.nodeIds.some(
      (id) =>
        id === state.target?.nodeId ||
        isDescendant(docStore.doc.root, id, state.target?.nodeId ?? ''),
    )
  ) {
    state.target = null
  }

  refreshDropPreview()
}

function finishDrag() {
  const state = drag.value
  if (!state) return false

  if (state.active && state.target) {
    if (state.copy) {
      clipboard.copyManyToTarget(state.nodeIds, state.target.nodeId, state.target.mode)
    } else {
      docStore.moveManyToTarget(state.nodeIds, state.target.nodeId, state.target.mode)
      docStore.selectMany(state.nodeIds, state.nodeId)
    }
  }

  drag.value = null
  clearDropPreview()
  if (containerRef.value?.hasPointerCapture(state.pointerId)) {
    containerRef.value.releasePointerCapture(state.pointerId)
  }
  return true
}

function cancelDrag() {
  const state = drag.value
  if (!state) return

  drag.value = null
  clearDropPreview()
  if (containerRef.value?.hasPointerCapture(state.pointerId)) {
    containerRef.value.releasePointerCapture(state.pointerId)
  }
}

function setRelationshipPreview(state: RelationshipDragState, preview: Relationship | null) {
  state.preview = preview
  state.changed = preview !== null
  relationshipPreview.value = preview
    ? layoutRelationship(docStore.doc, layout.value, preview, theme.value)
    : null
}

function onRelationshipHandleDown(payload: {
  id: string
  handle: RelationshipHandleKind
  event: PointerEvent
}) {
  if (payload.event.button !== 0) return

  const relationship = docStore.doc.relationships.find((item) => item.id === payload.id)
  if (!relationship) return

  onSelectEntity('relationship', relationship.id)
  relationshipDrag.value = {
    relationshipId: relationship.id,
    handle: payload.handle,
    pointerId: payload.event.pointerId,
    lineType: relationship.style?.line ?? 'orthogonal',
    changed: false,
    preview: null,
  }
  relationshipPreview.value = null

  const element = containerRef.value
  if (element && !element.hasPointerCapture(payload.event.pointerId)) {
    element.setPointerCapture(payload.event.pointerId)
  }
}

function updateRelationshipDrag(event: PointerEvent) {
  const state = relationshipDrag.value
  if (!state) return

  const relationship = docStore.doc.relationships.find((item) => item.id === state.relationshipId)
  if (!relationship) return

  const world = toWorld(event.clientX, event.clientY)

  if (state.handle === 'anchor-from' || state.handle === 'anchor-to') {
    const endpoint = state.handle === 'anchor-from' ? 'from' : 'to'
    const nodeId = endpoint === 'from' ? relationship.fromId : relationship.toId
    const node = layout.value.byId.get(nodeId)
    if (!node) return

    const anchor = snapAnchorToBorder(
      { x: node.x, y: node.y, width: node.width, height: node.height },
      world,
    )
    const previous = relationship.anchors?.[endpoint]
    if (
      previous &&
      previous.side === anchor.side &&
      Math.abs(previous.position - anchor.position) < 1e-6
    ) {
      setRelationshipPreview(state, null)
      return
    }

    setRelationshipPreview(state, {
      ...relationship,
      anchors: { ...(relationship.anchors ?? {}), [endpoint]: anchor },
    })
    return
  }

  const endpoint = state.handle === 'control-from' ? 'from' : 'to'
  const relationshipLayout = layout.value.relationships.find(
    (item) => item.id === state.relationshipId,
  )
  const anchor = endpoint === 'from' ? relationshipLayout?.anchorFrom : relationshipLayout?.anchorTo
  if (!anchor) return

  if (state.lineType === 'orthogonal') {
    const startHorizontal =
      relationshipLayout?.startSide === 'left' || relationshipLayout?.startSide === 'right'
    const from = relationshipLayout?.anchorFrom
    const to = relationshipLayout?.anchorTo
    if (!from || !to) return

    const controls = startHorizontal
      ? {
          from: { dx: world.x - from.x, dy: 0 },
          to: { dx: world.x - to.x, dy: 0 },
        }
      : {
          from: { dx: 0, dy: world.y - from.y },
          to: { dx: 0, dy: world.y - to.y },
        }
    const previous = relationship.controls
    if (
      previous?.from?.dx === controls.from.dx &&
      previous?.from?.dy === controls.from.dy &&
      previous?.to?.dx === controls.to.dx &&
      previous?.to?.dy === controls.to.dy
    ) {
      setRelationshipPreview(state, null)
      return
    }

    setRelationshipPreview(state, { ...relationship, controls })
    return
  }

  const offset = { dx: world.x - anchor.x, dy: world.y - anchor.y }
  const previous = relationship.controls?.[endpoint]
  if (previous?.dx === offset.dx && previous?.dy === offset.dy) {
    setRelationshipPreview(state, null)
    return
  }

  setRelationshipPreview(state, {
    ...relationship,
    controls: { ...(relationship.controls ?? {}), [endpoint]: offset },
  })
}

function commitRelationshipDrag(state: RelationshipDragState) {
  const preview = state.preview
  if (!preview) return

  if (state.handle === 'anchor-from' || state.handle === 'anchor-to') {
    const endpoint = state.handle === 'anchor-from' ? 'from' : 'to'
    docStore.setRelationshipAnchor(
      state.relationshipId,
      endpoint,
      preview.anchors?.[endpoint] ?? null,
    )
    return
  }

  const endpoint = state.handle === 'control-from' ? 'from' : 'to'
  if (state.lineType === 'orthogonal') {
    docStore.setRelationshipControls(state.relationshipId, preview.controls ?? null)
    return
  }

  docStore.setRelationshipControl(
    state.relationshipId,
    endpoint,
    preview.controls?.[endpoint] ?? null,
  )
}

function stopRelationshipDrag(cancel: boolean): boolean {
  const state = relationshipDrag.value
  if (!state) return false

  relationshipDrag.value = null
  relationshipPreview.value = null
  if (!cancel && state.changed) commitRelationshipDrag(state)

  if (containerRef.value?.hasPointerCapture(state.pointerId)) {
    containerRef.value.releasePointerCapture(state.pointerId)
  }
  return true
}

function handlePointerMove(event: PointerEvent) {
  if (relationshipDrag.value) {
    updateRelationshipDrag(event)
    return
  }
  if (marquee.value) {
    updateMarquee(event)
    return
  }
  if (drag.value) {
    updateDrag(event)
    return
  }
  if (!panning) return

  viewportStore.panBy(event.clientX - lastPointerX, event.clientY - lastPointerY)
  lastPointerX = event.clientX
  lastPointerY = event.clientY
}

function onPointerMove(event: PointerEvent) {
  pendingPointerMove = event
  if (pointerMoveFrame !== null) return

  pointerMoveFrame = requestAnimationFrame(() => {
    pointerMoveFrame = null
    const next = pendingPointerMove
    pendingPointerMove = null
    if (next) handlePointerMove(next)
  })
}

function flushPointerMove() {
  if (pointerMoveFrame !== null) {
    cancelAnimationFrame(pointerMoveFrame)
    pointerMoveFrame = null
  }

  const next = pendingPointerMove
  pendingPointerMove = null
  if (next) handlePointerMove(next)
}

function onPointerUp(event: PointerEvent) {
  flushPointerMove()
  if (stopRelationshipDrag(false)) return
  if (finishMarquee()) return
  if (finishDrag()) return
  if (!panning) return

  panning = false
  const element = event.currentTarget as HTMLElement
  if (element.hasPointerCapture(event.pointerId)) {
    element.releasePointerCapture(event.pointerId)
  }
}

function onPointerCancel(event: PointerEvent) {
  flushPointerMove()
  if (stopRelationshipDrag(true)) return
  if (marquee.value) {
    const state = marquee.value
    marquee.value = null
    const element = event.currentTarget as HTMLElement
    if (element.hasPointerCapture(state.pointerId)) {
      element.releasePointerCapture(state.pointerId)
    }
    return
  }
  if (drag.value) {
    cancelDrag()
    return
  }
  onPointerUp(event)
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"], button'))
}

function selectParent(node?: LayoutNode) {
  if (!node) {
    docStore.select(docStore.doc.root.id)
    return
  }
  if (node.parentId) docStore.select(node.parentId)
}

function selectFirstChild(node?: LayoutNode) {
  if (!node) {
    docStore.select(docStore.doc.root.id)
    return
  }
  if (node.children.length > 0) docStore.select(node.children[0].id)
}

function selectSibling(node: LayoutNode | undefined, offset: number) {
  if (!node) {
    docStore.select(docStore.doc.root.id)
    return
  }

  const parent = node.parentId ? layout.value.byId.get(node.parentId) : undefined
  const root = layout.value.byId.get(docStore.doc.root.id)
  const siblings = parent ? parent.children : root ? [root] : []
  const index = siblings.findIndex((sibling) => sibling.id === node.id)
  if (index < 0) return

  const target = siblings[index + offset]
  if (target) docStore.select(target.id)
}

function moveSelected(offset: number) {
  const selectedId = docStore.selectedNodeId
  if (!selectedId) return

  const node = layout.value.byId.get(selectedId)
  if (!node?.parentId) return

  const parent = layout.value.byId.get(node.parentId)
  if (!parent) return

  const index = parent.children.findIndex((child) => child.id === node.id)
  const targetIndex = index + offset
  if (index < 0 || targetIndex < 0 || targetIndex >= parent.children.length) {
    return
  }

  docStore.move(node.id, parent.id, targetIndex)
}

function selectLeft(node?: LayoutNode) {
  if (isOrgDown.value) {
    selectSibling(node, -1)
  } else if (docStore.doc.structure === 'logic-left') {
    selectFirstChild(node)
  } else {
    selectParent(node)
  }
}

function selectRight(node?: LayoutNode) {
  if (isOrgDown.value) {
    selectSibling(node, 1)
  } else if (docStore.doc.structure === 'logic-left') {
    selectParent(node)
  } else {
    selectFirstChild(node)
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (presentationStore.active || uiStore.taskViewOpen) return

  if (relationshipDrag.value) {
    if (event.key === 'Escape') {
      event.preventDefault()
      stopRelationshipDrag(true)
    }
    return
  }

  if (editingRelationshipId.value) return

  if (drag.value?.active) {
    if (event.key === 'Escape') {
      event.preventDefault()
      cancelDrag()
    }
    return
  }

  if (contextMenu.value) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeContextMenu()
      containerRef.value?.focus({ preventScroll: true })
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusContextItem(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusContextItem(-1)
    }
    return
  }

  if (shortcutsOpen.value) {
    if (
      event.key === 'Escape' ||
      event.key === '?' ||
      (event.key === '/' && (event.ctrlKey || event.metaKey))
    ) {
      event.preventDefault()
      closeShortcuts()
    }
    return
  }

  if (isEditableTarget(event.target) || docStore.editingNodeId) return
  if (event.isComposing || event.defaultPrevented) return

  const mod = event.ctrlKey || event.metaKey

  if (mod) {
    const key = event.key.toLowerCase()

    if (key === 'c') {
      event.preventDefault()
      runCommand('copy', () => clipboard.copy())
      return
    }
    if (key === 'x') {
      event.preventDefault()
      runCommand('cut', () => clipboard.cut())
      return
    }
    if (key === 'v') {
      event.preventDefault()
      runCommand('paste', () => void clipboard.paste())
      return
    }
    if (key === 'd') {
      event.preventDefault()
      runCommand('duplicate', () => clipboard.duplicate())
      return
    }
    if (key === 'a') {
      event.preventDefault()
      docStore.selectAll(layout.value.nodes.map((node) => node.id))
      return
    }
    if (key === 'f') {
      event.preventDefault()
      runCommand('find', () => searchStore.openFind())
      return
    }
    if (key === 'h') {
      event.preventDefault()
      runCommand('replace', () => searchStore.openReplace())
      return
    }
  }

  if (event.key === '?' || (mod && event.key === '/')) {
    event.preventDefault()
    shortcutsOpen.value = true
    return
  }

  const selectedId = docStore.selectedNodeId
  const selected = selectedId ? layout.value.byId.get(selectedId) : undefined

  switch (event.key) {
    case 'Tab':
      event.preventDefault()
      docStore.addChildTo(selectedId ?? undefined)
      break
    case 'Enter':
      event.preventDefault()
      docStore.addSiblingTo(selectedId ?? undefined)
      break
    case 'Delete':
    case 'Backspace':
      if (docStore.selectionKind !== 'topics' || docStore.selectedNodeIds.length > 0) {
        event.preventDefault()
        docStore.removeSelected()
      }
      break
    case 'F2':
      if (selectedId) {
        event.preventDefault()
        docStore.startEditing(selectedId)
      }
      break
    case ' ':
      if (selectedId) {
        event.preventDefault()
        docStore.toggle(selectedId)
      }
      break
    case 'Escape':
      event.preventDefault()
      if (searchStore.open) searchStore.close()
      else docStore.clearSelection()
      break
    case 'ArrowLeft':
      event.preventDefault()
      if (event.altKey) {
        if (isOrgDown.value) moveSelected(-1)
      } else {
        selectLeft(selected)
      }
      break
    case 'ArrowRight':
      event.preventDefault()
      if (event.altKey) {
        if (isOrgDown.value) moveSelected(1)
      } else {
        selectRight(selected)
      }
      break
    case 'ArrowUp':
      event.preventDefault()
      if (event.altKey) {
        if (!isOrgDown.value) moveSelected(-1)
      } else if (isOrgDown.value) {
        selectParent(selected)
      } else {
        selectSibling(selected, -1)
      }
      break
    case 'ArrowDown':
      event.preventDefault()
      if (event.altKey) {
        if (!isOrgDown.value) moveSelected(1)
      } else if (isOrgDown.value) {
        selectFirstChild(selected)
      } else {
        selectSibling(selected, 1)
      }
      break
    case '0':
      if (mod) {
        event.preventDefault()
        fitToView()
      }
      break
    case '=':
    case '+':
      if (mod) {
        event.preventDefault()
        zoomIn()
      }
      break
    case '-':
      if (mod) {
        event.preventDefault()
        zoomOut()
      }
      break
  }
}

function ensureNodeVisible(nodeId: string) {
  if (presentationStore.active || uiStore.taskViewOpen) return

  const node = layout.value.byId.get(nodeId)
  if (!node) return

  const { width, height } = containerSize()
  const padding = 80
  const scale = viewportStore.scale
  const left = viewportStore.x + node.x * scale
  const top = viewportStore.y + node.y * scale
  const right = left + node.width * scale
  const bottom = top + node.height * scale

  let dx = 0
  let dy = 0

  if (left < padding) dx = padding - left
  else if (right > width - padding) dx = width - padding - right

  if (top < padding) dy = padding - top
  else if (bottom > height - padding) dy = height - padding - bottom

  if (dx !== 0 || dy !== 0) viewportStore.panBy(dx, dy)
}

function onSelect(id: string, event: PointerEvent) {
  if (presentationStore.active) return
  closeContextMenu()
  const order = layout.value.nodes.map((node) => node.id)

  if (event.shiftKey) docStore.selectRangeTo(id, order)
  else if (event.ctrlKey || event.metaKey) docStore.toggleSelection(id)
  else docStore.select(id)

  containerRef.value?.focus({ preventScroll: true })
}

function onEdit(id: string) {
  closeContextMenu()
  docStore.startEditing(id)
  containerRef.value?.focus({ preventScroll: true })
}

function onToggle(id: string) {
  closeContextMenu()
  docStore.toggle(id)
  containerRef.value?.focus({ preventScroll: true })
}

function onCommit(id: string, title: string, runs?: import('@/domain/model/types').TextRun[]) {
  docStore.updateTitle(id, title, runs)
}

function onCancel() {
  docStore.stopEditing()
}

function onSelectEntity(kind: 'relationship' | 'boundary' | 'summary', id: string) {
  docStore.selectEntity(kind, id)
  uiStore.inspectorOpen = true
  containerRef.value?.focus({ preventScroll: true })
}

function onRelationshipEdit(id: string) {
  docStore.selectEntity('relationship', id)
  editingRelationshipId.value = id
}

function commitRelationshipLabel(id: string, label: string) {
  docStore.updateRelationship(id, { label })
  editingRelationshipId.value = null
  containerRef.value?.focus({ preventScroll: true })
}

function cancelRelationshipLabel() {
  editingRelationshipId.value = null
  containerRef.value?.focus({ preventScroll: true })
}

function onOpenNotes(id: string) {
  docStore.select(id)
  uiStore.openNotes()
}

function onOpenLink(id: string) {
  docStore.select(id)
  const node = layout.value.byId.get(id)
  const hyperlink = node?.node.hyperlink
  if (!hyperlink) return

  void openLink(hyperlink).then((result) => {
    if (result === 'missing' || result === 'invalid' || result === 'error') {
      uiStore.openNotes()
    }
  })
}

function onOpenImage(id: string) {
  const image = layout.value.byId.get(id)?.node.image
  if (!image) return

  closeContextMenu()
  docStore.select(id)
  uiStore.openImagePreview(image)
}

function closeShortcuts() {
  shortcutsOpen.value = false
  nextTick(() => containerRef.value?.focus({ preventScroll: true }))
}

function openGuideFromShortcuts() {
  shortcutsOpen.value = false
  uiStore.openOnboarding()
}

watch(
  () => docStore.selectedNodeId,
  (nodeId) => {
    if (presentationStore.active) return
    if (nodeId) nextTick(() => ensureNodeVisible(nodeId))
  },
)

watch(
  () => docStore.doc.structure,
  () => {
    if (!presentationStore.active) nextTick(() => fitToView())
  },
)

watch(
  () => docStore.activeSheetId,
  (sheetId, previousId) => {
    if (presentationStore.active) return
    if (previousId) viewportStore.remember(previousId)
    editingRelationshipId.value = null
    closeContextMenu()
    searchStore.close()
    if (!viewportStore.recall(sheetId)) nextTick(() => fitToView())
  },
)

watch(
  () => docStore.workbook.id,
  () => {
    editingRelationshipId.value = null
    searchStore.close()
  },
)

watch([() => uiStore.outlineOpen, () => uiStore.inspectorOpen], () => {
  if (!presentationStore.active) nextTick(() => fitToView())
})

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('pointerdown', onWindowPointerDown)
  window.addEventListener('blur', onWindowBlur)
  measureContainer()
  nextTick(() => {
    measureContainer()
    if (!presentationStore.active) fitToView()
  })

  if (typeof ResizeObserver !== 'undefined' && containerRef.value) {
    resizeObserver = new ResizeObserver(() => {
      measureContainer()
      closeContextMenu()
      if (presentationStore.active) {
        schedulePresentationRefit()
      } else if (!hasFitted || startupAutoFit) {
        fitToView()
      }
    })
    resizeObserver.observe(containerRef.value)

    containerRef.value.addEventListener('pointerdown', stopStartupAutoFit, {
      capture: true,
      once: true,
    })
    containerRef.value.addEventListener('wheel', stopStartupAutoFit, {
      capture: true,
      once: true,
    })
    containerRef.value.addEventListener('keydown', stopStartupAutoFit, {
      capture: true,
      once: true,
    })
    startupAutoFitTimer = setTimeout(stopStartupAutoFit, 1500)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('pointerdown', onWindowPointerDown)
  window.removeEventListener('blur', onWindowBlur)
  resizeObserver?.disconnect()
  containerRef.value?.removeEventListener('pointerdown', stopStartupAutoFit, true)
  containerRef.value?.removeEventListener('wheel', stopStartupAutoFit, true)
  containerRef.value?.removeEventListener('keydown', stopStartupAutoFit, true)
  if (startupAutoFitTimer) clearTimeout(startupAutoFitTimer)
  if (interactionTimer) clearTimeout(interactionTimer)
  if (presentationResizeTimer) clearTimeout(presentationResizeTimer)
  if (pointerMoveFrame !== null) cancelAnimationFrame(pointerMoveFrame)
  if (wheelFrame !== null) cancelAnimationFrame(wheelFrame)
})
</script>

<template>
  <div
    ref="containerRef"
    class="relative h-full w-full overflow-hidden outline-none select-none"
    :class="{
      'cursor-grabbing': drag?.active || relationshipDrag,
      'pointer-events-none': presentationStore.active,
    }"
    :style="{ backgroundColor: theme.canvasBg }"
    data-mindmap-canvas
    :data-presentation-canvas="presentationStore.active ? 'true' : undefined"
    :data-presentation-active-node="presentationStore.activeNodeId ?? undefined"
    :data-total-nodes="activeLayout.nodes.length"
    :data-rendered-nodes="renderLayout.nodes.length"
    tabindex="-1"
    @pointerdown="onBackgroundPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
    @wheel.prevent="onWheel"
    @contextmenu="onCanvasContextMenu"
  >
    <div
      class="absolute top-0 left-0 origin-top-left"
      :class="{ 'will-change-transform': interacting }"
      :style="transformStyle"
      data-canvas-transform
    >
      <BoundaryLayer
        :boundaries="renderLayout.boundaries"
        :bounds="layerBounds"
        :selected-id="selectedBoundaryId"
        :dimmed-ids="dimmedBoundaryIds"
        @select="onSelectEntity('boundary', $event)"
      />
      <GuideLayer :guides="renderLayout.guides" :bounds="layerBounds" />
      <ConnectionLayer
        :connections="renderLayout.connections"
        :bounds="layerBounds"
        :dimmed-ids="dimmedIds"
      />
      <SummaryLayer
        :summaries="renderLayout.summaries"
        :bounds="layerBounds"
        :selected-id="selectedSummaryId"
        :theme="theme"
        :dimmed-ids="dimmedSummaryIds"
        @select="onSelectEntity('summary', $event)"
      />
      <TopicNodeView
        v-for="node in visibleNodes"
        :key="node.id"
        v-memo="nodeMemo(node)"
        :node="node"
        :selected="
          presentationStore.active
            ? presentationStore.activeNodeId === node.id
            : selectedNodeIdSet.has(node.id)
        "
        :primary="!presentationStore.active && docStore.selectedNodeId === node.id"
        :editing="docStore.editingNodeId === node.id && docStore.editingSource === 'canvas'"
        :dragging="drag?.active && draggedNodeIdSet.has(node.id)"
        :dimmed="dimmedIds?.has(node.id) === true"
        :theme="theme"
        :search-state="searchStateFor(node.id)"
        :title-ranges="titleRangesFor(node.id)"
        @select="onSelect"
        @edit="onEdit"
        @toggle="onToggle"
        @dragstart="onNodeDragStart"
        @commit="onCommit"
        @cancel="onCancel"
        @contextmenu="onNodeContextMenu"
        @open-notes="onOpenNotes"
        @open-link="onOpenLink"
        @open-image="onOpenImage"
      />

      <RelationshipLayer
        :relationships="displayRelationships"
        :bounds="layerBounds"
        :selected-id="selectedRelationshipId"
        :editing-id="editingRelationshipId"
        :scale="viewportStore.scale"
        :dimmed-ids="dimmedRelationshipIds"
        @select="onSelectEntity('relationship', $event)"
        @edit="onRelationshipEdit"
        @handle-down="onRelationshipHandleDown"
      />

      <div
        v-if="editingRelationship"
        class="absolute z-20"
        :style="{
          left: `${editingRelationship.labelX}px`,
          top: `${editingRelationship.labelY}px`,
          transform: 'translate(-50%, -50%)',
        }"
        data-relationship-label-editor-wrapper
      >
        <RelationshipLabelEditor
          :key="editingRelationship.id"
          :value="editingRelationship.label ?? ''"
          :color="editingRelationship.color"
          @commit="commitRelationshipLabel(editingRelationship.id, $event)"
          @cancel="cancelRelationshipLabel"
        />
      </div>

      <div
        v-if="dropPlaceholderStyle"
        class="pointer-events-none absolute z-10 border-2 border-dashed border-sky-500 bg-sky-400/10"
        :style="dropPlaceholderStyle"
        data-drag-placeholder
      />

      <div
        v-if="dropIndicator?.kind === 'child'"
        class="pointer-events-none absolute border-2 border-dashed border-sky-500 bg-sky-400/10"
        :style="dropIndicator.style"
      />
      <div
        v-else-if="dropIndicator"
        class="pointer-events-none absolute rounded-full bg-sky-500 shadow-sm"
        :style="dropIndicator.style"
      />

      <div
        v-if="drag?.active && dragNode"
        class="pointer-events-none absolute z-20 flex items-center justify-center border-2 text-center opacity-90 shadow-xl"
        :style="ghostStyle"
        :data-drag-copy="drag.copy ? 'true' : undefined"
        :data-drag-count="drag.nodeIds.length"
        data-drag-ghost
      >
        <span
          v-if="drag.copy || drag.nodeIds.length > 1"
          class="absolute -top-2 -right-2 flex min-w-4 items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-bold text-white"
          >{{ drag.copy ? `+${drag.nodeIds.length}` : drag.nodeIds.length }}</span
        >
        <span class="w-full break-words whitespace-pre-wrap">
          {{ dragNode.node.title || t('topic.untitled') }}
        </span>
      </div>
    </div>

    <EmptyCanvasState v-if="isEmpty && !presentationStore.active" />

    <CanvasBreadcrumb v-if="!presentationStore.active" @select="onBreadcrumbSelect" />
    <FocusStatusBar v-if="!presentationStore.active" />

    <div
      v-if="marqueeStyle"
      class="pointer-events-none absolute z-30 border border-sky-500 bg-sky-400/10"
      :style="marqueeStyle"
      data-marquee
    />

    <div
      v-if="contextMenu"
      ref="contextMenuRef"
      class="fixed z-40 w-56 overflow-hidden rounded-lg border border-border bg-card p-1 text-card-foreground shadow-xl"
      :style="contextMenuStyle"
      data-context-menu
      :data-context-menu-kind="contextMenu.kind"
      role="menu"
      :aria-label="contextMenu.kind === 'node' ? t('context.nodeMenu') : t('context.canvasMenu')"
      @pointerdown.stop
      @contextmenu.stop.prevent
      @wheel.stop
    >
      <div
        class="px-2 py-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase"
      >
        {{ contextMenu.kind === 'node' ? t('context.nodeMenu') : t('context.canvasMenu') }}
      </div>
      <button
        v-for="item in contextMenuItems"
        :key="item.id"
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors outline-none hover:bg-accent focus:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
        :class="{ 'text-red-500 hover:bg-red-500/10 focus:bg-red-500/10': item.danger }"
        :data-context-item="item.id"
        :disabled="item.disabled"
        @click="runContextItem(item)"
      >
        <component
          :is="item.icon"
          class="size-3.5 shrink-0"
          :class="item.danger ? 'text-red-500' : 'text-muted-foreground'"
        />
        <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
        <Check v-if="item.checked" class="size-3.5 shrink-0 text-sky-500" data-context-checked />
        <span v-if="item.shortcut" class="shrink-0 font-mono text-[10px] text-muted-foreground">
          {{ item.shortcut }}
        </span>
      </button>
    </div>

    <CanvasMinimap
      v-if="
        !presentationStore.active && !uiStore.taskViewOpen && uiStore.minimapOpen && minimapViewport
      "
      :layout="activeLayout"
      :viewport="minimapViewport"
      :selected-ids="docStore.selectedNodeIds"
      :dimmed-ids="dimmedIds"
      :background="theme.canvasBg"
      :label="t('canvas.minimap')"
      class="absolute right-4 bottom-16"
      @navigate="onMinimapNavigate"
    />

    <div
      v-if="!presentationStore.active"
      class="absolute right-4 bottom-4 flex items-center gap-1 rounded-lg border border-border bg-card/90 p-1 text-card-foreground shadow-sm backdrop-blur select-none"
      @pointerdown.stop="closeContextMenu"
    >
      <Button variant="ghost" size="icon-sm" :aria-label="t('canvas.zoomOut')" @click="zoomOut">
        <Minus />
      </Button>
      <button
        type="button"
        class="w-12 text-center text-xs text-muted-foreground tabular-nums"
        :title="t('canvas.zoomReset')"
        @click="resetZoom"
      >
        {{ zoomPercent }}%
      </button>
      <Button variant="ghost" size="icon-sm" :aria-label="t('canvas.zoomIn')" @click="zoomIn">
        <Plus />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="t('canvas.fitSelection')"
        :title="t('canvas.fitSelection')"
        data-fit-selection
        @click="fitSelectionToView"
      >
        <Focus />
      </Button>
      <Button variant="ghost" size="icon-sm" :aria-label="t('canvas.fit')" @click="fitToView">
        <Maximize />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        :class="{ 'bg-accent text-accent-foreground': uiStore.minimapOpen }"
        :aria-label="t('canvas.minimap')"
        :title="t('canvas.minimap')"
        data-toggle-minimap
        @click="uiStore.toggleMinimap()"
      >
        <MapIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="t('canvas.shortcuts')"
        :title="t('canvas.shortcutsTitle')"
        data-open-shortcuts
        @click="shortcutsOpen = true"
      >
        <KeyboardIcon />
      </Button>
    </div>

    <div
      v-if="!presentationStore.active"
      class="pointer-events-none absolute bottom-4 left-4 rounded-md bg-card/80 px-2.5 py-1.5 text-[11px] text-muted-foreground shadow-sm backdrop-blur select-none"
    >
      {{ t('canvas.hint') }}
    </div>

    <SearchBar v-if="!presentationStore.active" />

    <div
      v-if="!presentationStore.active && shortcutsOpen"
      class="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/20 p-6 backdrop-blur-[2px]"
      @pointerdown.stop
      @wheel.stop
      @click.self="closeShortcuts"
    >
      <div
        class="w-full max-w-2xl overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
      >
        <div class="flex items-center justify-between border-b border-border px-5 py-3">
          <div>
            <h2 class="text-sm font-semibold">{{ t('canvas.shortcuts') }}</h2>
            <p class="mt-0.5 text-xs text-muted-foreground">
              {{ t('canvas.shortcutsCloseHint') }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              class="gap-1 text-xs"
              :title="t('app.guide')"
              :aria-label="t('app.guide')"
              data-open-onboarding
              @click="openGuideFromShortcuts"
            >
              <BookOpen class="size-3.5" />
              {{ t('app.guide') }}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              :aria-label="t('app.close')"
              @click="closeShortcuts"
            >
              <X />
            </Button>
          </div>
        </div>

        <div class="grid max-h-[70vh] gap-x-8 gap-y-5 overflow-auto p-5 sm:grid-cols-2">
          <section v-for="group in SHORTCUT_GROUPS" :key="group.titleKey">
            <h3 class="mb-2 text-xs font-semibold tracking-wide text-muted-foreground">
              {{ t(group.titleKey) }}
            </h3>
            <dl class="space-y-1.5">
              <div
                v-for="item in group.items"
                :key="item.keys"
                class="flex items-start justify-between gap-4 text-xs"
              >
                <dt class="text-foreground/80">{{ t(item.descriptionKey) }}</dt>
                <dd
                  class="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                >
                  {{ item.keys }}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>
