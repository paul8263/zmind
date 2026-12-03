import type { UnlistenFn } from '@tauri-apps/api/event'
import {
  availableMonitors,
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
} from '@tauri-apps/api/window'

import { isDesktop } from '@/lib/fileBridge'

const STORAGE_KEY = 'zmind.ui.windowState.v2'
const LEGACY_STORAGE_KEY = 'zmind.ui.windowState'

export interface StoredWindowState {
  x: number
  y: number
  width: number
  height: number
  maximized: boolean
}

function readState(): StoredWindowState | null {
  if (typeof localStorage === 'undefined') return null

  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!parsed || typeof parsed !== 'object') return null

    const value = parsed as Partial<StoredWindowState>
    if (
      !Number.isFinite(value.x) ||
      !Number.isFinite(value.y) ||
      !Number.isFinite(value.width) ||
      !Number.isFinite(value.height)
    ) {
      return null
    }

    return {
      x: value.x as number,
      y: value.y as number,
      width: value.width as number,
      height: value.height as number,
      maximized: Boolean(value.maximized),
    }
  } catch {
    return null
  }
}

function saveState(state: StoredWindowState) {
  if (typeof localStorage === 'undefined') return

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Window state is a convenience; ignore storage failures.
  }
}

export function isVisibleOnSomeMonitor(
  monitors: Awaited<ReturnType<typeof availableMonitors>>,
  state: StoredWindowState,
): boolean {
  if (monitors.length === 0) return true

  return monitors.some(
    (monitor) =>
      state.x < monitor.position.x + monitor.size.width &&
      state.x + state.width > monitor.position.x &&
      state.y < monitor.position.y + monitor.size.height &&
      state.y + state.height > monitor.position.y,
  )
}

export function useWindowState() {
  let unlisten: UnlistenFn[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let lastNormal: StoredWindowState | null = null

  async function saveBounds() {
    if (stopped) return

    try {
      const window = getCurrentWindow()
      const maximized = await window.isMaximized()
      if (maximized) {
        if (lastNormal) saveState({ ...lastNormal, maximized: true })
        return
      }

      const position = await window.outerPosition()
      const size = await window.innerSize()
      lastNormal = {
        x: position.x,
        y: position.y,
        width: size.width,
        height: size.height,
        maximized: false,
      }
      saveState(lastNormal)
    } catch {
      // Ignore transient window API failures.
    }
  }

  function scheduleSave() {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      void saveBounds()
    }, 300)
  }

  async function start() {
    if (!isDesktop()) return

    try {
      const window = getCurrentWindow()
      try {
        localStorage.removeItem(LEGACY_STORAGE_KEY)
      } catch {
        // Storage may be unavailable; the legacy key is only a convenience.
      }
      const saved = readState()

      if (saved) {
        const width = Math.max(960, Math.round(saved.width))
        const height = Math.max(640, Math.round(saved.height))
        const monitors = await availableMonitors().catch(() => [])
        const visible = isVisibleOnSomeMonitor(monitors, { ...saved, width, height })

        lastNormal = { ...saved, width, height, maximized: false }
        await window.setSize(new PhysicalSize(width, height)).catch(() => undefined)
        if (visible) {
          await window.setPosition(new PhysicalPosition(saved.x, saved.y)).catch(() => undefined)
        }
        if (saved.maximized) {
          await window.maximize().catch(() => undefined)
        }
      } else {
        const position = await window.outerPosition().catch(() => null)
        const size = await window.innerSize().catch(() => null)
        if (position && size) {
          lastNormal = {
            x: position.x,
            y: position.y,
            width: size.width,
            height: size.height,
            maximized: false,
          }
        }
      }

      unlisten = await Promise.all([
        window.onResized(scheduleSave),
        window.onMoved(scheduleSave),
      ])
    } catch {
      // The app still works with the default window state.
    }
  }

  function stop() {
    stopped = true
    if (timer) clearTimeout(timer)
    timer = undefined
    for (const dispose of unlisten) dispose()
    unlisten = []
  }

  return { start, stop }
}
