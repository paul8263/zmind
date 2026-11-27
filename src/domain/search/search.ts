import type { Marker, TopicNode } from '@/domain/model/types'

export type SearchField = 'title' | 'notes' | 'markers'

export interface TextRange {
  start: number
  end: number
}

export interface SearchMatch {
  nodeId: string
  title: string
  fields: SearchField[]
  titleRanges: TextRange[]
  noteSnippet?: string
  noteSnippetRanges?: TextRange[]
}

export interface SearchOptions {
  fields?: SearchField[]
  markerLabel?: (marker: Marker) => string
}

const ALL_FIELDS: SearchField[] = ['title', 'notes', 'markers']

export function tokenizeQuery(query: string): string[] {
  return query.trim().split(/\s+/).filter(Boolean)
}

function lower(value: string): string {
  return value.toLowerCase()
}

function matchesAll(text: string, tokens: string[]): boolean {
  const value = lower(text)
  return tokens.every((token) => value.includes(lower(token)))
}

function mergeRanges(ranges: TextRange[]): TextRange[] {
  if (ranges.length <= 1) return ranges

  const sorted = [...ranges].sort((a, b) => a.start - b.start || b.end - a.end)
  const merged: TextRange[] = []

  for (const range of sorted) {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
  }

  return merged
}

export function findAllRanges(text: string, tokens: string[]): TextRange[] {
  const value = lower(text)
  const ranges: TextRange[] = []

  for (const token of tokens) {
    const needle = lower(token)
    if (!needle) continue

    let index = value.indexOf(needle)
    while (index >= 0) {
      ranges.push({ start: index, end: index + needle.length })
      index = value.indexOf(needle, index + Math.max(1, needle.length))
    }
  }

  return mergeRanges(ranges)
}

function buildNoteSnippet(
  notes: string,
  tokens: string[],
  maxLength = 80,
): { text: string; ranges: TextRange[] } | undefined {
  const lines = notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length === 0) return undefined

  const line =
    lines.find((item) => matchesAll(item, tokens)) ??
    lines.find((item) => tokens.some((token) => lower(item).includes(lower(token)))) ??
    lines[0]

  let firstIndex = -1
  for (const token of tokens) {
    const index = lower(line).indexOf(lower(token))
    if (index >= 0 && (firstIndex < 0 || index < firstIndex)) firstIndex = index
  }

  let start = 0
  if (line.length > maxLength) {
    start = Math.max(0, Math.min(line.length - maxLength, Math.max(0, firstIndex) - 20))
  }
  const end = Math.min(line.length, start + maxLength)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < line.length ? '…' : ''
  const snippet = `${prefix}${line.slice(start, end)}${suffix}`
  const offset = prefix.length - start
  const ranges = findAllRanges(line, tokens)
    .filter((range) => range.end > start && range.start < end)
    .map((range) => ({
      start: Math.max(0, range.start + offset),
      end: Math.min(snippet.length, range.end + offset),
    }))
    .filter((range) => range.end > range.start)

  return { text: snippet, ranges }
}

export function searchTopicTree(
  root: TopicNode,
  query: string,
  options: SearchOptions = {},
): SearchMatch[] {
  const tokens = tokenizeQuery(query)
  if (tokens.length === 0) return []

  const fields = options.fields ?? ALL_FIELDS
  const results: SearchMatch[] = []

  const walk = (node: TopicNode) => {
    const matchedFields: SearchField[] = []
    let titleRanges: TextRange[] = []
    let noteSnippet: string | undefined
    let noteSnippetRanges: TextRange[] | undefined

    if (fields.includes('title') && matchesAll(node.title, tokens)) {
      matchedFields.push('title')
      titleRanges = findAllRanges(node.title, tokens)
    }

    if (fields.includes('notes') && node.notes?.trim() && matchesAll(node.notes, tokens)) {
      matchedFields.push('notes')
      const snippet = buildNoteSnippet(node.notes, tokens)
      if (snippet) {
        noteSnippet = snippet.text
        noteSnippetRanges = snippet.ranges
      }
    }

    if (
      fields.includes('markers') &&
      options.markerLabel &&
      node.markers?.length &&
      matchesAll(node.markers.map(options.markerLabel).join(' '), tokens)
    ) {
      matchedFields.push('markers')
    }

    if (matchedFields.length > 0) {
      results.push({
        nodeId: node.id,
        title: node.title,
        fields: matchedFields,
        titleRanges,
        ...(noteSnippet ? { noteSnippet, noteSnippetRanges } : {}),
      })
    }

    for (const child of node.children) walk(child)
  }

  walk(root)
  return results
}

export function replaceAllInsensitive(text: string, search: string, replacement: string): string {
  const needle = search.trim()
  if (!needle) return text

  const lowerText = lower(text)
  const lowerNeedle = lower(needle)
  let result = ''
  let index = 0

  while (true) {
    const found = lowerText.indexOf(lowerNeedle, index)
    if (found < 0) {
      result += text.slice(index)
      break
    }

    result += text.slice(index, found) + replacement
    index = found + needle.length
  }

  return result
}
