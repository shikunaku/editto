import { GRID_SIZE } from '../constants/grid';
import type { CircuitComponent, PinRef, Point, Wire } from '../types/circuit';
import {
  type Bounds,
  getAbsolutePinPosition,
  getComponentPins,
  resolvePinPosition,
  rotatePoint,
  snapToGrid,
} from './geometry';

const EPS = 0.5;

export function pointsEqual(a: Point, b: Point, eps: number = EPS): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
}

/** Return true iff every consecutive segment in `points` is strictly horizontal or vertical */
export function isPolylineStrictlyOrthogonal(points: Point[]): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    const dx = Math.abs(points[i + 1].x - points[i].x);
    const dy = Math.abs(points[i + 1].y - points[i].y);
    if (dx > EPS && dy > EPS) {
      return false;
    }
  }
  return true;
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

/**
 * Remove duplicate consecutive points, 180° backtrack spurs (e.g. A -> B -> A 20px whiskers),
 * and redundant collinear midpoints (supports both orthogonal & diagonal lines).
 */
export function simplifyOrthogonalPolyline(raw: Point[]): Point[] {
  if (raw.length <= 2) return raw;

  let pts: Point[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    if (!pointsEqual(raw[i], pts[pts.length - 1])) {
      pts.push(raw[i]);
    }
  }
  if (pts.length <= 2) return pts;

  // Iterate until no collinear midpoints or 180° reversal spurs remain
  let changed = true;
  while (changed && pts.length > 2) {
    changed = false;
    const nextPts: Point[] = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = nextPts[nextPts.length - 1];
      const curr = pts[i];
      const next = pts[i + 1];

      if (pointsEqual(prev, curr)) {
        changed = true;
        continue;
      }

      // Exact A -> B -> A reversal: drop B and skip duplicate A
      if (pointsEqual(prev, next)) {
        changed = true;
        i += 1;
        continue;
      }

      const dx1 = curr.x - prev.x;
      const dy1 = curr.y - prev.y;
      const dx2 = next.x - curr.x;
      const dy2 = next.y - curr.y;

      const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
      const dot = dx1 * dx2 + dy1 * dy2;
      const len1 = Math.hypot(dx1, dy1);
      const len2 = Math.hypot(dx2, dy2);
      const isCollinear = len1 > 0 && len2 > 0 && cross / (len1 * len2) < 0.01;

      if (isCollinear && dot > 0) {
        // Same-direction redundant midpoint -> drop curr
        changed = true;
        continue;
      }
      if (isCollinear && dot < 0) {
        // 180° backtrack along the same line -> drop reversal vertex curr
        changed = true;
        continue;
      }

      nextPts.push(curr);
    }
    const last = pts[pts.length - 1];
    if (!pointsEqual(last, nextPts[nextPts.length - 1])) {
      nextPts.push(last);
    }
    pts = nextPts;
  }

  return pts;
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
 * Compute the obstacle body rectangle (in world coordinates) for a component.
 * Excludes non-blocking container/annotation elements (IC frames, DIP packages, text, nodes)
 * and keeps the obstacle strictly inside the pin tips so wires can cleanly connect to pins
 * while routing around the symbol body.
 */
function getComponentBodyLocalBounds(comp: CircuitComponent): Bounds | null {
  switch (comp.type) {
    case 'ic_frame':
    case 'text_label':
    case 'node_dot':
    case 'ic_terminal':
      return null;

    case 'custom_ic': {
      if (!comp.customICData) return null;
      const hw = comp.customICData.bodyWidth / 2;
      const hh = comp.customICData.bodyHeight / 2;
      return {
        minX: -hw,
        minY: -hh,
        maxX: hw,
        maxY: hh,
        width: comp.customICData.bodyWidth,
        height: comp.customICData.bodyHeight,
      };
    }

    case 'ff_rs':
    case 'ff_d':
    case 'ff_t':
    case 'jk_ff':
    case 'jk_ff_std':
      // Extend obstacle bounds up to ±56 (just inside pin tips at ±60) so 10px/5px subgrid
      // wires never cut across the component's horizontal/vertical pin stems at ±50.
      return { minX: -56, minY: -56, maxX: 56, maxY: 56, width: 112, height: 112 };

    case 'logic_and_mil':
    case 'logic_or_mil':
    case 'logic_nand_mil':
    case 'logic_nor_mil':
    case 'logic_neg_and':
    case 'logic_and_jis':
    case 'logic_or_jis':
    case 'logic_nand_jis':
    case 'logic_nor_jis': {
      const hh = comp.inputCount === 4 ? 46 : 26;
      // Extend horizontal obstacle up to ±54 (just inside pin tips at ±60) so 5px/10px wires never cut pin stems
      return { minX: -54, minY: -hh, maxX: 54, maxY: hh, width: 108, height: hh * 2 };
    }

    case 'logic_xor_mil':
    case 'logic_xor_jis':
      return { minX: -54, minY: -26, maxX: 54, maxY: 26, width: 108, height: 52 };

    case 'logic_not_mil':
    case 'logic_not_jis':
    case 'logic_schmitt_not':
      return { minX: -36, minY: -20, maxX: 36, maxY: 20, width: 72, height: 40 };

    case 'opamp':
      return { minX: -36, minY: -32, maxX: 36, maxY: 32, width: 72, height: 64 };

    case 'transistor_npn':
    case 'transistor_pnp':
    case 'phototransistor':
      return { minX: -22, minY: -24, maxX: 26, maxY: 24, width: 48, height: 48 };

    case 'dc_source':
    case 'ac_source':
      return { minX: -20, minY: -22, maxX: 20, maxY: 22, width: 40, height: 44 };

    case 'gnd':
    case 'gnd_slash':
      return { minX: -16, minY: -4, maxX: 16, maxY: 14, width: 32, height: 18 };

    case 'osc_probe':
    case 'power_port':
      return { minX: -14, minY: -14, maxX: 14, maxY: 6, width: 28, height: 20 };

    default:
      // 2-terminal passives, diodes, switches, meters, potentiometer
      return { minX: -24, minY: -14, maxX: 24, maxY: 14, width: 48, height: 28 };
  }
}

export function getComponentObstacleRects(
  components: CircuitComponent[],
  extraMargin: number = 0,
  exemptInteriorPoints?: Point[],
  internalPinRefs?: Array<PinRef | null | undefined>
): Bounds[] {
  const rects: Bounds[] = [];
  for (const comp of components) {
    const local = getComponentBodyLocalBounds(comp);
    if (!local) continue;
    const scale = comp.scale ?? 1;
    const corners = [
      rotatePoint({ x: local.minX * scale, y: local.minY * scale }, comp.rotation),
      rotatePoint({ x: local.maxX * scale, y: local.minY * scale }, comp.rotation),
      rotatePoint({ x: local.maxX * scale, y: local.maxY * scale }, comp.rotation),
      rotatePoint({ x: local.minX * scale, y: local.maxY * scale }, comp.rotation),
    ];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of corners) {
      const wx = comp.x + c.x;
      const wy = comp.y + c.y;
      if (wx < minX) minX = wx;
      if (wy < minY) minY = wy;
      if (wx > maxX) maxX = wx;
      if (wy > maxY) maxY = wy;
    }

    // For DIP/SIP custom_ic packages: ONLY exempt the package body when routing an INTERNAL
    // circuit wire (an `_in` pin on this IC, or an endpoint strictly inside the IC cavity).
    // External pins (`_out`) NEVER exempt their own IC body, preventing self-IC penetration (#6).
    if (comp.type === 'custom_ic') {
      const attachesToInnerPin = Boolean(
        internalPinRefs?.some(
          (ref) => ref && ref.componentId === comp.id && ref.pinId.endsWith('_in')
        )
      );
      const hasStrictlyInteriorEndpoint = Boolean(
        exemptInteriorPoints?.some(
          (pt) => pt.x > minX + 2 && pt.x < maxX - 2 && pt.y > minY + 2 && pt.y < maxY - 2
        )
      );
      if (attachesToInnerPin || hasStrictlyInteriorEndpoint) continue;
    }

    // Expand by extraMargin (and add slight top clearance when component label is shown)
    const labelTopExtra =
      extraMargin > 0 && comp.showLabel !== false && comp.label.trim().length > 0
        ? Math.min(extraMargin, 10)
        : 0;
    const mMinX = minX - extraMargin;
    const mMinY = minY - extraMargin - labelTopExtra;
    const mMaxX = maxX + extraMargin;
    const mMaxY = maxY + extraMargin;
    rects.push({
      minX: mMinX,
      minY: mMinY,
      maxX: mMaxX,
      maxY: mMaxY,
      width: mMaxX - mMinX,
      height: mMaxY - mMinY,
    });
  }
  return rects;
}

/**
 * Find the closest grid-snapped point lying on any segment of `polyline` to `referencePoint`.
 * Used to re-attach T-junction branch wires when their parent main wire is re-routed after rotation.
 */
