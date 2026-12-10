// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import type { TopicNode } from '@/domain/model/types'

import {
  cloneTopicForest,
  insertTopicForest,
  outlineText,
  parseOutlineText,
  snapshotTopicForest,
} from './clipboard'

function makeTree(): TopicNode {
  const node = createTopic('Parent')
  node.notes = 'note'
  node.hyperlink = 'https://example.com'
  node.style = { fill: '#fff' }
  node.titleRuns = [{ text: 'Parent', bold: true }]
  node.markers = [{ type: 'priority', value: '1' }]
  node.collapsed = true

  const child = createTopic('Child')
  child.collapsed = true
  node.children.push(child)
  return node
}

describe('topic clipboard', () => {
  it('snapshots a subtree with the original ids and deep copies its fields', () => {
    const node = makeTree()
    const [snapshot] = snapshotTopicForest([node])

    expect(snapshot.id).toBe(node.id)
    expect(snapshot.children[0].id).toBe(node.children[0].id)
    expect(snapshot.notes).toBe('note')
    expect(snapshot.hyperlink).toBe('https://example.com')
    expect(snapshot.style).not.toBe(node.style)
    expect(snapshot.markers).not.toBe(node.markers)
    expect(snapshot.titleRuns).toEqual(node.titleRuns)
    expect(snapshot.titleRuns).not.toBe(node.titleRuns)

    snapshot.style!.fill = '#000'
    expect(node.style?.fill).toBe('#fff')
  })

  it('clones a subtree with fresh ids and expands only the cloned roots', () => {
    const node = makeTree()
    const [clone] = cloneTopicForest([node])

    expect(clone.id).not.toBe(node.id)
    expect(clone.children[0].id).not.toBe(node.children[0].id)
    expect(clone.collapsed).toBe(false)
    expect(clone.children[0].collapsed).toBe(true)
    expect(clone.notes).toBe('note')
    expect(clone.hyperlink).toBe('https://example.com')
    expect(clone.titleRuns).toEqual(node.titleRuns)
  })

  it('inserts nodes at an index and expands the target', () => {
    const sheet = createBlankSheet()
    const parent = createTopic('Parent')
    const first = createTopic('First')
    parent.children.push(first)
    parent.collapsed = true
    sheet.root.children.push(parent)

    const inserted = createTopic('Inserted')
    const count = insertTopicForest(sheet, parent.id, 0, [inserted])

    expect(count).toBe(1)
    expect(parent.collapsed).toBe(false)
    expect(parent.children.map((child) => child.title)).toEqual(['Inserted', 'First'])
  })

  it('clamps the insert index to the end', () => {
    const sheet = createBlankSheet()
    const parent = createTopic('Parent')
    sheet.root.children.push(parent)

    const inserted = createTopic('Inserted')
    insertTopicForest(sheet, parent.id, 99, [inserted])

    expect(parent.children[parent.children.length - 1].id).toBe(inserted.id)
  })

  it('clones reactive nodes', () => {
    const node = reactive(makeTree())
    const [snapshot] = snapshotTopicForest([node])
    const [clone] = cloneTopicForest([node])

    expect(snapshot.style?.fill).toBe('#fff')
    expect(clone.style?.fill).toBe('#fff')
    expect(clone.notes).toBe('note')
  })

  it('writes a tab-indented outline and parses it back', () => {
    const root = createTopic('Root')
    const child = createTopic('Child')
    child.children.push(createTopic('Grandchild'))
    root.children.push(child, createTopic('Sibling'))

    const text = outlineText([root], 'Untitled')
    expect(text).toBe('Root\n\tChild\n\t\tGrandchild\n\tSibling')

    const [parsed] = parseOutlineText(text, 'Untitled')
    expect(parsed.title).toBe('Root')
    expect(parsed.children[0].title).toBe('Child')
    expect(parsed.children[0].children[0].title).toBe('Grandchild')
    expect(parsed.children[1].title).toBe('Sibling')
  })

  it('parses space indentation and list markers', () => {
    const roots = parseOutlineText('- Root\n  - Child\n    - Grandchild\n- Sibling', 'Untitled')

    expect(roots.map((node) => node.title)).toEqual(['Root', 'Sibling'])
    expect(roots[0].children[0].title).toBe('Child')
    expect(roots[0].children[0].children[0].title).toBe('Grandchild')
  })

  it('ignores blank lines and empty titles', () => {
    const roots = parseOutlineText('\n  \n- Root\n\n- \n', 'Untitled')

    expect(roots).toHaveLength(1)
    expect(roots[0].title).toBe('Root')
  })
})
