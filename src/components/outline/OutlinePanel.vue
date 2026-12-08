<script setup lang="ts">
import {
  ArrowDown,
  ArrowUp,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardPaste,
  Copy,
  CopyPlus,
  CornerDownRight,
  IndentDecrease,
  IndentIncrease,
  ListPlus,
  Pencil,
  Scissors,
  Search,
  StickyNote,
  Tags,
  Trash2,
  X,
} from '@lucide/vue'
import { useVirtualizer } from '@tanstack/vue-virtual'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'

import { Button } from '@/components/ui/button'
import { useNodeClipboard } from '@/composables/useNodeClipboard'
import { markerLabel } from '@/domain/markers/labels'
import { buildNumbering } from '@/domain/model/numbering'
import { findNode, topLevelSelection } from '@/domain/model/tree'
import {
  resolveOutlineDrop,
  type OutlineDropMode,
  type OutlineDropTarget,
} from '@/domain/outline/drop'
import { flattenOutline } from '@/domain/outline/flatten'
import { resolveOutlineMove, type OutlineMoveAction } from '@/domain/outline/move'
import { useI18n } from '@/i18n'
import {
  focusContextMenuItem,
  focusFirstContextMenuItem,
  positionContextMenu,
} from '@/lib/contextMenu'
import { useClipboardStore } from '@/stores/clipboard'
import { useDocumentStore } from '@/stores/document'
import { useFocusStore } from '@/stores/focus'
import {
  OUTLINE_WIDTH_DEFAULT,
  OUTLINE_WIDTH_MAX,
  OUTLINE_WIDTH_MIN,
  useUiStore,
} from '@/stores/ui'

import OutlineRow from './OutlineRow.vue'

interface OutlineDropHint extends OutlineDropTarget {
  style: Record<string, string>
}

interface DragState {
  nodeId: string
  nodeIds: string[]
  startX: number
  startY: number
  active: boolean
  hint: OutlineDropHint | null
}

interface ContextMenuState {
  nodeId: string
  x: number
  y: number
}

interface ContextMenuItem {
  id: string
  label: string
  icon: Component
  disabled?: boolean
  danger?: boolean
  action: () => void
}

const docStore = useDocumentStore()
const focusStore = useFocusStore()
const uiStore = useUiStore()
const clipboard = useNodeClipboard()
const clipboardStore = useClipboardStore()
const { t } = useI18n()

const scrollRef = ref<HTMLDivElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const contextMenuRef = ref<HTMLDivElement | null>(null)
const contextMenu = ref<ContextMenuState | null>(null)
const drag = ref<DragState | null>(null)
const resizing = ref(false)
const suppressRowClick = ref(false)
const draggingId = computed(() => (drag.value?.active ? drag.value.nodeId : null))
const searchOpen = ref(false)
const searchQuery = ref('')
const searchInputRef = ref<HTMLInputElement | null>(null)
const activeMatchIndex = ref(-1)
let pendingPointerMove: PointerEvent | null = null
let pointerMoveFrame: number | null = null

const focusIds = computed(() => (focusStore.active ? focusStore.focusIds : null))
const selectedIdSet = computed(() => docStore.selectedNodeIdSet)
const rows = computed(() => {
  const all = flattenOutline(docStore.doc.root, {
    query: searchQuery.value,
    markerLabel: (marker) => markerLabel(marker, t),
    numbering: docStore.doc.numbering ? buildNumbering(docStore.doc.root) : undefined,
  })
  const ids = focusIds.value
  if (ids && focusStore.display === 'hide') return all.filter((row) => ids.has(row.id))
  return all
})
const matchedRows = computed(() =>
  rows.value.map((row, index) => ({ row, index })).filter((item) => item.row.matched),
)
const activeMatchId = computed(() => matchedRows.value[activeMatchIndex.value]?.row.id ?? null)

const virtualizer = useVirtualizer(
  computed(() => ({
    count: rows.value.length,
    getScrollElement: () => scrollRef.value,
    estimateSize: () => 28,
    overscan: 12,
  })),
)
const virtualItems = computed(() => virtualizer.value.getVirtualItems())
const totalSize = computed(() => virtualizer.value.getTotalSize())

function measureRow(element: Element | { $el?: Element } | null) {
  const target = element instanceof Element ? element : element?.$el
  if (target instanceof HTMLElement) virtualizer.value.measureElement(target)
}

function openSearch() {
  searchOpen.value = true
  nextTick(() => searchInputRef.value?.focus())
}

function closeSearch() {
  searchOpen.value = false
  searchQuery.value = ''
  activeMatchIndex.value = -1
}

