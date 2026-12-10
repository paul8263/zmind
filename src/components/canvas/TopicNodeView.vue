<script setup lang="ts">
import { Minus, Plus, ZoomIn } from '@lucide/vue'
import { computed, type CSSProperties } from 'vue'

import type { LayoutNode } from '@/domain/layout/logical'
import { resolveNodeStyle } from '@/domain/layout/style'
import { markerKey } from '@/domain/markers/catalog'
import type { TextRange } from '@/domain/search/search'
import { titleSegments as buildTitleSegments } from '@/domain/text/runs'
import type { MindMapTheme } from '@/domain/theme'
import { useI18n } from '@/i18n'
import { useAssetStore } from '@/stores/assets'

import MarkerIcon from '../markers/MarkerIcon.vue'
import NodeEditor from './NodeEditor.vue'
import NodeIndicators from './NodeIndicators.vue'

const props = withDefaults(
  defineProps<{
    node: LayoutNode
    selected: boolean
    primary?: boolean
    editing: boolean
    dragging?: boolean
    dimmed?: boolean
    theme: MindMapTheme
    searchState?: 'none' | 'match' | 'active'
    titleRanges?: TextRange[]
  }>(),
  {
    primary: false,
    searchState: 'none',
    titleRanges: () => [],
  },
)

const emit = defineEmits<{
  select: [id: string, event: PointerEvent]
  edit: [id: string]
  toggle: [id: string]
  dragstart: [id: string, event: PointerEvent]
  commit: [id: string, title: string, runs: import('@/domain/model/types').TextRun[] | undefined]
  cancel: []
  contextmenu: [id: string, event: MouseEvent]
  openNotes: [id: string]
  openLink: [id: string]
  openImage: [id: string]
}>()

const { t } = useI18n()
const assets = useAssetStore()

const hasChildren = computed(() => props.node.node.children.length > 0)
const isCollapsed = computed(() => props.node.node.collapsed)
const markerItems = computed(() => props.node.markerLayout?.rows.flat() ?? [])
const hasMarkers = computed(() => markerItems.value.length > 0)
const imageLayout = computed(() => props.node.imageLayout)
const imageSrc = computed(() => assets.resolve(props.node.node.image?.src))
const hasImage = computed(() => Boolean(imageLayout.value && imageSrc.value))
const indicators = computed(() => props.node.indicators)
const hasIndicators = computed(() => indicators.value.notes || indicators.value.link)

const noteTitle = computed(() => {
  const firstLine = props.node.node.notes?.trim().split(/\r?\n/)[0] ?? ''
  return firstLine.length > 120 ? `${firstLine.slice(0, 120)}…` : firstLine
})

const linkTitle = computed(() => {
  const value = props.node.node.hyperlink ?? ''
  return value.startsWith('zmind://node/') ? t('topic.hasLink') : value
})

const titleSegments = computed(() =>
  buildTitleSegments(props.node.node.title, props.node.node.titleRuns, props.titleRanges),
)

function segmentStyle(segment: (typeof titleSegments.value)[number]): CSSProperties {
  const decoration = [segment.underline ? 'underline' : '', segment.strike ? 'line-through' : '']
    .filter(Boolean)
    .join(' ')

  return {
    fontWeight: segment.bold ? 700 : undefined,
    fontStyle: segment.italic ? 'italic' : undefined,
    textDecoration: decoration || undefined,
    color: segment.color,
    fontSize: segment.fontSize ? `${segment.fontSize}px` : undefined,
  }
}

const searchOutline = computed(() => {
  if (props.searchState === 'active') return '2px solid #f59e0b'
  if (props.searchState === 'match') return '2px dashed #fbbf24'
  return undefined
})

const resolved = computed(() =>
  resolveNodeStyle(props.node.depth, props.node.branchColor, props.node.node.style, props.theme),
)

const markerOffsetY = computed(() =>
  Math.max(0, (Math.round(resolved.value.fontSize * resolved.value.lineHeight) - 16) / 2),
)

const nodeStyle = computed<CSSProperties>(() => {
  const style = resolved.value
  const shadows: string[] = []
  const hasBorder = style.shape === 'rounded' || style.shape === 'rect' || style.shape === 'ellipse'

  if (props.selected) {
    shadows.push(`0 0 0 2px ${props.theme.canvasBg}`, '0 0 0 4px #38bdf8')
    if (props.primary) shadows.push('0 0 0 6px #0284c7')
  } else if (hasBorder) {
    shadows.push('0 1px 2px rgba(15, 23, 42, 0.08)')
  }

  const result: CSSProperties = {
    left: `${props.node.x}px`,
    top: `${props.node.y}px`,
    width: `${props.node.width}px`,
    height: `${props.node.height}px`,
    padding: `${style.paddingY}px ${style.paddingX}px`,
    borderRadius:
      typeof style.borderRadius === 'number' ? `${style.borderRadius}px` : style.borderRadius,
    fontSize: `${style.fontSize}px`,
    fontWeight: style.fontWeight,
    fontStyle: style.fontStyle,
    fontFamily: style.fontFamily,
    lineHeight: style.lineHeight,
    background: style.fill,
    color: style.textColor,
    border: hasBorder ? `${style.borderWidth}px solid ${style.borderColor}` : 'none',
    boxShadow: shadows.join(', '),
    textAlign: style.textAlign,
    textDecoration:
      [style.underline ? 'underline' : '', style.strike ? 'line-through' : '']
        .filter(Boolean)
        .join(' ') || undefined,
    justifyContent: hasMarkers.value
      ? 'flex-start'
      : style.textAlign === 'left'
        ? 'flex-start'
        : style.textAlign === 'right'
          ? 'flex-end'
          : 'center',
  }

  if (searchOutline.value) {
    result.outline = searchOutline.value
    result.outlineOffset = '2px'
  }

  if (style.shape === 'underline') {
    result.borderBottom = `${Math.max(style.borderWidth, 2)}px solid ${style.borderColor}`
  }

  return result
})

