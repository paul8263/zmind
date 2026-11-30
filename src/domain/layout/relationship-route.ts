export interface RoutePoint {
  x: number
  y: number
}

export interface RouteRect {
  x: number
  y: number
  width: number
  height: number
}

export type RelationshipSide = 'left' | 'right' | 'top' | 'bottom'

export interface RelationshipRoute {
  path: string
  points: RoutePoint[]
  labelX: number
  labelY: number
  bounds: RouteRect
  startSide: RelationshipSide
  endSide: RelationshipSide
}

type RawRelationshipRoute = Omit<RelationshipRoute, 'startSide' | 'endSide'>

export function sideForPoint(rect: RouteRect, point: RoutePoint): RelationshipSide {
  const distances: Array<{ side: RelationshipSide; distance: number }> = [
    { side: 'left', distance: Math.abs(point.x - rect.x) },
    { side: 'right', distance: Math.abs(point.x - (rect.x + rect.width)) },
    { side: 'top', distance: Math.abs(point.y - rect.y) },
    { side: 'bottom', distance: Math.abs(point.y - (rect.y + rect.height)) },
  ]

  return distances.sort((first, second) => first.distance - second.distance)[0].side
}

export interface RelationshipRouteOptions {
  preferredSide?: RelationshipSide
  avoidPoints?: RoutePoint[]
  sourceHasChildren?: boolean
  targetHasChildren?: boolean
}

interface Obstacle extends RouteRect {
  id?: string
  margin?: number
}

const DIRECTIONS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
] as const

const TURN_PENALTY = 0.8
const MAX_ITERATIONS = 200_000
const LANE_MARGIN = 20
const ANCHOR_LEAD = 12
const ANCHOR_CLEARANCE = 6

function inflate(rect: RouteRect, margin: number): RouteRect {
  return {
    x: rect.x - margin,
    y: rect.y - margin,
    width: rect.width + margin * 2,
    height: rect.height + margin * 2,
  }
}

function contains(rect: RouteRect, point: RoutePoint): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  )
}

function segmentClear(start: RoutePoint, end: RoutePoint, rects: RouteRect[]): boolean {
  const steps = Math.max(2, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / 6))

  for (let index = 0; index <= steps; index += 1) {
    const ratio = index / steps
    const point = {
      x: start.x + (end.x - start.x) * ratio,
      y: start.y + (end.y - start.y) * ratio,
    }
    if (rects.some((rect) => contains(rect, point))) return false
  }

  return true
}

function segmentClearPoints(
  start: RoutePoint,
  end: RoutePoint,
  points: RoutePoint[],
  radius = 8,
): boolean {
  if (points.length === 0) return true

  const steps = Math.max(2, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / 6))
  for (let index = 0; index <= steps; index += 1) {
    const ratio = index / steps
    const point = {
      x: start.x + (end.x - start.x) * ratio,
      y: start.y + (end.y - start.y) * ratio,
    }
    if (
      points.some(
        (avoid) =>
          Math.abs(avoid.x - point.x) <= radius && Math.abs(avoid.y - point.y) <= radius,
      )
    ) {
      return false
    }
  }

  return true
}

export function sampleRoutePoints(points: RoutePoint[], step = 12): RoutePoint[] {
  const samples: RoutePoint[] = []

  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1]
    const end = points[index]
    const count = Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / step))
    for (let part = 0; part <= count; part += 1) {
      const ratio = part / count
      samples.push({
        x: start.x + (end.x - start.x) * ratio,
        y: start.y + (end.y - start.y) * ratio,
      })
    }
  }

  return samples
}

function edgeAnchors(source: RouteRect, target: RouteRect) {
  const sourceCenter = {
    x: source.x + source.width / 2,
    y: source.y + source.height / 2,
  }
  const targetCenter = {
    x: target.x + target.width / 2,
    y: target.y + target.height / 2,
  }
  const dx = targetCenter.x - sourceCenter.x
  const dy = targetCenter.y - sourceCenter.y

  if (Math.abs(dx) >= Math.abs(dy)) {
    return {
      start: { x: dx >= 0 ? source.x + source.width : source.x, y: sourceCenter.y },
      end: { x: dx >= 0 ? target.x : target.x + target.width, y: targetCenter.y },
    }
  }

  return {
    start: { x: sourceCenter.x, y: dy >= 0 ? source.y + source.height : source.y },
    end: { x: targetCenter.x, y: dy >= 0 ? target.y : target.y + target.height },
  }
}

