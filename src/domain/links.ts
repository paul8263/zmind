export type HyperlinkParseResult =
  | { kind: 'external'; url: string }
  | { kind: 'node'; sheetId: string; nodeId: string }
  | { kind: 'invalid'; reason: 'empty' | 'format' | 'protocol' }

export type HyperlinkInputResult =
  | { ok: true; value: string }
  | { ok: false; reason: 'format' | 'protocol' }

const NODE_PREFIX = 'zmind://node/'
const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

export function nodeHyperlink(sheetId: string, nodeId: string): string {
  return `${NODE_PREFIX}${encodeURIComponent(sheetId)}/${encodeURIComponent(nodeId)}`
}

export function parseHyperlink(value: string | undefined | null): HyperlinkParseResult {
  const raw = (value ?? '').trim()
  if (!raw) return { kind: 'invalid', reason: 'empty' }

  if (raw.startsWith(NODE_PREFIX)) {
    const rest = raw.slice(NODE_PREFIX.length)
    const parts = rest.split('/')
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { kind: 'invalid', reason: 'format' }
    }

    try {
      return {
        kind: 'node',
        sheetId: decodeURIComponent(parts[0]),
        nodeId: decodeURIComponent(parts[1]),
      }
    } catch {
      return { kind: 'invalid', reason: 'format' }
    }
  }

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { kind: 'invalid', reason: 'format' }
  }

  if (!EXTERNAL_PROTOCOLS.has(url.protocol)) return { kind: 'invalid', reason: 'protocol' }
  if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.hostname) {
    return { kind: 'invalid', reason: 'format' }
  }

  return { kind: 'external', url: raw }
}

export function normalizeHyperlinkInput(value: string): HyperlinkInputResult {
  const raw = value.trim()
  if (!raw) return { ok: true, value: '' }

  if (raw.startsWith('zmind://')) {
    return parseHyperlink(raw).kind === 'node'
      ? { ok: true, value: raw }
      : { ok: false, reason: 'format' }
  }

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    const parsed = parseHyperlink(raw)
    return parsed.kind === 'external'
      ? { ok: true, value: raw }
      : { ok: false, reason: parsed.kind === 'invalid' && parsed.reason === 'protocol' ? 'protocol' : 'format' }
  }

  const withScheme = `https://${raw}`
  return parseHyperlink(withScheme).kind === 'external'
    ? { ok: true, value: withScheme }
    : { ok: false, reason: 'format' }
}