export function findNearestGridPointOnPolyline(
  polyline: Point[],
  referencePoint: Point,
  gridSize: number = GRID_SIZE
): Point | null {
  if (polyline.length < 2) return null;
  let bestPt: Point | null = null;
  let bestDistSq = Infinity;

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) continue;

    const t = Math.max(
      0,
      Math.min(1, ((referencePoint.x - a.x) * dx + (referencePoint.y - a.y) * dy) / lenSq)
    );
    const projX = a.x + t * dx;
    const projY = a.y + t * dy;

    let candidate: Point;
    if (Math.abs(dy) <= EPS) {
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      candidate = {
        x: Math.max(minX, Math.min(maxX, snapToGrid(projX, gridSize))),
        y: a.y,
      };
    } else if (Math.abs(dx) <= EPS) {
      const minY = Math.min(a.y, b.y);
      const maxY = Math.max(a.y, b.y);
      candidate = {
        x: a.x,
        y: Math.max(minY, Math.min(maxY, snapToGrid(projY, gridSize))),
      };
    } else {
      candidate = { x: Math.round(projX), y: Math.round(projY) };
    }

    const dSq =
      (candidate.x - referencePoint.x) ** 2 + (candidate.y - referencePoint.y) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestPt = candidate;
    }
  }

  return bestPt;
}

