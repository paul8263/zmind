import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { readClipboardHtml, readClipboardText, writeClipboardContent } from '@/lib/clipboard'
import { useDocumentStore } from '@/stores/document'

import { useNodeClipboard } from './useNodeClipboard'

vi.mock('@/lib/clipboard', () => ({
  readClipboardText: vi.fn(),
  readClipboardHtml: vi.fn(),
  writeClipboardContent: vi.fn(),
  writeClipboardText: vi.fn(),
}))

describe('useNodeClipboard rich text', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.mocked(readClipboardText).mockResolvedValue(null)
    vi.mocked(readClipboardHtml).mockResolvedValue(null)
    vi.mocked(writeClipboardContent).mockResolvedValue(true)
  })

  it('writes formatted HTML when copying a topic', () => {
    const docStore = useDocumentStore()
    const node = docStore.doc.root.children[0]
    node.titleRuns = [{ text: node.title, bold: true }]

    useNodeClipboard().copy(node.id)

    expect(writeClipboardContent).toHaveBeenCalled()
    const [, html] = vi.mocked(writeClipboardContent).mock.calls[0]
    expect(html).toContain('<strong>')
  })

  it('converts pasted HTML into formatted title runs', async () => {
    const docStore = useDocumentStore()
    vi.mocked(readClipboardText).mockResolvedValue('Bold text')
    vi.mocked(readClipboardHtml).mockResolvedValue('<p><strong>Bold</strong> text</p>')

    await useNodeClipboard().paste(docStore.doc.root.id)

    const child = docStore.doc.root.children[docStore.doc.root.children.length - 1]
    expect(child.title).toBe('Bold text')
    expect(child.titleRuns).toEqual([{ text: 'Bold', bold: true }, { text: ' text' }])
  })
})
