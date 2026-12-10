// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { MARKER_SIZE, MARKER_TEXT_GAP } from '@/domain/markers/layout'
import type { Marker } from '@/domain/model/types'

import { INDICATOR_GAP, INDICATOR_SIZE, measureNodeSize } from './measure'

describe('node measurement', () => {
  it('includes the third-level border in the box size', () => {
    const measured = measureNodeSize('Tab 创建子主题', 2)

    expect(measured.lines).toHaveLength(1)
    expect(measured.height).toBe(38)
  })

  it('does not add a border for borderless shapes', () => {
    const bordered = measureNodeSize('Tab 创建子主题', 2)
    const borderless = measureNodeSize('Tab 创建子主题', 2, { shape: 'none' })

    expect(bordered.height - borderless.height).toBe(3)
  })

  it('accounts for the underline border height', () => {
    const measured = measureNodeSize('Tab 创建子主题', 2, { shape: 'underline' })

    expect(measured.height).toBe(37)
  })

  it('places markers before the text in the same row', () => {
    const markers: Marker[] = [{ type: 'solid', color: 'red' }]
    const base = measureNodeSize('Tab 创建子主题', 2)
    const measured = measureNodeSize('Tab 创建子主题', 2, undefined, markers)

    expect(measured.height).toBe(base.height)
    expect(measured.width - base.width).toBe(MARKER_SIZE + MARKER_TEXT_GAP)
    expect(measured.markerLayout?.rows).toHaveLength(1)
  })

  it('keeps the marker row within the node height', () => {
    const markers: Marker[] = [
      { type: 'solid', color: 'red' },
      { type: 'star', color: 'yellow' },
    ]
    const measured = measureNodeSize('Tab 创建子主题', 2, undefined, markers)

    expect(measured.height).toBe(38)
    expect(measured.markerLayout?.height).toBe(MARKER_SIZE)
  })

  it('reserves width for note and link indicators without changing height', () => {
    const base = measureNodeSize('Tab 创建子主题', 2)
    const notes = measureNodeSize('Tab 创建子主题', 2, undefined, undefined, {
      notes: true,
      link: false,
    })
    const both = measureNodeSize('Tab 创建子主题', 2, undefined, undefined, {
      notes: true,
      link: true,
    })

    expect(notes.height).toBe(base.height)
    expect(notes.width - base.width).toBe(INDICATOR_SIZE + INDICATOR_GAP)
    expect(both.width - base.width).toBe(INDICATOR_SIZE * 2 + INDICATOR_GAP * 2)
    expect(both.indicators).toEqual({ notes: true, link: true })
  })

  it('scales images and adds their height above the text', () => {
    const base = measureNodeSize('Tab 创建子主题', 2)
    const measured = measureNodeSize('Tab 创建子主题', 2, undefined, undefined, undefined, {
      src: 'asset:image.png',
      width: 320,
      height: 240,
    })

    expect(measured.imageLayout).toEqual({ width: 160, height: 120 })
    expect(measured.height).toBeGreaterThan(base.height)
    expect(measured.width).toBeGreaterThanOrEqual(measured.imageLayout?.width ?? 0)
  })
})

describe('rich text measurement', () => {
  it('uses run formatting for size and line height', () => {
    const plain = measureNodeSize('Rich text', 2)
    const rich = measureNodeSize(
      'Rich text',
      2,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      [{ text: 'Rich', bold: true, fontSize: 24 }, { text: ' text' }],
    )

    expect(rich.richLines[0].spans[0]).toMatchObject({ text: 'Rich', bold: true, fontSize: 24 })
    expect(rich.height).toBeGreaterThan(plain.height)
  })
})