function jumpMatch(direction: 1 | -1) {
  const matches = matchedRows.value
  if (matches.length === 0) return

  const next =
    activeMatchIndex.value < 0
      ? direction > 0
        ? 0
        : matches.length - 1
      : (activeMatchIndex.value + direction + matches.length) % matches.length
  activeMatchIndex.value = next

  const target = matches[next]
  docStore.revealNode(target.row.id)
  docStore.select(target.row.id)
  nextTick(() => virtualizer.value.scrollToIndex(target.index, { align: 'center' }))
}

function onSearchKeydown(event: KeyboardEvent) {
  if (event.isComposing) return

  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    closeSearch()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    jumpMatch(event.shiftKey ? -1 : 1)
  }
}

watch(searchQuery, () => {
  activeMatchIndex.value = -1
})

watch(
  () => docStore.selectedNodeId,
  (id) => {
    if (!id) return
    const index = rows.value.findIndex((row) => row.id === id)
    if (index >= 0) {
      nextTick(() => virtualizer.value.scrollToIndex(index, { align: 'auto' }))
    }
  },
)

const contextMenuStyle = computed(() => ({
  left: `${contextMenu.value?.x ?? 0}px`,
  top: `${contextMenu.value?.y ?? 0}px`,
}))

function onRowSelect(id: string, event: MouseEvent) {
  if (suppressRowClick.value) return

  const order = rows.value.map((row) => row.id)
  if (event.shiftKey) docStore.selectRangeTo(id, order)
  else if (event.ctrlKey || event.metaKey) docStore.toggleSelection(id)
  else docStore.select(id)
}

function onRowEdit(id: string) {
  docStore.startEditing(id, 'outline')
}

function onRowToggle(id: string) {
  docStore.toggle(id)
}

const contextMenuItems = computed<ContextMenuItem[]>(() => {
  const state = contextMenu.value
  if (!state) return []

  const node = findNode(docStore.doc.root, state.nodeId)
  if (!node) return []

  const doc = docStore.doc
  const isRoot = node.id === doc.root.id
  const hasChildren = node.children.length > 0

  const move = (action: OutlineMoveAction) => {
    const target = resolveOutlineMove(doc, node.id, action)
    if (!target) return

    docStore.move(node.id, target.newParentId, target.index)
    docStore.select(node.id)
  }

  const canModifySelection = docStore.selectedNodeIds.some((id) => id !== doc.root.id)

  return [
    {
      id: 'edit',
      label: t('context.edit'),
      icon: Pencil,
      action: () => docStore.startEditing(node.id, 'outline'),
    },
    {
      id: 'add-child',
      label: t('context.addChild'),
      icon: CornerDownRight,
      action: () => docStore.addChildTo(node.id, 'outline'),
    },
    {
      id: 'add-sibling',
      label: t('context.addSibling'),
      icon: ListPlus,
      disabled: isRoot,
      action: () => docStore.addSiblingTo(node.id, 'outline'),
    },
    {
      id: 'copy',
      label: t('context.copy'),
      icon: Copy,
      disabled: !canModifySelection,
      action: () => clipboard.copy(),
    },
    {
      id: 'cut',
      label: t('context.cut'),
      icon: Scissors,
      disabled: !canModifySelection,
      action: () => clipboard.cut(),
    },
    {
      id: 'paste',
      label: t('context.paste'),
      icon: ClipboardPaste,
      disabled: !clipboardStore.hasContent,
      action: () => void clipboard.paste(node.id),
    },
    {
      id: 'duplicate',
      label: t('context.duplicate'),
      icon: CopyPlus,
      disabled: !canModifySelection,
      action: () => clipboard.duplicate(),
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
      id: 'markers',
      label: t('context.markers'),
      icon: Tags,
      action: () => {
        uiStore.openMarkers()
      },
    },
    {
      id: 'move-up',
      label: t('context.moveUp'),
      icon: ArrowUp,
      disabled: resolveOutlineMove(doc, node.id, 'up') === null,
      action: () => move('up'),
    },
    {
      id: 'move-down',
      label: t('context.moveDown'),
      icon: ArrowDown,
      disabled: resolveOutlineMove(doc, node.id, 'down') === null,
      action: () => move('down'),
    },
    {
      id: 'promote',
      label: t('context.promote'),
      icon: IndentDecrease,
      disabled: resolveOutlineMove(doc, node.id, 'promote') === null,
      action: () => move('promote'),
    },
    {
      id: 'demote',
      label: t('context.demote'),
      icon: IndentIncrease,
      disabled: resolveOutlineMove(doc, node.id, 'demote') === null,
      action: () => move('demote'),
    },
    {
      id: 'toggle',
      label: node.collapsed ? t('topic.expand') : t('topic.collapse'),
      icon: node.collapsed ? ChevronsUpDown : ChevronsDownUp,
      disabled: !hasChildren,
      action: () => docStore.toggle(node.id),
    },
    {
      id: 'delete',
      label: t('context.delete'),
      icon: Trash2,
      disabled: isRoot,
      danger: true,
      action: () => docStore.removeSelected(),
    },
  ]
})