function sideAnchors(
  source: RouteRect,
  target: RouteRect,
  side: RelationshipSide,
  sourceHasChildren = false,
  targetHasChildren = false,
) {
  const sourceCenter = {
    x: source.x + source.width / 2,
    y: source.y + source.height / 2,
  }
  const targetCenter = {
    x: target.x + target.width / 2,
    y: target.y + target.height / 2,
  }

  switch (side) {
    case 'right': {
      const sourceOffset = sourceHasChildren
        ? Math.min(14, Math.max(0, source.height / 2 - 4))
        : 0
      const targetOffset = targetHasChildren
        ? Math.min(14, Math.max(0, target.height / 2 - 4))
        : 0

      return {
        start: { x: source.x + source.width, y: sourceCenter.y + sourceOffset },
        end: { x: target.x + target.width, y: targetCenter.y + targetOffset },
      }
    }
    case 'left':
      return {
        start: { x: source.x, y: sourceCenter.y },
        end: { x: target.x, y: targetCenter.y },
      }
    case 'top':
      return {
        start: { x: sourceCenter.x, y: source.y },
        end: { x: targetCenter.x, y: target.y },
      }
    case 'bottom':
      return {
        start: { x: sourceCenter.x, y: source.y + source.height },
        end: { x: targetCenter.x, y: target.y + target.height },
      }
  }
}

function laneFor(side: RelationshipSide, rects: RouteRect[]): number {
  switch (side) {
    case 'right':
      return Math.max(...rects.map((rect) => rect.x + rect.width)) + LANE_MARGIN
    case 'left':
      return Math.min(...rects.map((rect) => rect.x)) - LANE_MARGIN
    case 'top':
      return Math.min(...rects.map((rect) => rect.y)) - LANE_MARGIN
    case 'bottom':
      return Math.max(...rects.map((rect) => rect.y + rect.height)) + LANE_MARGIN
  }
}

function lanePoint(
  side: RelationshipSide,
  lane: number,
  point: RoutePoint,
): RoutePoint {
  if (side === 'left' || side === 'right') return { x: lane, y: point.y }
  return { x: point.x, y: lane }
}

function leadPoint(point: RoutePoint, side: RelationshipSide): RoutePoint {
  switch (side) {
    case 'right':
      return { x: point.x + ANCHOR_LEAD, y: point.y }
    case 'left':
      return { x: point.x - ANCHOR_LEAD, y: point.y }
    case 'top':
      return { x: point.x, y: point.y - ANCHOR_LEAD }
    case 'bottom':
      return { x: point.x, y: point.y + ANCHOR_LEAD }
  }
}

function simplify(points: RoutePoint[]): RoutePoint[] {
  const result: RoutePoint[] = []

  for (const point of points) {
    const last = result[result.length - 1]
    if (last && Math.abs(last.x - point.x) < 0.01 && Math.abs(last.y - point.y) < 0.01) {
      continue
    }
    result.push(point)
  }

  let index = 1
  while (index < result.length - 1) {
    const previous = result[index - 1]
    const current = result[index]
    const next = result[index + 1]
    const collinearX =
      Math.abs(previous.x - current.x) < 0.01 && Math.abs(current.x - next.x) < 0.01
    const collinearY =
      Math.abs(previous.y - current.y) < 0.01 && Math.abs(current.y - next.y) < 0.01

    if (collinearX || collinearY) result.splice(index, 1)
    else index += 1
  }

  return result
}

function pathString(points: RoutePoint[]): string {
  let path = ''

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]
    const previous = points[index - 1]
    if (index === 0) {
      path = `M ${point.x} ${point.y}`
    } else if (previous && Math.abs(previous.y - point.y) < 0.01) {
      path += ` H ${point.x}`
    } else if (previous && Math.abs(previous.x - point.x) < 0.01) {
      path += ` V ${point.y}`
    } else {
      path += ` L ${point.x} ${point.y}`
    }
  }

  return path
}

function directRoute(start: RoutePoint, end: RoutePoint): RawRelationshipRoute {
  return routeFromPoints([start, end])
}

function routeFromPoints(
  points: RoutePoint[],
  simplifyInput = true,
): RawRelationshipRoute {
  const simplified = simplifyInput ? simplify(points) : points
  let labelX = simplified[0].x
  let labelY = simplified[0].y
  let longest = 0

  for (let index = 1; index < simplified.length; index += 1) {
    const previous = simplified[index - 1]
    const current = simplified[index]
    const length = Math.abs(current.x - previous.x) + Math.abs(current.y - previous.y)
    if (length > longest) {
      longest = length
      labelX = (previous.x + current.x) / 2
      labelY = (previous.y + current.y) / 2
    }
  }

  return {
    path: pathString(simplified),
    points: simplified,
    labelX,
    labelY,
    bounds: {
      x: Math.min(...simplified.map((point) => point.x)) - 16,
      y: Math.min(...simplified.map((point) => point.y)) - 16,
      width:
        Math.max(...simplified.map((point) => point.x)) -
        Math.min(...simplified.map((point) => point.x)) +
        32,
      height:
        Math.max(...simplified.map((point) => point.y)) -
        Math.min(...simplified.map((point) => point.y)) +
        32,
    },
  }
}

