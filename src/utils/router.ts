import type { CircuitComponent, Point, Wire } from '../types/circuit';
import { type Bounds, resolvePinPosition } from './geometry';

const EPS = 0.5;

export function pointsEqual(a: Point, b: Point, eps: number = EPS): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
}

/**
 * Produce an orthogonal (Manhattan) L-shaped connection between two points.
 * If already axis-aligned, returns [to]. Otherwise inserts one corner point.
 */
export function computeOrthogonalSegment(
  from: Point,
  to: Point,
  preferHorizontalFirst: boolean = true
): Point[] {
  if (Math.abs(from.x - to.x) <= EPS || Math.abs(from.y - to.y) <= EPS) {
    return [to];
  }
  const corner: Point = preferHorizontalFirst
    ? { x: to.x, y: from.y }
    : { x: from.x, y: to.y };
  return [corner, to];
}

/** Remove duplicate consecutive points and redundant collinear midpoints (supports orthogonal & diagonal lines) */
export function simplifyOrthogonalPolyline(raw: Point[]): Point[] {
  if (raw.length <= 2) return raw;

  const deduped: Point[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    if (!pointsEqual(raw[i], deduped[deduped.length - 1])) {
      deduped.push(raw[i]);
    }
  }
  if (deduped.length <= 2) return deduped;

  const simplified: Point[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const prev = simplified[simplified.length - 1];
    const curr = deduped[i];
    const next = deduped[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;

    // Cross product == 0 and same direction (dot > 0) => collinear redundant vertex
    const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
    const dot = dx1 * dx2 + dy1 * dy2;
    const len1 = Math.hypot(dx1, dy1);
    const len2 = Math.hypot(dx2, dy2);
    const isCollinear = len1 > 0 && len2 > 0 && cross / (len1 * len2) < 0.01 && dot > 0;

    if (!isCollinear) {
      simplified.push(curr);
    }
  }
  simplified.push(deduped[deduped.length - 1]);
  return simplified;
}

/** Build a direct polyline [start, ...waypoints, end] (for mixed orthogonal & diagonal wires) */
export function buildDirectPolyline(
  start: Point,
  waypoints: Point[],
  end: Point
): Point[] {
  return simplifyOrthogonalPolyline([start, ...waypoints, end]);
}

/**
 * Compute the next segment points from `prev` to `target` in either orthogonal (L-shape)
 * or diagonal (direct straight line) mode.
 */
export function computeDraftSegmentPoints(
  prev: Point,
  target: Point,
  diagonal: boolean,
  preferHorizontalFirst: boolean = true
): Point[] {
  if (diagonal) {
    return pointsEqual(prev, target) ? [] : [target];
  }
  return computeOrthogonalSegment(prev, target, preferHorizontalFirst);
}

/** Build full orthogonal polyline from start through waypoints to end */
export function buildWirePolyline(
  start: Point,
  waypoints: Point[],
  end: Point
): Point[] {
  const raw: Point[] = [start];
  let cursor = start;

  for (const wp of waypoints) {
    const seg = computeOrthogonalSegment(cursor, wp, true);
    raw.push(...seg);
    cursor = wp;
  }

  // Final segment: if previous segment was horizontal, prefer vertical first for a natural bend
  let preferHorizontal = true;
  if (raw.length >= 2) {
    const prev = raw[raw.length - 2];
    const last = raw[raw.length - 1];
    if (Math.abs(prev.y - last.y) <= EPS && Math.abs(prev.x - last.x) > EPS) {
      preferHorizontal = false;
    }
  }

  raw.push(...computeOrthogonalSegment(cursor, end, preferHorizontal));
  return simplifyOrthogonalPolyline(raw);
}

/** Resolve a wire's live start and end coordinates from its attached pins (if any) */
export function getWireEndpoints(
  wire: Wire,
  components: CircuitComponent[]
): { start: Point; end: Point } {
  const start =
    (wire.fromPin
      ? resolvePinPosition(components, wire.fromPin.componentId, wire.fromPin.pinId)
      : null) ?? wire.fromPoint;

  const end =
    (wire.toPin
      ? resolvePinPosition(components, wire.toPin.componentId, wire.toPin.pinId)
      : null) ?? wire.toPoint;

  return { start, end };
}

/** Resolve full polyline for a stored wire (supports both direct/diagonal and legacy orthogonal wires) */
export function getWirePolyline(wire: Wire, components: CircuitComponent[]): Point[] {
  const { start, end } = getWireEndpoints(wire, components);
  if (wire.directSegments) {
    return buildDirectPolyline(start, wire.waypoints, end);
  }
  return buildWirePolyline(start, wire.waypoints, end);
}

/** Convert polyline points to an SVG path `d` attribute */
export function polylineToSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  return `M ${first.x} ${first.y}` + rest.map((p) => ` L ${p.x} ${p.y}`).join('');
}

/** Check if point P lies on axis-aligned segment AB (inclusive of endpoints) */
export function isPointOnSegment(
  p: Point,
  a: Point,
  b: Point,
  tolerance: number = 2
): boolean {
  const minX = Math.min(a.x, b.x) - tolerance;
  const maxX = Math.max(a.x, b.x) + tolerance;
  const minY = Math.min(a.y, b.y) - tolerance;
  const maxY = Math.max(a.y, b.y) + tolerance;

  if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) {
    return false;
  }

  // Distance from P to line AB
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return pointsEqual(p, a, tolerance);
  }
  const cross = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx);
  return cross / Math.sqrt(lenSq) <= tolerance;
}

