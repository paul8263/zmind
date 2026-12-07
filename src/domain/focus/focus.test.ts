// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'

import { buildFocusSheet, resolveFocusIds } from './focus'

function makeSheet() {
  const sheet = createBlankSheet('Focus', 'Root')
  const first = createTopic('First')
  const second = createTopic('Second')
  const firstA = createTopic('First A')
  const firstB = createTopic('First B')
  const secondA = createTopic('Second A')
  first.children.push(firstA, firstB)
  second.children.push(secondA)
  sheet.root.children.push(first, second)
  return { sheet, first, second, firstA, firstB, secondA }
}

const noFilters = { markerTypes: [], priorities: [], progress: [] }

describe('resolveFocusIds', () => {
  it('keeps the selected subtree and its ancestor path', () => {
    const { sheet, first, firstA, firstB, second } = makeSheet()

    const ids = resolveFocusIds(sheet.root, {
      mode: 'branch',
      branchIds: [first.id],
      filters: noFilters,
    })

    expect(ids.has(sheet.root.id)).toBe(true)
    expect(ids.has(first.id)).toBe(true)
    expect(ids.has(firstA.id)).toBe(true)
    expect(ids.has(firstB.id)).toBe(true)
    expect(ids.has(second.id)).toBe(false)
  })

  it('unions multiple selected branches', () => {
    const { sheet, first, second, secondA } = makeSheet()

    const ids = resolveFocusIds(sheet.root, {
      mode: 'branch',
      branchIds: [first.id, second.id],
      filters: noFilters,
    })

    expect(ids.has(first.id)).toBe(true)
    expect(ids.has(second.id)).toBe(true)
    expect(ids.has(secondA.id)).toBe(true)
  })

  it('keeps matches, their descendants and ancestors', () => {
    const { sheet, first, firstA, secondA } = makeSheet()
    firstA.markers = [{ type: 'priority', color: 'red', value: '1' }]

    const ids = resolveFocusIds(sheet.root, {
      mode: 'filter',
      branchIds: [],
      filters: { ...noFilters, priorities: ['1'] },
    })

    expect(ids.has(sheet.root.id)).toBe(true)
    expect(ids.has(first.id)).toBe(true)
    expect(ids.has(firstA.id)).toBe(true)
    expect(ids.has(secondA.id)).toBe(false)
  })

  it('combines marker type, priority and progress filters with AND', () => {
    const { sheet, firstA, firstB } = makeSheet()
    firstA.markers = [
      { type: 'priority', color: 'red', value: '1' },
      { type: 'progress', value: '50' },
    ]
    firstB.markers = [{ type: 'priority', color: 'red', value: '1' }]

    const ids = resolveFocusIds(sheet.root, {
      mode: 'filter',
      branchIds: [],
      filters: { markerTypes: ['priority'], priorities: ['1'], progress: ['50'] },
    })

    expect(ids.has(firstA.id)).toBe(true)
    expect(ids.has(firstB.id)).toBe(false)
  })

  it('returns every node when no filters are set', () => {
    const { sheet } = makeSheet()

    const ids = resolveFocusIds(sheet.root, {
      mode: 'filter',
      branchIds: [],
      filters: noFilters,
    })

    expect(ids.size).toBe(6)
  })

  it('returns an empty set when nothing matches', () => {
    const { sheet } = makeSheet()

    const ids = resolveFocusIds(sheet.root, {
      mode: 'filter',
      branchIds: [],
      filters: { ...noFilters, priorities: ['7'] },
    })

    expect(ids.size).toBe(0)
  })
})

describe('buildFocusSheet', () => {
  it('prunes non-focused nodes and cleans references in compact mode', () => {
    const { sheet, first, firstA, second, secondA } = makeSheet()
    sheet.relationships = [
      { id: 'rel-in', fromId: first.id, toId: firstA.id },
      { id: 'rel-out', fromId: first.id, toId: second.id },
    ]
    sheet.boundaries = [
      { id: 'boundary-in', nodeIds: [first.id, firstA.id] },
      { id: 'boundary-out', nodeIds: [second.id, secondA.id] },
    ]
    sheet.summaries = [
      { id: 'summary-in', nodeIds: [firstA.id], title: 'Summary' },
      { id: 'summary-out', nodeIds: [secondA.id], title: 'Other' },
    ]

    const ids = resolveFocusIds(sheet.root, {
      mode: 'branch',
      branchIds: [first.id],
      filters: noFilters,
    })
    const focused = buildFocusSheet(sheet, ids, true)

    expect(focused.root.children.map((child) => child.id)).toEqual([first.id])
    expect(focused.relationships.map((relationship) => relationship.id)).toEqual(['rel-in'])
    expect(focused.boundaries.map((boundary) => boundary.id)).toEqual(['boundary-in'])
    expect(focused.summaries.map((summary) => summary.id)).toEqual(['summary-in'])
  })

  it('expands focused nodes while keeping every node in dim mode', () => {
    const { sheet, first } = makeSheet()
    first.collapsed = true

    const ids = resolveFocusIds(sheet.root, {
      mode: 'branch',
      branchIds: [first.id],
      filters: noFilters,
    })
    const focused = buildFocusSheet(sheet, ids, false)

    expect(focused.root.children).toHaveLength(2)
    expect(focused.root.children[0].collapsed).toBe(false)
  })
})
