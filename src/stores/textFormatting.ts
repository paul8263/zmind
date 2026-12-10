import type { Editor } from '@tiptap/vue-3'
import { defineStore } from 'pinia'
import { markRaw } from 'vue'

let activeEditor: Editor | null = null

export type TriState = boolean | 'mixed'

export const useTextFormattingStore = defineStore('textFormatting', {
  state: () => ({
    hasSelection: false,
    bold: false as TriState,
    italic: false as TriState,
    underline: false as TriState,
    strike: false as TriState,
    color: null as string | null | 'mixed',
    fontSize: null as number | null | 'mixed',
  }),
  getters: {
    active: (state) => Boolean(activeEditor && state.hasSelection),
  },
  actions: {
    attach(editor: Editor) {
      activeEditor = markRaw(editor)
      this.sync()
    },
    detach(editor?: Editor) {
      if (editor && activeEditor !== editor) return
      activeEditor = null
      this.hasSelection = false
      this.bold = false
      this.italic = false
      this.underline = false
      this.strike = false
      this.color = null
      this.fontSize = null
    },
    sync() {
      const editor = activeEditor
      const selection = editor?.state.selection
      if (!editor || !selection || selection.empty) {
        this.hasSelection = false
        return
      }

      const bold = new Set<boolean>()
      const italic = new Set<boolean>()
      const underline = new Set<boolean>()
      const strike = new Set<boolean>()
      const colors = new Set<string | null>()
      const sizes = new Set<number | null>()

      editor.state.doc.nodesBetween(selection.from, selection.to, (node) => {
        if (!node.isText) return
        const marks = node.marks
        bold.add(marks.some((mark) => mark.type.name === 'bold'))
        italic.add(marks.some((mark) => mark.type.name === 'italic'))
        underline.add(marks.some((mark) => mark.type.name === 'underline'))
        strike.add(marks.some((mark) => mark.type.name === 'strike'))
        const textStyle = marks.find((mark) => mark.type.name === 'textStyle')
        const color = textStyle?.attrs.color
        colors.add(typeof color === 'string' && color ? color : null)
        const size = Number.parseFloat(String(textStyle?.attrs.fontSize ?? ''))
        sizes.add(Number.isFinite(size) && size > 0 ? size : null)
      })

      const tri = (values: Set<boolean>): TriState => (values.size > 1 ? 'mixed' : values.has(true))
      const mixed = <T>(values: Set<T>): T | 'mixed' =>
        values.size > 1 ? 'mixed' : (values.values().next().value as T)

      this.hasSelection = bold.size > 0 || italic.size > 0
      this.bold = tri(bold)
      this.italic = tri(italic)
      this.underline = tri(underline)
      this.strike = tri(strike)
      this.color = mixed(colors)
      this.fontSize = mixed(sizes)
    },
    toggle(mark: 'bold' | 'italic' | 'underline' | 'strike') {
      const editor = activeEditor
      if (!editor || !this.hasSelection) return

      const chain = editor.chain().focus()
      if (mark === 'bold') chain.toggleBold().run()
      else if (mark === 'italic') chain.toggleItalic().run()
      else if (mark === 'underline') chain.toggleUnderline().run()
      else chain.toggleStrike().run()
      this.sync()
    },
    setColor(color: string) {
      const editor = activeEditor
      if (!editor || !this.hasSelection) return

      editor.chain().focus().setColor(color).run()
      this.sync()
    },
    clearColor() {
      const editor = activeEditor
      if (!editor || !this.hasSelection) return

      editor.chain().focus().unsetColor().run()
      this.sync()
    },
    setFontSize(size: number) {
      const editor = activeEditor
      if (!editor || !this.hasSelection) return

      editor.chain().focus().setFontSize(`${size}px`).run()
      this.sync()
    },
    clearFontSize() {
      const editor = activeEditor
      if (!editor || !this.hasSelection) return

      editor.chain().focus().unsetFontSize().run()
      this.sync()
    },
    clearFormatting() {
      const editor = activeEditor
      if (!editor || !this.hasSelection) return

      editor.chain().focus().unsetAllMarks().run()
      this.sync()
    },
  },
})
