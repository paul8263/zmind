import { defineStore } from 'pinia'

import type { ImageRef } from '@/domain/model/types'
import type { TaskGroupBy } from '@/domain/tasks/types'
import type { Locale } from '@/i18n/messages'

export type InspectorTab = 'style' | 'content' | 'theme' | 'markers'

export type TaskViewMode = 'list' | 'board'

export const OUTLINE_WIDTH_MIN = 200
export const OUTLINE_WIDTH_MAX = 560
export const OUTLINE_WIDTH_DEFAULT = 256

const KEYS = {
  dark: 'zmind.ui.dark',
  locale: 'zmind.ui.locale',
  outline: 'zmind.ui.outline',
  outlineWidth: 'zmind.ui.outlineWidth',
  minimap: 'zmind.ui.minimap',
  inspector: 'zmind.ui.inspector',
  onboarded: 'zmind.ui.onboarded',
  taskViewMode: 'zmind.ui.taskViewMode',
  taskGroupBy: 'zmind.ui.taskGroupBy',
}

let inspectorTabGuard: ((apply: () => void) => void) | null = null

export function registerInspectorTabGuard(guard: ((apply: () => void) => void) | null) {
  inspectorTabGuard = guard
}

function read(key: string, fallback: string): string {
  if (typeof localStorage === 'undefined') return fallback

  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: string) {
  if (typeof localStorage === 'undefined') return

  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage can be unavailable in restricted webviews; UI state still works in memory.
  }
}

export function detectLocale(languages?: readonly string[]): Locale {
  const preferred =
    languages ??
    (typeof navigator === 'undefined'
      ? []
      : navigator.language
        ? [navigator.language]
        : navigator.languages?.length
          ? navigator.languages
          : [navigator.language])
  const primary = preferred[0]
  if (!primary) return 'zh'
  return /^zh(?:[-_]|$)/i.test(primary) ? 'zh' : 'en'
}

function initialLocale(): Locale {
  const stored = read(KEYS.locale, '')
  if (stored === 'zh' || stored === 'en') return stored

  const detected = detectLocale()
  write(KEYS.locale, detected)
  return detected
}

export function clampOutlineWidth(value: number): number {
  if (!Number.isFinite(value)) return OUTLINE_WIDTH_DEFAULT
  return Math.min(OUTLINE_WIDTH_MAX, Math.max(OUTLINE_WIDTH_MIN, Math.round(value)))
}

function initialOutlineWidth(): number {
  const stored = Number.parseInt(read(KEYS.outlineWidth, ''), 10)
  return Number.isNaN(stored) ? OUTLINE_WIDTH_DEFAULT : clampOutlineWidth(stored)
}

function initialTaskViewMode(): TaskViewMode {
  return read(KEYS.taskViewMode, 'list') === 'board' ? 'board' : 'list'
}

function initialTaskGroupBy(): TaskGroupBy {
  const stored = read(KEYS.taskGroupBy, 'canvas')
  if (
    stored === 'canvas' ||
    stored === 'branch' ||
    stored === 'priority' ||
    stored === 'status' ||
    stored === 'none'
  ) {
    return stored
  }

  return 'canvas'
}

export const useUiStore = defineStore('ui', {
  state: () => ({
    darkMode: read(KEYS.dark, '0') === '1',
    locale: initialLocale(),
    outlineOpen: read(KEYS.outline, '0') === '1',
    outlineWidth: initialOutlineWidth(),
    minimapOpen: read(KEYS.minimap, '1') !== '0',
    inspectorOpen: read(KEYS.inspector, '1') !== '0',
    inspectorTab: 'style' as InspectorTab,
    taskViewOpen: false,
    taskViewMode: initialTaskViewMode(),
    taskGroupBy: initialTaskGroupBy(),
    onboardingOpen: read(KEYS.onboarded, '0') !== '1',
    aboutOpen: false,
    imagePreview: null as ImageRef | null,
  }),
  actions: {
    setDark(value: boolean) {
      this.darkMode = value
      write(KEYS.dark, value ? '1' : '0')
    },
    toggleDark() {
      this.setDark(!this.darkMode)
    },
    setLocale(locale: Locale) {
      this.locale = locale
      write(KEYS.locale, locale)
    },
    toggleLocale() {
      this.setLocale(this.locale === 'zh' ? 'en' : 'zh')
    },
    toggleOutline() {
      this.outlineOpen = !this.outlineOpen
      write(KEYS.outline, this.outlineOpen ? '1' : '0')
    },
    setOutlineWidth(width: number) {
      this.outlineWidth = clampOutlineWidth(width)
      write(KEYS.outlineWidth, String(this.outlineWidth))
    },
    toggleMinimap() {
      this.minimapOpen = !this.minimapOpen
      write(KEYS.minimap, this.minimapOpen ? '1' : '0')
    },
    toggleInspector() {
      if (this.inspectorOpen && inspectorTabGuard) {
        inspectorTabGuard(() => {
          this.inspectorOpen = false
          write(KEYS.inspector, '0')
        })
        return
      }

      this.inspectorOpen = !this.inspectorOpen
      write(KEYS.inspector, this.inspectorOpen ? '1' : '0')
    },
    setInspectorTab(tab: InspectorTab) {
      if (tab === this.inspectorTab) return

      if (inspectorTabGuard) {
        inspectorTabGuard(() => {
          this.inspectorTab = tab
        })
        return
      }

      this.inspectorTab = tab
    },
    openMarkers() {
      this.inspectorOpen = true
      this.setInspectorTab('markers')
    },
    openNotes() {
      this.inspectorOpen = true
      this.setInspectorTab('content')
    },
    toggleTaskView() {
      this.taskViewOpen = !this.taskViewOpen
    },
    openTaskView() {
      this.taskViewOpen = true
    },
    closeTaskView() {
      this.taskViewOpen = false
    },
    setTaskViewMode(mode: TaskViewMode) {
      this.taskViewMode = mode
      write(KEYS.taskViewMode, mode)
    },
    setTaskGroupBy(groupBy: TaskGroupBy) {
      this.taskGroupBy = groupBy
      write(KEYS.taskGroupBy, groupBy)
    },
    openOnboarding() {
      this.onboardingOpen = true
    },
    completeOnboarding() {
      this.onboardingOpen = false
      write(KEYS.onboarded, '1')
    },
    openAbout() {
      this.aboutOpen = true
    },
    closeAbout() {
      this.aboutOpen = false
    },
    openImagePreview(image: ImageRef) {
      this.imagePreview = image
    },
    closeImagePreview() {
      this.imagePreview = null
    },
  },
})
