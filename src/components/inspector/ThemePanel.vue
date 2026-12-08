<script setup lang="ts">
import { Pencil, Plus, Trash2 } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

import { useLayout } from '@/composables/useLayout'
import {
  createCustomThemeId,
  DEFAULT_THEME_ID,
  type MindMapTheme,
  type ThemeMode,
} from '@/domain/theme'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'
import { useThemeStore } from '@/stores/theme'
import { registerInspectorTabGuard } from '@/stores/ui'

import { COLOR_PALETTE } from './colorPalette'
import InspectorColorRow from './InspectorColorRow.vue'

const docStore = useDocumentStore()
const themeStore = useThemeStore()
const { theme } = useLayout()
const { t, locale } = useI18n()

type ThemeSource = 'app' | 'document'

const creating = ref(false)
const editingId = ref<string | null>(null)
const editingSource = ref<ThemeSource | null>(null)
const originalThemeId = ref<string | null>(null)
const pendingDelete = ref<MindMapTheme | null>(null)
const pendingSwitch = ref<{
  mode: 'select' | 'edit'
  item: MindMapTheme
  source: ThemeSource
} | null>(null)
const pendingLeave = ref<(() => void) | null>(null)
const createBaseline = ref<DraftSnapshot | null>(null)
const saveToLibrary = ref(false)
const draftName = ref('')

interface DraftSnapshot {
  mode: ThemeMode
  canvasBg: string
  rootFill: string
  rootText: string
  branchText: string
  nodeFill: string
  nodeText: string
  palette: string[]
}

const draft = reactive({
  mode: 'light' as ThemeMode,
  canvasBg: '#f7f8fa',
  rootFill: '#1f2937',
  rootText: '#ffffff',
  branchText: '#ffffff',
  nodeFill: '#ffffff',
  nodeText: '#1f2937',
  palette: ['#e8590c', '#1c7ed6', '#0ca678', '#ae3ec9', '#f59f00', '#e03131'],
})

const builtinThemes = computed(() => themeStore.allThemes.filter((item) => item.builtin))
const documentThemes = computed(() =>
  themeStore.documentThemes.map((item) =>
    themeStore.previewTheme?.id === item.id ? themeStore.previewTheme : item,
  ),
)
const customThemes = computed(() => {
  const documentIds = new Set(themeStore.documentThemes.map((item) => item.id))
  return themeStore.customThemes
    .filter((item) => !documentIds.has(item.id))
    .map((item) => (themeStore.previewTheme?.id === item.id ? themeStore.previewTheme : item))
})
const pendingDeleteName = computed(() =>
  pendingDelete.value ? themeName(pendingDelete.value) : '',
)

function themeName(item: MindMapTheme) {
  return locale.value === 'en' ? item.name.en : item.name.zh
}

function snapshotDraft(): DraftSnapshot {
  return {
    mode: draft.mode,
    canvasBg: draft.canvasBg,
    rootFill: draft.rootFill,
    rootText: draft.rootText,
    branchText: draft.branchText,
    nodeFill: draft.nodeFill,
    nodeText: draft.nodeText,
    palette: [...draft.palette],
  }
}

function paletteKey(colors: readonly string[]): string {
  return colors.map((color) => color.toLowerCase()).join('|')
}

