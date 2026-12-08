import { defineStore } from 'pinia'

import type { MessageKey } from '@/i18n/messages'

export type ToastKind = 'success' | 'error' | 'info'
export type ToastActionType = 'open-path' | 'reveal-path' | 'export-error'

export interface ToastAction {
  type: ToastActionType
  labelKey: MessageKey | string
  path?: string
}

export interface ToastInput {
  kind: ToastKind
  titleKey: MessageKey | string
  params?: Record<string, string | number>
  detail?: string
  actions?: ToastAction[]
  duration?: number
}

export interface Toast extends ToastInput {
  id: number
  duration: number
}

let nextId = 1
const timers = new Map<number, ReturnType<typeof setTimeout>>()

export const useToastStore = defineStore('toast', {
  state: () => ({
    items: [] as Toast[],
  }),
  actions: {
    push(input: ToastInput): number {
      const id = nextId++
      const duration = input.duration ?? (input.kind === 'error' ? 0 : 8000)
      this.items.push({ ...input, id, duration })

      if (duration > 0) {
        timers.set(
          id,
          setTimeout(() => this.dismiss(id), duration),
        )
      }

      return id
    },
    dismiss(id: number) {
      const timer = timers.get(id)
      if (timer) {
        clearTimeout(timer)
        timers.delete(id)
      }
      this.items = this.items.filter((item) => item.id !== id)
    },
    clear() {
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
      this.items = []
    },
  },
})
