import type { MessageKey } from '@/i18n/messages'

export interface ShortcutItem {
  keys: string
  descriptionKey: MessageKey
}

export interface ShortcutGroup {
  titleKey: MessageKey
  items: ShortcutItem[]
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    titleKey: 'shortcuts.file',
    items: [
      { keys: 'Ctrl + N', descriptionKey: 'shortcuts.newDocument' },
      { keys: 'Ctrl + O', descriptionKey: 'shortcuts.openDocument' },
      { keys: 'Ctrl + S', descriptionKey: 'shortcuts.saveDocument' },
      { keys: 'Ctrl + Shift + S', descriptionKey: 'shortcuts.saveAsDocument' },
    ],
  },
  {
    titleKey: 'shortcuts.nodes',
    items: [
      { keys: 'Tab', descriptionKey: 'shortcuts.newChild' },
      { keys: 'Enter', descriptionKey: 'shortcuts.newSibling' },
      { keys: 'F2 / Double-click', descriptionKey: 'shortcuts.edit' },
      { keys: 'Delete / Backspace', descriptionKey: 'shortcuts.delete' },
      { keys: 'Space', descriptionKey: 'shortcuts.collapse' },
      { keys: 'Alt + Arrow keys', descriptionKey: 'shortcuts.reorder' },
      { keys: 'Drag topic', descriptionKey: 'shortcuts.drag' },
      { keys: 'Ctrl + A', descriptionKey: 'shortcuts.selectAll' },
      { keys: 'Ctrl/Cmd + Click', descriptionKey: 'shortcuts.toggleSelect' },
      { keys: 'Shift + Click', descriptionKey: 'shortcuts.rangeSelect' },
      { keys: 'Shift + Drag', descriptionKey: 'shortcuts.marquee' },
    ],
  },
  {
    titleKey: 'shortcuts.clipboard',
    items: [
      { keys: 'Ctrl + C', descriptionKey: 'shortcuts.copy' },
      { keys: 'Ctrl + X', descriptionKey: 'shortcuts.cut' },
      { keys: 'Ctrl + V', descriptionKey: 'shortcuts.paste' },
      { keys: 'Ctrl + D', descriptionKey: 'shortcuts.duplicate' },
      { keys: 'Alt + Drag', descriptionKey: 'shortcuts.copyDrag' },
    ],
  },
  {
    titleKey: 'shortcuts.search',
    items: [
      { keys: 'Ctrl + F', descriptionKey: 'shortcuts.find' },
      { keys: 'Ctrl + H', descriptionKey: 'shortcuts.replace' },
      { keys: 'Enter / Shift + Enter', descriptionKey: 'shortcuts.nextMatch' },
    ],
  },
  {
    titleKey: 'shortcuts.navigation',
    items: [
      { keys: 'Arrow keys', descriptionKey: 'shortcuts.navigate' },
      { keys: 'Esc', descriptionKey: 'shortcuts.escape' },
    ],
  },
  {
    titleKey: 'shortcuts.presentation',
    items: [
      { keys: 'F5', descriptionKey: 'shortcuts.startPresentation' },
      { keys: 'Space / →', descriptionKey: 'shortcuts.nextLevel' },
      { keys: '←', descriptionKey: 'shortcuts.prevLevel' },
      { keys: '↑ / ↓', descriptionKey: 'shortcuts.focusTopic' },
      { keys: 'L', descriptionKey: 'shortcuts.laser' },
      { keys: 'Esc / Shift + F5', descriptionKey: 'shortcuts.exitPresentation' },
    ],
  },
  {
    titleKey: 'shortcuts.canvas',
    items: [
      { keys: 'Drag background', descriptionKey: 'shortcuts.pan' },
      { keys: 'Wheel', descriptionKey: 'shortcuts.wheel' },
      { keys: 'Ctrl + Wheel', descriptionKey: 'shortcuts.zoomPointer' },
      { keys: 'Ctrl + 0', descriptionKey: 'shortcuts.fit' },
      { keys: 'Ctrl + = / Ctrl + -', descriptionKey: 'shortcuts.zoom' },
    ],
  },
  {
    titleKey: 'shortcuts.sheets',
    items: [{ keys: 'Ctrl + PageUp / Ctrl + PageDown', descriptionKey: 'shortcuts.switchSheet' }],
  },
  {
    titleKey: 'shortcuts.history',
    items: [
      { keys: 'Ctrl + Z', descriptionKey: 'shortcuts.undo' },
      { keys: 'Ctrl + Shift + Z / Ctrl + Y', descriptionKey: 'shortcuts.redo' },
      { keys: '? / Ctrl + /', descriptionKey: 'shortcuts.panel' },
    ],
  },
]