function hasUnsavedChanges(): boolean {
  if (!creating.value) return false

  if (editingId.value) {
    const committed =
      editingSource.value === 'document'
        ? themeStore.documentThemes.find((item) => item.id === editingId.value)
        : themeStore.customThemes.find((item) => item.id === editingId.value)
    if (!committed) return false

    return (
      draftName.value.trim() !== themeName(committed) ||
      draft.mode !== committed.mode ||
      draft.canvasBg.toLowerCase() !== committed.canvasBg.toLowerCase() ||
      draft.rootFill.toLowerCase() !== committed.rootFill.toLowerCase() ||
      draft.rootText.toLowerCase() !== committed.rootText.toLowerCase() ||
      draft.branchText.toLowerCase() !== committed.branchText.toLowerCase() ||
      draft.nodeFill.toLowerCase() !== committed.nodeFill.toLowerCase() ||
      draft.nodeText.toLowerCase() !== committed.nodeText.toLowerCase() ||
      paletteKey(draft.palette) !== paletteKey(committed.branchPalette.slice(0, 6))
    )
  }

  const baseline = createBaseline.value
  if (!baseline) return false

  return (
    draftName.value.trim() !== '' ||
    draft.mode !== baseline.mode ||
    draft.canvasBg.toLowerCase() !== baseline.canvasBg.toLowerCase() ||
    draft.rootFill.toLowerCase() !== baseline.rootFill.toLowerCase() ||
    draft.rootText.toLowerCase() !== baseline.rootText.toLowerCase() ||
    draft.branchText.toLowerCase() !== baseline.branchText.toLowerCase() ||
    draft.nodeFill.toLowerCase() !== baseline.nodeFill.toLowerCase() ||
    draft.nodeText.toLowerCase() !== baseline.nodeText.toLowerCase() ||
    paletteKey(draft.palette) !== paletteKey(baseline.palette)
  )
}

function selectTheme(item: MindMapTheme, source: ThemeSource) {
  if (!creating.value) {
    docStore.setTheme(item.id)
    return
  }

  if (editingId.value === item.id && editingSource.value === source) return

  if (hasUnsavedChanges()) {
    pendingSwitch.value = { mode: 'select', item, source }
    return
  }

  cancelEdit()
  if (item.builtin) {
    docStore.setTheme(item.id)
    return
  }

  beginEdit(item, source)
}

function loadDraft(item: MindMapTheme) {
  draft.mode = item.mode
  draft.canvasBg = item.canvasBg
  draft.rootFill = item.rootFill
  draft.rootText = item.rootText
  draft.branchText = item.branchText
  draft.nodeFill = item.nodeFill
  draft.nodeText = item.nodeText
  draft.palette = [...item.branchPalette].slice(0, 6)
}

function applyPreview() {
  const id = editingId.value
  if (!id) return

  const committed = themeStore.resolveCommitted(id)
  const name = draftName.value.trim() || themeName(committed)

  themeStore.previewCustom({
    id,
    name: { zh: name, en: name },
    mode: draft.mode,
    canvasBg: draft.canvasBg,
    rootFill: draft.rootFill,
    rootText: draft.rootText,
    branchText: draft.branchText,
    nodeFill: draft.nodeFill,
    nodeText: draft.nodeText,
    branchPalette: [...draft.palette],
    builtin: false,
  })
  if (docStore.doc.themeId !== id) docStore.setTheme(id)
}

let previewFrame: number | null = null
let previewPending = false

function cancelPreviewFrame() {
  if (previewFrame !== null) {
    cancelAnimationFrame(previewFrame)
    previewFrame = null
  }
  previewPending = false
}

function schedulePreview() {
  if (!editingId.value) return

  // Apply the first change immediately so single edits stay synchronous, then
  // coalesce the rest of a color-picker drag into the next animation frame.
  if (previewFrame !== null) {
    previewPending = true
    return
  }

  applyPreview()
  previewFrame = requestAnimationFrame(() => {
    previewFrame = null
    if (!previewPending) return
    previewPending = false
    schedulePreview()
  })
}

function startCreate() {
  editingId.value = null
  editingSource.value = null
  originalThemeId.value = null
  saveToLibrary.value = false
  draftName.value = ''
  loadDraft(theme.value)
  createBaseline.value = snapshotDraft()
  creating.value = true
}

function beginEdit(item: MindMapTheme, source: ThemeSource) {
  originalThemeId.value = docStore.doc.themeId
  editingId.value = item.id
  editingSource.value = source
  saveToLibrary.value = false
  draftName.value = themeName(item)
  loadDraft(item)
  createBaseline.value = null
  creating.value = true
  applyPreview()
}

function startEdit(item: MindMapTheme, source: ThemeSource) {
  if (editingId.value === item.id && editingSource.value === source) return

  if (creating.value && hasUnsavedChanges()) {
    pendingSwitch.value = { mode: 'edit', item, source }
    return
  }

  if (editingId.value) cancelEdit()
  beginEdit(item, source)
}

