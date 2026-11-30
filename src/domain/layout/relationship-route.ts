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

export interface RelationshipRoute {
  path: string
  points: RoutePoint[]
  labelX: number
  labelY: number
  bounds: RouteRect
}

interface Obstacle extends RouteRect {
  id?: string
}

const DIRECTIONS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
] as const

const TURN_PENALTY = 0.8
const MAX_ITERATIONS = 200_000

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

function directRoute(start: RoutePoint, end: RoutePoint): RelationshipRoute {
  return {
    path: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
    points: [start, end],
    labelX: (start.x + end.x) / 2,
    labelY: (start.y + end.y) / 2,
    bounds: {
      x: Math.min(start.x, end.x) - 16,
      y: Math.min(start.y, end.y) - 16,
      width: Math.abs(end.x - start.x) + 32,
      height: Math.abs(end.y - start.y) + 32,
    },
  }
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

export function routeRelationship(
  source: RouteRect,
  target: RouteRect,
  obstacles: Obstacle[],
): RelationshipRoute | null {
  const { start, end } = edgeAnchors(source, target)
  const blockedRects = obstacles.map((obstacle) => inflate(obstacle, 14))

  if (segmentClear(start, end, blockedRects)) {
    return directRoute(start, end)
  }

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
      const stepCost = 1 + (direction >= 0 && direction !== nextDirection ? TURN_PENALTY : 0)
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
  const points = simplify([start, ...centers, end])
  if (points.length < 2) return null

  let labelX = points[0].x
  let labelY = points[0].y
  let longest = 0

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]
    const current = points[index]
    const length = Math.abs(current.x - previous.x) + Math.abs(current.y - previous.y)
    if (length > longest) {
      longest = length
      labelX = (previous.x + current.x) / 2
      labelY = (previous.y + current.y) / 2
    }
  }

  const bounds = {
    x: Math.min(...points.map((point) => point.x)) - 16,
    y: Math.min(...points.map((point) => point.y)) - 16,
    width:
      Math.max(...points.map((point) => point.x)) -
      Math.min(...points.map((point) => point.x)) +
      32,
    height:
      Math.max(...points.map((point) => point.y)) -
      Math.min(...points.map((point) => point.y)) +
      32,
  }

  return {
    path: pathString(points),
    points,
    labelX,
    labelY,
    bounds,
  }
}