class MinHeap {
  private keys: number[] = []
  private values: number[] = []

  get size(): number {
    return this.keys.length
  }

  push(value: number, key: number) {
    this.keys.push(key)
    this.values.push(value)
    let index = this.keys.length - 1

    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      if (this.keys[parent] <= this.keys[index]) break
      this.swap(parent, index)
      index = parent
    }
  }

  pop(): number | undefined {
    if (this.keys.length === 0) return undefined

    const value = this.values[0]
    const lastKey = this.keys.pop()
    const lastValue = this.values.pop()
    if (this.keys.length > 0 && lastKey !== undefined && lastValue !== undefined) {
      this.keys[0] = lastKey
      this.values[0] = lastValue
      let index = 0

      while (true) {
        const left = index * 2 + 1
        const right = left + 1
        let smallest = index

        if (left < this.keys.length && this.keys[left] < this.keys[smallest]) smallest = left
        if (right < this.keys.length && this.keys[right] < this.keys[smallest]) smallest = right
        if (smallest === index) break
        this.swap(index, smallest)
        index = smallest
      }
    }

    return value
  }

  private swap(first: number, second: number) {
    const key = this.keys[first]
    this.keys[first] = this.keys[second]
    this.keys[second] = key
    const value = this.values[first]
    this.values[first] = this.values[second]
    this.values[second] = value
  }
}

