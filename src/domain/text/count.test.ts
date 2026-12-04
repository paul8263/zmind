// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'

import { countMarkdownWords, countSheetStats, countWords } from './count'

describe('word count', () => {
  it('counts Latin words and numbers', () => {
    expect(countWords('Hello world')).toBe(2)
    expect(countWords('Hello, world!')).toBe(2)
    expect(countWords('Release 1.1.1')).toBe(4)
  })

  it('counts CJK characters individually', () => {
    expect(countWords('你好世界')).toBe(4)
    expect(countWords('你好 world 2026')).toBe(4)
  })

  it('ignores punctuation and whitespace', () => {
    expect(countWords('  ——  ')).toBe(0)
    expect(countWords('a-b')).toBe(2)
  })

  it('strips Markdown syntax before counting notes', () => {
    expect(countMarkdownWords('**bold** and _italic_')).toBe(3)
    expect(countMarkdownWords('[link](https://example.com) text')).toBe(2)
    expect(countMarkdownWords('```\ncode\n```')).toBe(0)
    expect(countMarkdownWords('`inline` code')).toBe(2)
  })
})

describe('sheet stats', () => {
  function makeSheet() {
    const sheet = createBlankSheet('Stats', 'Root')
    const first = createTopic('First topic')
    first.notes = 'One note'
    const second = createTopic('Second')
    second.children.push(createTopic('Nested'))
    sheet.root.children.push(first, second)
    return { sheet, first, second }
  }

  it('counts every topic regardless of collapse state', () => {
    const { sheet, second } = makeSheet()
    second.collapsed = true

    const stats = countSheetStats(sheet)

    expect(stats.topics).toBe(4)
    expect(stats.words).toBe(7)
  })

  it('counts selected topics once', () => {
    const { sheet, first, second } = makeSheet()

    const stats = countSheetStats(sheet, [first.id, second.id, first.id])

    expect(stats.selectedTopics).toBe(2)
    expect(stats.selectedWords).toBe(5)
  })
})