function rowElements() {
  const root = scrollRef.value
  return root ? Array.from(root.querySelectorAll<HTMLElement>('[data-outline-node]')) : []
}

function rowAt(clientX: number, clientY: number) {
  const element = document.elementFromPoint(clientX, clientY)
  const row = element?.closest<HTMLElement>('[data-outline-node]')
  const container = scrollRef.value
  if (row && container?.contains(row)) return row

  for (const candidate of rowElements()) {
    const rect = candidate.getBoundingClientRect()
    if (clientX < rect.left || clientX > rect.right) continue
    if (clientY >= rect.top && clientY <= rect.bottom) return candidate
  }

  return null
}

function resolveHint(nodeId: string, clientX: number, clientY: number) {
  const row = rowAt(clientX, clientY)
  const container = scrollRef.value
  const targetId = row?.dataset.outlineNode
  if (!row || !container || !targetId) return null

  const rect = row.getBoundingClientRect()
  const ratio = (clientY - rect.top) / Math.max(rect.height, 1)
  const mode: OutlineDropMode = ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'child'
  const target = resolveOutlineDrop(docStore.doc, nodeId, targetId, mode)
  if (!target) return null

  const containerRect = container.getBoundingClientRect()
  const top = rect.top - containerRect.top + container.scrollTop
  const left = rect.left - containerRect.left + container.scrollLeft

  if (target.mode === 'child') {
    return {
      ...target,
      style: {
        top: `${top}px`,
        left: `${left + 2}px`,
        width: `${rect.width - 4}px`,
        height: `${rect.height}px`,
      },
    }
  }

  return {
    ...target,
    style: {
      top: `${target.mode === 'before' ? top - 1 : top + rect.height - 1}px`,
      left: `${left + 4}px`,
      width: `${rect.width - 8}px`,
      height: '2px',
    },
  }
}

function stopDragging() {
  drag.value = null
  if (pointerMoveFrame !== null) {
    cancelAnimationFrame(pointerMoveFrame)
    pointerMoveFrame = null
  }
  pendingPointerMove = null
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('keydown', onDragKeyDown)
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0 || docStore.editingNodeId) return

  const target = event.target
  if (!(target instanceof HTMLElement)) return
  if (target.closest('button, textarea, input, select, [contenteditable="true"]')) return

  const row = target.closest<HTMLElement>('[data-outline-node]')
  const nodeId = row?.dataset.outlineNode
  if (!nodeId || nodeId === docStore.doc.root.id) return

  const selected = docStore.selectedNodeIds
  const topLevel = topLevelSelection(docStore.doc.root, selected)
  const nodeIds = topLevel.includes(nodeId) && topLevel.length > 1 ? topLevel : [nodeId]
  if (!selectedIdSet.value.has(nodeId) || !topLevel.includes(nodeId)) docStore.select(nodeId)

  drag.value = {
    nodeId,
    nodeIds,
    startX: event.clientX,
    startY: event.clientY,
    active: false,
    hint: null,
  }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('keydown', onDragKeyDown)
}

function handlePointerMove(event: PointerEvent) {
  const state = drag.value
  if (!state) return

  if (!state.active) {
    const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY)
    if (distance < 4) return

    state.active = true
  }

  const container = scrollRef.value
  if (container) {
    const rect = container.getBoundingClientRect()
    if (event.clientY < rect.top + 24) container.scrollTop -= 12
    else if (event.clientY > rect.bottom - 24) container.scrollTop += 12
  }

  state.hint = resolveHint(state.nodeId, event.clientX, event.clientY)
}

function onPointerMove(event: PointerEvent) {
  if (!drag.value) return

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

function onPointerUp() {
  flushPointerMove()
  const state = drag.value
  if (!state) return

  const hint = state.hint
  if (state.active && hint) {
    docStore.moveMany(state.nodeIds, hint.newParentId, hint.index)
    docStore.selectMany(state.nodeIds, state.nodeId)
  }

  if (state.active) {
    suppressRowClick.value = true
    setTimeout(() => {
      suppressRowClick.value = false
    }, 0)
  }

  stopDragging()
}

function onDragKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return

  event.preventDefault()
  stopDragging()
}

