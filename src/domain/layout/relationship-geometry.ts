import type {
  Relationship,
  RelationshipAnchor,
  RelationshipControlOffset,
  RelationshipLineType,
} from '@/domain/model/types'

import {
  type RelationshipSide,
  type ResolvedRouteAnchor,
  type RoutePoint,
  type RouteRect,
} from './relationship-route'

const EPSILON = 0.01
const BOUNDS_PADDING = 16

export interface RelationshipNodeRect extends RouteRect {
  hasChildren: boolean
}

export type RelationshipHandleKind =
  | 'anchor-from'
  | 'anchor-to'
  | 'control-from'
  | 'control-to'

export interface RelationshipGeometry {
  lineType: RelationshipLineType
  path: string
  points: RoutePoint[]
  startSide: RelationshipSide
  endSide: RelationshipSide
  anchorFrom: RoutePoint
  anchorTo: RoutePoint
  controlFrom: RoutePoint | null
  controlTo: RoutePoint | null
  controlRods: Array<[RoutePoint, RoutePoint]>
  startTangent: RoutePoint
  endTangent: RoutePoint
  labelX: number
  labelY: number
  bounds: RouteRect
}

export interface BuildRelationshipGeometryOptions {
  relationship: Relationship
  from: RelationshipNodeRect
  to: RelationshipNodeRect
  preferredSide?: RelationshipSide
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function clampPosition(value: number): number {
  return clamp(Number.isFinite(value) ? value : 0.5, 0, 1)
}

function centerOf(rect: RouteRect): RoutePoint {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

function distanceBetween(first: RoutePoint, second: RoutePoint): number {
  return Math.hypot(second.x - first.x, second.y - first.y)
}

function normalize(vector: RoutePoint, fallback: RoutePoint): RoutePoint {
  const length = Math.hypot(vector.x, vector.y)
  if (length < EPSILON) return { ...fallback }
  return { x: vector.x / length, y: vector.y / length }
}

export function sideNormal(side: RelationshipSide): RoutePoint {
  switch (side) {
    case 'left':
      return { x: -1, y: 0 }
    case 'right':
      return { x: 1, y: 0 }
    case 'top':
      return { x: 0, y: -1 }
    case 'bottom':
      return { x: 0, y: 1 }
  }
}

export function sidePoint(
  rect: RouteRect,
  side: RelationshipSide,
  position: number,
): RoutePoint {
  const ratio = clampPosition(position)

  switch (side) {
    case 'left':
      return { x: rect.x, y: rect.y + rect.height * ratio }
    case 'right':
      return { x: rect.x + rect.width, y: rect.y + rect.height * ratio }
    case 'top':
      return { x: rect.x + rect.width * ratio, y: rect.y }
    case 'bottom':
      return { x: rect.x + rect.width * ratio, y: rect.y + rect.height }
  }
}

function facingSides(
  from: RelationshipNodeRect,
  to: RelationshipNodeRect,
): { from: RelationshipSide; to: RelationshipSide } {
  const fromCenter = centerOf(from)
  const toCenter = centerOf(to)
  const dx = toCenter.x - fromCenter.x
  const dy = toCenter.y - fromCenter.y

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { from: 'right', to: 'left' } : { from: 'left', to: 'right' }
  }

  return dy >= 0 ? { from: 'bottom', to: 'top' } : { from: 'top', to: 'bottom' }
}

function autoAnchor(
  rect: RelationshipNodeRect,
  side: RelationshipSide,
  offsetCollapseButton: boolean,
): ResolvedRouteAnchor {
  const center = centerOf(rect)

  if (offsetCollapseButton && side === 'right') {
    const offset = Math.min(14, Math.max(0, rect.height / 2 - 4))
    return {
      side,
      point: { x: rect.x + rect.width, y: center.y + offset },
    }
  }

  return { side, point: sidePoint(rect, side, 0.5) }
}

function resolveAnchor(
  rect: RelationshipNodeRect,
  anchor: RelationshipAnchor | undefined,
  autoSide: RelationshipSide,
  offsetCollapseButton: boolean,
): ResolvedRouteAnchor {
  if (anchor) {
    return {
      side: anchor.side,
      point: sidePoint(rect, anchor.side, anchor.position),
    }
  }

  return autoAnchor(rect, autoSide, offsetCollapseButton)
}

export function resolveRelationshipAnchors(
  options: BuildRelationshipGeometryOptions,
): { from: ResolvedRouteAnchor; to: ResolvedRouteAnchor } {
  const sides = options.preferredSide
    ? { from: options.preferredSide, to: options.preferredSide }
    : facingSides(options.from, options.to)

  return {
    from: resolveAnchor(
      options.from,
      options.relationship.anchors?.from,
      sides.from,
      Boolean(options.preferredSide),
    ),
    to: resolveAnchor(
      options.to,
      options.relationship.anchors?.to,
      sides.to,
      Boolean(options.preferredSide),
    ),
  }
}

export function snapAnchorToBorder(rect: RouteRect, point: RoutePoint): RelationshipAnchor {
  const left = { x: rect.x, y: clamp(point.y, rect.y, rect.y + rect.height) }
  const right = {
    x: rect.x + rect.width,
    y: clamp(point.y, rect.y, rect.y + rect.height),
  }
  const top = { x: clamp(point.x, rect.x, rect.x + rect.width), y: rect.y }
  const bottom = {
    x: clamp(point.x, rect.x, rect.x + rect.width),
    y: rect.y + rect.height,
  }
  const candidates: Array<{ side: RelationshipSide; point: RoutePoint }> = [
    { side: 'left', point: left },
    { side: 'right', point: right },
    { side: 'top', point: top },
    { side: 'bottom', point: bottom },
  ]
  const nearest = candidates.reduce((best, candidate) =>
    distanceBetween(candidate.point, point) < distanceBetween(best.point, point)
      ? candidate
      : best,
  )

  switch (nearest.side) {
    case 'left':
    case 'right':
      return {
        side: nearest.side,
        position: rect.height > 0 ? clampPosition((nearest.point.y - rect.y) / rect.height) : 0.5,
      }
    case 'top':
    case 'bottom':
      return {
        side: nearest.side,
        position: rect.width > 0 ? clampPosition((nearest.point.x - rect.x) / rect.width) : 0.5,
      }
  }
}

function defaultControlDistance(
  lineType: RelationshipLineType,
  distance: number,
): number {
  if (lineType === 'bezier') return clamp(distance * 0.35, 40, 140)
  return clamp(distance * 0.2, 24, 80)
}

function controlPoint(
  anchor: ResolvedRouteAnchor,
  offset: RelationshipControlOffset | undefined,
  lineType: RelationshipLineType,
  distance: number,
): RoutePoint {
  if (offset) {
    return { x: anchor.point.x + offset.dx, y: anchor.point.y + offset.dy }
  }

  const normal = sideNormal(anchor.side)
  const length = defaultControlDistance(lineType, distance)
  return {
    x: anchor.point.x + normal.x * length,
    y: anchor.point.y + normal.y * length,
  }
}

function resolveOrthogonalControls(
  anchors: { from: ResolvedRouteAnchor; to: ResolvedRouteAnchor },
  relationship: Relationship,
  distance: number,
): { from: RoutePoint; to: RoutePoint } {
  const start = anchors.from.point
  const end = anchors.to.point
  const startHorizontal =
    anchors.from.side === 'left' || anchors.from.side === 'right'
  const rawFrom = controlPoint(
    anchors.from,
    relationship.controls?.from,
    'orthogonal',
    distance,
  )
  const rawTo = controlPoint(anchors.to, relationship.controls?.to, 'orthogonal', distance)

  if (startHorizontal) {
    const splitX = (rawFrom.x + rawTo.x) / 2
    return {
      from: { x: splitX, y: start.y },
      to: { x: splitX, y: end.y },
    }
  }

  const splitY = (rawFrom.y + rawTo.y) / 2
  return {
    from: { x: start.x, y: splitY },
    to: { x: end.x, y: splitY },
  }
}

function resolveControls(
  anchors: { from: ResolvedRouteAnchor; to: ResolvedRouteAnchor },
  relationship: Relationship,
  lineType: RelationshipLineType,
): { from: RoutePoint; to: RoutePoint } {
  const distance = distanceBetween(anchors.from.point, anchors.to.point)

  if (lineType === 'orthogonal') {
    return resolveOrthogonalControls(anchors, relationship, distance)
  }

  return {
    from: controlPoint(anchors.from, relationship.controls?.from, lineType, distance),
    to: controlPoint(anchors.to, relationship.controls?.to, lineType, distance),
  }
}

function dedupePoints(points: RoutePoint[]): RoutePoint[] {
  const result: RoutePoint[] = []

  for (const point of points) {
    const last = result[result.length - 1]
    if (last && Math.abs(last.x - point.x) < EPSILON && Math.abs(last.y - point.y) < EPSILON) {
      continue
    }
    result.push({ x: point.x, y: point.y })
  }

  return result
}

function simplifyPoints(points: RoutePoint[]): RoutePoint[] {
  const result = dedupePoints(points)
  let index = 1

  while (index < result.length - 1) {
    const previous = result[index - 1]
    const current = result[index]
    const next = result[index + 1]
    const collinearX =
      Math.abs(previous.x - current.x) < EPSILON &&
      Math.abs(current.x - next.x) < EPSILON
    const collinearY =
      Math.abs(previous.y - current.y) < EPSILON &&
      Math.abs(current.y - next.y) < EPSILON

    if (collinearX || collinearY) result.splice(index, 1)
    else index += 1
  }

  return result
}

function segmentPath(points: RoutePoint[], orthogonal: boolean): string {
  let path = ''

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]
    const previous = points[index - 1]