function findGridPath(
  start: RoutePoint,
  end: RoutePoint,
  obstacles: Obstacle[],
  avoidPoints: RoutePoint[] = [],
): RoutePoint[] | null {
  const blockedRects = obstacles.map((obstacle) => inflate(obstacle, obstacle.margin ?? 14))
  const minX = Math.min(start.x, end.x, ...blockedRects.map((rect) => rect.x)) - 24
  const minY = Math.min(start.y, end.y, ...blockedRects.map((rect) => rect.y)) - 24
  const maxX =
    Math.max(start.x, end.x, ...blockedRects.map((rect) => rect.x + rect.width)) + 24
  const maxY =
    Math.max(start.y, end.y, ...blockedRects.map((rect) => rect.y + rect.height)) + 24
  const width = Math.max(1, maxX - minX)
  const height = Math.max(1, maxY - minY)
  const cellSize = Math.max(16, Math.ceil(Math.sqrt((width * height) / 80_000)))
  const cols = Math.max(1, Math.ceil(width / cellSize) + 1)
  const rows = Math.max(1, Math.ceil(height / cellSize) + 1)
  const blocked = new Uint8Array(cols * rows)

  for (const rect of blockedRects) {
    const fromCol = Math.max(0, Math.floor((rect.x - minX) / cellSize))
    const toCol = Math.min(cols - 1, Math.ceil((rect.x + rect.width - minX) / cellSize))
    const fromRow = Math.max(0, Math.floor((rect.y - minY) / cellSize))
    const toRow = Math.min(rows - 1, Math.ceil((rect.y + rect.height - minY) / cellSize))

    for (let row = fromRow; row <= toRow; row += 1) {
      for (let col = fromCol; col <= toCol; col += 1) {
        const center = {
          x: minX + (col + 0.5) * cellSize,
          y: minY + (row + 0.5) * cellSize,
        }
        if (contains(rect, center)) blocked[row * cols + col] = 1
      }
    }
  }

  const cellOf = (point: RoutePoint) => ({
    col: Math.max(0, Math.min(cols - 1, Math.floor((point.x - minX) / cellSize))),
    row: Math.max(0, Math.min(rows - 1, Math.floor((point.y - minY) / cellSize))),
  })

  const nearestFree = (point: RoutePoint): number | null => {
    const origin = cellOf(point)
    if (!blocked[origin.row * cols + origin.col]) {
      return origin.row * cols + origin.col
    }

    for (let radius = 1; radius <= 12; radius += 1) {
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue
          const row = origin.row + dy
          const col = origin.col + dx
          if (row < 0 || row >= rows || col < 0 || col >= cols) continue
          const cell = row * cols + col
          if (!blocked[cell]) return cell
        }
      }
    }

    return null
  }

  const penalty = new Uint8Array(cols * rows)
  for (const point of avoidPoints) {
    const origin = cellOf(point)
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const row = origin.row + dy
        const col = origin.col + dx
        if (row < 0 || row >= rows || col < 0 || col >= cols) continue
        penalty[row * cols + col] = 6
      }
    }
  }

  const startCell = nearestFree(start)
  const endCell = nearestFree(end)
  if (startCell === null || endCell === null) return null

  const startState = startCell * 5
  const stateKey = (cell: number, direction: number) => cell * 5 + direction + 1
  const cellOfState = (state: number) => Math.floor(state / 5)
  const directionOfState = (state: number) => (state % 5) - 1
  const gScore = new Map<number, number>([[startState, 0]])
  const cameFrom = new Map<number, number>()
  const closed = new Set<number>()
  const heap = new MinHeap()
  const heuristic = (cell: number) => {
    const col = cell % cols
    const row = Math.floor(cell / cols)
    const endCol = endCell % cols
    const endRow = Math.floor(endCell / cols)
    return Math.abs(col - endCol) + Math.abs(row - endRow)
  }

  heap.push(startState, heuristic(startCell))
  let goalState: number | null = null
  let iterations = 0

  while (heap.size > 0 && iterations < MAX_ITERATIONS) {
    iterations += 1
    const current = heap.pop()
    if (current === undefined || closed.has(current)) continue
    closed.add(current)

    const cell = cellOfState(current)
    if (cell === endCell) {
      goalState = current
      break
    }

    const direction = directionOfState(current)
    const col = cell % cols
    const row = Math.floor(cell / cols)

    for (let nextDirection = 0; nextDirection < DIRECTIONS.length; nextDirection += 1) {
      const nextCol = col + DIRECTIONS[nextDirection].x
      const nextRow = row + DIRECTIONS[nextDirection].y
      if (nextCol < 0 || nextCol >= cols || nextRow < 0 || nextRow >= rows) continue

      const nextCell = nextRow * cols + nextCol
      if (blocked[nextCell]) continue

      const nextState = stateKey(nextCell, nextDirection)
      const stepCost =
        1 +
        (direction >= 0 && direction !== nextDirection ? TURN_PENALTY : 0) +
        penalty[nextCell]
      const tentative = (gScore.get(current) ?? Number.POSITIVE_INFINITY) + stepCost
      if (tentative >= (gScore.get(nextState) ?? Number.POSITIVE_INFINITY)) continue

      gScore.set(nextState, tentative)
      cameFrom.set(nextState, current)
      heap.push(nextState, tentative + heuristic(nextCell))
    }
  }

  if (goalState === null) return null

  const cells: number[] = []
  let state: number | undefined = goalState
  while (state !== undefined) {
    cells.push(cellOfState(state))
    if (state === startState) break
    state = cameFrom.get(state)
  }
  cells.reverse()

  const centers = cells.map((cell) => ({
    x: minX + ((cell % cols) + 0.5) * cellSize,
    y: minY + (Math.floor(cell / cols) + 0.5) * cellSize,
  }))

  return simplify([start, ...centers, end])
}

export interface ResolvedRouteAnchor {
  point: RoutePoint
  side: RelationshipSide
}

export function routeBetweenAnchors(
  source: RouteRect,
  target: RouteRect,
  startAnchor: ResolvedRouteAnchor,
  endAnchor: ResolvedRouteAnchor,
  obstacles: Obstacle[],
  avoidPoints: RoutePoint[] = [],
): RelationshipRoute | null {
  const startLead = leadPoint(startAnchor.point, startAnchor.side)
  const endLead = leadPoint(endAnchor.point, endAnchor.side)
  const routingObstacles: Obstacle[] = [
    ...obstacles,
    { ...source, margin: ANCHOR_CLEARANCE },
    { ...target, margin: ANCHOR_CLEARANCE },
  ]
  let raw: RawRelationshipRoute | null = null

  if (startAnchor.side === endAnchor.side) {
    const lane = laneFor(startAnchor.side, [source, target, ...obstacles])
    const startLane = lanePoint(startAnchor.side, lane, startLead)
    const endLane = lanePoint(startAnchor.side, lane, endLead)
    const first = findGridPath(startLead, startLane, routingObstacles, avoidPoints)
    const second = findGridPath(endLead, endLane, routingObstacles, avoidPoints)

    if (first && second) {
      const lanePoints = simplify([...first, ...second.slice().reverse()])
      raw = routeFromPoints([startAnchor.point, ...lanePoints, endAnchor.point], false)
    }
  }

  if (!raw) {
    const directBlocked = [
      ...obstacles.map((obstacle) => inflate(obstacle, obstacle.margin ?? 14)),
      inflate(source, ANCHOR_CLEARANCE),
      inflate(target, ANCHOR_CLEARANCE),
    ]
    if (
      segmentClear(startLead, endLead, directBlocked) &&
      segmentClearPoints(startLead, endLead, avoidPoints)
    ) {
      raw = routeFromPoints(
        [startAnchor.point, startLead, endLead, endAnchor.point],
        false,
      )
    }
  }

  if (!raw) {
    const path = findGridPath(startLead, endLead, routingObstacles, avoidPoints)
    if (path) raw = routeFromPoints([startAnchor.point, ...path, endAnchor.point], false)
  }

  if (!raw) return null

  return {
    ...raw,
    startSide: startAnchor.side,
    endSide: endAnchor.side,
  }
}

