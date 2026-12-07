import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import type { MindMapSheet } from '@/domain/model/types'

import { presentationOutlineToMarkdown } from './outline'
import { buildPresentationSteps } from './script'

const labels = {
  title: (title: string) => `演示大纲：${title}`,
  meta: (count: number) => `共 ${count} 步 · 由 Zmind 生成`,
  step: (index: number, depth: number) => `第 ${index} 步 · 第 ${depth} 层`,
  focus: (title: string) => `焦点：${title}`,
  revealed: '本步展开：',
  notes: '备注：',
}

function makeSheet(): MindMapSheet {
  const sheet = createBlankSheet('Demo', 'Root')
  const a = createTopic('A')
  const a1 = createTopic('A1')
  const b = createTopic('B')
  a1.notes = 'Line one\nLine two'
  a1.markers = [{ type: 'priority', value: '1' }]
  a.children.push(a1)
  sheet.root.children.push(a, b)
  return sheet
}

describe('presentation outline', () => {
  it('renders one section per step with focus, revealed topics and notes', () => {
    const sheet = makeSheet()
    const markdown = presentationOutlineToMarkdown(sheet, buildPresentationSteps(sheet), {
      fallbackTitle: 'Untitled',
      markerText: (marker) => `P${marker.value}`,
      labels,
    })

    expect(markdown).toContain('# 演示大纲：Root')
    expect(markdown).toContain('> 共 3 步 · 由 Zmind 生成')
    expect(markdown).toContain('## 第 1 步 · 第 0 层')
    expect(markdown).toContain('- 焦点：Root')
    expect(markdown).toContain('## 第 2 步 · 第 1 层')
    expect(markdown).toContain('## 第 3 步 · 第 2 层')
    expect(markdown).toContain('  - A1 [P1]')
    expect(markdown).toContain('    备注：')
    expect(markdown).toContain('    > Line one')
    expect(markdown).toContain('    > Line two')
  })

  it('uses the fallback title and escapes newlines', () => {
    const sheet = createBlankSheet('Demo', '')
    const child = createTopic('Line\nBreak')
    sheet.root.children.push(child)

    const markdown = presentationOutlineToMarkdown(sheet, buildPresentationSteps(sheet), {
      fallbackTitle: 'Untitled',
      labels,
    })

    expect(markdown).toContain('# 演示大纲：Untitled')
    expect(markdown).toContain('Line<br>Break')
  })

  it('handles a root-only sheet', () => {
    const sheet = createBlankSheet('Demo', 'Root')
    const markdown = presentationOutlineToMarkdown(sheet, buildPresentationSteps(sheet), {
      fallbackTitle: 'Untitled',
      labels,
    })

    expect(markdown).toContain('# 演示大纲：Root')
    expect(markdown).toContain('> 共 1 步 · 由 Zmind 生成')
    expect(markdown).toContain('- 焦点：Root')
  })
})