    if (index === 0) {
      path = `M ${point.x} ${point.y}`
    } else if (orthogonal && previous && Math.abs(previous.y - point.y) < EPSILON) {
      path += ` H ${point.x}`
    } else if (orthogonal && previous && Math.abs(previous.x - point.x) < EPSILON) {
      path += ` V ${point.y}`
    } else {
      path += ` L ${point.x} ${point.y}`
    }
  }

  return path
}

function cubicPoint(
  start: RoutePoint,
  control1: RoutePoint,
  control2: RoutePoint,
  end: RoutePoint,
  t: number,
): RoutePoint {
  const inverse = 1 - t
  return {
    x:
      inverse ** 3 * start.x +
      3 * inverse ** 2 * t * control1.x +
      3 * inverse * t ** 2 * control2.x +
      t ** 3 * end.x,
    y:
      inverse ** 3 * start.y +
      3 * inverse ** 2 * t * control1.y +
      3 * inverse * t ** 2 * control2.y +
      t ** 3 * end.y,
  }
}

function polylineMidpoint(points: RoutePoint[]): RoutePoint {
  if (points.length === 0) return { x: 0, y: 0 }
  if (points.length === 1) return { ...points[0] }

  let total = 0
  for (let index = 1; index < points.length; index += 1) {
    total += distanceBetween(points[index - 1], points[index])
  }

  if (total < EPSILON) return { ...points[0] }

  let remaining = total / 2
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1]
    const end = points[index]
    const length = distanceBetween(start, end)
    if (remaining <= length) {
      const ratio = length < EPSILON ? 0 : remaining / length
      return {
        x: start.x + (end.x - start.x) * ratio,
        y: start.y + (end.y - start.y) * ratio,
      }
    }
    remaining -= length
  }

  return { ...points[points.length - 1] }
}

