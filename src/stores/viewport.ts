import { defineStore } from 'pinia'

export const MIN_SCALE = 0.2
export const MAX_SCALE = 3

interface ViewportTarget {
  x: number
  y: number
  scale: number
}

let animationFrame: number | null = null
let animationDone: (() => void) | null = null

function cancelViewportAnimation(notify = true) {
  if (animationFrame !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(animationFrame)
  }
  animationFrame = null
  const done = animationDone
  animationDone = null
  if (notify) done?.()
}

export const useViewportStore = defineStore('viewport', {
  state: () => ({
    x: 0,
    y: 0,
    scale: 1,
    views: {} as Record<string, { x: number; y: number; scale: number }>,
  }),
  actions: {
    remember(sheetId: string) {
      this.views[sheetId] = { x: this.x, y: this.y, scale: this.scale }
    },
    recall(sheetId: string): boolean {
      const view = this.views[sheetId]
      if (!view) return false

      this.x = view.x
      this.y = view.y
      this.scale = view.scale
      return true
    },
    set(x: number, y: number, scale: number) {
      cancelViewportAnimation()
      this.x = x
      this.y = y
      this.scale = scale
    },
    panBy(dx: number, dy: number) {
      cancelViewportAnimation()
      this.x += dx
      this.y += dy
    },
    zoomAt(px: number, py: number, factor: number) {
      cancelViewportAnimation()
      const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, this.scale * factor))
      if (nextScale === this.scale) return

      const worldX = (px - this.x) / this.scale
      const worldY = (py - this.y) / this.scale

      this.scale = nextScale
      this.x = px - worldX * nextScale
      this.y = py - worldY * nextScale
    },
    animateTo(target: ViewportTarget, duration = 320, onDone?: () => void) {
      if (typeof requestAnimationFrame !== 'function') {
        this.set(target.x, target.y, target.scale)
        onDone?.()
        return
      }

      cancelViewportAnimation(false)
      const start = { x: this.x, y: this.y, scale: this.scale }
      const startedAt = performance.now()
      const total = Math.max(1, Number.isFinite(duration) ? duration : 1)
      animationDone = onDone ?? null

      const tick = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / total)
        const eased = 1 - Math.pow(1 - progress, 3)

        this.x = start.x + (target.x - start.x) * eased
        this.y = start.y + (target.y - start.y) * eased
        this.scale = start.scale + (target.scale - start.scale) * eased

        if (progress < 1) {
          animationFrame = requestAnimationFrame(tick)
          return
        }

        animationFrame = null
        const done = animationDone
        animationDone = null
        done?.()
      }

      animationFrame = requestAnimationFrame(tick)
    },
    cancelAnimation() {
      cancelViewportAnimation()
    },
    reset() {
      cancelViewportAnimation()
      this.x = 0
      this.y = 0
      this.scale = 1
    },
  },
})
