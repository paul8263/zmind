<script setup lang="ts">
import { ExternalLink, Link2, Search, X } from '@lucide/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { useNodeNavigation } from '@/composables/useNodeNavigation'
import { nodeHyperlink, normalizeHyperlinkInput, parseHyperlink } from '@/domain/links'
import { findNode } from '@/domain/model/tree'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'

import NoteMarkdown from '../notes/NoteMarkdown.vue'
import NodePickerDialog from './NodePickerDialog.vue'

type LinkError = '' | 'invalid' | 'protocol' | 'self' | 'missing' | 'open-failed'

defineProps<{ embedded?: boolean }>()

const docStore = useDocumentStore()
const { t } = useI18n()
const { openLink } = useNodeNavigation()

const selected = computed(() => docStore.selectedNode)
const notesNodeId = ref<string | null>(null)
const editedNode = computed(() =>
  notesNodeId.value ? findNode(docStore.doc.root, notesNodeId.value) : null,
)
const draftNotes = ref('')
const committedNotes = ref('')
const preview = ref(false)
const notesRef = ref<HTMLTextAreaElement | null>(null)
const linkInput = ref<HTMLInputElement | null>(null)
const linkDraft = ref('')
const linkError = ref<LinkError>('')
const pickerOpen = ref(false)
let commitTimer: ReturnType<typeof setTimeout> | undefined

const parsedLink = computed(() => parseHyperlink(editedNode.value?.hyperlink))
const hasNodeLink = computed(() => parsedLink.value.kind === 'node')
const nodeLinkTarget = computed(() => {
  const parsed = parsedLink.value
  if (parsed.kind !== 'node') return null

  const sheet = docStore.findSheet(parsed.sheetId)
  const node = sheet ? findNode(sheet.root, parsed.nodeId) : null
  return { title: node?.title ?? '', missing: !node }
})

const linkErrorKey = computed(() => {
  switch (linkError.value) {
    case 'protocol':
      return 'notes.link.unsafe'
    case 'self':
      return 'notes.link.self'
    case 'missing':
      return 'notes.link.missing'
    case 'open-failed':
      return 'notes.link.openFailed'
    case 'invalid':
      return 'notes.link.invalid'
    default:
      return ''
  }
})

function normalizeNotes(value: string): string {
  return value.trim() ? value : ''
}

function loadNode(id: string | null) {
  notesNodeId.value = id
  const node = id ? findNode(docStore.doc.root, id) : null
  const notes = node?.notes ?? ''

  draftNotes.value = notes
  committedNotes.value = normalizeNotes(notes)
  linkDraft.value = node?.hyperlink ?? ''
  linkError.value = ''
  preview.value = false
}

function commitNotesFor(nodeId: string | null = notesNodeId.value) {
  if (commitTimer) {
    clearTimeout(commitTimer)
    commitTimer = undefined
  }
  if (!nodeId || nodeId !== notesNodeId.value) return

  const next = normalizeNotes(draftNotes.value)
  if (next === committedNotes.value) return

  docStore.setNotes(nodeId, next)
  committedNotes.value = next
}

watch(
  () => docStore.selectedNodeId,
  (id, previous) => {
    if (previous && previous !== id) {
      commitNotesFor(previous)
      commitLinkFor(previous)
    }
    loadNode(id ?? null)
  },
  { immediate: true },
)

watch(draftNotes, () => {
  if (commitTimer) clearTimeout(commitTimer)
  commitTimer = setTimeout(() => commitNotesFor(), 800)
})

watch(
  () => editedNode.value?.notes,
  (value) => {
    if (!notesNodeId.value || document.activeElement === notesRef.value) return

    const normalized = normalizeNotes(value ?? '')
    if (normalized === committedNotes.value) return

    draftNotes.value = value ?? ''
    committedNotes.value = normalized
  },
)

