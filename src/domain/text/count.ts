import type { MindMapSheet, TopicNode } from '@/domain/model/types'

const CJK_PATTERN = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/g
const WORD_PATTERN = /[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g

export interface CountStats {
  topics: number
  words: number
}

export interface SheetStats extends CountStats {
  selectedTopics: number
  selectedWords: number
}

export function countWords(text: string): number {
  if (!text) return 0

  const cjk = text.match(CJK_PATTERN)?.length ?? 0
  const latin = text.replace(CJK_PATTERN, ' ').match(WORD_PATTERN)?.length ?? 0
  return cjk + latin
}

export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[`*_~#>|]/g, ' ')
}

export function countMarkdownWords(text: string): number {
  return countWords(stripMarkdown(text))
}

function countTopicWords(topic: TopicNode): number {
  return countWords(topic.title) + countMarkdownWords(topic.notes ?? '')
}

export function countSheetStats(
  sheet: MindMapSheet,
  selectedIds: readonly string[] = [],
): SheetStats {
  const selected = new Set(selectedIds)
  const stats: SheetStats = { topics: 0, words: 0, selectedTopics: 0, selectedWords: 0 }

  const walk = (topic: TopicNode) => {
    const words = countTopicWords(topic)
    stats.topics += 1
    stats.words += words

    if (selected.has(topic.id)) {
      stats.selectedTopics += 1
      stats.selectedWords += words
    }

    for (const child of topic.children) walk(child)
  }

  walk(sheet.root)
  return stats
}
