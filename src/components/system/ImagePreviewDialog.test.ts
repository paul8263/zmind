import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useUiStore } from '@/stores/ui'

import ImagePreviewDialog from './ImagePreviewDialog.vue'

const IMAGE_SRC = 'data:image/png;base64,AAAA'

describe('ImagePreviewDialog', () => {
  let pinia: ReturnType<typeof createPinia>
  let wrapper: ReturnType<typeof mount> | null = null

  beforeEach(() => {
    localStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
    document.body.innerHTML = ''
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    document.body.innerHTML = ''
  })

  function mountDialog() {
    wrapper = mount(ImagePreviewDialog, {
      global: { plugins: [pinia] },
      attachTo: document.body,
    })
    return wrapper
  }

  it('shows the image and closes from the close button', async () => {
    const uiStore = useUiStore()
    uiStore.openImagePreview({ src: IMAGE_SRC, width: 100, height: 80 })
    mountDialog()
    await nextTick()

    const image = document.body.querySelector('[data-image-preview-image]')
    expect(image).not.toBeNull()
    expect(image?.getAttribute('src')).toBe(IMAGE_SRC)
    expect(document.body.querySelector('[data-image-preview-dialog]')).not.toBeNull()

    const close = document.body.querySelector<HTMLButtonElement>('[data-image-preview-close]')
    close?.click()
    await nextTick()

    expect(uiStore.imagePreview).toBeNull()
    expect(document.body.querySelector('[data-image-preview-dialog]')).toBeNull()
  })

  it('closes on Escape', async () => {
    const uiStore = useUiStore()
    uiStore.openImagePreview({ src: IMAGE_SRC, width: 100, height: 80 })
    mountDialog()
    await nextTick()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()

    expect(uiStore.imagePreview).toBeNull()
  })

  it('closes when the backdrop is clicked', async () => {
    const uiStore = useUiStore()
    uiStore.openImagePreview({ src: IMAGE_SRC, width: 100, height: 80 })
    mountDialog()
    await nextTick()

    const stage = document.body.querySelector('[data-image-preview-stage]')
    stage?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
    await nextTick()

    expect(uiStore.imagePreview).toBeNull()
  })

  it('zooms with the wheel and resets on double click', async () => {
    const uiStore = useUiStore()
    uiStore.openImagePreview({ src: IMAGE_SRC, width: 100, height: 80 })
    mountDialog()
    await nextTick()

    const dialog = document.body.querySelector('[data-image-preview-dialog]')
    const image = document.body.querySelector<HTMLImageElement>('[data-image-preview-image]')
    expect(dialog).not.toBeNull()
    expect(image).not.toBeNull()

    dialog?.dispatchEvent(
      new WheelEvent('wheel', {
        deltaY: -120,
        clientX: 300,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    )
    await nextTick()

    expect(image?.style.transform).toMatch(/scale\(1\.[0-9]+\)/)

    image?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await nextTick()

    expect(image?.style.transform).toContain('scale(1)')
    expect(image?.style.transform).toContain('translate3d(0px, 0px, 0px)')
  })

  it('pans the image with pointer drag', async () => {
    const uiStore = useUiStore()
    uiStore.openImagePreview({ src: IMAGE_SRC, width: 100, height: 80 })
    mountDialog()
    await nextTick()

    const stage = document.body.querySelector<HTMLDivElement>('[data-image-preview-stage]')
    const image = document.body.querySelector<HTMLImageElement>('[data-image-preview-image]')
    expect(stage).not.toBeNull()
    expect(image).not.toBeNull()
    if (!stage || !image) throw new Error('missing preview elements')

    Object.defineProperty(image, 'offsetWidth', { configurable: true, value: 100 })
    Object.defineProperty(image, 'offsetHeight', { configurable: true, value: 80 })
    Object.defineProperty(stage, 'clientWidth', { configurable: true, value: 500 })
    Object.defineProperty(stage, 'clientHeight', { configurable: true, value: 400 })

    image.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }),
    )
    image.dispatchEvent(
      new MouseEvent('pointermove', { bubbles: true, button: 0, clientX: 160, clientY: 140 }),
    )
    await nextTick()

    expect(image.style.transform).toContain('translate3d(60px, 40px, 0px)')
  })
})
