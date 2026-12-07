import { findNode } from '@/domain/model/tree'
import type { Marker, MindMapSheet, TopicNode } from '@/domain/model/types'

import type { PresentationStep } from './script'

export interface PresentationOutlineLabels {
  title: (sheetTitle: string) => string
  meta: (count: number) => string
  step: (index: number, depth: number) => string
  focus: (title: string) => string
  revealed: string
  notes: string
}

export interface PresentationOutlineOptions {
  fallbackTitle?: string
  markerText?: (marker: Marker) => string
  labels: PresentationOutlineLabels
}

function escapeTitle(title: string, fallback: string): string {
  return (title.trim() || fallback).replace(/\r?\n/g, '<br>')
}

function markerSuffix(
  node: { markers?: Marker[] },
  markerText?: (marker: Marker) => string,
): string {
  if (!markerText || !node.markers?.length) return ''
  return ` ${node.markers.map((marker) => `[${markerText(marker)}]`).join(' ')}`
}

function pushNotes(lines: string[], notes: string | undefined, indent: string) {
  if (!notes?.trim()) return
  for (const line of notes.trim().split(/\r?\n/)) {
    lines.push(`${indent}> ${line}`)
  }
}

function pushTopic(
  lines: string[],
  node: TopicNode,
  fallback: string,
  options: PresentationOutlineOptions,
) {
  lines.push(`  - ${escapeTitle(node.title, fallback)}${markerSuffix(node, options.markerText)}`)
  if (node.notes?.trim()) {
    lines.push(`    ${options.labels.notes}`)
    pushNotes(lines, node.notes, '    ')
  }
}

export function presentationOutlineToMarkdown(
  sheet: MindMapSheet,
  steps: PresentationStep[],
  options: PresentationOutlineOptions,
): string {
  const fallback = options.fallbackTitle ?? 'Untitled'
  const title = escapeTitle(sheet.root.title, fallback)
  const lines = [`# ${options.labels.title(title)}`, '', `> ${options.labels.meta(steps.length)}`, '']

  for (const step of steps) {
    const focusNode = findNode(sheet.root, step.activeNodeId)
    lines.push(`## ${options.labels.step(step.index + 1, step.depth)}`)
    lines.push(
      `- ${options.labels.focus(
        escapeTitle(focusNode?.title ?? '', fallback) + markerSuffix(focusNode ?? {}, options.markerText),
      )}`,
    )

    if (step.revealedIds.length > 0) {
      lines.push(`- ${options.labels.revealed}`)
      for (const id of step.revealedIds) {
        const node = findNode(sheet.root, id)
        if (!node) continue
        pushTopic(lines, node, fallback, options)
      }
    } else if (focusNode?.notes?.trim()) {
      lines.push(`- ${options.labels.notes}`)
      pushNotes(lines, focusNode.notes, '  ')
    }

    lines.push('')
  }

  return `${lines.join('\n').trimEnd()}\n`
}