function onContextMenu(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof HTMLElement)) return
  if (target.closest('textarea, input, select, [contenteditable="true"]')) return

  const row = target.closest<HTMLElement>('[data-outline-node]')
  const nodeId = row?.dataset.outlineNode
  if (!nodeId) return

  event.preventDefault()
  openContextMenu(nodeId, event)
}

function openContextMenu(nodeId: string, event: MouseEvent) {
  if (!selectedIdSet.value.has(nodeId)) docStore.select(nodeId)
  contextMenu.value = { nodeId, x: event.clientX, y: event.clientY }

  nextTick(() => {
    const element = contextMenuRef.value
    if (!element || !contextMenu.value) return

    const position = positionContextMenu(element, contextMenu.value.x, contextMenu.value.y)
    if (position) {
      contextMenu.value.x = position.x
      contextMenu.value.y = position.y
    }
    focusFirstContextMenuItem(element, '[data-outline-context-item]:not(:disabled)')
  })
}

function closeContextMenu() {
  contextMenu.value = null
}

function runContextItem(item: ContextMenuItem) {
  if (item.disabled) return

  closeContextMenu()
  item.action()
}

function focusContextItem(direction: 1 | -1) {
  focusContextMenuItem(
    contextMenuRef.value,
    '[data-outline-context-item]:not(:disabled)',
    direction,
  )
}

function onContextMenuKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeContextMenu()
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    focusContextItem(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    focusContextItem(-1)
  }
}

function onWindowPointerDown(event: PointerEvent) {
  if (!contextMenu.value) return

  const target = event.target
  if (target instanceof Node && contextMenuRef.value?.contains(target)) return

  closeContextMenu()
}

function onWindowBlur() {
  closeContextMenu()
}

function onResizeStart(event: PointerEvent) {
  if (event.button !== 0) return

  resizing.value = true
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  window.addEventListener('pointermove', onResizeMove)
  window.addEventListener('pointerup', onResizeEnd)
  window.addEventListener('pointercancel', onResizeEnd)
  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
}

function onResizeMove(event: PointerEvent) {
  const left = panelRef.value?.getBoundingClientRect().left ?? 0
  uiStore.setOutlineWidth(event.clientX - left)
}

function onResizeEnd() {
  resizing.value = false
  window.removeEventListener('pointermove', onResizeMove)
  window.removeEventListener('pointerup', onResizeEnd)
  window.removeEventListener('pointercancel', onResizeEnd)
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
}

function onResizeKeyDown(event: KeyboardEvent) {
  const step = event.shiftKey ? 32 : 8

  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    uiStore.setOutlineWidth(uiStore.outlineWidth - step)
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    uiStore.setOutlineWidth(uiStore.outlineWidth + step)
  }
}

function resetOutlineWidth() {
  uiStore.setOutlineWidth(OUTLINE_WIDTH_DEFAULT)
}

onMounted(() => {
  window.addEventListener('pointerdown', onWindowPointerDown)
  window.addEventListener('blur', onWindowBlur)
})

onBeforeUnmount(() => {
  stopDragging()
  onResizeEnd()
  window.removeEventListener('pointerdown', onWindowPointerDown)
  window.removeEventListener('blur', onWindowBlur)
})
</script>