function cancelEdit() {
  const original = originalThemeId.value
  themeStore.clearPreview()
  if (original) docStore.setTheme(original)
  creating.value = false
  editingId.value = null
  editingSource.value = null
  originalThemeId.value = null
  createBaseline.value = null
  saveToLibrary.value = false
}

function confirmSwitch() {
  const pending = pendingSwitch.value
  pendingSwitch.value = null
  if (!pending) return

  cancelEdit()
  if (pending.mode === 'select' && pending.item.builtin) {
    docStore.setTheme(pending.item.id)
    return
  }
  beginEdit(pending.item, pending.source)
}

function requestLeave(apply: () => void) {
  if (creating.value && hasUnsavedChanges()) {
    pendingLeave.value = apply
    return
  }

  if (creating.value) cancelEdit()
  apply()
}

function confirmDiscard() {
  const leave = pendingLeave.value
  pendingLeave.value = null
  if (leave) {
    cancelEdit()
    leave()
    return
  }

  confirmSwitch()
}

function onDraftColor(
  key: 'canvasBg' | 'rootFill' | 'rootText' | 'branchText' | 'nodeFill' | 'nodeText',
  color: string,
) {
  draft[key] = color
}

function onPaletteColor(index: number, color: string) {
  draft.palette[index] = color
}

function saveCustom() {
  const name = draftName.value.trim()
  if (!name) return

  const custom: MindMapTheme = {
    id: editingId.value ?? createCustomThemeId(),
    name: { zh: name, en: name },
    mode: draft.mode,
    canvasBg: draft.canvasBg,
    rootFill: draft.rootFill,
    rootText: draft.rootText,
    branchText: draft.branchText,
    nodeFill: draft.nodeFill,
    nodeText: draft.nodeText,
    branchPalette: [...draft.palette],
    builtin: false,
  }

  if (editingSource.value === 'document') {
    themeStore.addDocumentTheme(custom)
    if (saveToLibrary.value) themeStore.addCustom(custom)
  } else {
    themeStore.addCustom(custom)
  }
  docStore.setTheme(custom.id)
  creating.value = false
  editingId.value = null
  editingSource.value = null
  originalThemeId.value = null
  createBaseline.value = null
  saveToLibrary.value = false
}

function requestDelete(item: MindMapTheme) {
  pendingDelete.value = item
}

function confirmDelete() {
  const item = pendingDelete.value
  pendingDelete.value = null
  if (!item) return

  if (editingId.value === item.id) {
    const original = originalThemeId.value
    themeStore.clearPreview()
    creating.value = false
    editingId.value = null
    editingSource.value = null
    originalThemeId.value = null
    createBaseline.value = null
    saveToLibrary.value = false
    if (original) docStore.setTheme(original)
  }

  themeStore.removeCustom(item.id)
  if (docStore.doc.themeId === item.id) docStore.setTheme(DEFAULT_THEME_ID)
}

watch(
  () => docStore.workbook.id,
  () => {
    creating.value = false
    editingId.value = null
    editingSource.value = null
    originalThemeId.value = null
    createBaseline.value = null
    saveToLibrary.value = false
    pendingSwitch.value = null
  },
)

watch(
  () => [
    draft.mode,
    draft.canvasBg,
    draft.rootFill,
    draft.rootText,
    draft.branchText,
    draft.nodeFill,
    draft.nodeText,
    draft.palette.join('|'),
    draftName.value,
  ],
  () => {
    if (editingId.value) schedulePreview()
  },
)

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return

  if (pendingDelete.value) {
    event.preventDefault()
    event.stopPropagation()
    pendingDelete.value = null
    return
  }

  if (pendingSwitch.value || pendingLeave.value) {
    event.preventDefault()
    event.stopPropagation()
    pendingSwitch.value = null
    pendingLeave.value = null
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown, true)
  registerInspectorTabGuard(requestLeave)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown, true)
  cancelPreviewFrame()
  registerInspectorTabGuard(null)
  if (editingId.value) {
    const original = originalThemeId.value
    themeStore.clearPreview()
    if (original) docStore.setTheme(original)
  }
})
</script>