function boundsFor(points: RoutePoint[]): RouteRect {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const point of points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }

  return {
    x: minX - BOUNDS_PADDING,
    y: minY - BOUNDS_PADDING,
    width: maxX - minX + BOUNDS_PADDING * 2,
    height: maxY - minY + BOUNDS_PADDING * 2,
  }
}

function pathTangents(
  points: RoutePoint[],
  startSide: RelationshipSide,
  endSide: RelationshipSide,
): { start: RoutePoint; end: RoutePoint } {
  const chord = normalize(
    {
      x: (points[points.length - 1]?.x ?? 0) - (points[0]?.x ?? 0),
      y: (points[points.length - 1]?.y ?? 0) - (points[0]?.y ?? 0),
    },
    { x: 1, y: 0 },
  )
  let start = { ...chord }
  let end = { ...chord }

  for (let index = 1; index < points.length; index += 1) {
    const vector = {
      x: points[index].x - points[0].x,
      y: points[index].y - points[0].y,
    }
    if (Math.hypot(vector.x, vector.y) >= EPSILON) {
      start = normalize(vector, chord)
      break
    }
  }

  for (let index = points.length - 2; index >= 0; index -= 1) {
    const vector = {
      x: points[points.length - 1].x - points[index].x,
      y: points[points.length - 1].y - points[index].y,
    }
    if (Math.hypot(vector.x, vector.y) >= EPSILON) {
      end = normalize(vector, chord)
      break
    }
  }

  if (Math.hypot(chord.x, chord.y) < EPSILON) {
    start = sideNormal(startSide)
    end = { x: -sideNormal(endSide).x, y: -sideNormal(endSide).y }
  }

  return { start, end }
}

