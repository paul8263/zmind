// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { routeRelationship, type RoutePoint, type RouteRect } from './relationship-route'

function contains(rect: RouteRect, point: RoutePoint): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  )
}

function segmentHitsRect(start: RoutePoint, end: RoutePoint, rect: RouteRect): boolean {
  const steps = Math.max(2, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y)))

  for (let index = 0; index <= steps; index += 1) {
    const ratio = index / steps
    const point = {
      x: start.x + (end.x - start.x) * ratio,
      y: start.y + (end.y - start.y) * ratio,
    }
    if (contains(rect, point)) return true
  }

  return false
}

describe('relationship routing', () => {
  it('routes around a topic between the two endpoints', () => {
    const source = { x: 0, y: 0, width: 100, height: 40 }
    const target = { x: 300, y: 0, width: 100, height: 40 }
    const obstacle = { id: 'middle', x: 150, y: -20, width: 60, height: 80 }

    const route = routeRelationship(source, target, [obstacle])
    expect(route).not.toBeNull()
    if (!route) return

    for (let index = 1; index < route.points.length; index += 1) {
      expect(segmentHitsRect(route.points[index - 1], route.points[index], obstacle)).toBe(false)
    }
  })

  it('routes adjacent topics directly', () => {
    const source = { x: 0, y: 0, width: 100, height: 40 }
    const target = { x: 180, y: 0, width: 100, height: 40 }

    const route = routeRelationship(source, target, [])
    expect(route).not.toBeNull()
    expect(route?.path.startsWith('M ')).toBe(true)
  })

  it('keeps the label on the route', () => {
    const source = { x: 0, y: 0, width: 100, height: 40 }
    const target = { x: 300, y: 200, width: 100, height: 40 }
    const obstacle = { id: 'middle', x: 150, y: 60, width: 60, height: 60 }

    const route = routeRelationship(source, target, [obstacle])
    expect(route).not.toBeNull()
    if (!route) return

    expect(route.labelX).toBeGreaterThanOrEqual(route.bounds.x)
    expect(route.labelX).toBeLessThanOrEqual(route.bounds.x + route.bounds.width)
    expect(route.labelY).toBeGreaterThanOrEqual(route.bounds.y)
    expect(route.labelY).toBeLessThanOrEqual(route.bounds.y + route.bounds.height)
  })

  it('routes on the preferred outer side', () => {
    const source = { x: 0, y: 0, width: 100, height: 40 }
    const target = { x: 300, y: 100, width: 100, height: 40 }

    const right = routeRelationship(source, target, [], { preferredSide: 'right' })
    expect(right).not.toBeNull()
    expect(Math.max(...(right?.points.map((point) => point.x) ?? [0]))).toBeGreaterThan(400)

    const bottom = routeRelationship(source, target, [], { preferredSide: 'bottom' })
    expect(bottom).not.toBeNull()
    expect(Math.max(...(bottom?.points.map((point) => point.y) ?? [0]))).toBeGreaterThan(140)
  })

  it('offsets right-side anchors away from the collapse button', () => {
    const source = { x: 0, y: 0, width: 100, height: 38 }
    const target = { x: 300, y: 0, width: 100, height: 38 }

    const route = routeRelationship(source, target, [], {
      preferredSide: 'right',
      sourceHasChildren: true,
      targetHasChildren: true,
    })
    expect(route).not.toBeNull()
    if (!route) return

    expect(route.points[0].y).toBeGreaterThan(19 + 9)
    expect(route.points[route.points.length - 1].y).toBeGreaterThan(19 + 9)
  })

  it('anchors exactly on the node border and records the anchor edge', () => {
    const source = { x: 0, y: 0, width: 100, height: 40 }
    const target = { x: 300, y: 100, width: 100, height: 40 }

    const route = routeRelationship(source, target, [], { preferredSide: 'right' })
    expect(route).not.toBeNull()
    if (!route) return

    const end = route.points[route.points.length - 1]
    expect(route.points[0].x).toBe(source.x + source.width)
    expect(end.x).toBe(target.x + target.width)
    expect(route.startSide).toBe('right')
    expect(route.endSide).toBe('right')
  })

  it('leaves and enters the border perpendicular to the anchor edge', () => {
    const source = { x: 0, y: 0, width: 100, height: 40 }
    const target = { x: 300, y: 100, width: 100, height: 40 }

    const route = routeRelationship(source, target, [], { preferredSide: 'right' })
    expect(route).not.toBeNull()
    if (!route) return

    const startLead = route.points[1]
    const endLead = route.points[route.points.length - 2]
    const end = route.points[route.points.length - 1]

    expect(startLead.x).toBeGreaterThan(route.points[0].x)
    expect(startLead.y).toBe(route.points[0].y)
    expect(endLead.x).toBeGreaterThan(end.x)
    expect(endLead.y).toBe(end.y)
  })

  it('records the facing edges when no preferred side is given', () => {
    const source = { x: 0, y: 0, width: 100, height: 40 }
    const target = { x: 300, y: 0, width: 100, height: 40 }

    const route = routeRelationship(source, target, [])
    expect(route).not.toBeNull()
    if (!route) return

    expect(route.points[0].x).toBe(source.x + source.width)
    expect(route.points[route.points.length - 1].x).toBe(target.x)
    expect(route.startSide).toBe('right')
    expect(route.endSide).toBe('left')
  })
})
