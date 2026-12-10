// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic } from '@/domain/model/document'
import { layoutDocument } from '@/domain/layout/logical'
import { resolveTheme } from '@/domain/theme'

import { documentToMarkdown } from './markdown'
import { collectSubtreeIds, scopeBounds } from './scope'
import { renderDocumentSvg } from './svg'

function makeDocument() {
  const doc = createBlankSheet('Export demo')
  doc.root.title = 'Root & <Center>'
  const child = createTopic('Child\nwith two lines')
  child.style = { shape: 'ellipse', lineStyle: 'dashed', lineWidth: 4 }
  child.markers = [
    { type: 'priority', color: 'red', value: '1' },
    { type: 'progress', value: '50' },
  ]
  child.children.push(createTopic('Grandchild'))
  doc.root.children.push(child)
  return doc
}

describe('SVG export', () => {
  it('renders connections, nodes and escaped text', () => {
    const doc = makeDocument()
    const rendered = renderDocumentSvg(doc, resolveTheme('classic'), {
      padding: 24,
      untitledTitle: 'Untitled',
    })

    expect(rendered.width).toBeGreaterThan(48)
    expect(rendered.height).toBeGreaterThan(48)
    expect(rendered.svg).toContain('<svg')
    expect(rendered.svg).toContain('viewBox=')
    expect(rendered.svg).toContain('<path')
    expect(rendered.svg).toContain('stroke-dasharray="7 5"')
    expect(rendered.svg).toContain('stroke-width="4"')
    expect(rendered.svg).toContain('<ellipse')
    expect(rendered.svg).toContain('Root &amp; &lt;Center&gt;')
    expect(rendered.svg).toContain('Child')
    expect(rendered.svg).toContain('Grandchild')
    expect(rendered.svg).toContain('data-marker="priority|red|1"')
    expect(rendered.svg).toContain('data-marker="progress||50"')
    expect(rendered.svg).toContain('#22C55E')
  })

  it('renders numbers when the sheet enables numbering', () => {
    const doc = makeDocument()
    doc.numbering = true

    const rendered = renderDocumentSvg(doc, resolveTheme('classic'))

    expect(rendered.svg).toContain('1 Child')
    expect(rendered.svg).toContain('1.1 Grandchild')
  })

  it('can omit the background for transparent exports', () => {
    const rendered = renderDocumentSvg(makeDocument(), resolveTheme('classic'), {
      background: 'transparent',
    })

    expect(rendered.svg).not.toContain('width="100%" height="100%"')
  })

  it('renders only the selected branch when a scope is provided', () => {
    const doc = createBlankSheet('Scope')
    const first = createTopic('First branch')
    const second = createTopic('Second branch')
    first.children.push(createTopic('First child'))
    second.children.push(createTopic('Second child'))
    doc.root.children.push(first, second)

    const ids = collectSubtreeIds(doc.root, first.id)!
    const layout = layoutDocument(doc, resolveTheme('classic'))
    const bounds = scopeBounds(layout, ids)!

    const rendered = renderDocumentSvg(doc, resolveTheme('classic'), {
      scope: { nodeIds: ids, bounds },
    })

    expect(rendered.svg).toContain('First branch')
    expect(rendered.svg).toContain('First child')
    expect(rendered.svg).not.toContain('Second branch')
    expect(rendered.width).toBeLessThan(renderDocumentSvg(doc, resolveTheme('classic')).width)
  })

  it('uses the theme background and node colors', () => {
    const doc = makeDocument()
    const theme = resolveTheme('ocean')
    const rendered = renderDocumentSvg(doc, theme)

    expect(rendered.svg).toContain(theme.canvasBg)
    expect(rendered.svg).toContain(theme.rootFill)
    expect(rendered.svg).toContain(theme.rootText)
  })

  it('renders note and link indicators', () => {
    const doc = makeDocument()
    const child = doc.root.children[0]
    child.notes = 'remember this'
    child.hyperlink = 'https://example.com'

    const rendered = renderDocumentSvg(doc, resolveTheme('classic'))

    expect(rendered.svg).toContain('data-indicator="notes"')
    expect(rendered.svg).toContain('data-indicator="link"')
  })

  it('renders boundaries, relationships and summaries', () => {
    const doc = makeDocument()
    const child = doc.root.children[0]
    const grandchild = child.children[0]
    doc.boundaries = [{ id: 'b1', nodeIds: [child.id], label: 'Group' }]
    doc.summaries = [{ id: 's1', nodeIds: [grandchild.id], title: 'Summary' }]
    doc.relationships = [{ id: 'r1', fromId: child.id, toId: grandchild.id, label: 'link' }]

    const rendered = renderDocumentSvg(doc, resolveTheme('classic'))

    expect(rendered.svg).toContain('data-boundary-id="b1"')
    expect(rendered.svg).toContain('data-summary-id="s1"')
    expect(rendered.svg).toMatch(/data-summary-id="s1"><path d="[^"]*Q/)
    expect(rendered.svg).toContain('data-relationship-id="r1"')
    expect(rendered.svg).toContain('Group')
    expect(rendered.svg).toContain('Summary')
    expect(rendered.svg).toContain('link')
  })

  it('renders images through the resolver', () => {
    const doc = makeDocument()
    const child = doc.root.children[0]
    child.image = { src: 'asset:demo.png', width: 40, height: 20 }

    const rendered = renderDocumentSvg(doc, resolveTheme('classic'), {
      resolveImage: (src) => (src === 'asset:demo.png' ? 'data:image/png;base64,AAAA' : src),
    })

    expect(rendered.svg).toContain('<image')
    expect(rendered.svg).toContain('data:image/png;base64,AAAA')
  })

  it('uses independent start and end arrow markers', () => {
    const doc = makeDocument()
    const child = doc.root.children[0]
    doc.relationships = [
      {
        id: 'r1',
        fromId: doc.root.id,
        toId: child.id,
        style: { arrow: 'both' },
      },
    ]

    const rendered = renderDocumentSvg(doc, resolveTheme('classic'))

    expect(rendered.svg).toContain('id="zmind-arrow-start-r1"')
    expect(rendered.svg).toContain('id="zmind-arrow-end-r1"')
    expect(rendered.svg).toMatch(/<marker id="zmind-arrow-start-r1"[^>]*orient="-?\d+(\.\d+)?"/)
    expect(rendered.svg).toMatch(/<marker id="zmind-arrow-end-r1"[^>]*orient="-?\d+(\.\d+)?"/)
    expect(rendered.svg).toContain('markerUnits="userSpaceOnUse"')
    expect(rendered.svg).toContain('marker-start="url(#zmind-arrow-start-r1)"')
    expect(rendered.svg).toContain('marker-end="url(#zmind-arrow-end-r1)"')
    expect(rendered.svg.indexOf('data-relationship-id="r1"')).toBeGreaterThan(
      rendered.svg.indexOf('data-node-id="'),
    )
  })

  it('exports bezier and orthogonal relationship paths', () => {
    const doc = makeDocument()
    const child = doc.root.children[0]
    doc.relationships = [
      {
        id: 'r1',
        fromId: doc.root.id,
        toId: child.id,
        style: { line: 'bezier' },
        anchors: {
          from: { side: 'right', position: 0.5 },
          to: { side: 'right', position: 0.5 },
        },
        controls: {
          from: { dx: 40, dy: 0 },
          to: { dx: 40, dy: 0 },
        },
      },
    ]

    const bezier = renderDocumentSvg(doc, resolveTheme('classic'))
    expect(bezier.svg).toMatch(/data-relationship-id="r1"><path d="[^"]*C /)

    doc.relationships[0].style = { line: 'orthogonal' }
    const orthogonal = renderDocumentSvg(doc, resolveTheme('classic'))
    const path = orthogonal.svg.match(/data-relationship-id="r1"><path d="([^"]+)"/)?.[1]

    expect(path).toBeTruthy()
    expect(path).not.toContain('L')
  })
})

