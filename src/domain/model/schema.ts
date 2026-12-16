import { z } from 'zod'

import { createId } from './document'
import type { Boundary, MindMapSheet, MindMapWorkbook, Summary, TopicNode } from './types'

export type WorkbookParseErrorKind =
  | 'invalid-json'
  | 'unsupported-version'
  | 'schema'
  | 'migration'
  | 'archive'

export interface WorkbookParseIssue {
  path: string
  code: string
  message: string
}

export class WorkbookParseError extends Error {
  readonly kind: WorkbookParseErrorKind
  readonly schemaVersion?: number
  readonly issues: WorkbookParseIssue[]
  readonly issueCount: number

  constructor(
    kind: WorkbookParseErrorKind,
    message: string,
    options: {
      schemaVersion?: number
      issues?: WorkbookParseIssue[]
      issueCount?: number
    } = {},
  ) {
    super(message)
    this.name = 'WorkbookParseError'
    this.kind = kind
    this.schemaVersion = options.schemaVersion
    this.issues = options.issues ?? []
    this.issueCount = options.issueCount ?? this.issues.length
  }
}

function formatIssuePath(path: readonly PropertyKey[]): string {
  let result = ''

  for (const part of path) {
    if (typeof part === 'number') {
      result += `[${part}]`
    } else {
      const key = String(part)
      result += result ? `.${key}` : key
    }
  }

  return result || 'document'
}

function fromZodError(
  error: z.ZodError,
  kind: WorkbookParseErrorKind,
  schemaVersion?: number,
): WorkbookParseError {
  const MAX_ISSUES = 10
  const issues = error.issues.slice(0, MAX_ISSUES).map((issue) => ({
    path: formatIssuePath(issue.path),
    code: issue.code,
    message: issue.message,
  }))

  return new WorkbookParseError(kind, 'The document data is invalid', {
    schemaVersion,
    issues,
    issueCount: error.issues.length,
  })
}

function normalizeParseError(
  error: unknown,
  kind: WorkbookParseErrorKind,
  schemaVersion?: number,
): WorkbookParseError {
  if (error instanceof WorkbookParseError) return error
  if (error instanceof z.ZodError) return fromZodError(error, kind, schemaVersion)

  return new WorkbookParseError(
    kind,
    error instanceof Error ? error.message : String(error),
    { schemaVersion },
  )
}

function parseOrThrow<T>(
  parse: () => T,
  kind: WorkbookParseErrorKind,
  schemaVersion?: number,
): T {
  try {
    return parse()
  } catch (error) {
    throw normalizeParseError(error, kind, schemaVersion)
  }
}

export function formatWorkbookParseError(error: WorkbookParseError): string {
  const parts: string[] = []

  if (error.kind === 'unsupported-version') {
    parts.push(
      error.schemaVersion === undefined
        ? 'Unsupported document version'
        : `Unsupported document version: schemaVersion ${error.schemaVersion}`,
    )
  } else if (error.kind === 'invalid-json') {
    parts.push('The document is not valid JSON')
  } else if (error.kind === 'archive') {
    parts.push('The document archive is invalid')
  } else if (error.kind === 'migration') {
    parts.push(
      error.schemaVersion === undefined
        ? 'The document could not be migrated'
        : `The document could not be migrated from schemaVersion ${error.schemaVersion}`,
    )
  } else {
    parts.push('The document data is invalid')
  }

  const visible = error.issues.slice(0, 5)
  for (const issue of visible) {
    parts.push(`${issue.path}: ${issue.message}`)
  }
  if (error.issueCount > visible.length) {
    parts.push(`… and ${error.issueCount - visible.length} more issue(s)`)
  }

  return parts.join('\n')
}

const lineStyleSchema = z.enum(['solid', 'dashed', 'dotted'])
const nodeShapeSchema = z.enum(['rounded', 'rect', 'ellipse', 'underline', 'none'])
const structureSchema = z.enum([
  'logic-right',
  'logic-left',
  'logic-both',
  'org-down',
  'mind-map',
  'fishbone',
  'timeline',
  'bracket',
])

