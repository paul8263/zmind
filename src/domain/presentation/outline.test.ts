import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import type { MindMapSheet } from '@/domain/model/types'

import { presentationOutlineToMarkdown } from './outline'
import { buildBranchWalkSteps } from './script'

const labels = {
  title: (title: string) => `演示大纲：${title}`,
  meta: (count: number) => `共 ${count} 步 · 由 Zmind 生成`,
  step: (index: number, depth: number) => `第 ${index} 步 · 第 ${depth} 层`,
  stepRoot: (index: number) => `第 ${index} 步 · 中心主题`,
  expand: (title: string) => `展开：${title}`,
  focus: (title: string) => `焦点：${title}`,
  path: (path: string) => `路径：${path}`,
  revealed: '本步展开：',
  notes: '备注：',
  expandedNotes: '展开备注：',
}

function makeSheet(): MindMapSheet {
  const sheet = createBlankSheet('Demo', 'Root')
  const a = createTopic('A')
  const a1 = createTopic('A1')
  const a2 = createTopic('A2')
  const b = createTopic('B')
  const b1 = createTopic('B1')

  a.notes = 'A parent note'
  a1.notes = 'Line one\nLine two'
  a1.markers = [{ type: 'priority', value: '1' }]
  a2.notes = 'A2 note'
  a.children.push(a1, a2)
  b.children.push(b1)
  sheet.root.children.push(a, b)
  return sheet
}

describe('presentation outline', () => {
  it('renders the branch walk with focus, revealed topics and notes', () => {
    const sheet = makeSheet()
    const markdown = presentationOutlineToMarkdown(sheet, buildBranchWalkSteps(sheet), {
      fallbackTitle: 'Untitled',
      markerText: (marker) => `P${marker.value}`,
      labels,
    })

    expect(markdown).toContain('# 演示大纲：Root')
    expect(markdown).toContain('> 共 6 步 · 由 Zmind 生成')
    expect(markdown).toContain('## 第 1 步 · 中心主题')
    expect(markdown).toContain('- 焦点：Root')
    expect(markdown).toContain('## 第 2 步 · 第 1 层')
    expect(markdown).toContain('- 展开：Root')
    expect(markdown).toContain('- 焦点：A')
    expect(markdown).toContain('- 路径：Root > A')
    expect(markdown).toContain('## 第 3 步 · 第 2 层')
    expect(markdown).toContain('- 展开：A')
    expect(markdown).toContain('- 焦点：A1 [P1]')
    expect(markdown).toContain('- 路径：Root > A > A1')
    expect(markdown).toContain('- 展开备注：')
    expect(markdown).toContain('  > A parent note')
    expect(markdown).toContain('  - A1 [P1]')
    expect(markdown).toContain('    备注：')
    expect(markdown).toContain('    > Line one')
    expect(markdown).toContain('    > Line two')
    expect(markdown).toContain('## 第 4 步 · 第 2 层')
    expect(markdown).toContain('- 焦点：A2')
    expect(markdown).toContain('- 路径：Root > A > A2')
    expect(markdown).toContain('  > A2 note')
  })

  it('uses the fallback title and escapes newlines', () => {
    const sheet = createBlankSheet('Demo', '')
    const child = createTopic('Line\nBreak')
    sheet.root.children.push(child)

    const markdown = presentationOutlineToMarkdown(sheet, buildBranchWalkSteps(sheet), {
      fallbackTitle: 'Untitled',
      labels,
    })

    expect(markdown).toContain('# 演示大纲：Untitled')
    expect(markdown).toContain('Line<br>Break')
  })

  it('handles a root-only sheet', () => {
    const sheet = createBlankSheet('Demo', 'Root')
    const markdown = presentationOutlineToMarkdown(sheet, buildBranchWalkSteps(sheet), {
      fallbackTitle: 'Untitled',
      labels,
    })

    expect(markdown).toContain('# 演示大纲：Root')
    expect(markdown).toContain('> 共 1 步 · 由 Zmind 生成')
    expect(markdown).toContain('## 第 1 步 · 中心主题')
    expect(markdown).toContain('- 焦点：Root')
  })
})
