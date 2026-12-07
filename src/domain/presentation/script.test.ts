import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'

import {
  buildBranchWalkSteps,
  buildPresentationSheet,
  nextBranchStep,
  prevBranchStep,
  siblingIds,
  walkOrder,
} from './script'

function makeSheet(): MindMapSheet {
  const sheet = createBlankSheet('Demo', 'Root')
  const a = createTopic('A')
  const a1 = createTopic('A1')
  const a2 = createTopic('A2')
  const b = createTopic('B')
  const b1 = createTopic('B1')
  a.children.push(a1, a2)
  b.children.push(b1)
  sheet.root.children.push(a, b)
  return sheet
}

function findTitleOrNull(root: TopicNode, title: string): TopicNode | null {
  if (root.title === title) return root
  for (const child of root.children) {
    const found = findTitleOrNull(child, title)
    if (found) return found
  }
  return null
}

function findTitle(root: TopicNode, title: string): TopicNode {
  const node = findTitleOrNull(root, title)
  if (!node) throw new Error(`Missing node ${title}`)
  return node
}

describe('presentation branch script', () => {
  it('walks the tree in pre-order', () => {
    const sheet = makeSheet()
    expect(walkOrder(sheet.root).map((node) => node.title)).toEqual([
      'Root',
      'A',
      'A1',
      'A2',
      'B',
      'B1',
    ])
  })

  it('expands only the active node and focuses its first child', () => {
    const sheet = makeSheet()
    const result = nextBranchStep(sheet, {
      activeNodeId: sheet.root.id,
      expandedIds: new Set(),
    })

    expect(result).not.toBeNull()
    expect(result?.activeNodeId).toBe(findTitle(sheet.root, 'A').id)
    expect(result?.revealedIds).toEqual([
      findTitle(sheet.root, 'A').id,
      findTitle(sheet.root, 'B').id,
    ])
    expect(result?.focusMode).toBe('reveal')
    expect(result?.expandedIds.has(sheet.root.id)).toBe(true)
    expect(result?.expandedIds.has(findTitle(sheet.root, 'A').id)).toBe(false)
  })

  it('drills into an already expanded node without revealing siblings again', () => {
    const sheet = makeSheet()
    const a = findTitle(sheet.root, 'A')
    const result = nextBranchStep(sheet, {
      activeNodeId: a.id,
      expandedIds: new Set([sheet.root.id]),
    })

    expect(result?.activeNodeId).toBe(findTitle(sheet.root, 'A1').id)
    expect(result?.revealedIds).toEqual([
      findTitle(sheet.root, 'A1').id,
      findTitle(sheet.root, 'A2').id,
    ])
    expect(result?.focusMode).toBe('reveal')
  })

  it('moves to the next sibling, then to the next branch', () => {
    const sheet = makeSheet()
    const expanded = new Set([sheet.root.id, findTitle(sheet.root, 'A').id])

    const next = nextBranchStep(sheet, {
      activeNodeId: findTitle(sheet.root, 'A1').id,
      expandedIds: expanded,
    })
    expect(next?.activeNodeId).toBe(findTitle(sheet.root, 'A2').id)
    expect(next?.revealedIds).toEqual([])
    expect(next?.focusMode).toBe('node')

    const branch = nextBranchStep(sheet, {
      activeNodeId: findTitle(sheet.root, 'A2').id,
      expandedIds: expanded,
    })
    expect(branch?.activeNodeId).toBe(findTitle(sheet.root, 'B').id)
    expect(branch?.revealedIds).toEqual([])
  })

  it('collapses the previous sibling branch when expanding a new branch', () => {
    const sheet = makeSheet()
    const a = findTitle(sheet.root, 'A')
    const b = findTitle(sheet.root, 'B')
    const a1 = findTitle(sheet.root, 'A1')

    const result = nextBranchStep(sheet, {
      activeNodeId: b.id,
      expandedIds: new Set([sheet.root.id, a.id, a1.id]),
    })

    expect(result?.activeNodeId).toBe(findTitle(sheet.root, 'B1').id)
    expect(result?.expandedIds.has(a.id)).toBe(false)
    expect(result?.expandedIds.has(a1.id)).toBe(false)
    expect(result?.expandedIds.has(sheet.root.id)).toBe(true)
    expect(result?.expandedIds.has(b.id)).toBe(true)
  })

  it('keeps sibling branches when keepExpanded is enabled', () => {
    const sheet = makeSheet()
    const a = findTitle(sheet.root, 'A')
    const b = findTitle(sheet.root, 'B')
    const a1 = findTitle(sheet.root, 'A1')

    const result = nextBranchStep(
      sheet,
      {
        activeNodeId: b.id,
        expandedIds: new Set([sheet.root.id, a.id, a1.id]),
      },
      undefined,
      { keepExpanded: true },
    )

    expect(result?.expandedIds.has(a.id)).toBe(true)
    expect(result?.expandedIds.has(a1.id)).toBe(true)
    expect(result?.expandedIds.has(b.id)).toBe(true)
  })

  it('steps back by collapsing the active node, then by focusing its parent', () => {
    const sheet = makeSheet()
    const a = findTitle(sheet.root, 'A')

    const collapsed = prevBranchStep(sheet, {
      activeNodeId: a.id,
      expandedIds: new Set([sheet.root.id, a.id]),
    })
    expect(collapsed?.activeNodeId).toBe(a.id)
    expect(collapsed?.expandedIds.has(a.id)).toBe(false)
    expect(collapsed?.focusMode).toBe('step')

    const parent = prevBranchStep(sheet, {
      activeNodeId: findTitle(sheet.root, 'A1').id,
      expandedIds: new Set([sheet.root.id, a.id]),
    })
    expect(parent?.activeNodeId).toBe(a.id)
    expect(parent?.focusMode).toBe('node')

    const a1 = findTitle(sheet.root, 'A1')
    const nested = prevBranchStep(sheet, {
      activeNodeId: a.id,
      expandedIds: new Set([sheet.root.id, a.id, a1.id]),
    })
    expect(nested?.expandedIds.has(a1.id)).toBe(false)

    expect(
      prevBranchStep(sheet, {
        activeNodeId: sheet.root.id,
        expandedIds: new Set(),
      }),
    ).toBeNull()
  })

  it('resolves sibling ids for focus switching', () => {
    const sheet = makeSheet()
    expect(siblingIds(sheet.root, findTitle(sheet.root, 'A1').id)).toEqual([
      findTitle(sheet.root, 'A1').id,
      findTitle(sheet.root, 'A2').id,
    ])
    expect(siblingIds(sheet.root, sheet.root.id)).toEqual([])
  })

  it('builds a sheet that collapses nodes outside the expanded set', () => {
    const sheet = makeSheet()
    const a = findTitle(sheet.root, 'A')

    const rootOnly = buildPresentationSheet(sheet, new Set())
    expect(rootOnly.root.collapsed).toBe(true)
    expect(findTitle(rootOnly.root, 'A').collapsed).toBe(true)

    const rootExpanded = buildPresentationSheet(sheet, new Set([sheet.root.id]))
    expect(rootExpanded.root.collapsed).toBe(false)
    expect(findTitle(rootExpanded.root, 'A').collapsed).toBe(true)
    expect(findTitle(rootExpanded.root, 'B').collapsed).toBe(true)

    const aExpanded = buildPresentationSheet(sheet, new Set([sheet.root.id, a.id]))
    expect(findTitle(aExpanded.root, 'A').collapsed).toBe(false)
    expect(findTitle(aExpanded.root, 'A1').collapsed).toBe(false)
    expect(findTitle(aExpanded.root, 'B').collapsed).toBe(true)

    expect(sheet.root.collapsed).toBe(false)
    expect(a.collapsed).toBe(false)
  })

  it('builds the full branch walk script', () => {
    const sheet = makeSheet()
    const steps = buildBranchWalkSteps(sheet)

    expect(steps.map((step) => step.activeNodeId)).toEqual([
      sheet.root.id,
      findTitle(sheet.root, 'A').id,
      findTitle(sheet.root, 'A1').id,
      findTitle(sheet.root, 'A2').id,
      findTitle(sheet.root, 'B').id,
      findTitle(sheet.root, 'B1').id,
    ])
    expect(steps.map((step) => step.revealedIds.length)).toEqual([0, 2, 2, 0, 0, 1])
    expect(steps.map((step) => step.depth)).toEqual([0, 1, 2, 2, 1, 2])
  })
})