<template>
  <div class="space-y-4 p-3" data-theme-panel>
    <p class="text-[11px] leading-relaxed text-muted-foreground" data-theme-scope-hint>
      {{ t('theme.scopeHint') }}
    </p>

    <section>
      <h3 class="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {{ t('theme.builtin') }}
      </h3>
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="item in builtinThemes"
          :key="item.id"
          type="button"
          class="relative overflow-hidden rounded-lg border p-1.5 text-left transition-colors"
          :class="
            docStore.doc.themeId === item.id
              ? 'border-sky-400 ring-1 ring-sky-300'
              : 'border-border hover:border-sky-300'
          "
          :data-theme-id="item.id"
          @click="selectTheme(item, 'app')"
        >
          <div
            class="flex h-14 flex-col items-center justify-center gap-1 rounded-md"
            :style="{ backgroundColor: item.canvasBg }"
          >
            <span
              class="rounded-full px-2 py-0.5 text-[8px] font-semibold"
              :style="{ backgroundColor: item.rootFill, color: item.rootText }"
            >
              {{ themeName(item) }}
            </span>
            <span class="flex gap-1">
              <span
                v-for="(color, index) in item.branchPalette.slice(0, 4)"
                :key="index"
                class="h-1 w-4 rounded-full"
                :style="{ backgroundColor: color }"
              />
            </span>
          </div>
          <div class="flex items-center justify-between px-1 pt-1">
            <span class="truncate text-[10px]">{{ themeName(item) }}</span>
            <span
              v-if="docStore.doc.themeId === item.id"
              class="shrink-0 text-[9px] text-sky-600 dark:text-sky-300"
            >
              {{ t('theme.current') }}
            </span>
          </div>
        </button>
      </div>
    </section>

    <section v-if="documentThemes.length > 0">
      <h3 class="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {{ t('theme.documentThemes') }}
      </h3>
      <div class="grid grid-cols-2 gap-2">
        <div
          v-for="item in documentThemes"
          :key="item.id"
          class="group relative overflow-hidden rounded-lg border"
          :class="
            docStore.doc.themeId === item.id
              ? 'border-sky-400 ring-1 ring-sky-300'
              : 'border-border'
          "
          :data-theme-id="item.id"
          data-theme-source="document"
        >
          <button
            type="button"
            class="w-full p-1.5 text-left"
            @click="selectTheme(item, 'document')"
          >
            <div
              class="flex h-14 flex-col items-center justify-center gap-1 rounded-md"
              :style="{ backgroundColor: item.canvasBg }"
            >
              <span
                class="rounded-full px-2 py-0.5 text-[8px] font-semibold"
                :style="{ backgroundColor: item.rootFill, color: item.rootText }"
              >
                {{ themeName(item) }}
              </span>
              <span class="flex gap-1">
                <span
                  v-for="(color, index) in item.branchPalette.slice(0, 4)"
                  :key="index"
                  class="h-1 w-4 rounded-full"
                  :style="{ backgroundColor: color }"
                />
              </span>
            </div>
            <div class="flex items-center justify-between gap-1 px-1 pt-1">
              <span class="truncate text-[10px]">{{ themeName(item) }}</span>
              <span class="shrink-0 text-[9px] text-muted-foreground">
                {{ t('theme.documentBadge') }}
              </span>
            </div>
          </button>
          <div
            class="absolute top-1 right-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          >
            <button
              type="button"
              class="flex size-5 items-center justify-center rounded bg-card/80 text-muted-foreground shadow-sm hover:text-sky-600"
              :title="t('theme.edit')"
              :aria-label="t('theme.edit')"
              data-theme-edit
              @click.stop="startEdit(item, 'document')"
            >
              <Pencil class="size-3" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <section v-if="customThemes.length > 0">
      <h3 class="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {{ t('theme.myThemes') }}
      </h3>
      <div class="grid grid-cols-2 gap-2">
        <div
          v-for="item in customThemes"
          :key="item.id"
          class="group relative overflow-hidden rounded-lg border"
          :class="
            docStore.doc.themeId === item.id
              ? 'border-sky-400 ring-1 ring-sky-300'
              : 'border-border'
          "
          :data-theme-id="item.id"
          data-theme-source="app"
        >
          <button type="button" class="w-full p-1.5 text-left" @click="selectTheme(item, 'app')">
            <div
              class="flex h-14 flex-col items-center justify-center gap-1 rounded-md"
              :style="{ backgroundColor: item.canvasBg }"
            >
              <span
                class="rounded-full px-2 py-0.5 text-[8px] font-semibold"
                :style="{ backgroundColor: item.rootFill, color: item.rootText }"
              >
                {{ themeName(item) }}
              </span>
              <span class="flex gap-1">
                <span
                  v-for="(color, index) in item.branchPalette.slice(0, 4)"
                  :key="index"
                  class="h-1 w-4 rounded-full"
                  :style="{ backgroundColor: color }"
                />
              </span>
            </div>
            <div class="flex items-center justify-between gap-1 px-1 pt-1">
              <span class="truncate text-[10px]">{{ themeName(item) }}</span>
              <span class="shrink-0 text-[9px] text-muted-foreground">
                {{ t('theme.customBadge') }}
              </span>
            </div>
          </button>
          <div
            class="absolute top-1 right-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          >
            <button
              type="button"
              class="flex size-5 items-center justify-center rounded bg-card/80 text-muted-foreground shadow-sm hover:text-sky-600"
              :title="t('theme.edit')"
              :aria-label="t('theme.edit')"
              data-theme-edit
              @click.stop="startEdit(item, 'app')"
            >
              <Pencil class="size-3" />
            </button>
            <button
              type="button"
              class="flex size-5 items-center justify-center rounded bg-card/80 text-muted-foreground shadow-sm hover:text-red-500"
              :title="t('theme.delete')"
              :aria-label="t('theme.delete')"
              data-theme-delete
              @click.stop="requestDelete(item)"
            >
              <Trash2 class="size-3" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <button
      v-if="!creating"
      type="button"
      class="flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-border py-2 text-xs text-muted-foreground transition-colors hover:border-sky-300 hover:text-foreground"
      data-theme-new
      @click="startCreate"
    >
      <Plus class="size-3.5" />
      {{ t('theme.newCustom') }}
    </button>

    <form
      v-else
      class="space-y-3 rounded-lg border border-border p-2.5"
      data-theme-form
      @submit.prevent="saveCustom"
    >
      <h4 class="text-xs font-semibold">
        {{ editingId ? t('theme.editTitle') : t('theme.createTitle') }}
      </h4>

      <label class="block space-y-1">
        <span class="block text-xs text-muted-foreground">{{ t('theme.name') }}</span>
        <input
          v-model="draftName"
          type="text"
          class="h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
          :placeholder="t('theme.namePlaceholder')"
          data-theme-name-input
        />
      </label>

      <label class="block space-y-1">
        <span class="block text-xs text-muted-foreground">{{ t('theme.mode') }}</span>
        <select
          v-model="draft.mode"
          class="h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
        >
          <option value="light">{{ t('theme.mode.light') }}</option>
          <option value="dark">{{ t('theme.mode.dark') }}</option>
        </select>
      </label>

      <label
        v-if="editingSource === 'document'"
        class="flex items-center gap-2 text-xs text-muted-foreground"
      >
        <input v-model="saveToLibrary" type="checkbox" data-theme-save-library />
        {{ t('theme.saveToLibrary') }}
      </label>

      <div class="space-y-2">
        <h4 class="text-[11px] font-semibold text-muted-foreground">
          {{ t('theme.colors.palette') }}
        </h4>
        <div class="space-y-1.5">
          <InspectorColorRow
            v-for="(color, index) in draft.palette"
            :key="index"
            :name="`theme-palette-${index}`"
            :label="t('theme.colors.paletteIndex', { index: index + 1 })"
            :value="color"
            :is-default="true"
            :show-reset="false"
            :palette="COLOR_PALETTE"
            @change="onPaletteColor(index, $event)"
          />
        </div>
      </div>

      <div class="space-y-1.5">
        <InspectorColorRow
          name="theme-canvas"
          :label="t('theme.colors.canvas')"
          :value="draft.canvasBg"
          :is-default="true"
          :show-reset="false"
          :palette="COLOR_PALETTE"
          @change="onDraftColor('canvasBg', $event)"
        />
        <InspectorColorRow
          name="theme-root-fill"
          :label="t('theme.colors.rootFill')"
          :value="draft.rootFill"
          :is-default="true"
          :show-reset="false"
          :palette="COLOR_PALETTE"
          @change="onDraftColor('rootFill', $event)"
        />
        <InspectorColorRow
          name="theme-root-text"
          :label="t('theme.colors.rootText')"
          :value="draft.rootText"
          :is-default="true"
          :show-reset="false"
          :palette="COLOR_PALETTE"
          @change="onDraftColor('rootText', $event)"
        />
        <InspectorColorRow
          name="theme-branch-text"
          :label="t('theme.colors.branchText')"
          :value="draft.branchText"
          :is-default="true"
          :show-reset="false"
          :palette="COLOR_PALETTE"
          @change="onDraftColor('branchText', $event)"
        />
        <InspectorColorRow
          name="theme-node-fill"
          :label="t('theme.colors.nodeFill')"
          :value="draft.nodeFill"
          :is-default="true"
          :show-reset="false"
          :palette="COLOR_PALETTE"
          @change="onDraftColor('nodeFill', $event)"
        />
        <InspectorColorRow
          name="theme-node-text"
          :label="t('theme.colors.nodeText')"
          :value="draft.nodeText"
          :is-default="true"
          :show-reset="false"
          :palette="COLOR_PALETTE"
          @change="onDraftColor('nodeText', $event)"
        />
      </div>

      <div class="flex gap-2">
        <button
          type="submit"
          class="flex-1 rounded-md bg-sky-600 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:pointer-events-none disabled:opacity-40"
          :disabled="!draftName.trim()"
          data-theme-save
        >
          {{ editingId ? t('theme.saveChanges') : t('theme.save') }}
        </button>
        <button
          type="button"
          class="flex-1 rounded-md border border-border py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          data-theme-cancel
          @click="cancelEdit"
        >
          {{ t('theme.cancel') }}
        </button>
      </div>
    </form>

    <div
      v-if="pendingDelete"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 p-6 backdrop-blur-[2px]"
      data-theme-delete-dialog
      role="dialog"
      aria-modal="true"
      :aria-label="t('theme.deleteTitle')"
      @pointerdown.self="pendingDelete = null"
      @wheel.stop
    >
      <div class="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-2xl">
        <h2 class="text-sm font-semibold">{{ t('theme.deleteTitle') }}</h2>
        <p class="mt-2 text-xs text-muted-foreground">
          {{ t('theme.deleteConfirm', { name: pendingDeleteName }) }}
        </p>
        <div class="mt-4 flex justify-end gap-2">
          <button
            type="button"
            class="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent"
            data-theme-delete-cancel
            @click="pendingDelete = null"
          >
            {{ t('app.cancel') }}
          </button>
          <button
            type="button"
            class="rounded-md bg-red-500 px-3 py-1.5 text-xs text-white hover:bg-red-600"
            data-theme-delete-confirm
            @click="confirmDelete"
          >
            {{ t('theme.delete') }}
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="pendingSwitch || pendingLeave"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 p-6 backdrop-blur-[2px]"
      data-theme-switch-dialog
      role="dialog"
      aria-modal="true"
      :aria-label="t('theme.unsavedTitle')"
      @pointerdown.self="pendingSwitch = null; pendingLeave = null"
      @wheel.stop
    >
      <div class="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-2xl">
        <h2 class="text-sm font-semibold">{{ t('theme.unsavedTitle') }}</h2>
        <p class="mt-2 text-xs text-muted-foreground">{{ t('theme.unsavedMessage') }}</p>
        <div class="mt-4 flex justify-end gap-2">
          <button
            type="button"
            class="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent"
            data-theme-switch-cancel
            @click="pendingSwitch = null; pendingLeave = null"
          >
            {{ t('app.cancel') }}
          </button>
          <button
            type="button"
            class="rounded-md bg-amber-500 px-3 py-1.5 text-xs text-white hover:bg-amber-600"
            data-theme-switch-confirm
            @click="confirmDiscard"
          >
            {{ t('theme.discardAndSwitch') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
