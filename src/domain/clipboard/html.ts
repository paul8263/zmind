import { createId } from '@/domain/model/document'
import type { TextRun, TopicNode } from '@/domain/model/types'
import { normalizeColor, normalizeFontSize, normalizeTitleRuns, runsText } from '@/domain/text/runs'

interface RunStyle {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  color?: string
  fontSize?: number
}

const BLOCK_TAGS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI'])
const LIST_TAGS = new Set(['UL', 'OL'])

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function styleAttr(run: TextRun): string {
  const styles: string[] = []
  if (run.color) styles.push(`color:${run.color}`)
  if (run.fontSize) styles.push(`font-size:${run.fontSize}px`)
  return styles.length > 0 ? ` style="${styles.join(';')}"` : ''
}

function runHtml(run: TextRun): string {
  let html = escapeHtml(run.text).replace(/\n/g, '<br>')
  if (run.bold) html = `<strong>${html}</strong>`
  if (run.italic) html = `<em>${html}</em>`
  if (run.underline) html = `<u>${html}</u>`
  if (run.strike) html = `<s>${html}</s>`
  return `<span${styleAttr(run)}>${html}</span>`
}

function nodeHtml(node: TopicNode, fallbackTitle: string): string {
  const runs =
    node.titleRuns?.length && node.titleRuns.map((run) => run.text).join('') === node.title
      ? node.titleRuns
      : [{ text: node.title || fallbackTitle }]
  const title = runs.map(runHtml).join('')
  const children =
    node.children.length > 0
      ? `<ul>${node.children.map((child) => `<li>${nodeHtml(child, fallbackTitle)}</li>`).join('')}</ul>`
      : ''
  return `${title}${children}`
}

export function nodesToHtml(nodes: readonly TopicNode[], fallbackTitle: string): string {
  return `<ul>${nodes.map((node) => `<li>${nodeHtml(node, fallbackTitle)}</li>`).join('')}</ul>`
}

function mergeStyle(parent: RunStyle, element: Element): RunStyle {
  const next: RunStyle = { ...parent }
  const tag = element.tagName.toUpperCase()
  if (tag === 'B' || tag === 'STRONG') next.bold = true
  if (tag === 'I' || tag === 'EM') next.italic = true
  if (tag === 'U') next.underline = true
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') next.strike = true

  const style = (element as HTMLElement).style
  if (style) {
    const weight = style.fontWeight
    if (weight === 'bold' || Number.parseInt(weight, 10) >= 600) next.bold = true
    if (style.fontStyle === 'italic') next.italic = true
    const decoration = style.textDecoration || style.textDecorationLine
    if (decoration.includes('underline')) next.underline = true
    if (decoration.includes('line-through')) next.strike = true
    const color = normalizeColor(style.color)
    if (color) next.color = color
    const rawSize = style.fontSize
    if (rawSize) {
      const size = Number.parseFloat(rawSize)
      if (Number.isFinite(size)) {
        const px = rawSize.endsWith('pt') ? (size * 4) / 3 : size
        const normalized = normalizeFontSize(px)
        if (normalized) next.fontSize = normalized
      }
    }
  }

  const fontColor = element.getAttribute('color')
  if (fontColor) {
    const color = normalizeColor(fontColor)
    if (color) next.color = color
  }

  return next
}

function collectRunsInternal(element: Element, style: RunStyle, runs: TextRun[]) {
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent ?? ''
      if (text) runs.push({ text, ...style })
      continue
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue

    const elementChild = child as Element
    if (LIST_TAGS.has(elementChild.tagName.toUpperCase())) continue
    if (elementChild.tagName === 'BR') {
      runs.push({ text: '\n' })
      continue
    }
    if (BLOCK_TAGS.has(elementChild.tagName.toUpperCase())) {
      if (runs.length > 0 && !runsText(runs).endsWith('\n')) runs.push({ text: '\n' })
      collectRunsInternal(elementChild, style, runs)
      continue
    }

    collectRunsInternal(elementChild, mergeStyle(style, elementChild), runs)
  }
}

function inlineRuns(element: Element): TextRun[] {
  const runs: TextRun[] = []
  collectRunsInternal(element, {}, runs)
  const title = runsText(runs).replace(/\n+$/, '')
  const normalized = normalizeTitleRuns(title, runs)
  return normalized ?? (title ? [{ text: title }] : [])
}

function directListChildren(element: Element): Element[] {
  const lists: Element[] = []
  for (const child of Array.from(element.children)) {
    if (LIST_TAGS.has(child.tagName.toUpperCase())) lists.push(child)
    else if (child.tagName === 'DIV' || child.tagName === 'P') {
      lists.push(...directListChildren(child))
    }
  }
  return lists
}

function nodeFromElement(element: Element, fallbackTitle: string): TopicNode | null {
  const runs = inlineRuns(element)
  const title = runsText(runs).replace(/\n+$/, '').trim()
  if (!title) return null

  const node: TopicNode = {
    id: createId(),
    title,
    children: [],
    collapsed: false,
  }
  const normalized = normalizeTitleRuns(title, runs)
  if (normalized) node.titleRuns = normalized

  for (const list of directListChildren(element)) {
    node.children.push(...nodesFromList(list, fallbackTitle))
  }

  return node
}

function nodesFromList(list: Element, fallbackTitle: string): TopicNode[] {
  const nodes: TopicNode[] = []

  for (const child of Array.from(list.children)) {
    if (child.tagName.toUpperCase() !== 'LI') continue
    const node = nodeFromElement(child, fallbackTitle)
    if (node) nodes.push(node)
  }

  return nodes
}

function collectBlocks(element: Element, blocks: Element[]) {
  for (const child of Array.from(element.children)) {
    const tag = child.tagName.toUpperCase()
    if (LIST_TAGS.has(tag)) {
      blocks.push(child)
    } else if (BLOCK_TAGS.has(tag)) {
      blocks.push(child)
    } else if (tag !== 'STYLE' && tag !== 'SCRIPT' && tag !== 'META' && tag !== 'TITLE') {
      collectBlocks(child, blocks)
    }
  }
}

export function parseHtmlToTopics(html: string, fallbackTitle: string): TopicNode[] {
  if (typeof DOMParser === 'undefined') return []

  const doc = new DOMParser().parseFromString(html, 'text/html')
  const blocks: Element[] = []
  collectBlocks(doc.body, blocks)

  const nodes: TopicNode[] = []
  for (const block of blocks) {
    const tag = block.tagName.toUpperCase()
    if (LIST_TAGS.has(tag)) {
      nodes.push(...nodesFromList(block, fallbackTitle))
    } else {
      const node = nodeFromElement(block, fallbackTitle)
      if (node) nodes.push(node)
    }
  }

  if (nodes.length === 0) {
    const text = doc.body.textContent?.trim() ?? ''
    if (text) {
      return [
        {
          id: createId(),
          title: text,
          children: [],
          collapsed: false,
        },
      ]
    }
  }

  return nodes
}