/** Check if any segment in `points` passes over any blocked point (e.g. another net's pin tip) */
export function polylineHitsAnyBlockedPoint(
  points: Point[],
  blockedPoints: Point[]
): boolean {
  if (blockedPoints.length === 0 || points.length < 2) return false;
  for (const bp of blockedPoints) {
    for (let i = 0; i < points.length - 1; i++) {
      if (isPointOnSegment(bp, points[i], points[i + 1], 1.5)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Internal helper: build electrical net equivalence classes (Union-Find) from:
 * 1. Wire endpoint-to-endpoint joins
 * 2. Explicit T-junctions (unpinned wire endpoint landing on another wire's segment)
 * 3. User-toggled manual junctions (`manualJunctions`)
 * 4. Explicit pin-to-wire attachments (`wire.fromPin` / `wire.toPin`)
 *
 * Has zero circular dependency on `computeJunctionPoints` and serves as the single
 * source of truth for both `computeElectricalNetIds` and `computeJunctionPoints`.
 */
function buildElectricalNets(
  wires: Wire[],
  components: CircuitComponent[],
  manualJunctions: Point[] = []
): {
  wireNetId: Map<string, number>;
  pinNetId: Map<string, number>;
  allPins: Array<{ key: string; componentId: string; pinId: string; point: Point; netId: number }>;
  wirePolys: Array<{ nodeIdx: number; wireId: string; wire: Wire; points: Point[] }>;
} {
  const pinList: Array<{ key: string; componentId: string; pinId: string; point: Point }> = [];
  for (const comp of components) {
    for (const pin of getComponentPins(comp)) {
      pinList.push({
        key: `${comp.id}:${pin.id}`,
        componentId: comp.id,
        pinId: pin.id,
        point: getAbsolutePinPosition(comp, pin),
      });
    }
  }

  const wirePolys = wires.map((w, i) => ({
    nodeIdx: pinList.length + i,
    wireId: w.id,
    wire: w,
    points: getWirePolyline(w, components),
  }));

  const totalNodes = pinList.length + wirePolys.length;
  const parent = Array.from({ length: totalNodes }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  // 1. Wire endpoint-to-endpoint joins & explicit T-junctions (unpinned endpoint on another wire)
  for (let i = 0; i < wirePolys.length; i++) {
    const wpA = wirePolys[i];
    const polyA = wpA.points;
    if (polyA.length < 2) continue;
    const endsA = [
      { pt: polyA[0], isPinned: Boolean(wpA.wire.fromPin) },
      { pt: polyA[polyA.length - 1], isPinned: Boolean(wpA.wire.toPin) },
    ];

    for (let j = i + 1; j < wirePolys.length; j++) {
      const wpB = wirePolys[j];
      const polyB = wpB.points;
      if (polyB.length < 2) continue;
      const endsB = [
        { pt: polyB[0], isPinned: Boolean(wpB.wire.fromPin) },
        { pt: polyB[polyB.length - 1], isPinned: Boolean(wpB.wire.toPin) },
      ];

      let connected = false;

      // 1a. Endpoint-to-endpoint match
      for (const ea of endsA) {
        for (const eb of endsB) {
          if (pointsEqual(ea.pt, eb.pt, 2.5)) {
            connected = true;
            break;
          }
        }
        if (connected) break;
      }

      // 1b. Explicit T-junction: unpinned endpoint of A on any segment of B
      if (!connected) {
        for (const ea of endsA) {
          if (ea.isPinned) continue;
          for (let k = 0; k < polyB.length - 1; k++) {
            if (isPointOnSegment(ea.pt, polyB[k], polyB[k + 1], 2.5)) {
              connected = true;
              break;
            }
          }
          if (connected) break;
        }
      }

      // 1c. Explicit T-junction: unpinned endpoint of B on any segment of A
      if (!connected) {
        for (const eb of endsB) {
          if (eb.isPinned) continue;
          for (let k = 0; k < polyA.length - 1; k++) {
            if (isPointOnSegment(eb.pt, polyA[k], polyA[k + 1], 2.5)) {
              connected = true;
              break;
            }
          }
          if (connected) break;
        }
      }

      if (connected) union(wpA.nodeIdx, wpB.nodeIdx);
    }
  }

  // 2. User-toggled manual junctions (e.g. '+' wire crossings)
  for (const mp of manualJunctions) {
    const pt = { x: Math.round(mp.x), y: Math.round(mp.y) };
    const touchingNodes: number[] = [];
    for (const wp of wirePolys) {
      for (let k = 0; k < wp.points.length - 1; k++) {
        if (isPointOnSegment(pt, wp.points[k], wp.points[k + 1], 1.5)) {
          touchingNodes.push(wp.nodeIdx);
          break;
        }
      }
    }
    for (let k = 1; k < touchingNodes.length; k++) {
      union(touchingNodes[0], touchingNodes[k]);
    }
  }

  // 3. Explicit pin-to-wire connections ONLY (via wire.fromPin / wire.toPin)
  for (let i = 0; i < pinList.length; i++) {
    const pn = pinList[i];
    for (const wp of wirePolys) {
      const matchByRef =
        (wp.wire.fromPin?.componentId === pn.componentId &&
          wp.wire.fromPin?.pinId === pn.pinId) ||
        (wp.wire.toPin?.componentId === pn.componentId &&
          wp.wire.toPin?.pinId === pn.pinId);
      if (matchByRef) {
        union(i, wp.nodeIdx);
      }
    }
  }

  const wireNetId = new Map<string, number>();
  for (const wp of wirePolys) {
    wireNetId.set(wp.wireId, find(wp.nodeIdx));
  }

  const pinNetId = new Map<string, number>();
  const allPins = pinList.map((p, i) => {
    const netId = find(i);
    pinNetId.set(p.key, netId);
    return { ...p, netId };
  });

  return { wireNetId, pinNetId, allPins, wirePolys };
}

/**
 * Compute electrical net IDs for all wires and pins BEFORE routing/beautification,
 * using the exact same junction & endpoint connectivity rules as logicEvaluator.
 * Used to guarantee beautifyWires & rotation routing NEVER short-circuit distinct nets.
 */
export function computeElectricalNetIds(
  wires: Wire[],
  components: CircuitComponent[],
  manualJunctions: Point[] = []
): {
  wireNetId: Map<string, number>;
  pinNetId: Map<string, number>;
  allPins: Array<{ key: string; componentId: string; pinId: string; point: Point; netId: number }>;
} {
  const { wireNetId, pinNetId, allPins } = buildElectricalNets(
    wires,
    components,
    manualJunctions
  );
  return { wireNetId, pinNetId, allPins };
}

/** Strict interior/overlap check between an axis-aligned segment and an obstacle rectangle */
function axisSegmentHitsObstacle(a: Point, b: Point, obs: Bounds): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  // Strict inequality with small epsilon so tangent clearance lines outside the body remain passable
  return maxX > obs.minX + 1 && minX < obs.maxX - 1 && maxY > obs.minY + 1 && minY < obs.maxY - 1;
}

function polylineHitsAnyObstacle(points: Point[], obstacles: Bounds[]): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    for (const obs of obstacles) {
      if (axisSegmentHitsObstacle(points[i], points[i + 1], obs)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Outward 1-grid stub point immediately outside a component pin along the pin's outward normal vector
 * (rotated by the component's rotation). For custom_ic `_in` pins, points inward into the IC cavity.
 */
export function getPinLeadOutPoint(
  components: CircuitComponent[],
  pinRef: PinRef | null | undefined,
  step: number = GRID_SIZE
): Point | null {
  if (!pinRef) return null;
  const comp = components.find((c) => c.id === pinRef.componentId);
  if (!comp) return null;
  const pin = getComponentPins(comp).find((p) => p.id === pinRef.pinId);
  if (!pin || !pin.side) return null;
  const pos = resolvePinPosition(components, pinRef.componentId, pinRef.pinId);
  if (!pos) return null;

  const isCustomICInner = comp.type === 'custom_ic' && pin.id.endsWith('_in');
  let localDir: Point;
  if (pin.side === 'left') {
    localDir = isCustomICInner ? { x: step, y: 0 } : { x: -step, y: 0 };
  } else if (pin.side === 'right') {
    localDir = isCustomICInner ? { x: -step, y: 0 } : { x: step, y: 0 };
  } else if (pin.side === 'top') {
    localDir = isCustomICInner ? { x: 0, y: step } : { x: 0, y: -step };
  } else {
    localDir = isCustomICInner ? { x: 0, y: -step } : { x: 0, y: step };
  }

  const worldDir = rotatePoint(localDir, comp.rotation);
  return { x: pos.x + worldDir.x, y: pos.y + worldDir.y };
}

/**
 * Collect all "floating" (unconnected) wire endpoints belonging to wires outside `currentNetId`.
 * An endpoint is floating if it has no attached pin AND does not touch any other wire.
 * Blocking these coordinates prevents A* routing / beautification from passing over another net's
 * open-ended stub and accidentally short-circuiting it with a T-junction dot (●).
 */
export function collectOtherNetFloatingEndpoints(
  wires: Wire[],
  components: CircuitComponent[],
  wireNetId: Map<string, number>,
  currentNetId: number | undefined
): Point[] {
  const polylines = wires.map((w) => ({
    wire: w,
    points: getWirePolyline(w, components),
  }));

  const isTouchingOtherWire = (pt: Point, selfWireId: string): boolean => {
    for (const other of polylines) {
      if (other.wire.id === selfWireId || other.points.length < 2) continue;
      for (let i = 0; i < other.points.length - 1; i++) {
        if (isPointOnSegment(pt, other.points[i], other.points[i + 1], 2)) {
          return true;
        }
      }
    }
    return false;
  };

  const result: Point[] = [];
  const seen = new Set<string>();

  for (const { wire, points } of polylines) {
    if (points.length < 2) continue;
    const netId = wireNetId.get(wire.id);
    if (currentNetId !== undefined && netId === currentNetId) continue;

    if (!wire.fromPin) {
      const pt = points[0];
      if (!isTouchingOtherWire(pt, wire.id)) {
        const key = `${Math.round(pt.x)},${Math.round(pt.y)}`;
        if (!seen.has(key)) {
          seen.add(key);
          result.push(pt);
        }
      }
    }
    if (!wire.toPin) {
      const pt = points[points.length - 1];
      if (!isTouchingOtherWire(pt, wire.id)) {
        const key = `${Math.round(pt.x)},${Math.round(pt.y)}`;
        if (!seen.has(key)) {
          seen.add(key);
          result.push(pt);
        }
      }
    }
  }

  return result;
}

/**
 * Check whether an existing wire polyline has any genuine routing anomaly:
 * 1. Non-orthogonal segments
 * 2. Passes through a component body obstacle (including DIP-IC frames)
 * 3. Passes over or has a vertex/endpoint coinciding with any blocked point
 *    (other-net pin tip or other-net floating endpoint)
 * 4. Overlaps collinearly with any other-net wire segment
 */
export function hasWireRoutingAnomaly(
  poly: Point[],
  components: CircuitComponent[],
  options: {
    fromPin?: PinRef | null;
    toPin?: PinRef | null;
    forbiddenWires?: Wire[];
    blockedPoints?: Point[];
  }
): boolean {
  if (poly.length < 2) return false;
  if (!isPolylineStrictlyOrthogonal(poly)) return true;

  const start = poly[0];
  const end = poly[poly.length - 1];
  const obstacles = getComponentObstacleRects(components, 0, [start, end], [
    options.fromPin,
    options.toPin,
  ]);
  if (polylineHitsAnyObstacle(poly, obstacles)) return true;

  const blocked = options.blockedPoints ?? [];
  if (blocked.length > 0 && polylineHitsAnyBlockedPoint(poly, blocked)) return true;

  if (options.forbiddenWires && options.forbiddenWires.length > 0) {
    const fSegs = collectWireSegments(options.forbiddenWires, components);
    if (polylineOverlapsAnyWire(poly, fSegs)) return true;
  }

  return false;
}

/**
 * Check whether an existing wire polyline satisfies all clean-routing criteria:
 * 1. Strictly orthogonal (no diagonal segments)
 * 2. Does not intersect/penetrate any component body obstacle (including DIP-IC frames)
 * 3. Does not pass over or have a bend vertex/unpinned endpoint on any blocked point
 *    (unrelated component pin tip or other-net floating endpoint)
 * 4. Does not overlap parallelly with any other-net wire
 * 5. Exits fromPin / enters toPin straight along the outward pin stub direction
 *    (unless the stub cell itself is blocked by another pin/floating endpoint)
 */
export function isWireCleanOrthogonal(
  poly: Point[],
  components: CircuitComponent[],
  options: {
    fromPin?: PinRef | null;
    toPin?: PinRef | null;
    forbiddenWires?: Wire[];
    blockedPoints?: Point[];
    gridSize?: number;
  }
): boolean {
  if (poly.length < 2) return true;
  if (hasWireRoutingAnomaly(poly, components, options)) return false;

  const start = poly[0];
  const end = poly[poly.length - 1];
  const blocked = options.blockedPoints ?? [];
  const isPointBlocked = (pt: Point) => blocked.some((bp) => pointsEqual(bp, pt, 1.5));

  // Verify outward pin stub direction at start and end pins (only if the stub itself isn't blocked)
  const step = options.gridSize ?? GRID_SIZE;
  const fromStub = getPinLeadOutPoint(components, options.fromPin, step);
  if (fromStub && !pointsEqual(fromStub, start) && !isPointBlocked(fromStub)) {
    const firstNext = poly[1];
    const reqDx = fromStub.x - start.x;
    const reqDy = fromStub.y - start.y;
    const actDx = firstNext.x - start.x;
    const actDy = firstNext.y - start.y;
    // Dot product must be positive and cross product ~0 (first segment leaves straight outward)
    if (reqDx * actDx + reqDy * actDy <= 0 || Math.abs(reqDx * actDy - reqDy * actDx) > 1) {
      return false;
    }
  }

  const toStub = getPinLeadOutPoint(components, options.toPin, step);
  if (toStub && !pointsEqual(toStub, end) && !isPointBlocked(toStub)) {
    const lastPrev = poly[poly.length - 2];
    const reqDx = toStub.x - end.x;
    const reqDy = toStub.y - end.y;
    const actDx = lastPrev.x - end.x;
    const actDy = lastPrev.y - end.y;
    if (reqDx * actDx + reqDy * actDy <= 0 || Math.abs(reqDx * actDy - reqDy * actDx) > 1) {
      return false;
    }
  }

  return true;
}

/** Extract all polyline segments of existing wires for overlap avoidance & trimming */
interface WireSeg {
  wireId: string;
  a: Point;
  b: Point;
}

function collectWireSegments(wires: Wire[], components: CircuitComponent[]): WireSeg[] {
  const segs: WireSeg[] = [];
  for (const w of wires) {
    const pts = getWirePolyline(w, components);
    for (let i = 0; i < pts.length - 1; i++) {
      if (!pointsEqual(pts[i], pts[i + 1])) {
        segs.push({ wireId: w.id, a: pts[i], b: pts[i + 1] });
      }
    }
  }
  return segs;
}

/**
 * Check if two axis-aligned segments are collinear and share a positive-length overlap (> 1px).
 * Perpendicular crossings (+) return false — only parallel overlapping tracks return true.
 */
function axisSegmentsOverlapParallel(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const aHoriz = Math.abs(a1.y - a2.y) <= EPS;
  const aVert = Math.abs(a1.x - a2.x) <= EPS;
  const bHoriz = Math.abs(b1.y - b2.y) <= EPS;
  const bVert = Math.abs(b1.x - b2.x) <= EPS;

  if (aHoriz && bHoriz && Math.abs(a1.y - b1.y) <= 1.5) {
    const overlap =
      Math.min(Math.max(a1.x, a2.x), Math.max(b1.x, b2.x)) -
      Math.max(Math.min(a1.x, a2.x), Math.min(b1.x, b2.x));
    return overlap > 1;
  }
  if (aVert && bVert && Math.abs(a1.x - b1.x) <= 1.5) {
    const overlap =
      Math.min(Math.max(a1.y, a2.y), Math.max(b1.y, b2.y)) -
      Math.max(Math.min(a1.y, a2.y), Math.min(b1.y, b2.y));
    return overlap > 1;
  }
  return false;
}

function segmentOverlapsAnyWire(a: Point, b: Point, segs: WireSeg[]): boolean {
  for (const s of segs) {
    if (axisSegmentsOverlapParallel(a, b, s.a, s.b)) return true;
  }
  return false;
}

function polylineOverlapsAnyWire(points: Point[], segs: WireSeg[]): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    if (segmentOverlapsAnyWire(points[i], points[i + 1], segs)) return true;
  }
  return false;
}

/** Check if segment (a, b) is completely contained inside an existing collinear wire segment */
function isSegmentCoveredByExistingWire(a: Point, b: Point, segs: WireSeg[]): boolean {
  const aHoriz = Math.abs(a.y - b.y) <= EPS;
  const aVert = Math.abs(a.x - b.x) <= EPS;
  if (!aHoriz && !aVert) return false;

  for (const s of segs) {
    if (aHoriz && Math.abs(s.a.y - s.b.y) <= EPS && Math.abs(a.y - s.a.y) <= 1.5) {
      const sMin = Math.min(s.a.x, s.b.x) - 1;
      const sMax = Math.max(s.a.x, s.b.x) + 1;
      if (Math.min(a.x, b.x) >= sMin && Math.max(a.x, b.x) <= sMax) return true;
    }
    if (aVert && Math.abs(s.a.x - s.b.x) <= EPS && Math.abs(a.x - s.a.x) <= 1.5) {
      const sMin = Math.min(s.a.y, s.b.y) - 1;
      const sMax = Math.max(s.a.y, s.b.y) + 1;
      if (Math.min(a.y, b.y) >= sMin && Math.max(a.y, b.y) <= sMax) return true;
    }
  }
  return false;
}

/** Find the first intersection point (closest to `a`) where segment `a->b` touches `targetWireId` */
function findFirstContactOnWire(
  a: Point,
  b: Point,
  targetWireId: string,
  segs: WireSeg[]
): Point | null {
  let bestPt: Point | null = null;
  let bestDist = Infinity;

  const dx1 = b.x - a.x;
  const dy1 = b.y - a.y;

  for (const s of segs) {
    if (s.wireId !== targetWireId) continue;

    // 1. Check if `b` itself lies on this segment
    if (isPointOnSegment(b, s.a, s.b, 1.5)) {
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d > EPS && d < bestDist) {
        bestDist = d;
        bestPt = b;
      }
    }

    // 2. Check perpendicular intersection OR collinear first-contact endpoint between `a->b` and `s.a->s.b`
    const dx2 = s.b.x - s.a.x;
    const dy2 = s.b.y - s.a.y;
    const denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) > 1e-6) {
      const t = ((s.a.x - a.x) * dy2 - (s.a.y - a.y) * dx2) / denom;
      const u = ((s.a.x - a.x) * dy1 - (s.a.y - a.y) * dx1) / denom;
      if (t > 1e-4 && t <= 1 + 1e-4 && u >= -1e-4 && u <= 1 + 1e-4) {
        const ix = Math.round(a.x + t * dx1);
        const iy = Math.round(a.y + t * dy1);
        const d = Math.hypot(ix - a.x, iy - a.y);
        if (d > EPS && d < bestDist) {
          bestDist = d;
          bestPt = { x: ix, y: iy };
        }
      }
    } else if (axisSegmentsOverlapParallel(a, b, s.a, s.b)) {
      // Collinear overlap: trim at the first endpoint of the existing segment encountered from `a`
      for (const ep of [s.a, s.b]) {
        if (isPointOnSegment(ep, a, b, 1.5)) {
          const d = Math.hypot(ep.x - a.x, ep.y - a.y);
          if (d > EPS && d < bestDist) {
            bestDist = d;
            bestPt = ep;
          }
        }
      }
    }
  }
  return bestPt;
}

/** Check whether a polyline is degenerate (fewer than 2 vertices or zero total path length) */
export function isDegeneratePolyline(points: Point[]): boolean {
  if (points.length < 2) return true;
  let totalLen = 0;
  for (let i = 0; i < points.length - 1; i++) {
    totalLen += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    if (totalLen > EPS) return false;
  }
  return true;
}

/**
 * Trim redundant parallel overlaps with existing wires at both ends of a newly drafted polyline:
 * 1. Leading trim: only when starting on an existing wire (`fromPin == null`), never touching
 *    a segment directly connected to `fromPin`.
 * 2. Trailing trim: only when ending on an existing wire (`toPin == null`), never touching
 *    a segment directly connected to `fromPin` or `toPin`.
 * Returns `[]` if the trimmed result becomes degenerate (length 0 / < 2 vertices).
 */
export function trimWirePolylineAgainstExisting(
  rawPoints: Point[],
  wires: Wire[],
  components: CircuitComponent[],
  options?: { fromPin?: PinRef | null; toPin?: PinRef | null }
): Point[] {
  const pts = simplifyOrthogonalPolyline(rawPoints);
  if (isDegeneratePolyline(pts) || wires.length === 0) {
    return isDegeneratePolyline(pts) ? [] : pts;
  }

  const segs = collectWireSegments(wires, components);
  let trimmed = [...pts];

  // 1. Leading parallel-overlap trim (only when starting on an existing wire, never when pinned)
  if (!options?.fromPin) {
    while (
      trimmed.length >= 3 &&
      isSegmentCoveredByExistingWire(trimmed[0], trimmed[1], segs)
    ) {
      trimmed.shift();
    }
  }

  // 2. Trailing overlap / first-contact trim (only when terminating on an existing wire, never when pinned)
  if (!options?.toPin && trimmed.length >= 2) {
    const endPt = trimmed[trimmed.length - 1];
    const targetWire = findWireAtPoint(wires, components, endPt, 2);

    if (targetWire) {
      const minLenAfterPop = options?.fromPin ? 3 : 2;
      while (
        trimmed.length > minLenAfterPop &&
        isSegmentCoveredByExistingWire(
          trimmed[trimmed.length - 2],
          trimmed[trimmed.length - 1],
          segs
        )
      ) {
        trimmed.pop();
      }

      // Walk forward from the start (skipping segment 0 if attached to fromPin) and truncate at first contact
      const startSegIdx = options?.fromPin ? 1 : 0;
      for (let i = startSegIdx; i < trimmed.length - 1; i++) {
        const contact = findFirstContactOnWire(
          trimmed[i],
          trimmed[i + 1],
          targetWire.id,
          segs
        );
        if (contact && !pointsEqual(contact, trimmed[0])) {
          trimmed = [...trimmed.slice(0, i + 1), contact];
          break;
        }
      }
    }
  }

  const simplified = simplifyOrthogonalPolyline(trimmed);
  return isDegeneratePolyline(simplified) ? [] : simplified;
}

/**
 * Grid-based Orthogonal A* router with component body obstacle avoidance,
 * parallel wire overlap penalty, and bend penalty.
 * - Fast path: if the simple 1-bend L-route avoids all obstacles AND parallel wire overlaps, returns immediately.
 * - Otherwise runs bounded A* on the active grid (penalizing 90° turns and parallel wire overlap)
 *   to route cleanly around FFs, logic gates, resistors, etc.
 * Returns the intermediate vertices + `to` (excluding `from`), matching `computeOrthogonalSegment`.
 */
export function routeOrthogonalAStar(
  from: Point,
  to: Point,
  components: CircuitComponent[],
  options?: {
    wires?: Wire[];
    /** Wires belonging to OTHER electrical nets — parallel overlap is strictly forbidden (hard-blocked) */
    forbiddenWires?: Wire[];
    /** Exact coordinates (e.g. other-net pin tips) that MUST NOT be traversed */
    blockedPoints?: Point[];
    /** Expand obstacle rectangles with extra safety margin for component bodies & labels */
    strictAvoidance?: boolean;
    gridSize?: number;
    preferHorizontalFirst?: boolean;
    fromPin?: PinRef | null;
    toPin?: PinRef | null;
  }
): Point[] {
  if (pointsEqual(from, to)) return [];

  const gridSize = options?.gridSize ?? GRID_SIZE;
  const preferHorizontal = options?.preferHorizontalFirst ?? true;
  const obstacleMargin = options?.strictAvoidance ? Math.min(gridSize * 0.5, 10) : 0;
  const obstacles = getComponentObstacleRects(components, obstacleMargin, [from, to], [
    options?.fromPin,
    options?.toPin,
  ]);
  const wireSegs = options?.wires ? collectWireSegments(options.wires, components) : [];
  const forbiddenSegs = options?.forbiddenWires
    ? collectWireSegments(options.forbiddenWires, components)
    : [];

  // Always block all unrelated component pin tips (everything except `from` and `to`)
  // so wires never pass across adjacent pins on ICs/gates and create unintended ● shorts.
  const rawBlocked: Point[] = options?.blockedPoints ? [...options.blockedPoints] : [];
  if (!options?.blockedPoints) {
    for (const comp of components) {
      for (const pin of getComponentPins(comp)) {
        rawBlocked.push(getAbsolutePinPosition(comp, pin));
      }
    }
  }
  const blockedPoints = rawBlocked.filter(
    (bp) => !pointsEqual(bp, from, 1.5) && !pointsEqual(bp, to, 1.5)
  );

  // Mandatory 1-grid outward pin stubs along each pin's outward normal vector
  const fromStub = getPinLeadOutPoint(components, options?.fromPin, gridSize);
  const toStub = getPinLeadOutPoint(components, options?.toPin, gridSize);

  const violatesHardConstraints = (poly: Point[]): boolean => {
    if (obstacles.length > 0 && polylineHitsAnyObstacle(poly, obstacles)) return true;
    if (blockedPoints.length > 0 && polylineHitsAnyBlockedPoint(poly, blockedPoints)) {
      return true;
    }
    if (forbiddenSegs.length > 0 && polylineOverlapsAnyWire(poly, forbiddenSegs)) {
      return true;
    }
    return false;
  };

  // Helper: check if straight line `a -> b` goes along the required outward direction of `stub`
  const matchesStubDir = (pinPt: Point, stubPt: Point | null, nextPt: Point): boolean => {
    if (!stubPt || pointsEqual(pinPt, stubPt)) return true;
    const rdx = stubPt.x - pinPt.x;
    const rdy = stubPt.y - pinPt.y;
    const adx = nextPt.x - pinPt.x;
    const ady = nextPt.y - pinPt.y;
    return rdx * adx + rdy * ady > 0 && Math.abs(rdx * ady - rdy * adx) <= 1;
  };

  // Fast path 0: If `from` and `to` are already axis-aligned, respect both outward pin stubs,
  // and violate NO hard constraints, ALWAYS go straight.
  const isStraight =
    Math.abs(from.x - to.x) <= EPS || Math.abs(from.y - to.y) <= EPS;
  if (
    isStraight &&
    matchesStubDir(from, fromStub, to) &&
    matchesStubDir(to, toStub, from) &&
    !violatesHardConstraints([from, to])
  ) {
    return [to];
  }

  // Enforce mandatory 1-grid outward stubs: route from `routeStart` to `routeEnd`,
  // then wrap with `from` at start and `to` at end.
  // If a stub cell itself is occupied by a blocked point, an other-net wire segment, or an
  // obstacle body, fall back to `from`/`to` so A* immediately dodges it without creating a detour loop.
  const isStubBlocked = (stub: Point | null): boolean => {
    if (!stub) return false;
    if (blockedPoints.some((bp) => pointsEqual(bp, stub, 1.5))) return true;
    if (
      forbiddenSegs.length > 0 &&
      forbiddenSegs.some((seg) => isPointOnSegment(stub, seg.a, seg.b, 1.5))
    ) {
      return true;
    }
    for (const obs of obstacles) {
      if (
        stub.x > obs.minX + 1 &&
        stub.x < obs.maxX - 1 &&
        stub.y > obs.minY + 1 &&
        stub.y < obs.maxY - 1
      ) {
        return true;
      }
    }
    return false;
  };
  const effectiveFromStub = fromStub && !isStubBlocked(fromStub) ? fromStub : null;
  const effectiveToStub = toStub && !isStubBlocked(toStub) ? toStub : null;
  const routeStart = effectiveFromStub ?? from;
  const routeEnd = effectiveToStub ?? to;

  const wrapWithStubs = (innerFromStart: Point[]): Point[] => {
    const full = simplifyOrthogonalPolyline([from, routeStart, ...innerFromStart, routeEnd, to]);
    return full.slice(1);
  };

  if (pointsEqual(routeStart, routeEnd)) {
    const wrapped = wrapWithStubs([]);
    if (!violatesHardConstraints([from, ...wrapped])) {
      return wrapped;
    }
  }

  const lPrimary = computeOrthogonalSegment(routeStart, routeEnd, preferHorizontal);
  const primaryWrapped = wrapWithStubs(lPrimary);
  const primaryHardBad = violatesHardConstraints([from, ...primaryWrapped]);
  const primaryOverlapsWire =
    wireSegs.length > 0 && polylineOverlapsAnyWire([from, ...primaryWrapped], wireSegs);

  if (!primaryHardBad && !primaryOverlapsWire) {
    return primaryWrapped;
  }

  const lAlt = computeOrthogonalSegment(routeStart, routeEnd, !preferHorizontal);
  const altWrapped = wrapWithStubs(lAlt);
  const altHardBad = violatesHardConstraints([from, ...altWrapped]);
  const altOverlapsWire =
    wireSegs.length > 0 && polylineOverlapsAnyWire([from, ...altWrapped], wireSegs);

  if (!altHardBad && !altOverlapsWire) {
    return altWrapped;
  }

  // If neither L-route violates hard constraints (only soft same-net wire overlap), prefer the 1-bend L-route
  if (!primaryHardBad) return primaryWrapped;
  if (!altHardBad) return altWrapped;

  // Choose an effective step size that keeps A* fast even across wide spans on 5px grid
  const dist = Math.abs(routeEnd.x - routeStart.x) + Math.abs(routeEnd.y - routeStart.y);
  const step = dist > 900 && gridSize < 20 ? 20 : dist > 450 && gridSize < 10 ? 10 : gridSize;

  const sx = Math.round(snapToGrid(routeStart.x, step) / step);
  const sy = Math.round(snapToGrid(routeStart.y, step) / step);
  const gx = Math.round(snapToGrid(routeEnd.x, step) / step);
  const gy = Math.round(snapToGrid(routeEnd.y, step) / step);

  if (sx === gx && sy === gy) {
    return wrapWithStubs([]);
  }

  // Corridor search bounds padded around start, goal, and intersecting obstacles
  const padCells = Math.max(8, Math.ceil(160 / step));
  let minGX = Math.min(sx, gx) - padCells;
  let maxGX = Math.max(sx, gx) + padCells;
  let minGY = Math.min(sy, gy) - padCells;
  let maxGY = Math.max(sy, gy) + padCells;

  const activeObstacles: Bounds[] = [];
  for (const obs of obstacles) {
    const oMinX = Math.floor(obs.minX / step);
    const oMaxX = Math.ceil(obs.maxX / step);
    const oMinY = Math.floor(obs.minY / step);
    const oMaxY = Math.ceil(obs.maxY / step);
    if (oMaxX >= minGX && oMinX <= maxGX && oMaxY >= minGY && oMinY <= maxGY) {
      activeObstacles.push(obs);
      minGX = Math.min(minGX, oMinX - 3);
      maxGX = Math.max(maxGX, oMaxX + 3);
      minGY = Math.min(minGY, oMinY - 3);
      maxGY = Math.max(maxGY, oMaxY + 3);
    }
  }

  // Explicitly allow start & goal stub cells for the inner A* search (`routeStart -> routeEnd`).
  // Crucially, block the actual `from` / `to` pin cells themselves during the inner search
  // when stubs are active so A* never walks onto `to` before `toStub` (prevents 20px A->B->A whiskers #2).
  const allowedCells = new Set<string>([`${sx},${sy}`, `${gx},${gy}`]);
  const blockedCellKeys = new Set<string>();
  if (effectiveFromStub && !pointsEqual(effectiveFromStub, from)) {
    const fx = Math.round(snapToGrid(from.x, step) / step);
    const fy = Math.round(snapToGrid(from.y, step) / step);
    if (!(fx === sx && fy === sy) && !(fx === gx && fy === gy)) {
      blockedCellKeys.add(`${fx},${fy}`);
    }
  }
  if (effectiveToStub && !pointsEqual(effectiveToStub, to)) {
    const tx = Math.round(snapToGrid(to.x, step) / step);
    const ty = Math.round(snapToGrid(to.y, step) / step);
    if (!(tx === sx && ty === sy) && !(tx === gx && ty === gy)) {
      blockedCellKeys.add(`${tx},${ty}`);
    }
  }

  // Hard-blocked cells for other-net pin tips (excluding routeStart/routeEnd)
  for (const bp of blockedPoints) {
    const bx = Math.round(bp.x / step);
    const by = Math.round(bp.y / step);
    if ((bx === sx && by === sy) || (bx === gx && by === gy)) continue;
    blockedCellKeys.add(`${bx},${by}`);
  }

  const isCellBlocked = (cx: number, cy: number): boolean => {
    const cKey = `${cx},${cy}`;
    if (blockedCellKeys.has(cKey)) return true;
    if (allowedCells.has(cKey)) return false;
    const wx = cx * step;
    const wy = cy * step;
    for (const obs of activeObstacles) {
      if (wx > obs.minX + 1 && wx < obs.maxX - 1 && wy > obs.minY + 1 && wy < obs.maxY - 1) {
        return true;
      }
    }
    return false;
  };

  // dir: 0 = start, 1 = horizontal, 2 = vertical
  interface AStarNode {
    x: number;
    y: number;
    dir: 0 | 1 | 2;
    g: number;
    f: number;
    key: string;
  }

  const TURN_PENALTY = 1.6;
  // Gentle tie-breaker penalty (smaller than a 2-bend crank detour) so A* prefers non-overlapping
  // routes without ever inventing U-shaped detours.
  const WIRE_OVERLAP_PENALTY = 2.2;
  const MAX_EXPANSIONS = 3500;
  const startKey = `${sx},${sy},0`;
  const gScore = new Map<string, number>([[startKey, 0]]);
  const cameFrom = new Map<string, { prevKey: string; x: number; y: number }>();

  // Binary min-heap for O(log N) priority queue
  const heap: AStarNode[] = [
    {
      x: sx,
      y: sy,
      dir: 0,
      g: 0,
      f: Math.abs(gx - sx) + Math.abs(gy - sy),
      key: startKey,
    },
  ];

  const pushHeap = (node: AStarNode) => {
    heap.push(node);
    let idx = heap.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (heap[parent].f <= heap[idx].f) break;
      const tmp = heap[parent];
      heap[parent] = heap[idx];
      heap[idx] = tmp;
      idx = parent;
    }
  };

  const popHeap = (): AStarNode | undefined => {
    if (heap.length === 0) return undefined;
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let idx = 0;
      const len = heap.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && heap[left].f < heap[smallest].f) smallest = left;
        if (right < len && heap[right].f < heap[smallest].f) smallest = right;
        if (smallest === idx) break;
        const tmp = heap[idx];
        heap[idx] = heap[smallest];
        heap[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  };

  const dirs: Array<{ dx: number; dy: number; dir: 1 | 2 }> = preferHorizontal
    ? [
        { dx: 1, dy: 0, dir: 1 },
        { dx: -1, dy: 0, dir: 1 },
        { dx: 0, dy: 1, dir: 2 },
        { dx: 0, dy: -1, dir: 2 },
      ]
    : [
        { dx: 0, dy: 1, dir: 2 },
        { dx: 0, dy: -1, dir: 2 },
        { dx: 1, dy: 0, dir: 1 },
        { dx: -1, dy: 0, dir: 1 },
      ];

  let expansions = 0;
  let goalKey: string | null = null;

  while (heap.length > 0 && expansions < MAX_EXPANSIONS) {
    const curr = popHeap()!;
    if (curr.g > (gScore.get(curr.key) ?? Infinity)) continue;
    expansions++;

    if (curr.x === gx && curr.y === gy) {
      goalKey = curr.key;
      break;
    }

    for (const d of dirs) {
      const nx = curr.x + d.dx;
      const ny = curr.y + d.dy;
      if (nx < minGX || nx > maxGX || ny < minGY || ny > maxGY) continue;
      if (isCellBlocked(nx, ny)) continue;

      const stepStartPt = { x: curr.x * step, y: curr.y * step };
      const stepEndPt = { x: nx * step, y: ny * step };

      // Hard prohibition: NEVER slide collinearly on top of another electrical net's wire segment
      // (90° perpendicular crossings '+' have 0 collinear overlap and remain fully allowed)
      if (
        forbiddenSegs.length > 0 &&
        segmentOverlapsAnyWire(stepStartPt, stepEndPt, forbiddenSegs)
      ) {
        continue;
      }

      const turnCost = curr.dir !== 0 && curr.dir !== d.dir ? TURN_PENALTY : 0;
      const initialBias =
        curr.dir === 0 && ((preferHorizontal && d.dir === 2) || (!preferHorizontal && d.dir === 1))
          ? 0.25
          : 0;
      // Gentle tie-breaker penalty for sliding on same-net wires
      const isFinalStep = nx === gx && ny === gy;
      const overlapCost =
        wireSegs.length > 0 &&
        !isFinalStep &&
        segmentOverlapsAnyWire(stepStartPt, stepEndPt, wireSegs)
          ? WIRE_OVERLAP_PENALTY
          : 0;
      const tentativeG = curr.g + 1 + turnCost + initialBias + overlapCost;
      const nextKey = `${nx},${ny},${d.dir}`;

      if (tentativeG < (gScore.get(nextKey) ?? Infinity)) {
        gScore.set(nextKey, tentativeG);
        cameFrom.set(nextKey, { prevKey: curr.key, x: curr.x, y: curr.y });
        const h = Math.abs(gx - nx) + Math.abs(gy - ny);
        pushHeap({
          x: nx,
          y: ny,
          dir: d.dir,
          g: tentativeG,
          f: tentativeG + h,
          key: nextKey,
        });
      }
    }
  }

  if (!goalKey) {
    // In strict short-circuit prevention mode, signal failure by returning empty array
    // so callers can safely keep the original wire rather than creating a short circuit
    if (options?.strictAvoidance && (forbiddenSegs.length > 0 || blockedPoints.length > 0)) {
      return [];
    }
    return primaryWrapped;
  }

  // Reconstruct grid path between routeStart and routeEnd, then wrap with outward stubs
  const rawPts: Point[] = [{ x: routeEnd.x, y: routeEnd.y }];
  let traceKey: string | undefined = goalKey;
  while (traceKey) {
    const stepPrev = cameFrom.get(traceKey);
    if (!stepPrev) break;
    rawPts.push({ x: stepPrev.x * step, y: stepPrev.y * step });
    traceKey = stepPrev.prevKey;
  }
  rawPts.reverse();
  rawPts[0] = { x: routeStart.x, y: routeStart.y };
  rawPts[rawPts.length - 1] = { x: routeEnd.x, y: routeEnd.y };

  return wrapWithStubs(rawPts.slice(1));
}

/**
 * Compute the next segment points from `prev` to `target` in either orthogonal
 * (A* obstacle-avoidance when components are provided, else L-shape) or diagonal mode.
 */
export function computeDraftSegmentPoints(
  prev: Point,
  target: Point,
  diagonal: boolean,
  preferHorizontalFirst: boolean = true,
  routingContext?: {
    components: CircuitComponent[];
    wires?: Wire[];
    gridSize?: number;
    fromPin?: PinRef | null;
    toPin?: PinRef | null;
  }
): Point[] {
  if (diagonal) {
    return pointsEqual(prev, target) ? [] : [target];
  }
  if (routingContext && (routingContext.components.length > 0 || (routingContext.wires?.length ?? 0) > 0)) {
    return routeOrthogonalAStar(prev, target, routingContext.components, {
      wires: routingContext.wires,
      gridSize: routingContext.gridSize,
      preferHorizontalFirst,
      fromPin: routingContext.fromPin,
      toPin: routingContext.toPin,
    });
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

/**
 * Project a world point onto the nearest existing wire segment and snap along the segment
 * to `gridSize`. When `anchorPoint` (start or last waypoint of an active wire draft) is given,
 * if a straight horizontal/vertical line from `anchorPoint` hits that wire segment within
 * 1–2 grids of the cursor (and without hitting component obstacles), automatically snaps to
 * the exact perpendicular T-intersection so no crank/step is created.
 */
export function findSnappedPointOnWire(
  wires: Wire[],
  components: CircuitComponent[],
  worldPoint: Point,
  gridSize: number = GRID_SIZE,
  tolerance: number = 8,
  anchorPoint?: Point | null
): { wire: Wire; point: Point } | null {
  let best: {
    wire: Wire;
    point: Point;
    segA: Point;
    segB: Point;
    dist: number;
  } | null = null;

  for (const wire of wires) {
    const pts = getWirePolyline(wire, components);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) continue;

      const t = Math.max(
        0,
        Math.min(1, ((worldPoint.x - a.x) * dx + (worldPoint.y - a.y) * dy) / lenSq)
      );
      const projX = a.x + t * dx;
      const projY = a.y + t * dy;
      const dist = Math.hypot(worldPoint.x - projX, worldPoint.y - projY);
      if (dist > tolerance) continue;

      // Snap along the segment axis while keeping the perpendicular coordinate exact
      let snappedPt: Point;
      if (Math.abs(dy) <= EPS) {
        const minX = Math.min(a.x, b.x);
        const maxX = Math.max(a.x, b.x);
        snappedPt = {
          x: Math.max(minX, Math.min(maxX, snapToGrid(projX, gridSize))),
          y: a.y,
        };
      } else if (Math.abs(dx) <= EPS) {
        const minY = Math.min(a.y, b.y);
        const maxY = Math.max(a.y, b.y);
        snappedPt = {
          x: a.x,
          y: Math.max(minY, Math.min(maxY, snapToGrid(projY, gridSize))),
        };
      } else {
        snappedPt = { x: Math.round(projX), y: Math.round(projY) };
      }

      if (!best || dist < best.dist) {
        best = { wire, point: snappedPt, segA: a, segB: b, dist };
      }
    }
  }

  if (!best) return null;

  // Straight perpendicular T-snap: eliminate 1–2 grid cranks when a direct orthogonal line
  // from `anchorPoint` meets the hovered wire segment cleanly without hitting obstacles.
  if (anchorPoint) {
    const straightSnapTolerance = Math.max(40, gridSize * 2);
    const { segA, segB } = best;
    const isVertSeg = Math.abs(segA.x - segB.x) <= EPS;
    const isHorizSeg = Math.abs(segA.y - segB.y) <= EPS;

    if (isVertSeg && Math.abs(anchorPoint.x - segA.x) > EPS) {
      const minY = Math.min(segA.y, segB.y);
      const maxY = Math.max(segA.y, segB.y);
      if (
        anchorPoint.y >= minY - EPS &&
        anchorPoint.y <= maxY + EPS &&
        Math.abs(best.point.y - anchorPoint.y) <= straightSnapTolerance
      ) {
        const straightTarget: Point = { x: segA.x, y: anchorPoint.y };
        const obstacles = getComponentObstacleRects(components);
        if (!polylineHitsAnyObstacle([anchorPoint, straightTarget], obstacles)) {
          return { wire: best.wire, point: straightTarget };
        }
      }
    } else if (isHorizSeg && Math.abs(anchorPoint.y - segA.y) > EPS) {
      const minX = Math.min(segA.x, segB.x);
      const maxX = Math.max(segA.x, segB.x);
      if (
        anchorPoint.x >= minX - EPS &&
        anchorPoint.x <= maxX + EPS &&
        Math.abs(best.point.x - anchorPoint.x) <= straightSnapTolerance
      ) {
        const straightTarget: Point = { x: anchorPoint.x, y: segA.y };
        const obstacles = getComponentObstacleRects(components);
        if (!polylineHitsAnyObstacle([anchorPoint, straightTarget], obstacles)) {
          return { wire: best.wire, point: straightTarget };
        }
      }
    }
  }

  return { wire: best.wire, point: best.point };
}

/**
 * When a wire starts on an existing wire segment (`fromPin == null`) with no intermediate waypoints
 * and connects directly to a target point (e.g. a pin) within 1–2 grids of perpendicular alignment,
 * slide the branch root along the existing wire so it connects as a straight crank-free line.
 */
export function alignWireStartForStraightT(
  fromPoint: Point,
  targetPoint: Point,
  wires: Wire[],
  components: CircuitComponent[],
  gridSize: number = GRID_SIZE
): Point {
  const straightSnapTolerance = Math.max(40, gridSize * 2);
  const obstacles = getComponentObstacleRects(components);

  for (const wire of wires) {
    const pts = getWirePolyline(wire, components);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!isPointOnSegment(fromPoint, a, b, 1.5)) continue;

      const isVertSeg = Math.abs(a.x - b.x) <= EPS;
      const isHorizSeg = Math.abs(a.y - b.y) <= EPS;

      if (isVertSeg && Math.abs(targetPoint.x - a.x) > EPS) {
        const minY = Math.min(a.y, b.y);
        const maxY = Math.max(a.y, b.y);
        if (
          targetPoint.y >= minY - EPS &&
          targetPoint.y <= maxY + EPS &&
          Math.abs(fromPoint.y - targetPoint.y) <= straightSnapTolerance
        ) {
          const aligned: Point = { x: a.x, y: targetPoint.y };
          if (!polylineHitsAnyObstacle([aligned, targetPoint], obstacles)) {
            return aligned;
          }
        }
      } else if (isHorizSeg && Math.abs(targetPoint.y - a.y) > EPS) {
        const minX = Math.min(a.x, b.x);
        const maxX = Math.max(a.x, b.x);
        if (
          targetPoint.x >= minX - EPS &&
          targetPoint.x <= maxX + EPS &&
          Math.abs(fromPoint.x - targetPoint.x) <= straightSnapTolerance
        ) {
          const aligned: Point = { x: targetPoint.x, y: a.y };
          if (!polylineHitsAnyObstacle([aligned, targetPoint], obstacles)) {
            return aligned;
          }
        }
      }
    }
  }
  return fromPoint;
}

