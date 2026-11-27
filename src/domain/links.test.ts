// @vitest-environment node

import { describe, expect, it } from 'vitest'

import {
  nodeHyperlink,
  normalizeHyperlinkInput,
  parseHyperlink,
} from './links'

describe('hyperlinks', () => {
  it('parses external links', () => {
    expect(parseHyperlink('https://example.com/a')).toEqual({
      kind: 'external',
      url: 'https://example.com/a',
    })
    expect(parseHyperlink('mailto:hello@example.com').kind).toBe('external')
  })

  it('parses node links', () => {
    const value = nodeHyperlink('sheet-1', 'node-1')
    expect(value).toBe('zmind://node/sheet-1/node-1')
    expect(parseHyperlink(value)).toEqual({
      kind: 'node',
      sheetId: 'sheet-1',
      nodeId: 'node-1',
    })
  })

  it('decodes node link segments', () => {
    const value = nodeHyperlink('sheet/1', 'node 1')
    expect(parseHyperlink(value)).toEqual({
      kind: 'node',
      sheetId: 'sheet/1',
      nodeId: 'node 1',
    })
  })

  it('rejects empty and unsafe links', () => {
    expect(parseHyperlink('')).toEqual({ kind: 'invalid', reason: 'empty' })
    expect(parseHyperlink('javascript:alert(1)')).toEqual({
      kind: 'invalid',
      reason: 'protocol',
    })
    expect(parseHyperlink('file:///etc/passwd')).toEqual({
      kind: 'invalid',
      reason: 'protocol',
    })
  })

  it('normalizes user input', () => {
    expect(normalizeHyperlinkInput('example.com')).toEqual({
      ok: true,
      value: 'https://example.com',
    })
    expect(normalizeHyperlinkInput('https://example.com')).toEqual({
      ok: true,
      value: 'https://example.com',
    })
    expect(normalizeHyperlinkInput('mailto:hello@example.com')).toEqual({
      ok: true,
      value: 'mailto:hello@example.com',
    })
    expect(normalizeHyperlinkInput('')).toEqual({ ok: true, value: '' })
    expect(normalizeHyperlinkInput('javascript:alert(1)')).toEqual({
      ok: false,
      reason: 'protocol',
    })
    expect(normalizeHyperlinkInput('zmind://node/sheet/node')).toEqual({
      ok: true,
      value: 'zmind://node/sheet/node',
    })
  })
})