export const nodeStyleSchema = z.object({
  fill: z.string().optional(),
  borderColor: z.string().optional(),
  borderWidth: z.number().optional(),
  borderRadius: z.number().optional(),
  fontFamily: z.string().optional(),
  fontSize: z.number().optional(),
  fontWeight: z.enum(['normal', 'bold']).optional(),
  fontStyle: z.enum(['normal', 'italic']).optional(),
  textColor: z.string().optional(),
  textAlign: z.enum(['left', 'center', 'right']).optional(),
  underline: z.boolean().optional(),
  strike: z.boolean().optional(),
  lineColor: z.string().optional(),
  lineWidth: z.number().optional(),
  lineStyle: lineStyleSchema.optional(),
  shape: nodeShapeSchema.optional(),
})

const markerTypeSchema = z.enum([
  'solid',
  'priority',
  'progress',
  'flag',
  'star',
  'portrait',
  'symbol',
])

const markerColorSchema = z.enum([
  'red',
  'orange',
  'yellow',
  'green',
  'cyan',
  'blue',
  'purple',
  'gray',
])

const markerSchema = z.object({
  type: markerTypeSchema,
  color: markerColorSchema.optional(),
  value: z.string().optional(),
})

const imageRefSchema = z.object({
  src: z.string(),
  width: z.number().optional(),
  height: z.number().optional(),
})

const textRunSchema = z.object({
  text: z.string(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  strike: z.boolean().optional(),
  color: z.string().optional(),
  fontSize: z.number().optional(),
})

export const topicNodeSchema: z.ZodType<TopicNode> = z.lazy(() =>
  z.object({
    id: z.string(),
    title: z.string(),
    titleRuns: z.array(textRunSchema).optional(),
    children: z.array(topicNodeSchema),
    collapsed: z.boolean(),
    style: nodeStyleSchema.optional(),
    notes: z.string().optional(),
    markers: z.array(markerSchema).optional(),
    hyperlink: z.string().optional(),
    image: imageRefSchema.optional(),
    layout: z
      .object({
        width: z.number().optional(),
        offsetX: z.number().optional(),
        offsetY: z.number().optional(),
      })
      .optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
  }),
)

const relationshipLineSchema = z.enum(['straight', 'bezier', 'polyline', 'orthogonal'])
const relationshipAnchorSideSchema = z.enum(['left', 'right', 'top', 'bottom'])
const relationshipAnchorSchema = z.object({
  side: relationshipAnchorSideSchema,
  position: z.number().min(0).max(1),
})
const relationshipControlSchema = z.object({
  dx: z.number(),
  dy: z.number(),
})

const relationshipSchema = z.object({
  id: z.string(),
  fromId: z.string(),
  toId: z.string(),
  label: z.string().optional(),
  style: z
    .object({
      color: z.string().optional(),
      width: z.number().optional(),
      dashed: z.boolean().optional(),
      arrow: z.enum(['target', 'both', 'none']).optional(),
      line: relationshipLineSchema.optional(),
    })
    .optional(),
  anchors: z
    .object({
      from: relationshipAnchorSchema.optional(),
      to: relationshipAnchorSchema.optional(),
    })
    .optional(),
  controls: z
    .object({
      from: relationshipControlSchema.optional(),
      to: relationshipControlSchema.optional(),
    })
    .optional(),
})

const v2BoundarySchema = z.object({
  id: z.string(),
  nodeId: z.string(),
  label: z.string().optional(),
  color: z.string().optional(),
})

const v2SummarySchema = z.object({
  id: z.string(),
  nodeId: z.string(),
  title: z.string(),
})

const v3BoundarySchema = z.object({
  id: z.string(),
  nodeIds: z.array(z.string()).min(1),
  label: z.string().optional(),
  color: z.string().optional(),
})

const v3SummarySchema = z.object({
  id: z.string(),
  nodeIds: z.array(z.string()).min(1),
  title: z.string(),
  color: z.string().optional(),
})

const baseSheetShape = {
  id: z.string(),
  title: z.string(),
  root: topicNodeSchema,
  themeId: z.string(),
  structure: structureSchema,
  numbering: z.boolean().optional(),
  relationships: z.array(relationshipSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
}

const v2SheetSchema = z.object({
  ...baseSheetShape,
  boundaries: z.array(v2BoundarySchema),
  summaries: z.array(v2SummarySchema),
})

const v3SheetSchema = z.object({
  ...baseSheetShape,
  boundaries: z.array(v3BoundarySchema),
  summaries: z.array(v3SummarySchema),
})

export const mindMapSheetSchema: z.ZodType<MindMapSheet> = v3SheetSchema

const legacyDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  ...v2SheetSchema.shape,
})

