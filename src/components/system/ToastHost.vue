<script setup lang="ts">
import { CheckCircle2, Info, X, XCircle } from '@lucide/vue'
import { useI18n } from '@/i18n'
import { isDesktop, openExportPath, revealExportPath } from '@/lib/fileBridge'
import { useExportStore } from '@/stores/export'
import { useToastStore, type Toast, type ToastAction } from '@/stores/toast'

const toastStore = useToastStore()
const exportStore = useExportStore()
const { t } = useI18n()

function iconFor(toast: Toast) {
  if (toast.kind === 'success') return CheckCircle2
  if (toast.kind === 'error') return XCircle
  return Info
}

function toneFor(toast: Toast): string {
  if (toast.kind === 'success') return 'text-emerald-500'
  if (toast.kind === 'error') return 'text-red-500'
  return 'text-sky-500'
}

async function runAction(toast: Toast, action: ToastAction) {
  if (action.type === 'export-error') {
    exportStore.openError()
    toastStore.dismiss(toast.id)
    return
  }

  if ((action.type === 'open-path' || action.type === 'reveal-path') && action.path) {
    if (!isDesktop()) return

    try {
      if (action.type === 'open-path') await openExportPath(action.path)
      else await revealExportPath(action.path)
    } catch (error) {
      toastStore.push({
        kind: 'error',
        titleKey:
          action.type === 'reveal-path' ? 'export.toastRevealFailed' : 'export.toastOpenFailed',
        detail: error instanceof Error ? error.message : String(error),
        duration: 0,
      })
    }
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="toastStore.items.length > 0"
      class="pointer-events-none fixed bottom-16 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4"
      data-toast-host
    >
      <div
        v-for="toast in toastStore.items"
        :key="toast.id"
        class="pointer-events-auto flex w-full items-start gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-card-foreground shadow-lg"
        :data-toast="toast.id"
        :data-toast-kind="toast.kind"
        :role="toast.kind === 'error' ? 'alert' : 'status'"
      >
        <component :is="iconFor(toast)" class="mt-0.5 size-4 shrink-0" :class="toneFor(toast)" />
        <div class="min-w-0 flex-1">
          <p class="font-medium">{{ t(toast.titleKey, toast.params) }}</p>
          <p v-if="toast.detail" class="mt-0.5 break-all text-muted-foreground">
            {{ toast.detail }}
          </p>
          <div
            v-if="toast.actions?.length"
            class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"
          >
            <button
              v-for="action in toast.actions"
              :key="action.type"
              type="button"
              class="rounded px-1 py-0.5 text-[11px] text-sky-600 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-500/10"
              :title="action.path"
              :data-toast-action-type="action.type"
              data-toast-action
              @click="runAction(toast, action)"
            >
              {{ t(action.labelKey) }}
            </button>
          </div>
        </div>
        <button
          type="button"
          class="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
          :aria-label="t('export.close')"
          data-toast-close
          @click="toastStore.dismiss(toast.id)"
        >
          <X class="size-3" />
        </button>
      </div>
    </div>
  </Teleport>
</template>
