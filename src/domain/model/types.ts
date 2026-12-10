export type Structure =
  | 'logic-right'
  | 'logic-left'
  | 'logic-both'
  | 'org-down'
  | 'mind-map'
  | 'fishbone'
  | 'timeline'
  | 'bracket'

export type LineStyle = 'solid' | 'dashed' | 'dotted'

export type NodeShape = 'rounded' | 'rect' | 'ellipse' | 'underline' | 'none'

export interface NodeStyle {
  fill?: string
  borderColor?: string
  borderWidth?: number
  borderRadius?: number
  fontFamily?: string
  fontSize?: number
  fontWeight?: 'normal' | 'bold'
  fontStyle?: 'normal' | 'italic'
  textColor?: string
  textAlign?: 'left' | 'center' | 'right'
  underline?: boolean
  strike?: boolean
  lineColor?: string
  lineWidth?: number
  lineStyle?: LineStyle
  shape?: NodeShape
}

export type MarkerType = 'solid' | 'priority' | 'progress' | 'flag' | 'star' | 'portrait' | 'symbol'

export type MarkerColor =
  'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'purple' | 'gray'

export type MarkerSymbol =
  | 'heart'
  | 'thumb-up'
  | 'thumb-down'
  | 'bolt'
  | 'hourglass'
  | 'pin'
  | 'lightbulb'
  | 'check'
  | 'cross'
  | 'question'
  | 'exclamation'

export interface Marker {
  type: MarkerType
  color?: MarkerColor
  value?: string
}

export interface ImageRef {
  src: string
  width?: number
  height?: number
}

export interface TextRun {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  color?: string
  fontSize?: number
}

export interface TopicNode {
  id: string
  title: string
  titleRuns?: TextRun[]
  children: TopicNode[]
  collapsed: boolean
  style?: NodeStyle
  notes?: string
  markers?: Marker[]
  hyperlink?: string
  image?: ImageRef
  layout?: {
    width?: number
    offsetX?: number
    offsetY?: number
  }
  meta?: Record<string, unknown>
}

export type RelationshipLineType = 'straight' | 'bezier' | 'polyline' | 'orthogonal'

export type RelationshipAnchorSide = 'left' | 'right' | 'top' | 'bottom'

export interface RelationshipAnchor {
  side: RelationshipAnchorSide
  /** 0..1 along the edge: top→bottom for left/right, left→right for top/bottom */
  position: number
}

export interface RelationshipControlOffset {
  dx: number
  dy: number
}

export interface Relationship {
  id: string
  fromId: string
  toId: string
  label?: string
  style?: {
    color?: string
    width?: number
    dashed?: boolean
    arrow?: 'target' | 'both' | 'none'
    line?: RelationshipLineType
  }
  anchors?: {
    from?: RelationshipAnchor
    to?: RelationshipAnchor
  }
  controls?: {
    from?: RelationshipControlOffset
    to?: RelationshipControlOffset
  }
}

export interface Boundary {
  id: string
  nodeIds: string[]
  label?: string
  color?: string
}

export interface Summary {
  id: string
  nodeIds: string[]
  title: string
  color?: string
}

export interface MindMapSheet {
  id: string
  title: string
  root: TopicNode
  themeId: string
  structure: Structure
  numbering?: boolean
  relationships: Relationship[]
  boundaries: Boundary[]
  summaries: Summary[]
  createdAt: string
  updatedAt: string
}

export interface MindMapWorkbook {
  schemaVersion: 4
  id: string
  title: string
  sheets: MindMapSheet[]
  activeSheetId: string
  createdAt: string
  updatedAt: string
}