const v2WorkbookSchema = z.object({
  schemaVersion: z.literal(2),
  id: z.string(),
  title: z.string(),
  sheets: z.array(v2SheetSchema).min(1),
  activeSheetId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const v3WorkbookSchema = z.object({
  schemaVersion: z.literal(3),
  id: z.string(),
  title: z.string(),
  sheets: z.array(mindMapSheetSchema).min(1),
  activeSheetId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const mindMapWorkbookSchema: z.ZodType<MindMapWorkbook> = z.object({
  schemaVersion: z.literal(4),
  id: z.string(),
  title: z.string(),
  sheets: z.array(mindMapSheetSchema).min(1),
  activeSheetId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

type V2Sheet = z.infer<typeof v2SheetSchema>

function migrateV2Sheet(sheet: V2Sheet): MindMapSheet {
  return {
    id: sheet.id,
    title: sheet.title,
    root: sheet.root,
    themeId: sheet.themeId,
    structure: sheet.structure,
    relationships: sheet.relationships,
    boundaries: sheet.boundaries.map((boundary): Boundary => ({
      id: boundary.id,
      nodeIds: [boundary.nodeId],
      ...(boundary.label !== undefined ? { label: boundary.label } : {}),
      ...(boundary.color !== undefined ? { color: boundary.color } : {}),
    })),
    summaries: sheet.summaries.map((summary): Summary => ({
      id: summary.id,
      nodeIds: [summary.nodeId],
      title: summary.title,
    })),
    createdAt: sheet.createdAt,
    updatedAt: sheet.updatedAt,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function migrateLegacyDocument(input: unknown): MindMapWorkbook {
  const legacy = legacyDocumentSchema.parse(input)
  const sheet = migrateV2Sheet(legacy)

  return {
    schemaVersion: 4,
    id: createId('workbook'),
    title: sheet.title,
    sheets: [sheet],
    activeSheetId: sheet.id,
    createdAt: sheet.createdAt,
    updatedAt: sheet.updatedAt,
  }
}

function migrateV2Workbook(input: unknown): MindMapWorkbook {
  const workbook = v2WorkbookSchema.parse(input)

  return {
    schemaVersion: 4,
    id: workbook.id,
    title: workbook.title,
    sheets: workbook.sheets.map(migrateV2Sheet),
    activeSheetId: workbook.activeSheetId,
    createdAt: workbook.createdAt,
    updatedAt: workbook.updatedAt,
  }
}

export function parseWorkbook(input: unknown): MindMapWorkbook {
  if (isRecord(input)) {
    const version = input.schemaVersion

    if (version === 1) {
      return parseOrThrow(() => migrateLegacyDocument(input), 'migration', 1)
    }
    if (version === 2) {
      return parseOrThrow(() => migrateV2Workbook(input), 'migration', 2)
    }
    if (version === 3) {
      return parseOrThrow(
        () => {
          const workbook = v3WorkbookSchema.parse(input)
          return { ...workbook, schemaVersion: 4 }
        },
        'schema',
        3,
      )
    }
    if (typeof version === 'number' && version !== 4) {
      throw new WorkbookParseError(
        'unsupported-version',
        `Unsupported schemaVersion ${version}`,
        { schemaVersion: version },
      )
    }
  }

  const schemaVersion =
    isRecord(input) && typeof input.schemaVersion === 'number'
      ? input.schemaVersion
      : undefined

  return parseOrThrow(
    () => mindMapWorkbookSchema.parse(input),
    'schema',
    schemaVersion,
  )
}

export type WorkbookParseResult =
  | { success: true; data: MindMapWorkbook }
  | { success: false; error: WorkbookParseError }

export function safeParseWorkbook(input: unknown): WorkbookParseResult {
  try {
    return { success: true, data: parseWorkbook(input) }
  } catch (error) {
    return { success: false, error: normalizeParseError(error, 'schema') }
  }
}
