// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'

import { buildNumbering } from './numbering'

describe('buildNumbering', () => {
  it('numbers topics by depth and sibling order', () => {
    const sheet = createBlankSheet('Numbering', 'Root')
    const first = createTopic('First')
    const second = createTopic('Second')
    const nested = createTopic('Nested')
    nested.children.push(createTopic('Deep'))
    first.children.push(nested)
    sheet.root.children.push(first, second)

    const labels = buildNumbering(sheet.root)

    expect(labels.get(sheet.root.id)).toBeUndefined()
    expect(labels.get(first.id)).toBe('1')
    expect(labels.get(nested.id)).toBe('1.1')
    expect(labels.get(nested.children[0].id)).toBe('1.1.1')
    expect(labels.get(second.id)).toBe('2')
  })
})