<template>
  <aside
    ref="panelRef"
    class="relative flex h-full shrink-0 flex-col border-r border-border bg-card text-card-foreground"
    :style="{ width: `${uiStore.outlineWidth}px` }"
    :data-outline-width="uiStore.outlineWidth"
    data-outline-panel
  >
    <div class="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
      <h2 class="text-xs font-semibold tracking-wide text-muted-foreground">
        {{ t('outline.title') }}
      </h2>
      <div class="flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="icon-sm"
          :aria-label="t('canvas.expandAll')"
          :title="t('canvas.expandAll')"
          @click="docStore.setCollapsedAll(false)"
        >
          <ChevronsUpDown />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          :aria-label="t('canvas.collapseAll')"
          :title="t('canvas.collapseAll')"
          @click="docStore.setCollapsedAll(true)"
        >
          <ChevronsDownUp />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          :class="{ 'bg-accent text-accent-foreground': searchOpen }"
          :aria-label="t('outline.search')"
          :title="t('outline.search')"
          data-outline-search-toggle
          @click="searchOpen ? closeSearch() : openSearch()"
        >
          <Search />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          :aria-label="t('inspector.close')"
          :title="t('app.outline')"
          @click="uiStore.toggleOutline()"
        >
          <X />
        </Button>
      </div>
    </div>

    <div v-if="searchOpen" class="flex shrink-0 items-center gap-1 border-b border-border p-1.5">
      <Search class="ml-1 size-3.5 shrink-0 text-muted-foreground" />
      <input
        ref="searchInputRef"
        v-model="searchQuery"
        type="text"
        class="h-7 min-w-0 flex-1 border-0 bg-transparent px-1 text-xs outline-none"
        :placeholder="t('outline.searchPlaceholder')"
        :aria-label="t('outline.search')"
        spellcheck="false"
        data-outline-search
        @keydown="onSearchKeydown"
      />
      <span v-if="matchedRows.length > 0" class="shrink-0 text-[10px] text-muted-foreground">
        {{ activeMatchIndex >= 0 ? activeMatchIndex + 1 : 0 }}/{{ matchedRows.length }}
      </span>
      <button
        type="button"
        class="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        :aria-label="t('app.close')"
        @click="closeSearch"
      >
        <X class="size-3.5" />
      </button>
    </div>

    <div
      ref="scrollRef"
      class="relative min-h-0 flex-1 overflow-auto p-2"
      @pointerdown="onPointerDown"
      @contextmenu="onContextMenu"
      @scroll="closeContextMenu"
    >
      <p
        v-if="rows.length === 0"
        class="px-2 py-4 text-xs text-muted-foreground"
        data-outline-empty
      >
        {{ searchQuery.trim() ? t('outline.noResults') : t('outline.empty') }}
      </p>
      <div v-else :style="{ height: `${totalSize}px`, position: 'relative' }">
        <div
          v-for="item in virtualItems"
          :key="item.index"
          :ref="measureRow"
          :data-index="item.index"
          class="absolute top-0 left-0 w-full"
          :style="{ transform: `translateY(${item.start}px)` }"
        >
          <OutlineRow
            v-if="rows[item.index]"
            :row="rows[item.index]"
            :selected="selectedIdSet.has(rows[item.index].id)"
            :primary="docStore.selectedNodeId === rows[item.index].id"
            :active-match="activeMatchId === rows[item.index].id"
            :dragging="draggingId === rows[item.index].id"
            :dimmed="
              focusIds !== null &&
              focusStore.display === 'dim' &&
              !focusIds.has(rows[item.index].id)
            "
            @select="onRowSelect"
            @edit="onRowEdit"
            @toggle="onRowToggle"
            @contextmenu="openContextMenu"
          />
        </div>
      </div>

      <div
        v-if="drag?.hint"
        class="pointer-events-none absolute z-10"
        :class="
          drag.hint.mode === 'child'
            ? 'rounded-md border-2 border-sky-500 bg-sky-400/10'
            : 'rounded-full bg-sky-500'
        "
        :style="drag.hint.style"
        :data-outline-drop="drag.hint.mode"
      />
    </div>

    <div
      v-if="contextMenu"
      ref="contextMenuRef"
      class="fixed z-40 w-56 overflow-hidden rounded-lg border border-border bg-card p-1 text-card-foreground shadow-xl"
      :style="contextMenuStyle"
      data-outline-context-menu
      :data-outline-context-node="contextMenu.nodeId"
      role="menu"
      :aria-label="t('outline.menu')"
      @pointerdown.stop
      @contextmenu.stop.prevent
      @wheel.stop
      @keydown="onContextMenuKeyDown"
    >
      <div
        class="px-2 py-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase"
      >
        {{ t('outline.menu') }}
      </div>
      <button
        v-for="item in contextMenuItems"
        :key="item.id"
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors outline-none hover:bg-accent focus:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
        :class="{ 'text-red-500 hover:bg-red-500/10 focus:bg-red-500/10': item.danger }"
        :data-outline-context-item="item.id"
        :disabled="item.disabled"
        @click="runContextItem(item)"
      >
        <component
          :is="item.icon"
          class="size-3.5 shrink-0"
          :class="item.danger ? 'text-red-500' : 'text-muted-foreground'"
        />
        <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
      </button>
    </div>

    <div
      class="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none select-none hover:bg-sky-400/30 focus-visible:bg-sky-400/40 focus-visible:outline-none"
      :class="{ 'bg-sky-400/40': resizing }"
      role="separator"
      aria-orientation="vertical"
      :aria-label="t('outline.resize')"
      :aria-valuemin="OUTLINE_WIDTH_MIN"
      :aria-valuemax="OUTLINE_WIDTH_MAX"
      :aria-valuenow="uiStore.outlineWidth"
      tabindex="0"
      data-outline-resize
      @pointerdown.stop.prevent="onResizeStart"
      @dblclick="resetOutlineWidth"
      @keydown="onResizeKeyDown"
    />
  </aside>
</template>
