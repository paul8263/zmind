// @vitest-environment node

import { describe, expect, it } from 'vitest'

import type { Relationship } from '@/domain/model/types'

import {
  buildRelationshipGeometry,
  resolveRelationshipAnchors,
  snapAnchorToBorder,
  type BuildRelationshipGeometryOptions,
  type RelationshipNodeRect,
} from './relationship-geometry'

function relationship(overrides: Partial<Relationship> = {}): Relationship {
  return {
    id: 'relationship-1',
    fromId: 'from',
    toId: 'to',
    ...overrides,
  }
}

function options(
  overrides: Partial<BuildRelationshipGeometryOptions> = {},
): BuildRelationshipGeometryOptions {
  const from: RelationshipNodeRect = {
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    hasChildren: false,
  }
  const to: RelationshipNodeRect = {
    x: 300,
    y: 100,
    width: 100,
    height: 40,
    hasChildren: false,
  }

  return {
    relationship: relationship(),
    from,
    to,
    ...overrides,
  }
}

function expectOrthogonal(points: Array<{ x: number; y: number }>) {
  for (let index = 1; index < points.length; index += 1) {
    const dx = Math.abs(points[index].x - points[index - 1].x)
    const dy = Math.abs(points[index].y - points[index - 1].y)
    expect(dx < 0.01 || dy < 0.01).toBe(true)
  }
}

