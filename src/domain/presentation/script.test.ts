import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'

import { buildPresentationSheet, buildPresentationSteps, maxDepth } from './script'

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

function findOrNull(root: TopicNode, title: string): TopicNode | null {
  if (root.title === title) return root
  for (const child of root.children) {
    const found = findOrNull(child, title)
    if (found) return found
  }
  return null
}

function find(root: TopicNode, title: string): TopicNode {
  const node = findOrNull(root, title)
  if (!node) throw new Error(`Missing node ${title}`)
  return node
}

describe('presentation script', () => {
  it('builds one step per level, starting from the root', () => {
    const sheet = makeSheet()
    const steps = buildPresentationSteps(sheet)

    expect(steps).toHaveLength(3)
    expect(steps[0].focusIds).toEqual([sheet.root.id])
    expect(steps[1].focusIds).toEqual([find(sheet.root, 'A').id, find(sheet.root, 'B').id])
    expect(steps[2].focusIds).toEqual([
      find(sheet.root, 'A1').id,
      find(sheet.root, 'A2').id,
      find(sheet.root, 'B1').id,
    ])
    expect(steps[1].activeNodeId).toBe(find(sheet.root, 'A').id)
  })

  it('keeps a single step for a root-only sheet', () => {
    const sheet = createBlankSheet('Demo', 'Root')
    expect(buildPresentationSteps(sheet)).toHaveLength(1)
    expect(maxDepth(sheet.root)).toBe(0)
  })

  it('ignores author-collapsed branches when building steps', () => {
    const sheet = makeSheet()
    find(sheet.root, 'A').collapsed = true

    const steps = buildPresentationSteps(sheet)
    expect(steps).toHaveLength(3)
    expect(steps[2].focusIds).toContain(find(sheet.root, 'A1').id)
  })

  it('collapses nodes below the reveal depth without mutating the source sheet', () => {
    const sheet = makeSheet()
    const a = find(sheet.root, 'A')
    a.collapsed = true

    const shallow = buildPresentationSheet(sheet, 0)
    expect(shallow.root.collapsed).toBe(true)
    expect(sheet.root.collapsed).toBe(false)

    const levelOne = buildPresentationSheet(sheet, 1)
    expect(levelOne.root.collapsed).toBe(false)
    expect(find(levelOne.root, 'A').collapsed).toBe(true)
    expect(find(levelOne.root, 'B').collapsed).toBe(true)
    expect(find(levelOne.root, 'A1').collapsed).toBe(false)

    const full = buildPresentationSheet(sheet, 2)
    expect(find(full.root, 'A').collapsed).toBe(false)
    expect(find(full.root, 'A1').collapsed).toBe(false)
  })

  it('does not mutate the source tree', () => {
    const sheet = makeSheet()
    const before = JSON.stringify(sheet)
    buildPresentationSheet(sheet, 0)
    buildPresentationSheet(sheet, 1)
    expect(JSON.stringify(sheet)).toBe(before)
  })
})