watch(
  () => editedNode.value?.hyperlink,
  (value) => {
    if (document.activeElement === linkInput.value) return
    linkDraft.value = value ?? ''
    linkError.value = ''
  },
)

function onNotesKeydown(event: KeyboardEvent) {
  if (event.isComposing) return

  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    event.stopPropagation()
    commitNotesFor()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    draftNotes.value = committedNotes.value
    preview.value = false
    notesRef.value?.blur()
  }
}

function togglePreview() {
  commitNotesFor()
  preview.value = !preview.value
}

function commitLinkFor(nodeId: string | null = notesNodeId.value) {
  if (!nodeId || nodeId !== notesNodeId.value) return
  if (!findNode(docStore.doc.root, nodeId)) return

  const result = normalizeHyperlinkInput(linkDraft.value)
  if (!result.ok) {
    linkError.value = result.reason === 'protocol' ? 'protocol' : 'invalid'
    return
  }

  if (!result.value) {
    docStore.setHyperlink(nodeId, null)
    linkDraft.value = ''
    linkError.value = ''
    return
  }

  const parsed = parseHyperlink(result.value)
  if (parsed.kind === 'node') {
    if (parsed.nodeId === nodeId) {
      linkError.value = 'self'
      return
    }

    const sheet = docStore.findSheet(parsed.sheetId)
    if (!sheet || !findNode(sheet.root, parsed.nodeId)) {
      linkError.value = 'missing'
      return
    }
  }

  docStore.setHyperlink(nodeId, result.value)
  linkDraft.value = result.value
  linkError.value = ''
}

function commitLink() {
  commitLinkFor(notesNodeId.value)
}

function onLinkKeydown(event: KeyboardEvent) {
  if (event.isComposing) return

  if (event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    commitLink()
    linkInput.value?.blur()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    linkDraft.value = editedNode.value?.hyperlink ?? ''
    linkError.value = ''
    linkInput.value?.blur()
  }
}

async function openCurrentLink() {
  const value = editedNode.value?.hyperlink
  if (!value) return

  const result = await openLink(value)
  if (result === 'missing') linkError.value = 'missing'
  else if (result === 'invalid') linkError.value = 'invalid'
  else if (result === 'error') linkError.value = 'open-failed'
  else linkError.value = ''
}

function clearLink() {
  const id = notesNodeId.value
  if (!id) return

  docStore.setHyperlink(id, null)
  linkDraft.value = ''
  linkError.value = ''
}

function pickNode(nodeId: string) {
  const id = notesNodeId.value
  if (!id) return

  docStore.setNodeHyperlink(id, nodeId)
  linkDraft.value = nodeHyperlink(docStore.doc.id, nodeId)
  linkError.value = ''
  pickerOpen.value = false
}

async function onPreviewLink(href: string) {
  const result = await openLink(href)
  if (result === 'missing') linkError.value = 'missing'
  else if (result === 'invalid') linkError.value = 'invalid'
  else if (result === 'error') linkError.value = 'open-failed'
}

onBeforeUnmount(() => {
  commitNotesFor()
  commitLink()
})
</script>