describe('relationship geometry', () => {
  it('resolves explicit anchors on the node border', () => {
    const anchors = resolveRelationshipAnchors(
      options({
        relationship: relationship({
          anchors: {
            from: { side: 'top', position: 0.25 },
            to: { side: 'left', position: 0.75 },
          },
        }),
      }),
    )

    expect(anchors.from.point).toEqual({ x: 25, y: 0 })
    expect(anchors.to.point).toEqual({ x: 300, y: 130 })
  })

  it('keeps explicit anchors on the border when the node moves', () => {
    const anchors = resolveRelationshipAnchors(
      options({
        from: {
          x: 50,
          y: 30,
          width: 100,
          height: 40,
          hasChildren: false,
        },
        relationship: relationship({
          anchors: { from: { side: 'right', position: 0.5 } },
        }),
      }),
    )

    expect(anchors.from.point).toEqual({ x: 150, y: 50 })
  })

  it('snaps a dragged point to the nearest border', () => {
    const rect = { x: 0, y: 0, width: 100, height: 40 }

    expect(snapAnchorToBorder(rect, { x: 120, y: 20 })).toEqual({
      side: 'right',
      position: 0.5,
    })
    expect(snapAnchorToBorder(rect, { x: 50, y: -30 })).toEqual({
      side: 'top',
      position: 0.5,
    })
    expect(snapAnchorToBorder(rect, { x: -10, y: 10 })).toEqual({
      side: 'left',
      position: 0.25,
    })
    expect(snapAnchorToBorder(rect, { x: 50, y: 60 })).toEqual({
      side: 'bottom',
      position: 0.5,
    })
  })

  it('builds a straight line and its tangents', () => {
    const geometry = buildRelationshipGeometry(
      options({
        relationship: relationship({
          style: { line: 'straight' },
          anchors: {
            from: { side: 'right', position: 0.5 },
            to: { side: 'left', position: 0.5 },
          },
        }),
      }),
    )

    expect(geometry.path).toBe('M 100 20 L 300 120')
    expect(geometry.points).toEqual([
      { x: 100, y: 20 },
      { x: 300, y: 120 },
    ])
    expect(geometry.controlFrom).toBeNull()
    expect(geometry.controlTo).toBeNull()
    expect(geometry.startTangent.x).toBeGreaterThan(0)
    expect(geometry.endTangent.x).toBeGreaterThan(0)
  })

  it('builds a bezier curve from two control handles', () => {
    const geometry = buildRelationshipGeometry(
      options({
        relationship: relationship({
          style: { line: 'bezier' },
          anchors: {
            from: { side: 'right', position: 0.5 },
            to: { side: 'right', position: 0.5 },
          },
          controls: {
            from: { dx: 40, dy: 0 },
            to: { dx: 40, dy: 0 },
          },
        }),
      }),
    )

    expect(geometry.path).toContain('C')
    expect(geometry.controlFrom).toEqual({ x: 140, y: 20 })
    expect(geometry.controlTo).toEqual({ x: 440, y: 120 })
    expect(geometry.controlRods).toHaveLength(2)
    expect(geometry.startTangent.x).toBeGreaterThan(0)
    expect(geometry.endTangent.x).toBeLessThan(0)
    expect(geometry.labelX).toBeGreaterThanOrEqual(geometry.bounds.x)
    expect(geometry.labelX).toBeLessThanOrEqual(geometry.bounds.x + geometry.bounds.width)
  })

  it('builds a polyline through two middle control points', () => {
    const geometry = buildRelationshipGeometry(
      options({
        relationship: relationship({
          style: { line: 'polyline' },
          anchors: {
            from: { side: 'right', position: 0.5 },
            to: { side: 'right', position: 0.5 },
          },
          controls: {
            from: { dx: 40, dy: 0 },
            to: { dx: 40, dy: 0 },
          },
        }),
      }),
    )

    expect(geometry.path).toContain('L')
    expect(geometry.points).toEqual([
      { x: 100, y: 20 },
      { x: 140, y: 20 },
      { x: 440, y: 120 },
      { x: 400, y: 120 },
    ])
  })

  it('builds an orthogonal polyline with only horizontal and vertical segments', () => {
    const geometry = buildRelationshipGeometry(
      options({
        relationship: relationship({
          style: { line: 'orthogonal' },
          anchors: {
            from: { side: 'right', position: 0.5 },
            to: { side: 'left', position: 0.5 },
          },
          controls: {
            from: { dx: 40, dy: 0 },
            to: { dx: -40, dy: 0 },
          },
        }),
      }),
    )

    expectOrthogonal(geometry.points)
    expect(geometry.path).not.toContain('L')
    expect(geometry.points).toHaveLength(4)
    expect(geometry.path.match(/[HV]/g)).toHaveLength(3)
    expect(geometry.points[0]).toEqual({ x: 100, y: 20 })
    expect(geometry.points[geometry.points.length - 1]).toEqual({ x: 300, y: 120 })
  })

  it('keeps manual orthogonal paths axis aligned for every side combination', () => {
    const cases: Array<{
      from: 'left' | 'right' | 'top' | 'bottom'
      to: 'left' | 'right' | 'top' | 'bottom'
    }> = [
      { from: 'right', to: 'left' },
      { from: 'top', to: 'bottom' },
      { from: 'right', to: 'bottom' },
      { from: 'bottom', to: 'left' },
    ]

    for (const sides of cases) {
      const geometry = buildRelationshipGeometry(
        options({
          relationship: relationship({
            style: { line: 'orthogonal' },
            anchors: {
              from: { side: sides.from, position: 0.5 },
              to: { side: sides.to, position: 0.5 },
            },
            controls: {
              from: { dx: 40, dy: 20 },
              to: { dx: -40, dy: -20 },
            },
          }),
        }),
      )

      expectOrthogonal(geometry.points)
      expect(geometry.points).toHaveLength(4)
      expect(geometry.path.match(/[HV]/g)).toHaveLength(3)
      const start = geometry.points[0]
      const second = geometry.points[1]
      const beforeEnd = geometry.points[geometry.points.length - 2]
      const end = geometry.points[geometry.points.length - 1]

      if (sides.from === 'left' || sides.from === 'right') {
        expect(second.y).toBe(start.y)
        expect(beforeEnd.y).toBe(end.y)
      } else {
        expect(second.x).toBe(start.x)
        expect(beforeEnd.x).toBe(end.x)
      }
    }
  })

  it('builds a three-segment default orthogonal path without automatic routing', () => {
    const geometry = buildRelationshipGeometry(
      options({
        preferredSide: 'right',
        relationship: relationship(),
      }),
    )

    expectOrthogonal(geometry.points)
    expect(geometry.points).toHaveLength(4)
    expect(geometry.path.match(/[HV]/g)).toHaveLength(3)
    expect(geometry.anchorFrom.x).toBe(100)
    expect(geometry.anchorTo.x).toBe(400)
  })

  it('keeps control offsets attached to their anchors when a node moves', () => {
    const lineRelationship = relationship({
      style: { line: 'bezier' },
      anchors: {
        from: { side: 'right', position: 0.5 },
        to: { side: 'right', position: 0.5 },
      },
      controls: {
        from: { dx: 40, dy: 0 },
        to: { dx: 40, dy: 0 },
      },
    })
    const first = buildRelationshipGeometry(options({ relationship: lineRelationship }))
    const moved = buildRelationshipGeometry(
      options({
        relationship: lineRelationship,
        from: {
          x: 50,
          y: 0,
          width: 100,
          height: 40,
          hasChildren: false,
        },
      }),
    )

    expect(moved.controlFrom?.x).toBe((first.controlFrom?.x ?? 0) + 50)
    expect(moved.controlFrom?.y).toBe(first.controlFrom?.y)
    expect(moved.controlTo).toEqual(first.controlTo)
  })

  it('falls back to the chord tangent when a control handle collapses', () => {
    const geometry = buildRelationshipGeometry(
      options({
        relationship: relationship({
          style: { line: 'bezier' },
          anchors: {
            from: { side: 'right', position: 0.5 },
            to: { side: 'right', position: 0.5 },
          },
          controls: {
            from: { dx: 0, dy: 0 },
            to: { dx: 0, dy: 0 },
          },
        }),
      }),
    )

    expect(geometry.startTangent.x).toBeGreaterThan(0)
    expect(geometry.startTangent.y).toBeGreaterThan(0)
    expect(geometry.endTangent.x).toBeGreaterThan(0)
    expect(geometry.endTangent.y).toBeGreaterThan(0)
  })
})
