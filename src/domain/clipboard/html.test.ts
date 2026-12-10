import { describe, expect, it } from 'vitest'

import { createTopic } from '@/domain/model/document'
import type { TopicNode } from '@/domain/model/types'

import { nodesToHtml, parseHtmlToTopics } from './html'

describe('clipboard HTML', () => {
  it('serializes formatted runs to HTML', () => {
    const node: TopicNode = {
      id: 'a',
      title: 'Bold red',
      titleRuns: [
        { text: 'Bold', bold: true },
        { text: ' red', color: '#ff0000', fontSize: 18 },
      ],
      children: [],
      collapsed: false,
    }

    const html = nodesToHtml([node], 'Untitled')

    expect(html).toContain('<strong>Bold</strong>')
    expect(html).toContain('color:#ff0000')
    expect(html).toContain('font-size:18px')
  })

  it('parses Word-style HTML into formatted topics', () => {
    const html =
      '<p><strong>Bold</strong> <span style="color:#ff0000;font-size:12pt">Red</span></p>' +
      '<ul><li>Parent<ul><li>Child</li></ul></li></ul>'

    const nodes = parseHtmlToTopics(html, 'Untitled')

    expect(nodes.map((node) => node.title)).toEqual(['Bold Red', 'Parent'])
    expect(nodes[0].titleRuns?.some((run) => run.bold)).toBe(true)
    expect(nodes[0].titleRuns?.some((run) => run.color === '#ff0000')).toBe(true)
    expect(nodes[1].children[0].title).toBe('Child')
  })

  it('falls back to plain text when no blocks are found', () => {
    const nodes = parseHtmlToTopics('<div>Plain text</div>', 'Untitled')

    expect(nodes).toHaveLength(1)
    expect(nodes[0].title).toBe('Plain text')
  })

  it('round-trips a formatted node through HTML', () => {
    const node = createTopic('Hello')
    node.titleRuns = [{ text: 'Hello', italic: true, underline: true }]

    const nodes = parseHtmlToTopics(nodesToHtml([node], 'Untitled'), 'Untitled')

    expect(nodes[0].title).toBe('Hello')
    expect(nodes[0].titleRuns).toEqual([{ text: 'Hello', italic: true, underline: true }])
  })
})
