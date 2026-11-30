// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { isVisibleOnSomeMonitor } from './useWindowState'

const monitor = {
  name: 'Primary',
  position: { x: 0, y: 0 },
  size: { width: 1920, height: 1080 },
  scaleFactor: 1,
} as never

describe('window state', () => {
  it('accepts a window inside a monitor', () => {
    expect(
      isVisibleOnSomeMonitor([monitor], {
        x: 100,
        y: 100,
        width: 960,
        height: 640,
        maximized: false,
      }),
    ).toBe(true)
  })

  it('rejects a window outside every monitor', () => {
    expect(
      isVisibleOnSomeMonitor([monitor], {
        x: 5000,
        y: 5000,
        width: 960,
        height: 640,
        maximized: false,
      }),
    ).toBe(false)
  })

  it('accepts any position when monitor information is unavailable', () => {
    expect(
      isVisibleOnSomeMonitor([], {
        x: 5000,
        y: 5000,
        width: 960,
        height: 640,
        maximized: false,
      }),
    ).toBe(true)
  })
})