/**
 * Check whether a candidate point lies strictly on the interior of any existing wire
 * (excluding both endpoints of that wire) — used for live T-junction black dot preview.
 */
export function isPointOnExistingWireInterior(
  point: Point,
  wires: Wire[],
  components: CircuitComponent[]
): boolean {
  for (const wire of wires) {
    const pts = getWirePolyline(wire, components);
    if (pts.length < 2) continue;
    const wireStart = pts[0];
    const wireEnd = pts[pts.length - 1];
    if (pointsEqual(point, wireStart) || pointsEqual(point, wireEnd)) continue;

    for (let i = 0; i < pts.length - 1; i++) {
      if (isPointStrictlyOnSegment(point, pts[i], pts[i + 1])) {
        return true;
      }
    }
    for (let i = 1; i < pts.length - 1; i++) {
      if (pointsEqual(point, pts[i])) {
        return true;
      }
    }
  }
  return false;
}

export interface JunctionInfo {
  point: Point;
  wireIds: string[];
  isManual?: boolean;
}

export interface WireCrossingInfo {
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

/** Quantize an outgoing ray direction (dx, dy) into a 5-degree bucket in [0, 360) */
function directionBucket(dx: number, dy: number): number {
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const normalized = ((deg % 360) + 360) % 360;
  return Math.round(normalized / 5) % 72;
}

/**
 * Count the number of distinct outgoing directions radiating from `point`
 * across all wire segments AND any component pin located at `point`.
 * - Pin + 1 wire = 2 directions -> NO dot
 * - Pin + passing wire (2 wire dirs) or 2 wires = 3+ directions -> YES dot
 * - Straight collinear wire continuation (2 dirs, no pin) = 2 directions -> NO dot
 * - Simple L-bend (2 dirs, no pin) = 2 directions -> NO dot
 * - True wire T-junction or 4-way branch = 3+ directions -> YES dot
 */
function analyzePointOutgoingDirections(
  point: Point,
  polylines: Array<{ wireId: string; points: Point[] }>,
  pinRays?: Map<string, { point: Point; directions: Set<number> }>
): { directionCount: number; wireIds: string[]; hasPin: boolean } {
  const directions = new Set<number>();
  const wireIds = new Set<string>();

  const pinKey = `${Math.round(point.x)},${Math.round(point.y)}`;
  const pinEntry = pinRays?.get(pinKey);
  const hasPin = Boolean(pinEntry && pinEntry.directions.size > 0);
  if (pinEntry) {
    for (const dir of pinEntry.directions) {
      directions.add(dir);
    }
  }

  for (const poly of polylines) {
    const pts = poly.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (pointsEqual(a, b)) continue;

      if (pointsEqual(point, a, 1)) {
        directions.add(directionBucket(b.x - a.x, b.y - a.y));
        wireIds.add(poly.wireId);
      } else if (pointsEqual(point, b, 1)) {
        directions.add(directionBucket(a.x - b.x, a.y - b.y));
        wireIds.add(poly.wireId);
      } else if (isPointStrictlyOnSegment(point, a, b)) {
        // Point splits segment a-b in the middle -> both opposite directions radiate out
        directions.add(directionBucket(a.x - point.x, a.y - point.y));
        directions.add(directionBucket(b.x - point.x, b.y - point.y));
        wireIds.add(poly.wireId);
      }
    }
  }