/** Check if point P lies strictly in the interior of segment AB (excluding A and B) */
function isPointStrictlyOnSegment(p: Point, a: Point, b: Point): boolean {
  if (pointsEqual(p, a) || pointsEqual(p, b)) return false;
  return isPointOnSegment(p, a, b, 1);
}

/** Find if a canvas point lies on any existing wire (for starting/ending a T-junction wire) */
export function findWireAtPoint(
  wires: Wire[],
  components: CircuitComponent[],
  point: Point,
  tolerance: number = 6
): Wire | null {
  for (const wire of wires) {
    const pts = getWirePolyline(wire, components);
    for (let i = 0; i < pts.length - 1; i++) {
      if (isPointOnSegment(point, pts[i], pts[i + 1], tolerance)) {
        return wire;
      }
    }
  }
  return null;
}

export interface JunctionInfo {
  point: Point;
  wireIds: string[];
}

/**
 * Check if an axis-aligned (or general) line segment AB intersects or lies inside rect.
 */
export function segmentIntersectsBounds(a: Point, b: Point, rect: Bounds): boolean {
  const segMinX = Math.min(a.x, b.x);
  const segMaxX = Math.max(a.x, b.x);
  const segMinY = Math.min(a.y, b.y);
  const segMaxY = Math.max(a.y, b.y);

  // Quick AABB reject (exact for horizontal & vertical orthogonal wire segments)
  if (
    segMaxX < rect.minX ||
    segMinX > rect.maxX ||
    segMaxY < rect.minY ||
    segMinY > rect.maxY
  ) {
    return false;
  }
  return true;
}

/** Check if any segment of a wire intersects or is enclosed by rect */
export function wireIntersectsBounds(
  wire: Wire,
  components: CircuitComponent[],
  rect: Bounds
): boolean {
  const pts = getWirePolyline(wire, components);
  for (let i = 0; i < pts.length - 1; i++) {
    if (segmentIntersectsBounds(pts[i], pts[i + 1], rect)) {
      return true;
    }
  }
  return false;
}

/**
 * Automatically detect T-junctions and 3+ way wire junctions, along with
 * the wire IDs participating in each junction (used for selection-only export).
 *
 * A black dot (●) is placed at coordinate P when:
 * 1. An endpoint of one wire lies strictly along the interior of another wire's segment (T-junction), OR
 * 2. Three or more wire endpoints meet at the exact same coordinate.
 *
 * Simple 2-wire orthogonal crossings (where neither wire terminates at the intersection)
 * do NOT get a junction dot, following standard schematic conventions.
 */
export function computeJunctionPoints(
  wires: Wire[],
  components: CircuitComponent[]
): JunctionInfo[] {
  const polylines = wires.map((w) => ({
    wireId: w.id,
    points: getWirePolyline(w, components),
  }));

  const junctionMap = new Map<string, { point: Point; wireIds: Set<string> }>();
  const addJunction = (p: Point, contributingWireIds: string[]) => {
    const key = `${Math.round(p.x)},${Math.round(p.y)}`;
    let entry = junctionMap.get(key);
    if (!entry) {
      entry = {
        point: { x: Math.round(p.x), y: Math.round(p.y) },
        wireIds: new Set<string>(),
      };
      junctionMap.set(key, entry);
    }
    for (const id of contributingWireIds) {
      entry.wireIds.add(id);
    }
  };

  // 1. Track endpoint multiplicity across all wires
  const endpointGroups = new Map<string, { point: Point; wireIds: string[] }>();
  const allEndpoints: Array<{ wireId: string; point: Point }> = [];

  for (const poly of polylines) {
    if (poly.points.length < 2) continue;
    const ends = [poly.points[0], poly.points[poly.points.length - 1]];
    for (const pt of ends) {
      allEndpoints.push({ wireId: poly.wireId, point: pt });
      const key = `${Math.round(pt.x)},${Math.round(pt.y)}`;
      const existing = endpointGroups.get(key);
      if (existing) {
        existing.wireIds.push(poly.wireId);
      } else {
        endpointGroups.set(key, { point: pt, wireIds: [poly.wireId] });
      }
    }
  }

  // 3 or more wire endpoints meeting at the same coordinate -> junction
  for (const entry of endpointGroups.values()) {
    if (entry.wireIds.length >= 3) {
      addJunction(entry.point, entry.wireIds);
    }
  }

  // 2. Endpoint of one wire landing on an interior segment (or bend corner) of another wire -> T-junction
  for (const ep of allEndpoints) {
    for (const poly of polylines) {
      if (poly.wireId === ep.wireId) continue;
      const pts = poly.points;
      let hit = false;
      for (let i = 0; i < pts.length - 1; i++) {
        if (isPointStrictlyOnSegment(ep.point, pts[i], pts[i + 1])) {
          hit = true;
          break;
        }
      }
      if (!hit) {
        for (let i = 1; i < pts.length - 1; i++) {
          if (pointsEqual(ep.point, pts[i])) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        addJunction(ep.point, [ep.wireId, poly.wireId]);
      }
    }
  }

  return Array.from(junctionMap.values()).map((e) => ({
    point: e.point,
    wireIds: Array.from(e.wireIds),
  }));
}