function handleCommit(title: string, runs: import('@/domain/model/types').TextRun[] | undefined) {
  emit('commit', props.node.id, title, runs)
}

function handleCancel() {
  emit('cancel')
}

function handlePointerDown(event: PointerEvent) {
  if (props.editing || event.button !== 0) return

  emit('select', props.node.id, event)
  emit('dragstart', props.node.id, event)
}

function handleContextMenu(event: MouseEvent) {
  if (props.editing) return

  const target = event.target
  if (
    target instanceof HTMLElement &&
    target.closest('textarea, input, select, [contenteditable="true"]')
  ) {
    return
  }

  emit('contextmenu', props.node.id, event)
}
</script>

<template>
  <div
    class="absolute flex items-center transition-shadow select-none motion-safe:transition-[left,top,box-shadow] motion-safe:duration-150 motion-safe:ease-out"
    :class="{
      'cursor-grab active:cursor-grabbing': !editing,
      'cursor-text': editing,
      'opacity-30': dragging,
      'opacity-20': dimmed && !dragging,
      'flex-col justify-center': hasImage,
    }"
    :style="nodeStyle"
    :data-node-id="node.id"
    :data-depth="node.depth"
    :data-node-dimmed="dimmed ? 'true' : undefined"
    :data-selected="selected ? 'true' : undefined"
    :data-primary="primary ? 'true' : undefined"
    :data-search-state="searchState === 'none' ? undefined : searchState"
    @pointerdown.stop="handlePointerDown"
    @dblclick.stop="emit('edit', node.id)"
    @contextmenu.stop="handleContextMenu"
  >
    <div v-if="hasImage && imageLayout" class="mb-1.5 flex w-full justify-center" data-node-image>
      <div class="group relative">
        <img
          :src="imageSrc"
          class="object-contain"
          :style="{ maxWidth: `${imageLayout.width}px`, height: `${imageLayout.height}px` }"
          :title="t('image.previewHint')"
          alt=""
          draggable="false"
          @dblclick.stop="emit('openImage', node.id)"
        />
        <button
          type="button"
          class="absolute top-1 right-1 flex size-7 items-center justify-center rounded-md border border-border bg-card/90 text-muted-foreground shadow-sm transition-opacity hover:text-foreground"
          :class="
            selected
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100'
          "
          :title="t('image.preview')"
          :aria-label="t('image.preview')"
          data-node-image-zoom
          @pointerdown.stop.prevent
          @dblclick.stop
          @click.stop="emit('openImage', node.id)"
        >
          <ZoomIn class="size-4" />
        </button>
      </div>
    </div>

    <div
      class="flex min-w-0 items-center"
      :class="hasImage ? 'w-full' : 'flex-1'"
      data-node-content
    >
      <div
        v-if="hasMarkers"
        class="mr-1.5 flex shrink-0 items-center gap-1 self-start"
        :style="{ marginTop: `${markerOffsetY}px` }"
        data-node-markers
      >
        <MarkerIcon
          v-for="item in markerItems"
          :key="markerKey(item.marker)"
          :marker="item.marker"
          :size="16"
        />
      </div>

      <div
        v-if="editing"
        :class="hasMarkers ? 'flex min-w-0 flex-1 items-center self-stretch' : 'contents'"
      >
        <NodeEditor
          :title="node.node.title"
          :runs="node.node.titleRuns"
          @commit="handleCommit"
          @cancel="handleCancel"
        />
      </div>
      <span
        v-else
        class="min-w-0 flex-1 break-words whitespace-pre-wrap"
        :class="{ 'opacity-50': !node.node.title }"
      >
        <span v-if="node.numberLabel" class="mr-1 opacity-60" data-node-number>{{
          node.numberLabel
        }}</span>
        <template v-if="!node.node.title">{{ t('topic.untitled') }}</template>
        <template v-else>
          <span
            v-for="(segment, index) in titleSegments"
            :key="index"
            :class="{ 'rounded bg-amber-200/80 dark:bg-amber-400/30': segment.match }"
            :style="segmentStyle(segment)"
            >{{ segment.text }}</span
          >
        </template>
      </span>

      <NodeIndicators
        v-if="!editing && hasIndicators"
        :notes="indicators.notes"
        :link="indicators.link"
        :note-title="noteTitle"
        :link-title="linkTitle"
        @open-notes="emit('openNotes', node.id)"
        @open-link="emit('openLink', node.id)"
      />
    </div>

    <button
      v-if="hasChildren"
      type="button"
      class="absolute top-1/2 -right-2.5 flex size-[18px] -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm hover:bg-accent"
      :title="isCollapsed ? t('topic.expand') : t('topic.collapse')"
      data-node-toggle
      @pointerdown.prevent.stop
      @click.stop="emit('toggle', node.id)"
    >
      <Plus v-if="isCollapsed" class="size-3" />
      <Minus v-else class="size-3" />
    </button>
  </div>
</template>
