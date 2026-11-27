// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { parseNoteMarkdown } from './markdown'

describe('note markdown', () => {
  it('parses headings, paragraphs and line breaks', () => {
    const blocks = parseNoteMarkdown('# Title\n\nFirst line\nSecond line')

    expect(blocks[0]).toMatchObject({ type: 'heading', level: 1 })
    expect(blocks[1]).toMatchObject({ type: 'paragraph' })
    expect(blocks[1].type === 'paragraph' && blocks[1].children[0]).toEqual({
      type: 'text',
      text: 'First line\nSecond line',
    })
  })

  it('parses lists, quotes and code blocks', () => {
    const blocks = parseNoteMarkdown('- one\n- two\n\n> quote\n\n```\nconst a = 1\n```')

    expect(blocks[0]).toMatchObject({ type: 'list', ordered: false })
    expect(blocks[0].type === 'list' && blocks[0].items).toHaveLength(2)
    expect(blocks[1]).toMatchObject({ type: 'quote' })
    expect(blocks[2]).toMatchObject({ type: 'code', text: 'const a = 1' })
  })

  it('parses ordered lists', () => {
    const blocks = parseNoteMarkdown('1. one\n2. two')

    expect(blocks[0]).toMatchObject({ type: 'list', ordered: true })
    expect(blocks[0].type === 'list' && blocks[0].items).toHaveLength(2)
  })

  it('parses inline formatting', () => {
    const blocks = parseNoteMarkdown('A **bold** and *italic* and `code` and ~~gone~~')
    const paragraph = blocks[0]
    if (paragraph.type !== 'paragraph') throw new Error('expected a paragraph')

    expect(paragraph.children.map((node) => node.type)).toEqual([
      'text',
      'strong',
      'text',
      'em',
      'text',
      'code',
      'text',
      'del',
    ])
  })

  it('parses safe links and marks unsafe links invalid', () => {
    const safe = parseNoteMarkdown('[Example](https://example.com)')
    const unsafe = parseNoteMarkdown('[Bad](javascript:alert(1))')
    const node = parseNoteMarkdown('[Topic](zmind://node/sheet/node)')

    expect(safe[0].type === 'paragraph' && safe[0].children[0]).toMatchObject({
      type: 'link',
      kind: 'external',
    })
    expect(unsafe[0].type === 'paragraph' && unsafe[0].children[0]).toMatchObject({
      type: 'link',
      kind: 'invalid',
    })
    expect(node[0].type === 'paragraph' && node[0].children[0]).toMatchObject({
      type: 'link',
      kind: 'node',
    })
  })

  it('keeps raw HTML as text', () => {
    const blocks = parseNoteMarkdown('<script>alert(1)</script>')

    expect(blocks[0]).toMatchObject({
      type: 'paragraph',
      children: [{ type: 'text', text: '<script>alert(1)</script>' }],
    })
  })
})
