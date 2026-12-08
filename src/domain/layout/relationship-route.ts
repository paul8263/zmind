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

export interface ResolvedRouteAnchor {
  point: RoutePoint
  side: RelationshipSide
}