interface MakeGeometryOptions {
  lineType: RelationshipLineType
  path: string
  points: RoutePoint[]
  startSide: RelationshipSide
  endSide: RelationshipSide
  anchorFrom: RoutePoint
  anchorTo: RoutePoint
  controlFrom: RoutePoint | null
  controlTo: RoutePoint | null
  controlRods?: Array<[RoutePoint, RoutePoint]>
  label?: RoutePoint
  startTangent?: RoutePoint
  endTangent?: RoutePoint
}

function makeGeometry(options: MakeGeometryOptions): RelationshipGeometry {
  const tangents = pathTangents(options.points, options.startSide, options.endSide)
  const label = options.label ?? polylineMidpoint(options.points)
  const boundsPoints = [...options.points]
  if (options.controlFrom) boundsPoints.push(options.controlFrom)
  if (options.controlTo) boundsPoints.push(options.controlTo)

  return {
    lineType: options.lineType,
    path: options.path,
    points: options.points,
    startSide: options.startSide,
    endSide: options.endSide,
    anchorFrom: options.anchorFrom,
    anchorTo: options.anchorTo,
    controlFrom: options.controlFrom,
    controlTo: options.controlTo,
    controlRods: options.controlRods ?? [],
    startTangent: options.startTangent ?? tangents.start,
    endTangent: options.endTangent ?? tangents.end,
    labelX: label.x,
    labelY: label.y,
    bounds: boundsFor(boundsPoints),
  }
}

function buildStraight(
  anchors: { from: ResolvedRouteAnchor; to: ResolvedRouteAnchor },
): RelationshipGeometry {
  const points = [anchors.from.point, anchors.to.point]
  return makeGeometry({
    lineType: 'straight',
    path: segmentPath(points, false),
    points,
    startSide: anchors.from.side,
    endSide: anchors.to.side,
    anchorFrom: anchors.from.point,
    anchorTo: anchors.to.point,
    controlFrom: null,
    controlTo: null,
  })
}