describe('Markdown export', () => {
  it('exports a heading root and nested bullet list', () => {
    const markdown = documentToMarkdown(makeDocument())

    expect(markdown).toContain('# Root & <Center>')
    expect(markdown).toContain('- Child<br>with two lines')
    expect(markdown).toContain('  - Grandchild')
    expect(markdown.endsWith('\n')).toBe(true)
  })

  it('does not write auto numbers into text exports', () => {
    const doc = makeDocument()
    doc.numbering = true

    const markdown = documentToMarkdown(doc)

    expect(markdown).toContain('- Child<br>with two lines')
    expect(markdown).not.toContain('1.1 Grandchild')
  })

  it('exports markers as readable text', () => {
    const markdown = documentToMarkdown(makeDocument(), 'Untitled', (marker) =>
      marker.type === 'priority' ? '优先级 1' : '进度 50%',
    )

    expect(markdown).toContain('- Child<br>with two lines  [优先级 1] [进度 50%]')
  })

  it('exports hyperlinks and notes', () => {
    const doc = makeDocument()
    const child = doc.root.children[0]
    child.hyperlink = 'https://example.com'
    child.notes = 'line one\nline two'

    const markdown = documentToMarkdown(doc)

    expect(markdown).toContain('- Child<br>with two lines [↗](<https://example.com>)')
    expect(markdown).toContain('  > line one')
    expect(markdown).toContain('  > line two')
  })
})

describe('rich title export', () => {
  it('renders formatted runs as tspans', () => {
    const doc = createBlankSheet('Rich')
    const node = createTopic('Bold red')
    node.titleRuns = [
      { text: 'Bold', bold: true },
      { text: ' red', color: '#ff0000' },
    ]
    doc.root.children.push(node)

    const rendered = renderDocumentSvg(doc, resolveTheme('classic'))

    expect(rendered.svg).toContain('<tspan')
    expect(rendered.svg).toContain('font-weight="700"')
    expect(rendered.svg).toContain('fill="#ff0000"')
  })
})
