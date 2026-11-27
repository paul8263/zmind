// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createTopic } from '@/domain/model/document'
import type { TopicNode } from '@/domain/model/types'

import {
  findAllRanges,
  replaceAllInsensitive,
  searchTopicTree,
  tokenizeQuery,
} from './search'

function makeTree(): TopicNode {
  const root = createTopic('Root')
  const alpha = createTopic('Alpha keyword')
  alpha.notes = 'A note with KEYWORD inside'
  alpha.markers = [{ type: 'priority', value: '1' }]

  const beta = createTopic('Beta')
  beta.collapsed = true
  const gamma = createTopic('Gamma keyword')
  gamma.notes = 'Something else'

  beta.children.push(gamma)
  root.children.push(alpha, beta)
  return root
}

const markerLabel = () => '优先级 1'

describe('search', () => {
  it('tokenizes whitespace-separated queries', () => {
    expect(tokenizeQuery('  alpha   keyword ')).toEqual(['alpha', 'keyword'])
    expect(tokenizeQuery('   ')).toEqual([])
  })

  it('finds title matches and highlights ranges', () => {
    const matches = searchTopicTree(makeTree(), 'keyword')

    expect(matches.map((match) => match.title)).toEqual(['Alpha keyword', 'Gamma keyword'])
    expect(matches[0].fields).toEqual(['title', 'notes'])
    expect(matches[0].titleRanges).toEqual([{ start: 6, end: 13 }])
  })

  it('searches notes and builds a snippet', () => {
    const matches = searchTopicTree(makeTree(), 'inside')

    expect(matches).toHaveLength(1)
    expect(matches[0].fields).toEqual(['notes'])
    expect(matches[0].noteSnippet).toContain('KEYWORD')
    expect(matches[0].noteSnippetRanges?.length).toBeGreaterThan(0)
  })

  it('searches localized marker labels', () => {
    const matches = searchTopicTree(makeTree(), '优先级', { markerLabel })

    expect(matches).toHaveLength(1)
    expect(matches[0].fields).toEqual(['markers'])
  })

  it('requires all tokens to match the same field', () => {
    expect(searchTopicTree(makeTree(), 'alpha keyword')).toHaveLength(1)
    expect(searchTopicTree(makeTree(), 'alpha inside')).toHaveLength(0)
  })

  it('includes collapsed descendants', () => {
    const matches = searchTopicTree(makeTree(), 'gamma')

    expect(matches).toHaveLength(1)
    expect(matches[0].title).toBe('Gamma keyword')
  })

  it('returns no results for an empty query', () => {
    expect(searchTopicTree(makeTree(), '   ')).toEqual([])
  })

  it('merges overlapping ranges', () => {
    expect(findAllRanges('aaaa', ['aa', 'aa'])).toEqual([{ start: 0, end: 4 }])
  })

  it('replaces case-insensitively', () => {
    expect(replaceAllInsensitive('Alpha alpha ALPHA', 'alpha', 'x')).toBe('x x x')
    expect(replaceAllInsensitive('abc', '', 'x')).toBe('abc')
  })
})