  return {
    directionCount: directions.size,
    wireIds: Array.from(wireIds),
    hasPin,
  };
}

/** Check if `point` lies strictly in the interior of polyline `pts` (excluding start & end) */
function isPointInPolylineInterior(point: Point, pts: Point[]): boolean {
  if (pts.length < 2) return false;
  if (pointsEqual(point, pts[0], 1) || pointsEqual(point, pts[pts.length - 1], 1)) {
    return false;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    if (isPointOnSegment(point, pts[i], pts[i + 1], 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Check whether `point` (an endpoint of a wire currently being drafted) will form
 * a genuine explicit T-junction (endpoint landing on an existing wire's interior with >= 3 dirs)
 * or a 3+ way endpoint node when combined with existing wires.
 * Used for live black dot (●) preview while drafting.
 */
export function isDraftPointThreeWayJunction(
  point: Point,
  draftPolyline: Point[],
  wires: Wire[],
  components: CircuitComponent[]
): boolean {
  if (draftPolyline.length < 2) return false;

  const existingPolys = wires.map((w) => ({
    wireId: w.id,
    points: getWirePolyline(w, components),
  }));

  const interiorHosts = existingPolys.filter((p) =>
    isPointInPolylineInterior(point, p.points)
  );
  const endpointMatches = existingPolys.filter(
    (p) =>
      p.points.length >= 2 &&
      (pointsEqual(point, p.points[0], 1) ||
        pointsEqual(point, p.points[p.points.length - 1], 1))
  );

  // Explicit T-junction onto an existing wire's interior, OR 3+ wire endpoints meeting at `point`
  if (interiorHosts.length === 0 && endpointMatches.length < 2) {
    return false;
  }

  const participating = [
    ...interiorHosts,
    ...endpointMatches,
    { wireId: '__draft__', points: draftPolyline },
  ];
  const { directionCount } = analyzePointOutgoingDirections(point, participating);
  return directionCount >= 3;
}

/**
 * Find all interior '+' crossing intersections between pairs of distinct wires
 * (where two segments cross strictly in their interiors, excluding shared endpoints).
 */
export function findWireCrossings(
  wires: Wire[],
  components: CircuitComponent[]
): WireCrossingInfo[] {
  const polylines = wires.map((w) => ({
    wireId: w.id,
    points: getWirePolyline(w, components),
  }));

  const crossingMap = new Map<string, { point: Point; wireIds: Set<string> }>();

  for (let i = 0; i < polylines.length; i++) {
    const polyA = polylines[i];
    for (let j = i + 1; j < polylines.length; j++) {
      const polyB = polylines[j];

      for (let sa = 0; sa < polyA.points.length - 1; sa++) {
        const a1 = polyA.points[sa];
        const a2 = polyA.points[sa + 1];
        const dx1 = a2.x - a1.x;
        const dy1 = a2.y - a1.y;

        for (let sb = 0; sb < polyB.points.length - 1; sb++) {
          const b1 = polyB.points[sb];
          const b2 = polyB.points[sb + 1];
          const dx2 = b2.x - b1.x;
          const dy2 = b2.y - b1.y;

          const denom = dx1 * dy2 - dy1 * dx2;
          if (Math.abs(denom) <= 1e-6) continue;

          const t = ((b1.x - a1.x) * dy2 - (b1.y - a1.y) * dx2) / denom;
          const u = ((b1.x - a1.x) * dy1 - (b1.y - a1.y) * dx1) / denom;
          // Strict interior crossing on both segments
          if (t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99) {
            const ix = Math.round(a1.x + t * dx1);
            const iy = Math.round(a1.y + t * dy1);
            const key = `${ix},${iy}`;
            let entry = crossingMap.get(key);
            if (!entry) {
              entry = { point: { x: ix, y: iy }, wireIds: new Set<string>() };
              crossingMap.set(key, entry);
            }
            entry.wireIds.add(polyA.wireId);
            entry.wireIds.add(polyB.wireId);
          }
        }
      }
    }
  }

  return Array.from(crossingMap.values()).map((e) => ({
    point: e.point,
    wireIds: Array.from(e.wireIds),
  }));
}

/**
 * Unified, net-based junction dot (●) detection:
 * 1. Determine electrical `netId` for every wire & attached pin (endpoint joins, explicit T-junctions,
 *    explicit pin attachments, and user-toggled `manualJunctions`).
 * 2. Within EACH `netId` independently, collect all wire segments and attached pin inward rays.
 * 3. Emit a black dot (●) at EVERY vertex/intersection within that `netId` where >= 3 distinct
 *    outgoing directions radiate out (overlapping same-net segments collapse into the same direction).
 * 4. Crossings between DIFFERENT `netId`s NEVER produce a black dot (unless in `manualJunctions`,
 *    which merges their nets and flags the dot `isManual: true`).
 */
export function computeJunctionPoints(
  wires: Wire[],
  components: CircuitComponent[],
  manualJunctions: Point[] = []
): JunctionInfo[] {
  const { wireNetId, pinNetId, wirePolys } = buildElectricalNets(
    wires,
    components,
    manualJunctions
  );

  const manualKeySet = new Set<string>(
    manualJunctions.map((mp) => `${Math.round(mp.x)},${Math.round(mp.y)}`)
  );

  // Group wire polylines by netId
  const wiresByNet = new Map<number, Array<{ wireId: string; points: Point[] }>>();
  for (const wp of wirePolys) {
    if (wp.points.length < 2) continue;
    const netId = wireNetId.get(wp.wireId);
    if (netId === undefined) continue;
    let list = wiresByNet.get(netId);
    if (!list) {
      list = [];
      wiresByNet.set(netId, list);
    }
    list.push({ wireId: wp.wireId, points: wp.points });
  }

  // Group attached component pin inward rays by netId
  const attachedPinKeys = new Set<string>();
  for (const w of wires) {
    if (w.fromPin) attachedPinKeys.add(`${w.fromPin.componentId}:${w.fromPin.pinId}`);
    if (w.toPin) attachedPinKeys.add(`${w.toPin.componentId}:${w.toPin.pinId}`);
  }

  const pinRaysByNet = new Map<
    number,
    Map<string, { point: Point; directions: Set<number> }>
  >();
  for (const comp of components) {
    for (const pin of getComponentPins(comp)) {
      if (!pin.side) continue;
      const pKey = `${comp.id}:${pin.id}`;
      if (!attachedPinKeys.has(pKey)) continue;
      const netId = pinNetId.get(pKey);
      if (netId === undefined) continue;

      const absPt = getAbsolutePinPosition(comp, pin);
      const isCustomICInner = comp.type === 'custom_ic' && pin.id.endsWith('_in');
      let localInward: Point;
      if (pin.side === 'left') {
        localInward = isCustomICInner ? { x: -1, y: 0 } : { x: 1, y: 0 };
      } else if (pin.side === 'right') {
        localInward = isCustomICInner ? { x: 1, y: 0 } : { x: -1, y: 0 };
      } else if (pin.side === 'top') {
        localInward = isCustomICInner ? { x: 0, y: -1 } : { x: 0, y: 1 };
      } else {
        localInward = isCustomICInner ? { x: 0, y: 1 } : { x: 0, y: -1 };
      }

      const worldInward = rotatePoint(localInward, comp.rotation);
      const bucket = directionBucket(worldInward.x, worldInward.y);
      const ptKey = `${Math.round(absPt.x)},${Math.round(absPt.y)}`;

      let netPinMap = pinRaysByNet.get(netId);
      if (!netPinMap) {
        netPinMap = new Map();
        pinRaysByNet.set(netId, netPinMap);
      }
      let entry = netPinMap.get(ptKey);
      if (!entry) {
        entry = {
          point: { x: Math.round(absPt.x), y: Math.round(absPt.y) },
          directions: new Set<number>(),
        };
        netPinMap.set(ptKey, entry);
      }
      entry.directions.add(bucket);
    }
  }

  const junctions: JunctionInfo[] = [];
  const emittedKeys = new Set<string>();

  for (const [netId, netWires] of wiresByNet.entries()) {
    const netPinRays = pinRaysByNet.get(netId);
    const candidateMap = new Map<string, Point>();

    // 1. All vertices of all wires in this net
    for (const wp of netWires) {
      for (const pt of wp.points) {
        const key = `${Math.round(pt.x)},${Math.round(pt.y)}`;
        if (!candidateMap.has(key)) {
          candidateMap.set(key, { x: Math.round(pt.x), y: Math.round(pt.y) });
        }
      }
    }

    // 2. All interior segment-segment crossings WITHIN this same net
    for (let i = 0; i < netWires.length; i++) {
      const ptsA = netWires[i].points;
      for (let j = i + 1; j < netWires.length; j++) {
        const ptsB = netWires[j].points;
        for (let sa = 0; sa < ptsA.length - 1; sa++) {
          const a1 = ptsA[sa];
          const a2 = ptsA[sa + 1];
          const dx1 = a2.x - a1.x;
          const dy1 = a2.y - a1.y;
          for (let sb = 0; sb < ptsB.length - 1; sb++) {
            const b1 = ptsB[sb];
            const b2 = ptsB[sb + 1];
            const dx2 = b2.x - b1.x;
            const dy2 = b2.y - b1.y;
            const denom = dx1 * dy2 - dy1 * dx2;
            if (Math.abs(denom) <= 1e-6) continue;
            const t = ((b1.x - a1.x) * dy2 - (b1.y - a1.y) * dx2) / denom;
            const u = ((b1.x - a1.x) * dy1 - (b1.y - a1.y) * dx1) / denom;
            if (t >= -0.01 && t <= 1.01 && u >= -0.01 && u <= 1.01) {
              const ix = Math.round(a1.x + t * dx1);
              const iy = Math.round(a1.y + t * dy1);
              const key = `${ix},${iy}`;
              if (!candidateMap.has(key)) {
                candidateMap.set(key, { x: ix, y: iy });
              }
            }
          }
        }
      }
    }

    // 3. All attached pin tips in this net
    if (netPinRays) {
      for (const [key, entry] of netPinRays.entries()) {
        if (!candidateMap.has(key)) {
          candidateMap.set(key, entry.point);
        }
      }
    }

    // 4. Emit a black dot (●) at every point in this net with >= 3 distinct outgoing directions
    for (const [key, pt] of candidateMap.entries()) {
      if (emittedKeys.has(key)) continue;
      const { directionCount, wireIds } = analyzePointOutgoingDirections(
        pt,
        netWires,
        netPinRays
      );
      if (directionCount >= 3 && wireIds.length >= 1) {
        junctions.push({
          point: pt,
          wireIds,
          isManual: manualKeySet.has(key) || undefined,
        });
        emittedKeys.add(key);
      }
    }
  }

  return junctions;
}