export function orthogonalizeRoutePoints(
  points: RoutePoint[],
  startSide: RelationshipSide,
  endSide: RelationshipSide,
): RoutePoint[] {
  if (points.length < 2) return points.slice()

  const input: RoutePoint[] = []
  for (const point of points) {
    const last = input[input.length - 1]
    if (last && Math.abs(last.x - point.x) < 0.01 && Math.abs(last.y - point.y) < 0.01) {
      continue
    }
    input.push(point)
  }

  const startHorizontal = startSide === 'left' || startSide === 'right'
  const endHorizontal = endSide === 'left' || endSide === 'right'
  const result: RoutePoint[] = [input[0]]

  for (let index = 1; index < input.length; index += 1) {
    const start = result[result.length - 1]
    const end = input[index]
    const dx = end.x - start.x
    const dy = end.y - start.y
    if (Math.abs(dx) < 0.01 || Math.abs(dy) < 0.01) {
      result.push(end)
      continue
    }

    let elbow: RoutePoint
    if (index === 1) {
      elbow = startHorizontal ? { x: end.x, y: start.y } : { x: start.x, y: end.y }
    } else if (index === input.length - 1) {
      elbow = endHorizontal ? { x: start.x, y: end.y } : { x: end.x, y: start.y }
    } else {
      const previous = result[result.length - 2]
      const previousHorizontal = previous
        ? Math.abs(previous.y - start.y) < 0.01
        : startHorizontal
      elbow = previousHorizontal ? { x: end.x, y: start.y } : { x: start.x, y: end.y }
    }

    result.push(elbow, end)
  }

  return simplify(result)
}

export function routeRelationship(
  source: RouteRect,
  target: RouteRect,
  obstacles: Obstacle[],
  options: RelationshipRouteOptions = {},
): RelationshipRoute | null {
  const anchors = options.preferredSide
    ? sideAnchors(
        source,
        target,
        options.preferredSide,
        options.sourceHasChildren,
        options.targetHasChildren,
      )
    : edgeAnchors(source, target)
  const blockedRects = obstacles.map((obstacle) => inflate(obstacle, 14))
  const avoidPoints = options.avoidPoints ?? []
  const startSide = options.preferredSide ?? sideForPoint(source, anchors.start)
  const endSide = options.preferredSide ?? sideForPoint(target, anchors.end)
  let raw: RawRelationshipRoute | null = null

  if (options.preferredSide) {
    const startLead = leadPoint(anchors.start, startSide)
    const endLead = leadPoint(anchors.end, endSide)
    const allRects = [source, target, ...obstacles]
    const lane = laneFor(options.preferredSide, allRects)
    const startLane = lanePoint(options.preferredSide, lane, startLead)
    const endLane = lanePoint(options.preferredSide, lane, endLead)
    const routingObstacles: Obstacle[] = [
      ...obstacles,
      { ...source, margin: ANCHOR_CLEARANCE },
      { ...target, margin: ANCHOR_CLEARANCE },
    ]
    const first = findGridPath(startLead, startLane, routingObstacles, avoidPoints)
    const second = findGridPath(endLead, endLane, routingObstacles, avoidPoints)

    if (first && second) {
      const lanePoints = simplify([...first, ...second.slice().reverse()])
      raw = routeFromPoints([anchors.start, ...lanePoints, anchors.end], false)
    }
  }

  if (
    !raw &&
    segmentClear(anchors.start, anchors.end, blockedRects) &&
    segmentClearPoints(anchors.start, anchors.end, avoidPoints)
  ) {
    raw = directRoute(anchors.start, anchors.end)
  }

  if (!raw) {
    const path = findGridPath(anchors.start, anchors.end, obstacles, avoidPoints)
    if (path) raw = routeFromPoints(path)
  }

  if (!raw) return null

  return {
    ...raw,
    startSide,
    endSide,
  }
}
