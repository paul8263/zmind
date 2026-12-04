import { afterEach, describe, expect, it } from 'vitest'

import { isEditableContextTarget, shouldSuppressContextMenu } from './contextMenu'

describe('context menu guard', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('suppresses the default menu on blank chrome', () => {
    document.body.innerHTML = '<div><button>Action</button><span>Label</span></div>'
    const target = document.querySelector('span')

    expect(shouldSuppressContextMenu({ defaultPrevented: false, target })).toBe(true)
  })

  it('keeps the native menu for editable fields', () => {
    document.body.innerHTML = '<input /><textarea></textarea><div contenteditable="true"></div>'
    const input = document.querySelector('input')
    const textarea = document.querySelector('textarea')
    const editable = document.querySelector('[contenteditable="true"]')

    for (const target of [input, textarea, editable]) {
      expect(isEditableContextTarget(target)).toBe(true)
      expect(shouldSuppressContextMenu({ defaultPrevented: false, target })).toBe(false)
    }
  })

  it('leaves targets handled by a custom menu alone', () => {
    document.body.innerHTML = '<div></div>'
    const target = document.querySelector('div')

    expect(shouldSuppressContextMenu({ defaultPrevented: true, target })).toBe(false)
  })
})