<template>
  <div :class="embedded ? 'space-y-5' : 'space-y-5 p-3'" data-notes-panel>
    <p
      v-if="!embedded && docStore.hasMultiSelection"
      class="py-6 text-center text-xs text-muted-foreground"
      data-notes-multi
    >
      {{ t('inspector.multiNotes') }}
    </p>
    <p v-else-if="!embedded && !selected" class="py-6 text-center text-xs text-muted-foreground">
      {{ t('inspector.noSelection') }}
    </p>

    <template v-else>
      <section class="space-y-2" data-notes-link-section>
        <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {{ t('notes.link.title') }}
        </h3>

        <div
          v-if="hasNodeLink && nodeLinkTarget"
          class="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
          data-notes-link-node
        >
          <Link2 class="size-3.5 shrink-0 text-sky-500" />
          <span class="min-w-0 flex-1 truncate text-xs">
            {{
              nodeLinkTarget.missing
                ? t('notes.link.missing')
                : t('notes.link.toNode', { name: nodeLinkTarget.title || t('topic.untitled') })
            }}
          </span>
          <button
            type="button"
            class="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-sky-600 hover:bg-accent dark:text-sky-400"
            data-notes-link-open
            @click="openCurrentLink"
          >
            {{ t('notes.link.open') }}
          </button>
          <button
            type="button"
            class="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
            :aria-label="t('notes.link.clear')"
            :title="t('notes.link.clear')"
            data-notes-link-clear
            @click="clearLink"
          >
            <X class="size-3" />
          </button>
        </div>

        <div v-else class="flex items-center gap-1">
          <input
            ref="linkInput"
            v-model="linkDraft"
            type="text"
            class="h-7 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
            :placeholder="t('notes.link.placeholder')"
            :aria-label="t('notes.link.title')"
            spellcheck="false"
            data-notes-link-input
            @blur="commitLink"
            @keydown="onLinkKeydown"
          />
          <button
            type="button"
            class="flex size-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
            :title="t('notes.link.open')"
            :aria-label="t('notes.link.open')"
            :disabled="!editedNode?.hyperlink"
            data-notes-link-open
            @click="openCurrentLink"
          >
            <ExternalLink class="size-3.5" />
          </button>
          <button
            type="button"
            class="flex size-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
            :title="t('notes.link.clear')"
            :aria-label="t('notes.link.clear')"
            :disabled="!editedNode?.hyperlink"
            data-notes-link-clear
            @click="clearLink"
          >
            <X class="size-3.5" />
          </button>
        </div>

        <button
          type="button"
          class="flex w-full items-center justify-center gap-1.5 rounded-md border border-border py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          data-notes-pick-link
          @click="pickerOpen = true"
        >
          <Search class="size-3.5" />
          {{ t('notes.link.pick') }}
        </button>

        <p v-if="linkError" class="text-[11px] text-red-500" data-notes-error>
          {{ t(linkErrorKey) }}
        </p>
      </section>

      <section class="space-y-2" data-notes-editor-section>
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {{ t('notes.title') }}
          </h3>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="rounded px-1.5 py-0.5 text-[11px] transition-colors"
              :class="
                !preview
                  ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-100'
                  : 'text-muted-foreground hover:bg-accent'
              "
              data-notes-edit-toggle
              @click="preview = false"
            >
              {{ t('notes.edit') }}
            </button>
            <button
              type="button"
              class="rounded px-1.5 py-0.5 text-[11px] transition-colors"
              :class="
                preview
                  ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-100'
                  : 'text-muted-foreground hover:bg-accent'
              "
              data-notes-preview-toggle
              @click="togglePreview"
            >
              {{ t('notes.preview') }}
            </button>
          </div>
        </div>

        <textarea
          v-if="!preview"
          ref="notesRef"
          v-model="draftNotes"
          class="min-h-40 w-full resize-y rounded-md border border-border bg-background p-2 text-xs leading-relaxed text-foreground outline-none focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
          :placeholder="t('notes.placeholder')"
          spellcheck="false"
          data-notes-input
          @keydown="onNotesKeydown"
          @blur="commitNotesFor()"
        ></textarea>

        <div
          v-else
          class="min-h-40 rounded-md border border-border bg-background p-2"
          data-notes-preview
        >
          <NoteMarkdown :source="draftNotes" @open-link="onPreviewLink" />
        </div>

        <div class="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
          <span>{{ t('notes.markdownHint') }}</span>
          <span data-notes-char-count>{{ t('notes.charCount', { count: draftNotes.length }) }}</span>
        </div>
      </section>

      <NodePickerDialog
        :open="pickerOpen"
        :exclude-id="editedNode?.id"
        @close="pickerOpen = false"
        @select="pickNode"
      />
    </template>
  </div>
</template>