function buildBezier(
  anchors: { from: ResolvedRouteAnchor; to: ResolvedRouteAnchor },
  controls: { from: RoutePoint; to: RoutePoint },
): RelationshipGeometry {
  const start = anchors.from.point
  const end = anchors.to.point
  const chord = normalize({ x: end.x - start.x, y: end.y - start.y }, sideNormal(anchors.from.side))
  const startTangent = normalize(
    { x: controls.from.x - start.x, y: controls.from.y - start.y },
    chord,
  )
  const endTangent = normalize(
    { x: end.x - controls.to.x, y: end.y - controls.to.y },
    chord,
  )

  return makeGeometry({
    lineType: 'bezier',
    path: `M ${start.x} ${start.y} C ${controls.from.x} ${controls.from.y}, ${controls.to.x} ${controls.to.y}, ${end.x} ${end.y}`,
    points: [start, end],
    startSide: anchors.from.side,
    endSide: anchors.to.side,
    anchorFrom: start,
    anchorTo: end,
    controlFrom: controls.from,
    controlTo: controls.to,
    controlRods: [
      [start, controls.from],
      [end, controls.to],
    ],
    label: cubicPoint(start, controls.from, controls.to, end, 0.5),
    startTangent,
    endTangent,
  })
}

function buildPolyline(
  anchors: { from: ResolvedRouteAnchor; to: ResolvedRouteAnchor },
  controls: { from: RoutePoint; to: RoutePoint },
): RelationshipGeometry {
  const points = simplifyPoints([
    anchors.from.point,
    controls.from,
    controls.to,
    anchors.to.point,
  ])

  return makeGeometry({
    lineType: 'polyline',
    path: segmentPath(points, false),
    points,
    startSide: anchors.from.side,
    endSide: anchors.to.side,
    anchorFrom: anchors.from.point,
    anchorTo: anchors.to.point,
    controlFrom: controls.from,
    controlTo: controls.to,
  })
}

function orthogonalPoints(
  anchors: { from: ResolvedRouteAnchor; to: ResolvedRouteAnchor },
  controls: { from: RoutePoint; to: RoutePoint },
): RoutePoint[] {
  const start = anchors.from.point
  const end = anchors.to.point
  const startHorizontal =
    anchors.from.side === 'left' || anchors.from.side === 'right'

  if (startHorizontal) {
    return simplifyPoints([
      start,
      { x: controls.from.x, y: start.y },
      { x: controls.from.x, y: end.y },
      end,
    ])
  }

  return simplifyPoints([
    start,
    { x: start.x, y: controls.from.y },
    { x: end.x, y: controls.from.y },
    end,
  ])
}

function buildManualOrthogonal(
  anchors: { from: ResolvedRouteAnchor; to: ResolvedRouteAnchor },
  controls: { from: RoutePoint; to: RoutePoint },
): RelationshipGeometry {
  const points = orthogonalPoints(anchors, controls)

  return makeGeometry({
    lineType: 'orthogonal',
    path: segmentPath(points, true),
    points,
    startSide: anchors.from.side,
    endSide: anchors.to.side,
    anchorFrom: anchors.from.point,
    anchorTo: anchors.to.point,
    controlFrom: controls.from,
    controlTo: controls.to,
  })
}

export function buildRelationshipGeometry(
  options: BuildRelationshipGeometryOptions,
): RelationshipGeometry {
  const lineType = options.relationship.style?.line ?? 'orthogonal'
  const anchors = resolveRelationshipAnchors(options)

  switch (lineType) {
    case 'straight':
      return buildStraight(anchors)
    case 'bezier': {
      const controls = resolveControls(anchors, options.relationship, 'bezier')
      return buildBezier(anchors, controls)
    }
    case 'polyline': {
      const controls = resolveControls(anchors, options.relationship, 'polyline')
      return buildPolyline(anchors, controls)
    }
    case 'orthogonal': {
      const controls = resolveControls(anchors, options.relationship, 'orthogonal')
      return buildManualOrthogonal(anchors, controls)
    }
  }
}
