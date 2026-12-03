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

    const dialog = document.body.querySelector('[data-image-preview-dialog]')
    dialog?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
    await nextTick()

    expect(uiStore.imagePreview).toBeNull()
  })
})
