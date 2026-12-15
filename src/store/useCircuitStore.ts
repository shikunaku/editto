import { create } from 'zustand';
import {
  FLIP_FLOP_TYPES,
  MULTI_INPUT_GATE_TYPES,
  PALETTE_ITEMS,
  TRANSISTOR_TYPES,
  type CircuitComponent,
  type CircuitPage,
  type CircuitProject,
  type ComponentType,
  type CustomICTemplate,
  type EditorMode,
  type MyICGroupTemplate,
  type PageKind,
  type PinRef,
  type Point,
  type TimingChartData,
  type TruthTableData,
  type Wire,
} from '../types/circuit';
import {
  DEFAULT_PLACEMENT_SETTINGS,
  DEFAULT_PROJECT_SETTINGS,
  type DefaultPlacementSettings,
  type FontSettings,
  type GridSettings,
} from '../types/settings';
import {
  findNearestPin,
  getComponentWorldBounds,
  nextRotation,
  resolvePinPosition,
  rotatePoint,
  snapToGrid,
} from '../utils/geometry';
import {
  createDefaultPage,
  createDefaultTimingChartData,
  loadAutoBackup,
  saveAutoBackup,
} from '../utils/projectStorage';
import { createDefaultTruthTableData } from '../utils/logicEvaluator';
import { compactComponentLayout } from '../utils/layoutCompactor';
import {
  collectOtherNetFloatingEndpoints,
  computeDraftSegmentPoints,
  computeElectricalNetIds,
  findNearestGridPointOnPolyline,
  getPinLeadOutPoint,
  getWireEndpoints,
  getWirePolyline,
  hasWireRoutingAnomaly,
  isDegeneratePolyline,
  isPointOnSegment,
  isPolylineStrictlyOrthogonal,
  isWireCleanOrthogonal,
  pointsEqual,
  polylineHitsAnyBlockedPoint,
  routeOrthogonalAStar,
  simplifyOrthogonalPolyline,
} from '../utils/router';

export interface PageSnapshot {
  components: CircuitComponent[];
  wires: Wire[];
  manualJunctions?: Point[];
  timingChart?: TimingChartData;
  truthTable?: TruthTableData;
}

export interface PageHistoryStack {
  past: PageSnapshot[];
  future: PageSnapshot[];
}

export interface ActiveWireDraft {
  fromPin: PinRef | null;
  fromPoint: Point;
  waypoints: Point[];
  hasDiagonal?: boolean;
}

export interface InternalClipboard {
  sourcePageId: string;
  components: CircuitComponent[];
  wires: Wire[];
  pasteCount: number;
}

export interface ToastMessage {
  id: number;
  message: string;
  type: 'success' | 'info' | 'error';
}

export type ActiveTool = 'select' | 'pan';
export type WireRoutingMode = 'orthogonal' | 'diagonal';

const MAX_HISTORY = 100;
const MY_IC_STORAGE_KEY = 'editto_my_ic_templates_v1';
const DEFAULTS_STORAGE_KEY = 'editto_default_placement_v1';
const FAVORITES_STORAGE_KEY = 'editto_favorite_items';

function loadSavedFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function persistFavorites(favorites: string[]): void {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
  } catch {
    // ignore storage quota errors
  }
}

function loadSavedMyICs(): MyICGroupTemplate[] {
  try {
    const raw = window.localStorage.getItem(MY_IC_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistMyICs(templates: MyICGroupTemplate[]): void {
  try {
    window.localStorage.setItem(MY_IC_STORAGE_KEY, JSON.stringify(templates));
  } catch {
    // ignore storage quota errors
  }
}

function loadSavedDefaults(): DefaultPlacementSettings {
  try {
    const raw = window.localStorage.getItem(DEFAULTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PLACEMENT_SETTINGS };
    return { ...DEFAULT_PLACEMENT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PLACEMENT_SETTINGS };
  }
}

function persistDefaults(defaults: DefaultPlacementSettings): void {
  try {
    window.localStorage.setItem(DEFAULTS_STORAGE_KEY, JSON.stringify(defaults));
  } catch {
    // ignore storage errors
  }
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Keep pages[] and active mirror (components/wires) strictly synchronized */
function withActivePageData(
  project: CircuitProject,
  components: CircuitComponent[],
  wires: Wire[]
): CircuitProject {
  const pages = project.pages.map((p) =>
    p.id === project.activePageId ? { ...p, components, wires } : p
  );
  return {
    ...project,
    pages,
    components,
    wires,
  };
}

function cloneActivePageSnapshot(project: CircuitProject): PageSnapshot {
  const synced = withActivePageData(project, project.components, project.wires);
  const active = synced.pages.find((p) => p.id === synced.activePageId);
  return {
    components: structuredClone(active?.components ?? synced.components),
    wires: structuredClone(active?.wires ?? synced.wires),
    manualJunctions: active?.manualJunctions
      ? structuredClone(active.manualJunctions)
      : undefined,
    timingChart: active?.timingChart ? structuredClone(active.timingChart) : undefined,
    truthTable: active?.truthTable ? structuredClone(active.truthTable) : undefined,
  };
}

function pushPageHistory(state: {
  historyByPage: Record<string, PageHistoryStack>;
  project: CircuitProject;
}): {
  historyByPage: Record<string, PageHistoryStack>;
  past: PageSnapshot[];
  future: PageSnapshot[];
} {
  const pageId = state.project.activePageId;
  const stack = state.historyByPage[pageId] ?? { past: [], future: [] };
  const nextPast = [
    ...stack.past.slice(-(MAX_HISTORY - 1)),
    cloneActivePageSnapshot(state.project),
  ];
  return {
    historyByPage: {
      ...state.historyByPage,
      [pageId]: { past: nextPast, future: [] },
    },
    past: nextPast,
    future: [],
  };
}

function isPointOnPolyline(pt: Point, poly: Point[], tolerance: number = 2.5): boolean {
  for (let i = 0; i < poly.length - 1; i++) {
    if (isPointOnSegment(pt, poly[i], poly[i + 1], tolerance)) return true;
  }
  return false;
}

/**
 * Re-route all non-diagonal wires connected to a rotated component using the strict
 * obstacle-avoidance + outward-stub A* router, AND reconnect any T-junction child wires
 * whose endpoints sat on a re-routed parent wire so branches are never left floating (#7).
 */
function rerouteConnectedWiresAfterRotation(
  compId: string,
  prevComponents: CircuitComponent[],
  nextComponents: CircuitComponent[],
  prevWires: Wire[],
  manualJunctions: Point[],
  gridSize: number
): Wire[] {
  const { wireNetId } = computeElectricalNetIds(
    prevWires,
    prevComponents,
    manualJunctions
  );
  const synced = syncWiresForComponents(prevWires, nextComponents);
  const nextPins = computeElectricalNetIds(
    synced,
    nextComponents,
    manualJunctions
  ).allPins;

  // Snapshot old polylines BEFORE re-routing to detect dependent T-branch child wires
  const oldPolyByWireId = new Map<string, Point[]>();
  for (const w of prevWires) {
    oldPolyByWireId.set(w.id, getWirePolyline(w, prevComponents));
  }

  const connectedIndices: number[] = [];
  const connectedWireIdSet = new Set<string>();
  for (let i = 0; i < synced.length; i++) {
    const w = synced[i];
    const attached =
      !w.isDiagonal &&
      (w.fromPin?.componentId === compId || w.toPin?.componentId === compId);
    if (attached) {
      connectedIndices.push(i);
      connectedWireIdSet.add(w.id);
    }
  }

  // Detect any unpinned T-branch endpoints on other wires that landed on a connected main wire
  interface DependentBranch {
    childIdx: number;
    end: 'from' | 'to';
    parentWireId: string;
    oldBranchPt: Point;
  }
  const dependentBranches: DependentBranch[] = [];
  const dependentChildIndices = new Set<number>();

  for (let i = 0; i < synced.length; i++) {
    const child = synced[i];
    if (connectedWireIdSet.has(child.id)) continue;
    const childOldPoly = oldPolyByWireId.get(child.id);
    if (!childOldPoly || childOldPoly.length < 2) continue;

    if (!child.fromPin) {
      const pt = childOldPoly[0];
      for (const parentId of connectedWireIdSet) {
        const parentPoly = oldPolyByWireId.get(parentId);
        if (parentPoly && isPointOnPolyline(pt, parentPoly, 2.5)) {
          dependentBranches.push({
            childIdx: i,
            end: 'from',
            parentWireId: parentId,
            oldBranchPt: pt,
          });
          dependentChildIndices.add(i);
          break;
        }
      }
    }
    if (!child.toPin) {
      const pt = childOldPoly[childOldPoly.length - 1];
      for (const parentId of connectedWireIdSet) {
        const parentPoly = oldPolyByWireId.get(parentId);
        if (parentPoly && isPointOnPolyline(pt, parentPoly, 2.5)) {
          dependentBranches.push({
            childIdx: i,
            end: 'to',
            parentWireId: parentId,
            oldBranchPt: pt,
          });
          dependentChildIndices.add(i);
          break;
        }
      }
    }
  }

  const committed: Wire[] = [];
  for (let i = 0; i < synced.length; i++) {
    if (!connectedWireIdSet.has(synced[i].id) && !dependentChildIndices.has(i)) {
      committed.push(synced[i]);
    }
  }

  const resultWires = [...synced];

  // Phase 1: Re-route all main wires connected to the rotated component
  for (const idx of connectedIndices) {
    const w = synced[idx];
    const myNetId = wireNetId.get(w.id);
    const { start, end } = getWireEndpoints(w, nextComponents);
    const otherNetWires = committed.filter(
      (cw) => myNetId === undefined || wireNetId.get(cw.id) !== myNetId
    );
    const sameNetWires = committed.filter(
      (cw) => myNetId !== undefined && wireNetId.get(cw.id) === myNetId
    );
    const blockedPinPts = [
      ...nextPins
        .filter((p) => !pointsEqual(p.point, start, 1.5) && !pointsEqual(p.point, end, 1.5))
        .map((p) => p.point),
      ...collectOtherNetFloatingEndpoints(committed, nextComponents, wireNetId, myNetId),
    ];

    const routed = routeOrthogonalAStar(start, end, nextComponents, {
      wires: sameNetWires,
      forbiddenWires: otherNetWires,
      blockedPoints: blockedPinPts,
      strictAvoidance: true,
      gridSize,
      fromPin: w.fromPin,
      toPin: w.toPin,
    });
    if (routed.length > 0) {
      const clean = simplifyOrthogonalPolyline([start, ...routed]);
      const updatedWire: Wire = {
        ...w,
        fromPoint: clean[0],
        toPoint: clean[clean.length - 1],
        waypoints: clean.slice(1, -1),
        directSegments: true,
      };
      resultWires[idx] = updatedWire;
      committed.push(updatedWire);
    } else {
      committed.push(w);
    }
  }

  // Phase 2: Snap & re-route dependent T-junction branch wires onto the updated parent wire
  const updatedByChild = new Map<number, Wire>();
  for (const dep of dependentBranches) {
    const parentWire = resultWires.find((w) => w.id === dep.parentWireId);
    if (!parentWire) continue;
    const newParentPoly = getWirePolyline(parentWire, nextComponents);
    const snappedPt = findNearestGridPointOnPolyline(
      newParentPoly,
      dep.oldBranchPt,
      gridSize
    );
    if (!snappedPt) continue;

    const currentChild = updatedByChild.get(dep.childIdx) ?? resultWires[dep.childIdx];
    const patchedChild: Wire =
      dep.end === 'from'
        ? { ...currentChild, fromPoint: snappedPt }
        : { ...currentChild, toPoint: snappedPt };
    updatedByChild.set(dep.childIdx, patchedChild);
  }

  for (const [childIdx, patchedChild] of updatedByChild.entries()) {
    if (patchedChild.isDiagonal) {
      resultWires[childIdx] = patchedChild;
      committed.push(patchedChild);
      continue;
    }
    const myNetId = wireNetId.get(patchedChild.id);
    const { start, end } = getWireEndpoints(patchedChild, nextComponents);
    const otherNetWires = committed.filter(
      (cw) => myNetId === undefined || wireNetId.get(cw.id) !== myNetId
    );
    const sameNetWires = committed.filter(
      (cw) => myNetId !== undefined && wireNetId.get(cw.id) === myNetId
    );
    const blockedPinPts = [
      ...nextPins
        .filter((p) => !pointsEqual(p.point, start, 1.5) && !pointsEqual(p.point, end, 1.5))
        .map((p) => p.point),
      ...collectOtherNetFloatingEndpoints(committed, nextComponents, wireNetId, myNetId),
    ];

    const routed = routeOrthogonalAStar(start, end, nextComponents, {
      wires: sameNetWires,
      forbiddenWires: otherNetWires,
      blockedPoints: blockedPinPts,
      strictAvoidance: true,
      gridSize,
      fromPin: patchedChild.fromPin,
      toPin: patchedChild.toPin,
    });
    if (routed.length > 0) {
      const clean = simplifyOrthogonalPolyline([start, ...routed]);
      const finalChild: Wire = {
        ...patchedChild,
        fromPoint: clean[0],
        toPoint: clean[clean.length - 1],
        waypoints: clean.slice(1, -1),
        directSegments: true,
      };
      resultWires[childIdx] = finalChild;
      committed.push(finalChild);
    } else {
      resultWires[childIdx] = patchedChild;
      committed.push(patchedChild);
    }
  }

  return resultWires;
}

/**
 * Helper to snap an unpinned T-branch endpoint onto a parent wire's polyline,
 * preferring an interior/stub point rather than landing right on a pinned endpoint of the parent.
 */
function snapBranchEndpointToParentWire(
  parentWire: Wire,
  parentPoly: Point[],
  oldBranchPt: Point,
  components: CircuitComponent[],
  gridSize: number
): Point | null {
  const snapped = findNearestGridPointOnPolyline(parentPoly, oldBranchPt, gridSize);
  if (!snapped) return null;

  // If snapped right onto the parent's pinned start/end, prefer the 1-grid outward stub if it lies on parentPoly
  if (parentWire.fromPin && pointsEqual(snapped, parentPoly[0], 1.5)) {
    const stub = getPinLeadOutPoint(components, parentWire.fromPin, gridSize);
    if (stub && isPointOnPolyline(stub, parentPoly, 2)) {
      return stub;
    }
  }
  if (parentWire.toPin && pointsEqual(snapped, parentPoly[parentPoly.length - 1], 1.5)) {
    const stub = getPinLeadOutPoint(components, parentWire.toPin, gridSize);
    if (stub && isPointOnPolyline(stub, parentPoly, 2)) {
      return stub;
    }
  }
  return snapped;
}

/**
 * After a component drag drop, inspect ONLY wires connected to moved components (and their
 * dependent T-branch child wires) for genuine routing anomalies:
 *   1. Passing over / vertex hitting another pin tip or another net's floating endpoint
 *   2. Collinear overlap with another net's wire segment
 *   3. Penetrating a component body obstacle
 *   4. Detached T-branch endpoint floating off its parent wire
 * Re-routes ONLY wires where an anomaly is actually detected; healthy wires remain untouched.
 */
function repairAnomalousWiresAfterMove(
  movedCompIds: Set<string>,
  components: CircuitComponent[],
  wires: Wire[],
  manualJunctions: Point[],
  gridSize: number
): Wire[] {
  if (movedCompIds.size === 0) return wires;

  const { wireNetId, allPins } = computeElectricalNetIds(
    wires,
    components,
    manualJunctions
  );

  const oldPolyByWireId = new Map<string, Point[]>();
  for (const w of wires) {
    oldPolyByWireId.set(w.id, getWirePolyline(w, components));
  }

  const candidateIndices: number[] = [];
  const candidateWireIdSet = new Set<string>();
  for (let i = 0; i < wires.length; i++) {
    const w = wires[i];
    if (w.isDiagonal) continue;
    const fromMoved = Boolean(w.fromPin && movedCompIds.has(w.fromPin.componentId));
    const toMoved = Boolean(w.toPin && movedCompIds.has(w.toPin.componentId));
    if (fromMoved !== toMoved) {
      candidateIndices.push(i);
      candidateWireIdSet.add(w.id);
    }
  }

  if (candidateIndices.length === 0) return wires;

  interface DependentBranch {
    childIdx: number;
    end: 'from' | 'to';
    parentWireId: string;
    oldBranchPt: Point;
  }
  const dependentBranches: DependentBranch[] = [];
  const dependentChildIndices = new Set<number>();
  for (let i = 0; i < wires.length; i++) {
    const child = wires[i];
    const childOldPoly = oldPolyByWireId.get(child.id);
    if (!childOldPoly || childOldPoly.length < 2) continue;

    if (!child.fromPin) {
      const pt = childOldPoly[0];
      for (const parentId of candidateWireIdSet) {
        if (parentId === child.id) continue;
        const parentPoly = oldPolyByWireId.get(parentId);
        if (parentPoly && isPointOnPolyline(pt, parentPoly, 2.5)) {
          dependentBranches.push({
            childIdx: i,
            end: 'from',
            parentWireId: parentId,
            oldBranchPt: pt,
          });
          dependentChildIndices.add(i);
          break;
        }
      }
    }
    if (!child.toPin) {
      const pt = childOldPoly[childOldPoly.length - 1];
      for (const parentId of candidateWireIdSet) {
        if (parentId === child.id) continue;
        const parentPoly = oldPolyByWireId.get(parentId);
        if (parentPoly && isPointOnPolyline(pt, parentPoly, 2.5)) {
          dependentBranches.push({
            childIdx: i,
            end: 'to',
            parentWireId: parentId,
            oldBranchPt: pt,
          });
          dependentChildIndices.add(i);
          break;
        }
      }
    }
  }

  const buildBlockedPointsForWire = (
    w: Wire,
    otherWires: Wire[],
    myNetId: number | undefined
  ): Point[] => {
    const pinPts = allPins
      .filter((p) => {
        if (w.fromPin && p.componentId === w.fromPin.componentId && p.pinId === w.fromPin.pinId) {
          return false;
        }
        if (w.toPin && p.componentId === w.toPin.componentId && p.pinId === w.toPin.pinId) {
          return false;
        }
        return true;
      })
      .map((p) => p.point);
    const floatingPts = collectOtherNetFloatingEndpoints(
      otherWires,
      components,
      wireNetId,
      myNetId
    );
    return [...pinPts, ...floatingPts];
  };

  const resultWires = [...wires];
  const reroutedParentIds = new Set<string>();
  let anyChanged = false;

  // Phase 1: Check each candidate main (non-branch) wire; re-route ONLY if a genuine anomaly exists
  for (const idx of candidateIndices) {
    if (dependentChildIndices.has(idx)) continue;
    const w = resultWires[idx];
    const myNetId = wireNetId.get(w.id);
    const poly = getWirePolyline(w, components);
    const otherWires = resultWires.filter((cw) => cw.id !== w.id);
    const otherNetWires = otherWires.filter(
      (cw) => myNetId === undefined || wireNetId.get(cw.id) !== myNetId
    );
    const sameNetWires = otherWires.filter(
      (cw) => myNetId !== undefined && wireNetId.get(cw.id) === myNetId
    );
    const blockedPoints = buildBlockedPointsForWire(w, otherWires, myNetId);

    const hasAnomaly = hasWireRoutingAnomaly(poly, components, {
      fromPin: w.fromPin,
      toPin: w.toPin,
      forbiddenWires: otherNetWires,
      blockedPoints,
    });
    if (!hasAnomaly) continue;

    const { start, end } = getWireEndpoints(w, components);
    const routed = routeOrthogonalAStar(start, end, components, {
      wires: sameNetWires,
      forbiddenWires: otherNetWires,
      blockedPoints,
      strictAvoidance: true,
      gridSize,
      fromPin: w.fromPin,
      toPin: w.toPin,
    });
    if (routed.length > 0) {
      const clean = simplifyOrthogonalPolyline([start, ...routed]);
      if (!isDegeneratePolyline(clean)) {
        resultWires[idx] = {
          ...w,
          fromPoint: clean[0],
          toPoint: clean[clean.length - 1],
          waypoints: clean.slice(1, -1),
          directSegments: true,
        };
        reroutedParentIds.add(w.id);
        anyChanged = true;
      }
    }
  }

  // Phase 2: Re-snap any T-branch child wire whose parent was re-routed (or whose branch detached),
  // and re-route the child wire if it now has an anomaly
  const touchedChildIndices = new Set<number>();
  for (const dep of dependentBranches) {
    const parentWire = resultWires.find((w) => w.id === dep.parentWireId);
    if (!parentWire) continue;
    const newParentPoly = getWirePolyline(parentWire, components);
    const currentChild = resultWires[dep.childIdx];
    const currentBranchPt =
      dep.end === 'from' ? currentChild.fromPoint : currentChild.toPoint;

    if (
      reroutedParentIds.has(dep.parentWireId) ||
      !isPointOnPolyline(currentBranchPt, newParentPoly, 2)
    ) {
      const snappedPt = snapBranchEndpointToParentWire(
        parentWire,
        newParentPoly,
        dep.oldBranchPt,
        components,
        gridSize
      );
      if (snappedPt && !pointsEqual(snappedPt, currentBranchPt, 0.5)) {
        resultWires[dep.childIdx] =
          dep.end === 'from'
            ? { ...currentChild, fromPoint: snappedPt }
            : { ...currentChild, toPoint: snappedPt };
        touchedChildIndices.add(dep.childIdx);
        anyChanged = true;
      }
    }
  }

  // Also check every dependent child wire (whether its parent re-routed or not) for anomalies
  const allChildIndices = new Set<number>([
    ...touchedChildIndices,
    ...dependentBranches.map((d) => d.childIdx),
  ]);
  for (const childIdx of allChildIndices) {
    const child = resultWires[childIdx];
    if (child.isDiagonal) continue;
    const myNetId = wireNetId.get(child.id);
    const poly = getWirePolyline(child, components);
    const otherWires = resultWires.filter((cw) => cw.id !== child.id);
    const otherNetWires = otherWires.filter(
      (cw) => myNetId === undefined || wireNetId.get(cw.id) !== myNetId
    );
    const sameNetWires = otherWires.filter(
      (cw) => myNetId !== undefined && wireNetId.get(cw.id) === myNetId
    );
    const blockedPoints = buildBlockedPointsForWire(child, otherWires, myNetId);

    if (
      !touchedChildIndices.has(childIdx) &&
      !hasWireRoutingAnomaly(poly, components, {
        fromPin: child.fromPin,
        toPin: child.toPin,
        forbiddenWires: otherNetWires,
        blockedPoints,
      })
    ) {
      continue;
    }

    const { start, end } = getWireEndpoints(child, components);
    const routed = routeOrthogonalAStar(start, end, components, {
      wires: sameNetWires,
      forbiddenWires: otherNetWires,
      blockedPoints,
      strictAvoidance: true,
      gridSize,
      fromPin: child.fromPin,
      toPin: child.toPin,
    });
    if (routed.length > 0) {
      const clean = simplifyOrthogonalPolyline([start, ...routed]);
      if (!isDegeneratePolyline(clean)) {
        resultWires[childIdx] = {
          ...child,
          fromPoint: clean[0],
          toPoint: clean[clean.length - 1],
          waypoints: clean.slice(1, -1),
          directSegments: true,
        };
        anyChanged = true;
      }
    }
  }

  return anyChanged ? resultWires : wires;
}

/** Sync wire endpoints attached to pins after a component moves, rotates, or resizes */
function syncWiresForComponents(
  wires: Wire[],
  components: CircuitComponent[]
): Wire[] {
  return wires.map((wire) => {
    let changed = false;
    let fromPoint = wire.fromPoint;
    let toPoint = wire.toPoint;

    if (wire.fromPin) {
      const resolved = resolvePinPosition(
        components,
        wire.fromPin.componentId,
        wire.fromPin.pinId
      );
      if (resolved && !pointsEqual(resolved, fromPoint, 0.01)) {
        fromPoint = resolved;
        changed = true;
      }
    }
    if (wire.toPin) {
      const resolved = resolvePinPosition(
        components,
        wire.toPin.componentId,
        wire.toPin.pinId
      );
      if (resolved && !pointsEqual(resolved, toPoint, 0.01)) {
        toPoint = resolved;
        changed = true;
      }
    }

    return changed ? { ...wire, fromPoint, toPoint } : wire;
  });
}

function getNextLabel(
  components: CircuitComponent[],
  prefix: string
): string {
  if (!prefix || prefix === 'GND') return '';
  if (prefix === 'TEXT' || prefix === 'VCC') return 'Vcc';
  let index = 1;
  const existing = new Set(components.map((c) => c.label));
  while (existing.has(`${prefix}${index}`)) {
    index += 1;
  }
  return `${prefix}${index}`;
}

interface CircuitStoreState {
  project: CircuitProject;
  /** Independent per-page Undo/Redo stacks keyed by pageId */
  historyByPage: Record<string, PageHistoryStack>;
  /** Mirror of active page's past stack for reactive toolbar button state */
  past: PageSnapshot[];
  /** Mirror of active page's future stack for reactive toolbar button state */
  future: PageSnapshot[];

  // Saved composite "My IC" templates (persisted in localStorage & .edit files)
  myICTemplates: MyICGroupTemplate[];

  // Pinned favorite palette items (persisted in localStorage)
  favoriteItems: string[];
  toggleFavoriteItem: (key: string) => void;

  // Cross-page internal clipboard
  clipboard: InternalClipboard | null;

  // Multi-selection & interaction state
  activeTool: ActiveTool;
  wireRoutingMode: WireRoutingMode;
  selectedIds: string[];
  placingType: ComponentType | null;
  placingCustomICId: string | null;
  placingInlineIC: CustomICTemplate | null;
  placingGroupTemplate: MyICGroupTemplate | null;
  activeWireDraft: ActiveWireDraft | null;
  isCustomICModalOpen: boolean;
  isDefaultSettingsModalOpen: boolean;
  isSaveMyICModalOpen: boolean;
  isAboutModalOpen: boolean;
  isAiImportModalOpen: boolean;
  /** Incremented on project load to force canvas viewport re-sync even when activePageId matches */
  viewportSyncNonce: number;
  toast: ToastMessage | null;

  // Project & Settings
  setProjectName: (name: string) => void;
  setMode: (mode: EditorMode) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setWireRoutingMode: (mode: WireRoutingMode) => void;
  updateFontSettings: (patch: Partial<FontSettings>) => void;
  updateGridSettings: (patch: Partial<GridSettings>) => void;
  updateDefaultSettings: (patch: Partial<DefaultPlacementSettings>) => void;

  // Multi-page (Slide / Sheet) management
  addPage: (kind?: PageKind, name?: string) => void;
  createTruthTablePage: (name: string, data: TruthTableData) => void;
  updateActiveTruthTable: (data: TruthTableData) => void;
  updateActiveTimingChart: (data: TimingChartData, recordHistory?: boolean) => void;
  switchPage: (pageId: string) => void;
  renamePage: (pageId: string, name: string) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  reorderPages: (fromIndex: number, toIndex: number) => void;
  updateActivePageViewport: (zoom: number, pan: Point) => void;

  // Selection & placement
  setSelection: (ids: string[]) => void;
  selectSingle: (id: string) => void;
  toggleSelection: (id: string) => void;
  clearSelection: () => void;
  setPlacingComponent: (type: ComponentType | null, customICId?: string | null) => void;
  setPlacingInlineIC: (template: CustomICTemplate | null) => void;
  setPlacingGroupTemplate: (template: MyICGroupTemplate | null) => void;
  setCustomICModalOpen: (open: boolean) => void;
  setDefaultSettingsModalOpen: (open: boolean) => void;
  setSaveMyICModalOpen: (open: boolean) => void;
  setAboutModalOpen: (open: boolean) => void;
  setAiImportModalOpen: (open: boolean) => void;
  importAiGeneratedCircuit: (
    components: CircuitComponent[],
    wires: Wire[],
    options: { mode: 'append' | 'new-page'; title?: string }
  ) => void;

  // Cross-page Copy & Paste
  copySelectionToInternalClipboard: () => number;
  pasteFromInternalClipboard: () => number;

  // History transaction for smooth dragging / resizing
  pushHistorySnapshot: () => void;

  // Component & Group CRUD
  addComponent: (
    type: ComponentType,
    position: Point,
    customICTemplateId?: string,
    inlineICTemplate?: CustomICTemplate
  ) => string;
  placeGroupTemplate: (template: MyICGroupTemplate, position: Point) => void;
  moveElementsByDelta: (ids: string[], dx: number, dy: number) => void;
  finalizeComponentMove: (movedIds: string[]) => void;
  rotateComponent: (id: string) => void;
  rotateSelection: () => void;
  updateComponent: (id: string, patch: Partial<CircuitComponent>, recordHistory?: boolean) => void;
  deleteSelection: () => void;

  // Wire drafting & CRUD
  startWire: (fromPin: PinRef | null, fromPoint: Point) => void;
  addWireWaypoint: (point: Point, forceDiagonal?: boolean) => void;
  finishWire: (toPin: PinRef | null, toPoint: Point, forceDiagonal?: boolean) => void;
  cancelWire: () => void;
  slideWireSegment: (
    wireId: string,
    segmentIndex: number,
    orientation: 'horizontal' | 'vertical',
    delta: number
  ) => void;
  toggleManualJunction: (point: Point) => void;
  beautifyWires: (targetWireIds?: string[]) => number;

  // Custom IC & My IC Templates
  addCustomICTemplate: (template: CustomICTemplate) => void;
  deleteCustomICTemplate: (id: string) => void;
  saveSelectionAsMyIC: (name: string, description?: string) => MyICGroupTemplate | null;
  renameMyICTemplate: (id: string, newName: string) => void;
  deleteMyICTemplate: (id: string) => void;
  importMyICTemplates: (templates: MyICGroupTemplate[]) => number;

  // Undo / Redo
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Project-level file load / clear
  loadEditProject: (project: CircuitProject, myICTemplates: MyICGroupTemplate[]) => void;
  clearCanvas: () => void;

  // Toast notifications
  showToast: (message: string, type?: 'success' | 'info' | 'error') => void;
  clearToast: () => void;
}

function buildInitialState(): {
  project: CircuitProject;
  myICTemplates: MyICGroupTemplate[];
} {
  const savedDefaults = loadSavedDefaults();
  const savedMyICs = loadSavedMyICs();
  const backup = loadAutoBackup();

  if (backup) {
    // Merge saved localStorage MyICs with any MyICs from auto-backup (by ID)
    const mergedMap = new Map<string, MyICGroupTemplate>();
    for (const t of savedMyICs) mergedMap.set(t.id, t);
    for (const t of backup.myICTemplates) mergedMap.set(t.id, t);
    return {
      project: backup.project,
      myICTemplates: Array.from(mergedMap.values()),
    };
  }

  const firstPage = createDefaultPage('page_1', 'メイン回路');
  const project: CircuitProject = {
    appName: 'Editto',
    version: '1.0.0',
    projectName: '回路図プロジェクト',
    mode: 'circuit',
    settings: {
      ...structuredClone(DEFAULT_PROJECT_SETTINGS),
      font: {
        latinFont: savedDefaults.defaultLatinFont,
        japaneseFont: savedDefaults.defaultJapaneseFont,
        fontSizePt: savedDefaults.defaultFontSizePt,
      },
      defaults: savedDefaults,
    },
    pages: [firstPage],
    activePageId: firstPage.id,
    components: [],
    wires: [],
    customICTemplates: [],
  };

  return { project, myICTemplates: savedMyICs };
}

const initial = buildInitialState();

export const useCircuitStore = create<CircuitStoreState>((set, get) => ({
  project: initial.project,
  historyByPage: {},
  past: [],
  future: [],
  myICTemplates: initial.myICTemplates,
  favoriteItems: loadSavedFavorites(),
  clipboard: null,

  toggleFavoriteItem: (key) =>
    set((state) => {
      const exists = state.favoriteItems.includes(key);
      const next = exists
        ? state.favoriteItems.filter((k) => k !== key)
        : [...state.favoriteItems, key];
      persistFavorites(next);
      return { favoriteItems: next };
    }),

  activeTool: 'select',
  wireRoutingMode: 'orthogonal',
  selectedIds: [],
  placingType: null,
  placingCustomICId: null,
  placingInlineIC: null,
  placingGroupTemplate: null,
  activeWireDraft: null,
  isCustomICModalOpen: false,
  isDefaultSettingsModalOpen: false,
  isSaveMyICModalOpen: false,
  isAboutModalOpen: false,
  isAiImportModalOpen: false,
  viewportSyncNonce: 0,
  toast: null,

  setProjectName: (name) =>
    set((state) => ({
      project: { ...state.project, projectName: name },
    })),

  setMode: (mode) =>
    set((state) => ({
      project: { ...state.project, mode },
    })),

  setActiveTool: (tool) =>
    set((state) => ({
      activeTool: tool,
      placingType: tool === 'pan' ? null : state.placingType,
      placingCustomICId: tool === 'pan' ? null : state.placingCustomICId,
      placingInlineIC: tool === 'pan' ? null : state.placingInlineIC,
      placingGroupTemplate: tool === 'pan' ? null : state.placingGroupTemplate,
      activeWireDraft: tool === 'pan' ? null : state.activeWireDraft,
    })),

  setWireRoutingMode: (mode) => set({ wireRoutingMode: mode }),

  updateFontSettings: (patch) =>
    set((state) => ({
      project: {
        ...state.project,
        settings: {
          ...state.project.settings,
          font: { ...state.project.settings.font, ...patch },
        },
      },
    })),

  updateGridSettings: (patch) =>
    set((state) => ({
      project: {
        ...state.project,
        settings: {
          ...state.project.settings,
          grid: { ...state.project.settings.grid, ...patch },
        },
      },
    })),

  updateDefaultSettings: (patch) =>
    set((state) => {
      const nextDefaults = { ...state.project.settings.defaults, ...patch };
      persistDefaults(nextDefaults);
      const nextFont = {
        ...state.project.settings.font,
        ...(patch.defaultLatinFont !== undefined
          ? { latinFont: patch.defaultLatinFont }
          : {}),
        ...(patch.defaultJapaneseFont !== undefined
          ? { japaneseFont: patch.defaultJapaneseFont }
          : {}),
        ...(patch.defaultFontSizePt !== undefined
          ? { fontSizePt: patch.defaultFontSizePt }
          : {}),
      };
      return {
        project: {
          ...state.project,
          settings: {
            ...state.project.settings,
            font: nextFont,
            defaults: nextDefaults,
          },
        },
      };
    }),

  // --- Multi-page Management ---
  addPage: (kind = 'circuit', name) =>
    set((state) => {
      const synced = withActivePageData(
        state.project,
        state.project.components,
        state.project.wires
      );
      const nextNum = synced.pages.length + 1;
      const defaultLabel =
        kind === 'timing-chart'
          ? `タイムチャート ${nextNum}`
          : kind === 'truth-table'
            ? `真理値表 ${nextNum}`
            : `回路図 ${nextNum}`;
      const newPage = createDefaultPage(
        generateId('page'),
        name?.trim() || defaultLabel,
        kind
      );
      if (kind === 'truth-table') {
        newPage.truthTable = createDefaultTruthTableData();
      } else if (kind === 'timing-chart') {
        newPage.timingChart = createDefaultTimingChartData();
      }
      return {
        historyByPage: {
          ...state.historyByPage,
          [newPage.id]: { past: [], future: [] },
        },
        past: [],
        future: [],
        project: {
          ...synced,
          mode: kind,
          pages: [...synced.pages, newPage],
          activePageId: newPage.id,
          components: [],
          wires: [],
        },
        selectedIds: [],
        activeWireDraft: null,
      };
    }),

  createTruthTablePage: (name, data) =>
    set((state) => {
      const synced = withActivePageData(
        state.project,
        state.project.components,
        state.project.wires
      );
      const newPage = createDefaultPage(
        generateId('page'),
        name.trim() || `真理値表 ${synced.pages.length + 1}`,
        'truth-table'
      );
      newPage.truthTable = structuredClone(data);
      return {
        historyByPage: {
          ...state.historyByPage,
          [newPage.id]: { past: [], future: [] },
        },
        past: [],
        future: [],
        project: {
          ...synced,
          mode: 'truth-table',
          pages: [...synced.pages, newPage],
          activePageId: newPage.id,
          components: [],
          wires: [],
        },
        selectedIds: [],
        activeWireDraft: null,
      };
    }),

  updateActiveTruthTable: (data) =>
    set((state) => ({
      ...pushPageHistory(state),
      project: {
        ...state.project,
        pages: state.project.pages.map((p) =>
          p.id === state.project.activePageId ? { ...p, truthTable: data } : p
        ),
      },
    })),

  updateActiveTimingChart: (data, recordHistory = true) =>
    set((state) => ({
      ...(recordHistory ? pushPageHistory(state) : {}),
      project: {
        ...state.project,
        pages: state.project.pages.map((p) =>
          p.id === state.project.activePageId ? { ...p, timingChart: data } : p
        ),
      },
    })),

  switchPage: (pageId) =>
    set((state) => {
      if (state.project.activePageId === pageId) return state;
      const synced = withActivePageData(
        state.project,
        state.project.components,
        state.project.wires
      );
      const target = synced.pages.find((p) => p.id === pageId);
      if (!target) return state;

      const targetHistory = state.historyByPage[target.id] ?? { past: [], future: [] };

      return {
        past: targetHistory.past,
        future: targetHistory.future,
        project: {
          ...synced,
          mode: target.kind ?? 'circuit',
          activePageId: target.id,
          components: target.components,
          wires: target.wires,
        },
        selectedIds: [],
        activeWireDraft: null,
      };
    }),

  renamePage: (pageId, name) =>
    set((state) => {
      const trimmed = name.trim();
      if (!trimmed) return state;
      return {
        project: {
          ...state.project,
          pages: state.project.pages.map((p) =>
            p.id === pageId ? { ...p, name: trimmed } : p
          ),
        },
      };
    }),

  duplicatePage: (pageId) =>
    set((state) => {
      const synced = withActivePageData(
        state.project,
        state.project.components,
        state.project.wires
      );
      const sourceIdx = synced.pages.findIndex((p) => p.id === pageId);
      if (sourceIdx === -1) return state;
      const source = synced.pages[sourceIdx];

      const clonedPage: CircuitPage = {
        ...structuredClone(source),
        id: generateId('page'),
        name: `${source.name} (コピー)`,
      };
      const nextPages = [...synced.pages];
      nextPages.splice(sourceIdx + 1, 0, clonedPage);

      return {
        historyByPage: {
          ...state.historyByPage,
          [clonedPage.id]: { past: [], future: [] },
        },
        past: [],
        future: [],
        project: {
          ...synced,
          mode: clonedPage.kind ?? 'circuit',
          pages: nextPages,
          activePageId: clonedPage.id,
          components: clonedPage.components,
          wires: clonedPage.wires,
        },
        selectedIds: [],
        activeWireDraft: null,
      };
    }),

  deletePage: (pageId) =>
    set((state) => {
      if (state.project.pages.length <= 1) return state;
      const synced = withActivePageData(
        state.project,
        state.project.components,
        state.project.wires
      );
      const idx = synced.pages.findIndex((p) => p.id === pageId);
      if (idx === -1) return state;

      const nextPages = synced.pages.filter((p) => p.id !== pageId);
      const nextActive =
        synced.activePageId === pageId
          ? nextPages[Math.max(0, idx - 1)]
          : nextPages.find((p) => p.id === synced.activePageId) ?? nextPages[0];

      // Dispose deleted page's independent Undo/Redo stack
      const nextHistoryByPage = { ...state.historyByPage };
      delete nextHistoryByPage[pageId];
      const activeStack = nextHistoryByPage[nextActive.id] ?? { past: [], future: [] };

      return {
        historyByPage: nextHistoryByPage,
        past: activeStack.past,
        future: activeStack.future,
        project: {
          ...synced,
          mode: nextActive.kind ?? 'circuit',
          pages: nextPages,
          activePageId: nextActive.id,
          components: nextActive.components,
          wires: nextActive.wires,
        },
        selectedIds: [],
        activeWireDraft: null,
      };
    }),

  reorderPages: (fromIndex, toIndex) =>
    set((state) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.project.pages.length ||
        toIndex >= state.project.pages.length
      ) {
        return state;
      }
      const nextPages = [...state.project.pages];
      const [moved] = nextPages.splice(fromIndex, 1);
      nextPages.splice(toIndex, 0, moved);
      return {
        project: {
          ...state.project,
          pages: nextPages,
        },
      };
    }),

  updateActivePageViewport: (zoom, pan) =>
    set((state) => ({
      project: {
        ...state.project,
        pages: state.project.pages.map((p) =>
          p.id === state.project.activePageId ? { ...p, zoom, pan } : p
        ),
      },
    })),

  // --- Selection & Placement ---
  setSelection: (ids) => set({ selectedIds: Array.from(new Set(ids)) }),
  selectSingle: (id) => set({ selectedIds: [id] }),

  toggleSelection: (id) =>
    set((state) => {
      const exists = state.selectedIds.includes(id);
      return {
        selectedIds: exists
          ? state.selectedIds.filter((item) => item !== id)
          : [...state.selectedIds, id],
      };
    }),

  clearSelection: () => set({ selectedIds: [] }),

  setPlacingComponent: (type, customICId = null) =>
    set((state) => ({
      activeTool: type ? 'select' : state.activeTool,
      placingType: type,
      placingCustomICId: customICId,
      placingInlineIC: null,
      placingGroupTemplate: null,
      activeWireDraft: null,
    })),

  setPlacingInlineIC: (template) =>
    set((state) => ({
      activeTool: template ? 'select' : state.activeTool,
      placingType: template ? 'custom_ic' : null,
      placingCustomICId: null,
      placingInlineIC: template,
      placingGroupTemplate: null,
      activeWireDraft: null,
    })),

  setPlacingGroupTemplate: (template) =>
    set((state) => ({
      activeTool: template ? 'select' : state.activeTool,
      placingType: null,
      placingCustomICId: null,
      placingInlineIC: null,
      placingGroupTemplate: template,
      activeWireDraft: null,
    })),

  setCustomICModalOpen: (open) => set({ isCustomICModalOpen: open }),
  setDefaultSettingsModalOpen: (open) => set({ isDefaultSettingsModalOpen: open }),
  setSaveMyICModalOpen: (open) => set({ isSaveMyICModalOpen: open }),
  setAboutModalOpen: (open) => set({ isAboutModalOpen: open }),
  setAiImportModalOpen: (open) => set({ isAiImportModalOpen: open }),

  importAiGeneratedCircuit: (newComponents, newWires, options) =>
    set((state) => {
      if (newComponents.length === 0) return state;

      // Compute bounding box of imported circuit to fit & center it in the canvas viewport
      const computeFitViewport = (
        comps: CircuitComponent[],
        wires: Wire[]
      ): { zoom: number; pan: Point } => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const c of comps) {
          const b = getComponentWorldBounds(c);
          if (b.minX < minX) minX = b.minX;
          if (b.minY < minY) minY = b.minY;
          if (b.maxX > maxX) maxX = b.maxX;
          if (b.maxY > maxY) maxY = b.maxY;
        }
        for (const w of wires) {
          for (const pt of getWirePolyline(w, comps)) {
            if (pt.x < minX) minX = pt.x;
            if (pt.y < minY) minY = pt.y;
            if (pt.x > maxX) maxX = pt.x;
            if (pt.y > maxY) maxY = pt.y;
          }
        }
        if (!Number.isFinite(minX)) return { zoom: 1, pan: { x: 0, y: 0 } };

        const pad = 80;
        const contentW = Math.max(200, maxX - minX + pad * 2);
        const contentH = Math.max(200, maxY - minY + pad * 2);
        const targetViewW = 960;
        const targetViewH = 640;
        const zoom = Math.max(
          0.55,
          Math.min(1.1, Math.min(targetViewW / contentW, targetViewH / contentH))
        );
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        const pan = {
          x: Math.round(centerX - targetViewW / (2 * zoom)),
          y: Math.round(centerY - targetViewH / (2 * zoom)),
        };
        return { zoom: Number(zoom.toFixed(2)), pan };
      };

      const importedIds = [
        ...newComponents.map((c) => c.id),
        ...newWires.map((w) => w.id),
      ];

      if (options.mode === 'new-page') {
        const synced = withActivePageData(
          state.project,
          state.project.components,
          state.project.wires
        );
        const newPage = createDefaultPage(
          generateId('page'),
          options.title?.trim() || `AI生成回路 ${synced.pages.length + 1}`,
          'circuit'
        );
        const fit = computeFitViewport(newComponents, newWires);
        newPage.components = newComponents;
        newPage.wires = newWires;
        newPage.zoom = fit.zoom;
        newPage.pan = fit.pan;

        return {
          historyByPage: {
            ...state.historyByPage,
            [newPage.id]: { past: [], future: [] },
          },
          past: [],
          future: [],
          project: {
            ...synced,
            mode: 'circuit',
            pages: [...synced.pages, newPage],
            activePageId: newPage.id,
            components: newComponents,
            wires: newWires,
          },
          selectedIds: importedIds,
          activeWireDraft: null,
          placingType: null,
          placingCustomICId: null,
          placingInlineIC: null,
          placingGroupTemplate: null,
          viewportSyncNonce: state.viewportSyncNonce + 1,
        };
      }

      // Append mode: if current page already has components, offset the imported circuit below them
      let placedComps = newComponents;
      let placedWires = newWires;
      if (state.project.components.length > 0) {
        let existMaxY = -Infinity;
        for (const c of state.project.components) {
          const b = getComponentWorldBounds(c);
          if (b.maxY > existMaxY) existMaxY = b.maxY;
        }
        let impMinY = Infinity;
        for (const c of newComponents) {
          const b = getComponentWorldBounds(c);
          if (b.minY < impMinY) impMinY = b.minY;
        }
        if (Number.isFinite(existMaxY) && Number.isFinite(impMinY) && impMinY <= existMaxY + 40) {
          const shiftY = snapToGrid(existMaxY + 80 - impMinY, 20);
          placedComps = newComponents.map((c) => ({ ...c, y: c.y + shiftY }));
          placedWires = newWires.map((w) => ({
            ...w,
            fromPoint: { x: w.fromPoint.x, y: w.fromPoint.y + shiftY },
            toPoint: { x: w.toPoint.x, y: w.toPoint.y + shiftY },
            waypoints: w.waypoints.map((wp) => ({ x: wp.x, y: wp.y + shiftY })),
          }));
        }
      }

      const nextComponents = [...state.project.components, ...placedComps];
      const nextWires = [...state.project.wires, ...placedWires];
      const fit = computeFitViewport(placedComps, placedWires);
      const updatedProject = withActivePageData(
        state.project,
        nextComponents,
        nextWires
      );

      return {
        ...pushPageHistory(state),
        project: {
          ...updatedProject,
          pages: updatedProject.pages.map((p) =>
            p.id === updatedProject.activePageId
              ? { ...p, zoom: fit.zoom, pan: fit.pan }
              : p
          ),
        },
        selectedIds: importedIds,
        activeWireDraft: null,
        placingType: null,
        placingCustomICId: null,
        placingInlineIC: null,
        placingGroupTemplate: null,
        viewportSyncNonce: state.viewportSyncNonce + 1,
      };
    }),

  // --- Cross-Page Copy & Paste ---
  copySelectionToInternalClipboard: () => {
    const state = get();
    const selectedSet = new Set(state.selectedIds);
    const comps = state.project.components.filter((c) => selectedSet.has(c.id));
    const compIds = new Set(comps.map((c) => c.id));
    const wires = state.project.wires.filter((w) => {
      if (selectedSet.has(w.id)) return true;
      const fromIn = Boolean(w.fromPin && compIds.has(w.fromPin.componentId));
      const toIn = Boolean(w.toPin && compIds.has(w.toPin.componentId));
      return fromIn && toIn;
    });

    if (comps.length === 0 && wires.length === 0) return 0;

    set({
      clipboard: {
        sourcePageId: state.project.activePageId,
        components: structuredClone(comps),
        wires: structuredClone(wires),
        pasteCount: 0,
      },
    });
    return comps.length + wires.length;
  },

  pasteFromInternalClipboard: () => {
    const state = get();
    const clip = state.clipboard;
    if (!clip || (clip.components.length === 0 && clip.wires.length === 0)) {
      return 0;
    }

    const gridSize = state.project.settings.grid.gridSize;
    const isSamePage = clip.sourcePageId === state.project.activePageId;
    const nextPasteCount = clip.pasteCount + 1;
    const offset = isSamePage ? nextPasteCount * gridSize : 0;

    const idMap = new Map<string, string>();
    const compIdSet = new Set(clip.components.map((c) => c.id));
    // Track occupied reference designators on target page to prevent duplicates (e.g. U1, U2 -> U3, U4)
    const occupiedLabels = new Set(
      state.project.components.map((c) => c.label.trim()).filter(Boolean)
    );
    const NON_RENUMBER_TYPES = new Set([
      'text_label',
      'gnd',
      'gnd_slash',
      'node_dot',
      'power_port',
    ]);

    const newComponents: CircuitComponent[] = clip.components.map((orig) => {
      const newId = generateId('cmp');
      idMap.set(orig.id, newId);
      const cloned = structuredClone(orig);

      const trimmedLabel = cloned.label.trim();
      if (
        trimmedLabel &&
        !NON_RENUMBER_TYPES.has(cloned.type) &&
        occupiedLabels.has(trimmedLabel)
      ) {
        const match = /^([A-Za-z]+)(\d+)$/.exec(trimmedLabel);
        if (match) {
          const prefix = match[1];
          let num = 1;
          while (occupiedLabels.has(`${prefix}${num}`)) {
            num += 1;
          }
          cloned.label = `${prefix}${num}`;
        }
      }
      if (cloned.label.trim()) {
        occupiedLabels.add(cloned.label.trim());
      }

      return {
        ...cloned,
        id: newId,
        x: snapToGrid(orig.x + offset, gridSize),
        y: snapToGrid(orig.y + offset, gridSize),
      };
    });

    const newWires: Wire[] = clip.wires.map((orig) => {
      const cloned = structuredClone(orig);
      return {
        ...cloned,
        id: generateId('wire'),
        fromPin:
          cloned.fromPin && compIdSet.has(cloned.fromPin.componentId)
            ? {
                componentId:
                  idMap.get(cloned.fromPin.componentId) ?? cloned.fromPin.componentId,
                pinId: cloned.fromPin.pinId,
              }
            : null,
        toPin:
          cloned.toPin && compIdSet.has(cloned.toPin.componentId)
            ? {
                componentId:
                  idMap.get(cloned.toPin.componentId) ?? cloned.toPin.componentId,
                pinId: cloned.toPin.pinId,
              }
            : null,
        fromPoint: {
          x: snapToGrid(cloned.fromPoint.x + offset, gridSize),
          y: snapToGrid(cloned.fromPoint.y + offset, gridSize),
        },
        toPoint: {
          x: snapToGrid(cloned.toPoint.x + offset, gridSize),
          y: snapToGrid(cloned.toPoint.y + offset, gridSize),
        },
        waypoints: cloned.waypoints.map((wp) => ({
          x: snapToGrid(wp.x + offset, gridSize),
          y: snapToGrid(wp.y + offset, gridSize),
        })),
      };
    });

    const mergedComponents = [...state.project.components, ...newComponents];
    const syncedNewWires = syncWiresForComponents(newWires, mergedComponents);
    const mergedWires = [...state.project.wires, ...syncedNewWires];

    set((s) => ({
      ...pushPageHistory(s),
      project: withActivePageData(s.project, mergedComponents, mergedWires),
      clipboard: s.clipboard ? { ...s.clipboard, pasteCount: nextPasteCount } : null,
      selectedIds: [
        ...newComponents.map((c) => c.id),
        ...syncedNewWires.map((w) => w.id),
      ],
    }));

    return newComponents.length + syncedNewWires.length;
  },

  pushHistorySnapshot: () =>
    set((state) => ({
      ...pushPageHistory(state),
    })),

  addComponent: (type, position, customICTemplateId, inlineICTemplate) => {
    const state = get();
    const gridSize = state.project.settings.grid.gridSize;
    const defaults = state.project.settings.defaults;
    const x = snapToGrid(position.x, gridSize);
    const y = snapToGrid(position.y, gridSize);

    const id = generateId('cmp');
    let label = '';
    let value = '';
    let customICData: CustomICTemplate | undefined;
    let frameData: CircuitComponent['frameData'];

    if (type === 'custom_ic') {
      const tpl =
        inlineICTemplate ??
        state.project.customICTemplates.find((t) => t.id === customICTemplateId);
      if (tpl) {
        customICData = {
          ...structuredClone(tpl),
          showPinNumbers: tpl.showPinNumbers ?? defaults.dipDefaultShowPinNumbers,
        };
        label = getNextLabel(state.project.components, 'IC');
        value = tpl.modelName;
      } else {
        label = getNextLabel(state.project.components, 'IC');
        value = 'IC';
      }
    } else {
      const meta = PALETTE_ITEMS.find((p) => p.type === type);
      const prefix = meta?.defaultPrefix ?? 'X';
      label = getNextLabel(state.project.components, prefix);
      value =
        type === 'resistor'
          ? defaults.defaultResistorValue
          : type === 'capacitor'
            ? defaults.defaultCapacitorValue
            : meta?.defaultValue ?? '';
      if (type === 'ic_frame') {
        frameData = {
          width: 240,
          height: 160,
          lineStyle: 'dashed',
        };
      }
    }

    const isText = type === 'text_label';
    const isCustomIC = type === 'custom_ic';
    const isNoLabelDefault =
      type === 'gnd' || type === 'gnd_slash' || type === 'node_dot' || isCustomIC;

    const isFF = FLIP_FLOP_TYPES.includes(type);
    const ffConfig = isFF
      ? {
          showClock: type !== 'ff_rs',
          clockPosition:
            type === 'jk_ff_std'
              ? ('left' as const)
              : type === 'jk_ff'
                ? ('top' as const)
                : defaults.ffDefaultClockPosition,
          clockFallingEdge: defaults.ffDefaultClockFalling,
          showPreset: defaults.ffDefaultPresetClear,
          presetInverted: true,
          showClear: defaults.ffDefaultPresetClear,
          clearInverted: true,
          showQBar: true,
        }
      : undefined;

    const forceShowLabel =
      isText || type === 'power_port' || type === 'osc_probe';

    const newComp: CircuitComponent = {
      id,
      type,
      x,
      y,
      rotation: 0,
      label,
      value,
      showLabel: forceShowLabel ? true : !isNoLabelDefault && defaults.showInitialLabels,
      showValue:
        !isCustomIC && !isText && value.length > 0 && defaults.showInitialValues,
      inputCount: MULTI_INPUT_GATE_TYPES.includes(type) ? 2 : undefined,
      showCircle: TRANSISTOR_TYPES.includes(type)
        ? defaults.transistorDefaultCircle
        : undefined,
      showPowerPins: type === 'opamp' ? false : undefined,
      polarizedStyle: type === 'capacitor_polarized' ? 'standard' : undefined,
      meterMode: type === 'voltmeter' || type === 'ammeter' ? 'none' : undefined,
      ffConfig,
      overline: isText ? false : undefined,
      italic: isText ? true : undefined,
      customICTemplateId,
      customICData,
      frameData,
    };

    set((s) => {
      const nextComps = [...s.project.components, newComp];
      return {
        ...pushPageHistory(s),
        project: withActivePageData(s.project, nextComps, s.project.wires),
        selectedIds: [id],
      };
    });

    return id;
  },

  placeGroupTemplate: (template, position) => {
    const state = get();
    const gridSize = state.project.settings.grid.gridSize;
    const defaults = state.project.settings.defaults;
    const ox = snapToGrid(position.x, gridSize);
    const oy = snapToGrid(position.y, gridSize);

    const idMap = new Map<string, string>();
    const newComponents: CircuitComponent[] = template.components.map((orig) => {
      const newId = generateId('cmp');
      idMap.set(orig.id, newId);
      const cloned = structuredClone(orig);
      if (cloned.type === 'custom_ic' && cloned.customICData) {
        cloned.customICData.showPinNumbers =
          cloned.customICData.showPinNumbers ?? defaults.dipDefaultShowPinNumbers;
      }
      return {
        ...cloned,
        id: newId,
        x: snapToGrid(orig.x + ox, gridSize),
        y: snapToGrid(orig.y + oy, gridSize),
      };
    });

    const newWires: Wire[] = template.wires.map((orig) => {
      const cloned = structuredClone(orig);
      return {
        ...cloned,
        id: generateId('wire'),
        fromPin: cloned.fromPin
          ? {
              componentId:
                idMap.get(cloned.fromPin.componentId) ?? cloned.fromPin.componentId,
              pinId: cloned.fromPin.pinId,
            }
          : null,
        toPin: cloned.toPin
          ? {
              componentId:
                idMap.get(cloned.toPin.componentId) ?? cloned.toPin.componentId,
              pinId: cloned.toPin.pinId,
            }
          : null,
        fromPoint: {
          x: snapToGrid(cloned.fromPoint.x + ox, gridSize),
          y: snapToGrid(cloned.fromPoint.y + oy, gridSize),
        },
        toPoint: {
          x: snapToGrid(cloned.toPoint.x + ox, gridSize),
          y: snapToGrid(cloned.toPoint.y + oy, gridSize),
        },
        waypoints: cloned.waypoints.map((wp) => ({
          x: snapToGrid(wp.x + ox, gridSize),
          y: snapToGrid(wp.y + oy, gridSize),
        })),
      };
    });

    const mergedComponents = [...state.project.components, ...newComponents];
    const syncedNewWires = syncWiresForComponents(newWires, mergedComponents);
    const mergedWires = [...state.project.wires, ...syncedNewWires];

    set((s) => ({
      ...pushPageHistory(s),
      project: withActivePageData(s.project, mergedComponents, mergedWires),
      selectedIds: [
        ...newComponents.map((c) => c.id),
        ...syncedNewWires.map((w) => w.id),
      ],
    }));
  },

  moveElementsByDelta: (ids, dx, dy) =>
    set((state) => {
      if ((dx === 0 && dy === 0) || ids.length === 0) return state;

      const activePage = state.project.pages.find(
        (p) => p.id === state.project.activePageId
      );
      const manualJunctions = activePage?.manualJunctions ?? [];
      const gridSize = state.project.settings.grid.gridSize;
      const selectedSet = new Set(ids);
      const movedComponentIds = new Set<string>();

      // Snapshot electrical net IDs BEFORE moving components so wires from distinct nets
      // NEVER overlap or merge into the same net while dragging.
      const { wireNetId: preMoveWireNetId } = computeElectricalNetIds(
        state.project.wires,
        state.project.components,
        manualJunctions
      );

      // Snapshot wire polylines & endpoints BEFORE moving components (for axis & T-junction tracking)
      const prevPolylines = new Map<string, Point[]>();
      for (const w of state.project.wires) {
        prevPolylines.set(w.id, getWirePolyline(w, state.project.components));
      }

      const nextComponents = state.project.components.map((c) => {
        if (!selectedSet.has(c.id)) return c;
        movedComponentIds.add(c.id);
        return {
          ...c,
          x: c.x + dx,
          y: c.y + dy,
        };
      });

      const adjustAdjacentWaypoint = (
        prevEnd: Point,
        newEnd: Point,
        wp: Point
      ): Point => {
        if (pointsEqual(prevEnd, wp, 1)) {
          return { x: newEnd.x, y: newEnd.y };
        }
        // Horizontal segment connected to the moved pin -> keep horizontal by syncing Y
        if (Math.abs(prevEnd.y - wp.y) <= 1 && Math.abs(prevEnd.x - wp.x) > 1) {
          return { x: wp.x, y: newEnd.y };
        }
        // Vertical segment connected to the moved pin -> keep vertical by syncing X
        if (Math.abs(prevEnd.x - wp.x) <= 1 && Math.abs(prevEnd.y - wp.y) > 1) {
          return { x: newEnd.x, y: wp.y };
        }
        return wp;
      };

      const directlyMovedWireIds = new Set<string>();
      const rigidlyMovedWireIds = new Set<string>();

      // Precompute all pin tips after move for real-time pin-collision detection during drag
      const nextAllPins = computeElectricalNetIds(
        state.project.wires,
        nextComponents,
        []
      ).allPins;

      const getOtherPinPoints = (
        fromPin: PinRef | null | undefined,
        toPin: PinRef | null | undefined
      ): Point[] =>
        nextAllPins
          .filter((p) => {
            if (fromPin && p.componentId === fromPin.componentId && p.pinId === fromPin.pinId) {
              return false;
            }
            if (toPin && p.componentId === toPin.componentId && p.pinId === toPin.pinId) {
              return false;
            }
            return true;
          })
          .map((p) => p.point);

      const violatesPinOutwardStub = (
        poly: Point[],
        pin: PinRef | null | undefined,
        isStart: boolean
      ): boolean => {
        if (!pin || poly.length < 2) return false;
        const stub = getPinLeadOutPoint(nextComponents, pin, gridSize);
        const pinPt = isStart ? poly[0] : poly[poly.length - 1];
        const adjPt = isStart ? poly[1] : poly[poly.length - 2];
        if (!stub || pointsEqual(stub, pinPt)) return false;
        const rdx = stub.x - pinPt.x;
        const rdy = stub.y - pinPt.y;
        const adx = adjPt.x - pinPt.x;
        const ady = adjPt.y - pinPt.y;
        return rdx * adx + rdy * ady <= 0 || Math.abs(rdx * ady - rdy * adx) > 1;
      };

      // Check if `pt` touches any wire that is NOT exclusively attached to `movedComponentIds`
      const isPointTouchingStationaryWire = (pt: Point, selfWireId: string): boolean => {
        for (const other of state.project.wires) {
          if (other.id === selfWireId) continue;
          const otherFromMoving = Boolean(
            other.fromPin && movedComponentIds.has(other.fromPin.componentId)
          );
          const otherToMoving = Boolean(
            other.toPin && movedComponentIds.has(other.toPin.componentId)
          );
          // If the other wire only has moving/unpinned endpoints, it moves with us — not stationary
          const otherHasStationaryPin =
            (other.fromPin && !otherFromMoving) || (other.toPin && !otherToMoving);
          if (!otherHasStationaryPin && (otherFromMoving || otherToMoving)) continue;

          const otherPoly = prevPolylines.get(other.id);
          if (otherPoly && otherPoly.length >= 2 && isPointOnPolyline(pt, otherPoly, 2.5)) {
            return true;
          }
        }
        return false;
      };

      const updatedWires: Wire[] = [];
      for (let wi = 0; wi < state.project.wires.length; wi++) {
        const wire = state.project.wires[wi];
        // Use strictly explicit pin attachments only (never silently bind an unpinned wire to an overlapping pin)
        const effectiveFromPin = wire.fromPin ?? null;
        const effectiveToPin = wire.toPin ?? null;

        const isWireSelected = selectedSet.has(wire.id);
        const fromMoving = Boolean(
          effectiveFromPin && movedComponentIds.has(effectiveFromPin.componentId)
        );
        const toMoving = Boolean(
          effectiveToPin && movedComponentIds.has(effectiveToPin.componentId)
        );
        const canRigidTranslate =
          (!effectiveFromPin || fromMoving) && (!effectiveToPin || toMoving);

        // Pin-to-floating-free-end wire (not anchored to any stationary wire): translate rigidly
        // with the moving component so it never leaves a floating tail or folds into a U-shaped whisker.
        const isFloatingPinStub =
          (fromMoving &&
            !effectiveToPin &&
            !isPointTouchingStationaryWire(wire.toPoint, wire.id)) ||
          (toMoving &&
            !effectiveFromPin &&
            !isPointTouchingStationaryWire(wire.fromPoint, wire.id));

        // Case 1: Both endpoints move, OR floating pin stub, OR selected wire with no stationary pinned end -> rigid translation
        if (
          (isWireSelected && canRigidTranslate) ||
          (fromMoving && toMoving) ||
          isFloatingPinStub
        ) {
          directlyMovedWireIds.add(wire.id);
          rigidlyMovedWireIds.add(wire.id);
          updatedWires.push({
            ...wire,
            fromPin: effectiveFromPin,
            toPin: effectiveToPin,
            fromPoint: effectiveFromPin
              ? wire.fromPoint
              : { x: wire.fromPoint.x + dx, y: wire.fromPoint.y + dy },
            toPoint: effectiveToPin
              ? wire.toPoint
              : { x: wire.toPoint.x + dx, y: wire.toPoint.y + dy },
            waypoints: wire.waypoints.map((wp) => ({
              x: wp.x + dx,
              y: wp.y + dy,
            })),
          });
          continue;
        }

        // Case 2: Only one endpoint is attached to a moving component
        if (fromMoving || toMoving) {
          directlyMovedWireIds.add(wire.id);
          let nextWaypoints = wire.waypoints.map((wp) => ({ ...wp }));
          const prevPoly = prevPolylines.get(wire.id) ?? [wire.fromPoint, wire.toPoint];
          const prevFrom = prevPoly[0] ?? wire.fromPoint;
          const prevTo = prevPoly[prevPoly.length - 1] ?? wire.toPoint;
          let resolvedNewFrom = prevFrom;
          let resolvedNewTo = prevTo;

          if (fromMoving && effectiveFromPin) {
            resolvedNewFrom =
              resolvePinPosition(
                nextComponents,
                effectiveFromPin.componentId,
                effectiveFromPin.pinId
              ) ?? { x: prevFrom.x + dx, y: prevFrom.y + dy };

            if (nextWaypoints.length > 0 && !wire.isDiagonal) {
              nextWaypoints[0] = adjustAdjacentWaypoint(
                prevFrom,
                resolvedNewFrom,
                nextWaypoints[0]
              );
            }
          }

          if (toMoving && effectiveToPin) {
            resolvedNewTo =
              resolvePinPosition(
                nextComponents,
                effectiveToPin.componentId,
                effectiveToPin.pinId
              ) ?? { x: prevTo.x + dx, y: prevTo.y + dy };

            if (nextWaypoints.length > 0 && !wire.isDiagonal) {
              const lastIdx = nextWaypoints.length - 1;
              nextWaypoints[lastIdx] = adjustAdjacentWaypoint(
                prevTo,
                resolvedNewTo,
                nextWaypoints[lastIdx]
              );
            }
          }

          // Prevent a pin-to-free wire from collapsing to 0 length when dragged onto its free end
          let adjustedFromPoint = wire.fromPoint;
          let adjustedToPoint = wire.toPoint;
          if (fromMoving && effectiveFromPin && !effectiveToPin && pointsEqual(resolvedNewFrom, resolvedNewTo, 1)) {
            const stub = getPinLeadOutPoint(nextComponents, effectiveFromPin, gridSize);
            if (stub) {
              resolvedNewTo = stub;
              adjustedToPoint = stub;
            }
          } else if (toMoving && effectiveToPin && !effectiveFromPin && pointsEqual(resolvedNewFrom, resolvedNewTo, 1)) {
            const stub = getPinLeadOutPoint(nextComponents, effectiveToPin, gridSize);
            if (stub) {
              resolvedNewFrom = stub;
              adjustedFromPoint = stub;
            }
          }

          // Guarantee non-diagonal wires stay strictly orthogonal (90°), respect outward pin stubs,
          // and avoid component bodies, other pins, and OTHER-NET wires in real time while dragging.
          if (!wire.isDiagonal) {
            const candidate = simplifyOrthogonalPolyline([
              resolvedNewFrom,
              ...nextWaypoints,
              resolvedNewTo,
            ]);
            const myNetId = preMoveWireNetId.get(wire.id);
            const currentOtherWires = [
              ...updatedWires,
              ...state.project.wires.slice(wi + 1),
            ];
            const otherNetWires = currentOtherWires.filter(
              (cw) => myNetId === undefined || preMoveWireNetId.get(cw.id) !== myNetId
            );
            const otherPinPts = [
              ...getOtherPinPoints(effectiveFromPin, effectiveToPin),
              ...collectOtherNetFloatingEndpoints(
                currentOtherWires,
                nextComponents,
                preMoveWireNetId,
                myNetId
              ),
            ];
            const needsReroute =
              !isPolylineStrictlyOrthogonal(candidate) ||
              (fromMoving && violatesPinOutwardStub(candidate, effectiveFromPin, true)) ||
              (toMoving && violatesPinOutwardStub(candidate, effectiveToPin, false)) ||
              hasWireRoutingAnomaly(candidate, nextComponents, {
                fromPin: effectiveFromPin,
                toPin: effectiveToPin,
                forbiddenWires: otherNetWires,
                blockedPoints: otherPinPts,
              });
            if (needsReroute) {
              const routed = routeOrthogonalAStar(
                resolvedNewFrom,
                resolvedNewTo,
                nextComponents,
                {
                  gridSize,
                  fromPin: effectiveFromPin,
                  toPin: effectiveToPin,
                  forbiddenWires: otherNetWires,
                  blockedPoints: otherPinPts,
                }
              );
              const clean = simplifyOrthogonalPolyline([resolvedNewFrom, ...routed]);
              nextWaypoints = clean.slice(1, -1);
            } else {
              nextWaypoints = candidate.slice(1, -1);
            }
          }

          updatedWires.push({
            ...wire,
            fromPin: effectiveFromPin,
            toPin: effectiveToPin,
            fromPoint: effectiveFromPin ? wire.fromPoint : adjustedFromPoint,
            toPoint: effectiveToPin ? wire.toPoint : adjustedToPoint,
            waypoints: nextWaypoints,
            directSegments: true,
          });
          continue;
        }

        updatedWires.push(wire);
      }

      const syncedWires = syncWiresForComponents(updatedWires, nextComponents);

      // Case 3: T-junction child wires whose unpinned endpoint sat on a moved parent wire's segment.
      // Always keep the branch endpoint attached to the parent wire's new polyline so it never detaches/floats.
      const nextPolylines = new Map<string, Point[]>();
      const syncedWireById = new Map<string, Wire>();
      for (const w of syncedWires) {
        nextPolylines.set(w.id, getWirePolyline(w, nextComponents));
        syncedWireById.set(w.id, w);
      }

      const findJunctionShift = (pt: Point, childWireId: string): Point | null => {
        const childNetId = preMoveWireNetId.get(childWireId);
        for (const parentId of directlyMovedWireIds) {
          if (parentId === childWireId) continue;
          // Only follow parent wires belonging to the SAME pre-move electrical net
          if (childNetId !== undefined && preMoveWireNetId.get(parentId) !== childNetId) {
            continue;
          }
          const prevPts = prevPolylines.get(parentId);
          const nextPts = nextPolylines.get(parentId);
          const parentWire = syncedWireById.get(parentId);
          if (!prevPts || !nextPts || !parentWire || prevPts.length < 2 || nextPts.length < 2) {
            continue;
          }

          if (!isPointOnPolyline(pt, prevPts, 2.5)) continue;

          // First try matching-segment shift if the shifted point still lies on nextPts
          for (let i = 0; i < prevPts.length - 1; i++) {
            const a = prevPts[i];
            const b = prevPts[i + 1];
            if (!isPointOnSegment(pt, a, b, 2)) continue;

            if (i + 1 < nextPts.length) {
              const na = nextPts[i];
              const nb = nextPts[i + 1];
              const isHoriz = Math.abs(a.y - b.y) <= 1 && Math.abs(na.y - nb.y) <= 1;
              const isVert = Math.abs(a.x - b.x) <= 1 && Math.abs(na.x - nb.x) <= 1;
              let shiftedCandidate: Point | null = null;
              if (isHoriz) {
                const segDy = na.y - a.y;
                const segDx = na.x - a.x === nb.x - b.x ? na.x - a.x : 0;
                if (segDx !== 0 || segDy !== 0) {
                  shiftedCandidate = { x: pt.x + segDx, y: pt.y + segDy };
                }
              } else if (isVert) {
                const segDx = na.x - a.x;
                const segDy = na.y - a.y === nb.y - b.y ? na.y - a.y : 0;
                if (segDx !== 0 || segDy !== 0) {
                  shiftedCandidate = { x: pt.x + segDx, y: pt.y + segDy };
                }
              } else {
                const segDx = na.x - a.x;
                const segDy = na.y - a.y;
                if (segDx !== 0 || segDy !== 0) {
                  shiftedCandidate = { x: pt.x + segDx, y: pt.y + segDy };
                }
              }
              if (shiftedCandidate && isPointOnPolyline(shiftedCandidate, nextPts, 2)) {
                return shiftedCandidate;
              }
            }
          }

          // If pt is still on the parent's new polyline AND did not get swallowed by a moving pin tip,
          // no move is needed.
          const swallowedByParentPin =
            (Boolean(parentWire.fromPin) && pointsEqual(pt, nextPts[0], 1.5)) ||
            (Boolean(parentWire.toPin) &&
              pointsEqual(pt, nextPts[nextPts.length - 1], 1.5));
          if (!swallowedByParentPin && isPointOnPolyline(pt, nextPts, 2)) {
            return null;
          }

          // Otherwise, pt detached from the parent wire (or hit its moving pin tip) -> snap onto the
          // nearest valid grid point on the parent's new polyline (preferring the outward stub over a pin tip)
          const snapped = snapBranchEndpointToParentWire(
            parentWire,
            nextPts,
            pt,
            nextComponents,
            gridSize
          );
          if (snapped && !pointsEqual(snapped, pt, 0.5)) {
            return snapped;
          }
        }
        return null;
      };

      const finalWires = syncedWires.map((wire) => {
        // Skip only rigidly translated wires; wires that moved at one pinned end (Case 2)
        // STILL need their unpinned T-branch end to follow its parent wire!
        if (rigidlyMovedWireIds.has(wire.id)) return wire;

        let changed = false;
        let nextFrom = wire.fromPoint;
        let nextTo = wire.toPoint;
        const nextWaypoints = wire.waypoints.map((wp) => ({ ...wp }));

        if (!wire.fromPin) {
          const shifted = findJunctionShift(wire.fromPoint, wire.id);
          if (shifted) {
            if (nextWaypoints.length > 0) {
              nextWaypoints[0] = adjustAdjacentWaypoint(
                wire.fromPoint,
                shifted,
                nextWaypoints[0]
              );
            }
            nextFrom = shifted;
            changed = true;
          }
        }

        if (!wire.toPin) {
          const shifted = findJunctionShift(wire.toPoint, wire.id);
          if (shifted) {
            if (nextWaypoints.length > 0) {
              const lastIdx = nextWaypoints.length - 1;
              nextWaypoints[lastIdx] = adjustAdjacentWaypoint(
                wire.toPoint,
                shifted,
                nextWaypoints[lastIdx]
              );
            }
            nextTo = shifted;
            changed = true;
          }
        }

        let finalWps = nextWaypoints;
        if (changed && !wire.isDiagonal) {
          const resolvedFrom = wire.fromPin
            ? (resolvePinPosition(
                nextComponents,
                wire.fromPin.componentId,
                wire.fromPin.pinId
              ) ?? nextFrom)
            : nextFrom;
          const resolvedTo = wire.toPin
            ? (resolvePinPosition(
                nextComponents,
                wire.toPin.componentId,
                wire.toPin.pinId
              ) ?? nextTo)
            : nextTo;
          const candidate = simplifyOrthogonalPolyline([
            resolvedFrom,
            ...nextWaypoints,
            resolvedTo,
          ]);
          const myNetId = preMoveWireNetId.get(wire.id);
          const otherWires = syncedWires.filter((cw) => cw.id !== wire.id);
          const otherNetWires = otherWires.filter(
            (cw) => myNetId === undefined || preMoveWireNetId.get(cw.id) !== myNetId
          );
          const otherPinPts = [
            ...getOtherPinPoints(wire.fromPin, wire.toPin),
            ...collectOtherNetFloatingEndpoints(
              otherWires,
              nextComponents,
              preMoveWireNetId,
              myNetId
            ),
          ];
          const needsReroute =
            !isPolylineStrictlyOrthogonal(candidate) ||
            hasWireRoutingAnomaly(candidate, nextComponents, {
              fromPin: wire.fromPin,
              toPin: wire.toPin,
              forbiddenWires: otherNetWires,
              blockedPoints: otherPinPts,
            });
          if (needsReroute) {
            const routed = routeOrthogonalAStar(resolvedFrom, resolvedTo, nextComponents, {
              gridSize,
              fromPin: wire.fromPin,
              toPin: wire.toPin,
              forbiddenWires: otherNetWires,
              blockedPoints: otherPinPts,
            });
            finalWps = simplifyOrthogonalPolyline([resolvedFrom, ...routed]).slice(1, -1);
          } else {
            finalWps = candidate.slice(1, -1);
          }
        }

        return changed
          ? {
              ...wire,
              fromPoint: nextFrom,
              toPoint: nextTo,
              waypoints: finalWps,
              directSegments: true,
            }
          : wire;
      });

      return {
        project: withActivePageData(state.project, nextComponents, finalWires),
      };
    }),

  finalizeComponentMove: (movedIds) =>
    set((state) => {
      if (movedIds.length === 0) return state;
      const compIdSet = new Set(state.project.components.map((c) => c.id));
      const movedCompIds = new Set(movedIds.filter((id) => compIdSet.has(id)));
      if (movedCompIds.size === 0) return state;

      const activePage = state.project.pages.find(
        (p) => p.id === state.project.activePageId
      );
      const manualJunctions = activePage?.manualJunctions ?? [];
      const gridSize = state.project.settings.grid.gridSize;

      const repairedWires = repairAnomalousWiresAfterMove(
        movedCompIds,
        state.project.components,
        state.project.wires,
        manualJunctions,
        gridSize
      );

      if (repairedWires === state.project.wires) return state;
      return {
        project: withActivePageData(
          state.project,
          state.project.components,
          repairedWires
        ),
      };
    }),

  rotateComponent: (id) =>
    set((state) => {
      const target = state.project.components.find((c) => c.id === id);
      if (!target || target.type === 'ic_frame') return state;

      const activePage = state.project.pages.find(
        (p) => p.id === state.project.activePageId
      );
      const manualJunctions = activePage?.manualJunctions ?? [];
      const gridSize = state.project.settings.grid.gridSize;

      const nextComponents = state.project.components.map((c) =>
        c.id === id ? { ...c, rotation: nextRotation(c.rotation) } : c
      );
      const resultWires = rerouteConnectedWiresAfterRotation(
        id,
        state.project.components,
        nextComponents,
        state.project.wires,
        manualJunctions,
        gridSize
      );

      return {
        ...pushPageHistory(state),
        project: withActivePageData(state.project, nextComponents, resultWires),
      };
    }),

  rotateSelection: () => {
    const preState = get();
    const selectedSet = new Set(preState.selectedIds);
    const selectedComps = preState.project.components.filter((c) =>
      selectedSet.has(c.id)
    );
    if (selectedComps.length === 0) return;

    if (selectedComps.length === 1) {
      get().rotateComponent(selectedComps[0].id);
      return;
    }

    set((state) => {
      const selSet = new Set(state.selectedIds);
      const selComps = state.project.components.filter((c) => selSet.has(c.id));
      if (selComps.length <= 1) return state;

      const gridSize = state.project.settings.grid.gridSize;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (const comp of selComps) {
        const b = getComponentWorldBounds(comp);
        if (b.minX < minX) minX = b.minX;
        if (b.minY < minY) minY = b.minY;
        if (b.maxX > maxX) maxX = b.maxX;
        if (b.maxY > maxY) maxY = b.maxY;
      }

      const cx = snapToGrid((minX + maxX) / 2, gridSize);
      const cy = snapToGrid((minY + maxY) / 2, gridSize);

      const rotateAroundCenter = (pt: Point): Point => {
        const rel = rotatePoint({ x: pt.x - cx, y: pt.y - cy }, 90);
        return {
          x: snapToGrid(cx + rel.x, gridSize),
          y: snapToGrid(cy + rel.y, gridSize),
        };
      };

      const selectedCompIds = new Set(selectedComps.map((c) => c.id));

      const nextComponents = state.project.components.map((c) => {
        if (!selectedCompIds.has(c.id)) return c;
        if (c.type === 'ic_frame' && c.frameData) {
          const p1 = rotateAroundCenter({ x: c.x, y: c.y });
          const p2 = rotateAroundCenter({
            x: c.x + c.frameData.width,
            y: c.y + c.frameData.height,
          });
          return {
            ...c,
            x: Math.min(p1.x, p2.x),
            y: Math.min(p1.y, p2.y),
            frameData: {
              ...c.frameData,
              width: Math.abs(p2.x - p1.x),
              height: Math.abs(p2.y - p1.y),
            },
          };
        }
        const nextPos = rotateAroundCenter({ x: c.x, y: c.y });
        return {
          ...c,
          x: nextPos.x,
          y: nextPos.y,
          rotation: nextRotation(c.rotation),
        };
      });

      const rotatedWires = state.project.wires.map((wire) => {
        const isWireSelected = selectedSet.has(wire.id);
        const bothEndsInGroup =
          Boolean(wire.fromPin && selectedCompIds.has(wire.fromPin.componentId)) &&
          Boolean(wire.toPin && selectedCompIds.has(wire.toPin.componentId));
        if (!isWireSelected && !bothEndsInGroup) return wire;

        return {
          ...wire,
          fromPoint: wire.fromPin ? wire.fromPoint : rotateAroundCenter(wire.fromPoint),
          toPoint: wire.toPin ? wire.toPoint : rotateAroundCenter(wire.toPoint),
          waypoints: wire.waypoints.map(rotateAroundCenter),
        };
      });

      const nextWires = syncWiresForComponents(rotatedWires, nextComponents);

      return {
        ...pushPageHistory(state),
        project: withActivePageData(state.project, nextComponents, nextWires),
      };
    });
  },

  updateComponent: (id, patch, recordHistory = true) =>
    set((state) => {
      const prevComp = state.project.components.find((c) => c.id === id);
      const nextComponents = state.project.components.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      );

      // When rotation is changed via PropertyPanel (0°/90°/180°/270° buttons), re-route
      // connected non-diagonal wires cleanly around obstacles with outward pin stubs
      let nextWires: Wire[];
      if (
        prevComp &&
        patch.rotation !== undefined &&
        patch.rotation !== prevComp.rotation
      ) {
        const activePage = state.project.pages.find(
          (p) => p.id === state.project.activePageId
        );
        nextWires = rerouteConnectedWiresAfterRotation(
          id,
          state.project.components,
          nextComponents,
          state.project.wires,
          activePage?.manualJunctions ?? [],
          state.project.settings.grid.gridSize
        );
      } else {
        nextWires = syncWiresForComponents(state.project.wires, nextComponents);
      }

      return {
        ...(recordHistory ? pushPageHistory(state) : {}),
        project: withActivePageData(state.project, nextComponents, nextWires),
      };
    }),

  deleteSelection: () =>
    set((state) => {
      if (state.selectedIds.length === 0) return state;

      const selectedSet = new Set(state.selectedIds);
      const deletedCompIds = new Set(
        state.project.components
          .filter((c) => selectedSet.has(c.id))
          .map((c) => c.id)
      );

      const nextComponents = state.project.components.filter(
        (c) => !selectedSet.has(c.id)
      );
      const nextWires = state.project.wires.filter((w) => {
        if (selectedSet.has(w.id)) return false;
        if (w.fromPin && deletedCompIds.has(w.fromPin.componentId)) return false;
        if (w.toPin && deletedCompIds.has(w.toPin.componentId)) return false;
        return true;
      });

      if (
        nextComponents.length === state.project.components.length &&
        nextWires.length === state.project.wires.length
      ) {
        return { selectedIds: [] };
      }

      return {
        ...pushPageHistory(state),
        project: withActivePageData(state.project, nextComponents, nextWires),
        selectedIds: [],
      };
    }),

  startWire: (fromPin, fromPoint) =>
    set((state) => {
      // Auto-attach fromPin if starting on an exact component pin coordinate
      let resolvedPin = fromPin;
      let resolvedPoint = fromPoint;
      if (!resolvedPin) {
        const pinHit = findNearestPin(state.project.components, fromPoint, 2);
        if (pinHit) {
          resolvedPin = { componentId: pinHit.componentId, pinId: pinHit.pin.id };
          resolvedPoint = pinHit.point;
        }
      }
      return {
        activeWireDraft: {
          fromPin: resolvedPin,
          fromPoint: resolvedPoint,
          waypoints: [],
        },
        placingType: null,
        placingCustomICId: null,
        placingInlineIC: null,
        placingGroupTemplate: null,
        selectedIds: [],
      };
    }),

  addWireWaypoint: (point, forceDiagonal) =>
    set((state) => {
      if (!state.activeWireDraft) return state;
      const gridSize = state.project.settings.grid.gridSize;
      const snapped = {
        x: snapToGrid(point.x, gridSize),
        y: snapToGrid(point.y, gridSize),
      };
      const wps = state.activeWireDraft.waypoints;
      const last = wps[wps.length - 1] ?? state.activeWireDraft.fromPoint;
      if (pointsEqual(last, snapped)) return state;

      const useDiagonal =
        forceDiagonal !== undefined
          ? forceDiagonal
          : state.wireRoutingMode === 'diagonal';

      // Alternate horizontal/vertical bend naturally if previous segment was horizontal
      let preferHorizontal = true;
      if (wps.length >= 1) {
        const prev = wps.length >= 2 ? wps[wps.length - 2] : state.activeWireDraft.fromPoint;
        if (Math.abs(prev.y - last.y) <= 0.5 && Math.abs(prev.x - last.x) > 0.5) {
          preferHorizontal = false;
        }
      }

      const added = computeDraftSegmentPoints(
        last,
        snapped,
        useDiagonal,
        preferHorizontal,
        {
          components: state.project.components,
          wires: state.project.wires,
          gridSize,
          fromPin: wps.length === 0 ? state.activeWireDraft.fromPin : null,
        }
      );
      if (added.length === 0) return state;

      return {
        activeWireDraft: {
          ...state.activeWireDraft,
          waypoints: [...wps, ...added],
          hasDiagonal: Boolean(state.activeWireDraft.hasDiagonal || useDiagonal),
        },
      };
    }),

  finishWire: (toPin, toPoint, forceDiagonal) =>
    set((state) => {
      const draft = state.activeWireDraft;
      if (!draft) return state;

      // Auto-attach toPin if finishing on an exact component pin coordinate
      let resolvedToPin = toPin;
      let resolvedToPoint = toPoint;
      if (!resolvedToPin) {
        const pinHit = findNearestPin(state.project.components, toPoint, 2);
        if (pinHit) {
          resolvedToPin = { componentId: pinHit.componentId, pinId: pinHit.pin.id };
          resolvedToPoint = pinHit.point;
        }
      }

      const cleanedWaypoints = [...draft.waypoints];
      while (
        cleanedWaypoints.length > 0 &&
        pointsEqual(cleanedWaypoints[cleanedWaypoints.length - 1], resolvedToPoint)
      ) {
        cleanedWaypoints.pop();
      }

      if (
        cleanedWaypoints.length === 0 &&
        pointsEqual(draft.fromPoint, resolvedToPoint)
      ) {
        return { activeWireDraft: null };
      }

      const useDiagonal =
        forceDiagonal !== undefined
          ? forceDiagonal
          : state.wireRoutingMode === 'diagonal';

      // Keep user-clicked start & end coordinates strictly locked as fixed anchors (#1)
      const effectiveFromPoint = draft.fromPoint;
      const last =
        cleanedWaypoints[cleanedWaypoints.length - 1] ?? effectiveFromPoint;

      if (!useDiagonal) {
        let preferHorizontal = true;
        if (cleanedWaypoints.length >= 1) {
          const prev =
            cleanedWaypoints.length >= 2
              ? cleanedWaypoints[cleanedWaypoints.length - 2]
              : effectiveFromPoint;
          if (Math.abs(prev.y - last.y) <= 0.5 && Math.abs(prev.x - last.x) > 0.5) {
            preferHorizontal = false;
          }
        }
        const finalSeg = computeDraftSegmentPoints(
          last,
          resolvedToPoint,
          false,
          preferHorizontal,
          {
            components: state.project.components,
            wires: state.project.wires,
            gridSize: state.project.settings.grid.gridSize,
            fromPin: cleanedWaypoints.length === 0 ? draft.fromPin : null,
            toPin: resolvedToPin,
          }
        );
        // Append all intermediate obstacle-avoidance corners (excluding resolvedToPoint itself)
        if (finalSeg.length >= 2) {
          cleanedWaypoints.push(...finalSeg.slice(0, -1));
        }
      }

      // Normalize intermediate vertices (remove collinear duplicates & 180° backtrack spurs)
      // while strictly preserving user-clicked start (`effectiveFromPoint`) & end (`resolvedToPoint`).
      // Discard any degenerate (0-length / single-vertex) wire automatically.
      const normalized = simplifyOrthogonalPolyline([
        effectiveFromPoint,
        ...cleanedWaypoints,
        resolvedToPoint,
      ]);
      if (isDegeneratePolyline(normalized)) {
        return { activeWireDraft: null };
      }
      const finalFromPoint = effectiveFromPoint;
      const finalToPoint = resolvedToPoint;
      const finalWaypoints = normalized.slice(1, -1);

      const isDiagonalWire = Boolean(draft.hasDiagonal || useDiagonal);

      const newWire: Wire = {
        id: generateId('wire'),
        fromPin: draft.fromPin,
        toPin: resolvedToPin,
        fromPoint: finalFromPoint,
        toPoint: finalToPoint,
        waypoints: finalWaypoints,
        directSegments: true,
        isDiagonal: isDiagonalWire || undefined,
      };

      const nextWires = [...state.project.wires, newWire];

      return {
        ...pushPageHistory(state),
        project: withActivePageData(state.project, state.project.components, nextWires),
        activeWireDraft: null,
        selectedIds: [newWire.id],
      };
    }),

  cancelWire: () => set({ activeWireDraft: null }),

  slideWireSegment: (wireId, segmentIndex, orientation, delta) =>
    set((state) => {
      if (delta === 0) return state;
      const wire = state.project.wires.find((w) => w.id === wireId);
      if (!wire || wire.isDiagonal) return state;

      const pts = getWirePolyline(wire, state.project.components).map((p) => ({
        x: p.x,
        y: p.y,
      }));
      if (segmentIndex < 0 || segmentIndex >= pts.length - 1) return state;

      const origStart = { ...pts[0] };
      const origEnd = { ...pts[pts.length - 1] };

      const nextPts = pts.map((p) => ({ ...p }));
      if (orientation === 'horizontal') {
        nextPts[segmentIndex].y += delta;
        nextPts[segmentIndex + 1].y += delta;
      } else {
        nextPts[segmentIndex].x += delta;
        nextPts[segmentIndex + 1].x += delta;
      }

      // Preserve fixed start/end endpoints (pins or junction roots) by inserting a clean 90° dogleg
      if (segmentIndex === 0) {
        nextPts.unshift(origStart);
      }
      if (segmentIndex + 1 === pts.length - 1) {
        nextPts.push(origEnd);
      }

      const simplified = simplifyOrthogonalPolyline(nextPts);
      if (simplified.length < 2) return state;

      const nextWires = state.project.wires.map((w) =>
        w.id === wireId
          ? {
              ...w,
              fromPoint: simplified[0],
              toPoint: simplified[simplified.length - 1],
              waypoints: simplified.slice(1, -1),
              directSegments: true,
            }
          : w
      );

      return {
        project: withActivePageData(state.project, state.project.components, nextWires),
      };
    }),

  toggleManualJunction: (point) =>
    set((state) => {
      const rx = Math.round(point.x);
      const ry = Math.round(point.y);
      const pages = state.project.pages.map((p) => {
        if (p.id !== state.project.activePageId) return p;
        const existing = p.manualJunctions ?? [];
        const exists = existing.some(
          (mp) => Math.abs(mp.x - rx) <= 1 && Math.abs(mp.y - ry) <= 1
        );
        const nextManual = exists
          ? existing.filter(
              (mp) => !(Math.abs(mp.x - rx) <= 1 && Math.abs(mp.y - ry) <= 1)
            )
          : [...existing, { x: rx, y: ry }];
        return { ...p, manualJunctions: nextManual };
      });
      return {
        ...pushPageHistory(state),
        project: { ...state.project, pages },
      };
    }),

  beautifyWires: (targetWireIds) => {
    const state = get();
    const allWires = state.project.wires;
    if (allWires.length === 0) return 0;

    const selectedWireIds = state.selectedIds.filter((id) =>
      allWires.some((w) => w.id === id)
    );
    const targetSet =
      targetWireIds && targetWireIds.length > 0
        ? new Set(targetWireIds)
        : selectedWireIds.length > 0
          ? new Set(selectedWireIds)
          : new Set(allWires.map((w) => w.id));

    const activePage = state.project.pages.find(
      (p) => p.id === state.project.activePageId
    );
    let manualJunctions = activePage?.manualJunctions ?? [];
    const gridSize = state.project.settings.grid.gridSize;
    let components = state.project.components;
    let workingWires = allWires;

    // 1. Snapshot electrical net IDs & T-branch relationships BEFORE compaction/beautification
    //    so we NEVER short-circuit distinct nets or lose T-branch attachments.
    const { wireNetId } = computeElectricalNetIds(
      workingWires,
      components,
      manualJunctions
    );

    const oldPolyById = new Map<string, Point[]>();
    for (const w of workingWires) {
      oldPolyById.set(w.id, getWirePolyline(w, components));
    }

    // 1b. When running page-wide beautify (no individual wires selected), run pin-aligned
    //     2D column compaction (aligning connected pins & squeezing wide horizontal gaps to 20px).
    let compactedMovedCount = 0;
    const isPageWide =
      (!targetWireIds || targetWireIds.length === 0) && selectedWireIds.length === 0;
    if (isPageWide && components.length > 1) {
      const compacted = compactComponentLayout(
        components,
        workingWires,
        manualJunctions,
        { maxColGap: 20, maxRowGap: 20, gridSize: 20 }
      );
      if (compacted.movedCount > 0) {
        components = compacted.components;
        workingWires = syncWiresForComponents(compacted.wires, components);
        manualJunctions = compacted.manualJunctions;
        compactedMovedCount = compacted.movedCount;
      }
    }

    const { allPins } = computeElectricalNetIds(
      workingWires,
      components,
      manualJunctions
    );

    // 2. Keep static (diagonal or non-target) wires fixed first; temporarily release target wires
    //    and re-route them sequentially while registering each committed route into the obstacle map.
    //    Order parent wires before dependent T-branch child wires so branch endpoints re-snap cleanly.
    const staticWires: Wire[] = [];
    const targetIndices: number[] = [];
    const targetWireIdSet = new Set<string>();
    for (let i = 0; i < workingWires.length; i++) {
      const w = workingWires[i];
      if (targetSet.has(w.id) && !w.isDiagonal) {
        targetIndices.push(i);
        targetWireIdSet.add(w.id);
      } else {
        staticWires.push(w);
      }
    }

    if (targetIndices.length === 0 && compactedMovedCount === 0) return 0;

    // Detect T-branch parent relationships among target wires (using pre-compaction polylines)
    const branchDeps = new Map<
      string,
      Array<{ end: 'from' | 'to'; parentWireId: string; oldBranchPt: Point }>
    >();
    for (const idx of targetIndices) {
      const child = workingWires[idx];
      const childPoly = oldPolyById.get(child.id);
      if (!childPoly || childPoly.length < 2) continue;
      const deps: Array<{ end: 'from' | 'to'; parentWireId: string; oldBranchPt: Point }> = [];
      if (!child.fromPin) {
        const pt = childPoly[0];
        for (const pid of targetWireIdSet) {
          if (pid === child.id) continue;
          const pPoly = oldPolyById.get(pid);
          if (pPoly && isPointOnPolyline(pt, pPoly, 2.5)) {
            deps.push({ end: 'from', parentWireId: pid, oldBranchPt: child.fromPoint });
            break;
          }
        }
      }
      if (!child.toPin) {
        const pt = childPoly[childPoly.length - 1];
        for (const pid of targetWireIdSet) {
          if (pid === child.id) continue;
          const pPoly = oldPolyById.get(pid);
          if (pPoly && isPointOnPolyline(pt, pPoly, 2.5)) {
            deps.push({ end: 'to', parentWireId: pid, oldBranchPt: child.toPoint });
            break;
          }
        }
      }
      if (deps.length > 0) {
        branchDeps.set(child.id, deps);
      }
    }

    // Sort so non-branch parent wires are routed before dependent branch wires,
    // and within each group route shorter direct connections BEFORE long outer feedback loops.
    const wireDist = (i: number): number => {
      const { start, end } = getWireEndpoints(workingWires[i], components);
      return Math.abs(start.x - end.x) + Math.abs(start.y - end.y);
    };
    const parentTargetIndices = targetIndices
      .filter((i) => !branchDeps.has(workingWires[i].id))
      .sort((a, b) => wireDist(a) - wireDist(b));
    const branchTargetIndices = targetIndices
      .filter((i) => branchDeps.has(workingWires[i].id))
      .sort((a, b) => wireDist(a) - wireDist(b));
    const orderedTargetIndices = [...parentTargetIndices, ...branchTargetIndices];

    const committedWires: Wire[] = [...staticWires];
    const nextWires: Wire[] = [...workingWires];
    let updatedCount = 0;

    for (const idx of orderedTargetIndices) {
      let wire = nextWires[idx];
      const myNetId = wireNetId.get(wire.id);

      // If this wire is a T-branch whose parent wire was re-routed, re-snap its branch endpoint onto the new parent polyline
      const deps = branchDeps.get(wire.id);
      let branchSnapped = false;
      if (deps) {
        for (const dep of deps) {
          const updatedParent = nextWires.find((w) => w.id === dep.parentWireId);
          if (!updatedParent) continue;
          const newParentPoly = getWirePolyline(updatedParent, components);
          const currPt = dep.end === 'from' ? wire.fromPoint : wire.toPoint;
          if (!isPointOnPolyline(currPt, newParentPoly, 2)) {
            const snapped = snapBranchEndpointToParentWire(
              updatedParent,
              newParentPoly,
              dep.oldBranchPt,
              components,
              gridSize
            );
            if (snapped && !pointsEqual(snapped, currPt, 0.5)) {
              wire =
                dep.end === 'from'
                  ? { ...wire, fromPoint: snapped }
                  : { ...wire, toPoint: snapped };
              branchSnapped = true;
            }
          }
        }
      }

      const { start, end } = getWireEndpoints(wire, components);
      if (pointsEqual(start, end)) {
        committedWires.push(wire);
        continue;
      }

      // Block ALL component pin tip coordinates (excluding ONLY this wire's own attached fromPin/toPin
      // by pin identity, NOT blindly by coordinate — so unpinned ends/corners hitting another pin are caught)
      // PLUS all other-net floating (unconnected) wire endpoints.
      const blockedPinPoints = [
        ...allPins
          .filter((p) => {
            if (
              wire.fromPin &&
              p.componentId === wire.fromPin.componentId &&
              p.pinId === wire.fromPin.pinId
            ) {
              return false;
            }
            if (
              wire.toPin &&
              p.componentId === wire.toPin.componentId &&
              p.pinId === wire.toPin.pinId
            ) {
              return false;
            }
            return true;
          })
          .map((p) => p.point),
        ...collectOtherNetFloatingEndpoints(
          committedWires,
          components,
          wireNetId,
          myNetId
        ),
      ];

      // Committed wires belonging to OTHER nets: parallel overlap is strictly forbidden (#7, #9)
      const otherNetWires = committedWires.filter(
        (cw) => myNetId === undefined || wireNetId.get(cw.id) !== myNetId
      );
      const sameNetWires = committedWires.filter(
        (cw) => myNetId !== undefined && wireNetId.get(cw.id) === myNetId
      );

      // Only skip if the existing wire already satisfies ALL 5 clean-routing criteria
      const prevPoly = getWirePolyline(wire, components);
      const alreadyClean = isWireCleanOrthogonal(prevPoly, components, {
        fromPin: wire.fromPin,
        toPin: wire.toPin,
        forbiddenWires: otherNetWires,
        blockedPoints: blockedPinPoints,
        gridSize,
      });

      let routed = routeOrthogonalAStar(start, end, components, {
        wires: sameNetWires,
        forbiddenWires: otherNetWires,
        blockedPoints: blockedPinPoints,
        strictAvoidance: true,
        gridSize,
        fromPin: wire.fromPin,
        toPin: wire.toPin,
      });

      // If tight spacing prevented a 20px strict route, retry cleanly on 10px fine subgrid
      if (routed.length === 0 && gridSize > 10) {
        routed = routeOrthogonalAStar(start, end, components, {
          wires: sameNetWires,
          forbiddenWires: otherNetWires,
          blockedPoints: blockedPinPoints,
          strictAvoidance: true,
          gridSize: 10,
          fromPin: wire.fromPin,
          toPin: wire.toPin,
        });
      }

      // When a wire's branch endpoint was snapped or components were compacted, never leave it floating:
      // fall back to obstacle- & pin-avoiding route on 10px grid if strict other-net lane was full.
      if (routed.length === 0 && (branchSnapped || compactedMovedCount > 0)) {
        routed = routeOrthogonalAStar(start, end, components, {
          wires: sameNetWires,
          blockedPoints: blockedPinPoints,
          gridSize: Math.min(gridSize, 10),
          fromPin: wire.fromPin,
          toPin: wire.toPin,
        });
      }

      // If strict A* found no short-free path, keep the original wire safely unchanged
      if (routed.length === 0) {
        committedWires.push(wire);
        continue;
      }

      const simplified = simplifyOrthogonalPolyline([start, ...routed]);
      if (
        simplified.length < 2 ||
        polylineHitsAnyBlockedPoint(simplified, blockedPinPoints)
      ) {
        committedWires.push(wire);
        continue;
      }

      const unchanged =
        !branchSnapped &&
        alreadyClean &&
        prevPoly.length === simplified.length &&
        prevPoly.every((p, i) => pointsEqual(p, simplified[i], 0.5));

      if (unchanged) {
        committedWires.push(wire);
        continue;
      }

      const updatedWire: Wire = {
        ...wire,
        fromPoint: simplified[0],
        toPoint: simplified[simplified.length - 1],
        waypoints: simplified.slice(1, -1),
        directSegments: true,
      };
      nextWires[idx] = updatedWire;
      committedWires.push(updatedWire);
      updatedCount += 1;
    }

    if (updatedCount === 0 && compactedMovedCount === 0) return 0;

    set((s) => {
      const updatedProject = withActivePageData(s.project, components, nextWires);
      return {
        ...pushPageHistory(s),
        project: {
          ...updatedProject,
          pages: updatedProject.pages.map((p) =>
            p.id === updatedProject.activePageId
              ? { ...p, manualJunctions }
              : p
          ),
        },
      };
    });

    return Math.max(updatedCount, compactedMovedCount);
  },

  addCustomICTemplate: (template) =>
    set((state) => ({
      project: {
        ...state.project,
        customICTemplates: [...state.project.customICTemplates, template],
      },
    })),

  deleteCustomICTemplate: (id) =>
    set((state) => ({
      project: {
        ...state.project,
        customICTemplates: state.project.customICTemplates.filter((t) => t.id !== id),
      },
    })),

  saveSelectionAsMyIC: (name, description) => {
    const state = get();
    const gridSize = state.project.settings.grid.gridSize;
    const selectedSet = new Set(state.selectedIds);
    const comps = state.project.components.filter((c) => selectedSet.has(c.id));
    const compIds = new Set(comps.map((c) => c.id));
    const wires = state.project.wires.filter((w) => {
      if (selectedSet.has(w.id)) return true;
      const fromIn = Boolean(w.fromPin && compIds.has(w.fromPin.componentId));
      const toIn = Boolean(w.toPin && compIds.has(w.toPin.componentId));
      return fromIn && toIn;
    });

    if (comps.length === 0 && wires.length === 0) return null;

    const primaryIC = comps.find((c) => c.type === 'custom_ic');
    let anchorX = 0;
    let anchorY = 0;
    if (primaryIC) {
      anchorX = primaryIC.x;
      anchorY = primaryIC.y;
    } else if (comps.length > 0) {
      anchorX = snapToGrid(
        comps.reduce((acc, c) => acc + c.x, 0) / comps.length,
        gridSize
      );
      anchorY = snapToGrid(
        comps.reduce((acc, c) => acc + c.y, 0) / comps.length,
        gridSize
      );
    }

    const normComps = comps.map((c) => ({
      ...structuredClone(c),
      x: c.x - anchorX,
      y: c.y - anchorY,
    }));

    const normWires = wires.map((w) => ({
      ...structuredClone(w),
      fromPin:
        w.fromPin && compIds.has(w.fromPin.componentId) ? w.fromPin : null,
      toPin: w.toPin && compIds.has(w.toPin.componentId) ? w.toPin : null,
      fromPoint: { x: w.fromPoint.x - anchorX, y: w.fromPoint.y - anchorY },
      toPoint: { x: w.toPoint.x - anchorX, y: w.toPoint.y - anchorY },
      waypoints: w.waypoints.map((wp) => ({
        x: wp.x - anchorX,
        y: wp.y - anchorY,
      })),
    }));

    const tpl: MyICGroupTemplate = {
      id: generateId('myic'),
      name: name.trim() || 'マイIC',
      description:
        description?.trim() || `部品 ${normComps.length}個 / 配線 ${normWires.length}本`,
      components: normComps,
      wires: normWires,
    };

    const nextList = [...state.myICTemplates, tpl];
    persistMyICs(nextList);
    set({ myICTemplates: nextList });
    return tpl;
  },

  renameMyICTemplate: (id, newName) =>
    set((state) => {
      const trimmed = newName.trim();
      if (!trimmed) return state;
      const nextList = state.myICTemplates.map((t) =>
        t.id === id ? { ...t, name: trimmed } : t
      );
      persistMyICs(nextList);
      return { myICTemplates: nextList };
    }),

  deleteMyICTemplate: (id) =>
    set((state) => {
      const nextList = state.myICTemplates.filter((t) => t.id !== id);
      persistMyICs(nextList);
      return { myICTemplates: nextList };
    }),

  importMyICTemplates: (templates) => {
    const valid = templates.filter(
      (t) =>
        t &&
        typeof t.name === 'string' &&
        Array.isArray(t.components) &&
        Array.isArray(t.wires)
    );
    if (valid.length === 0) return 0;

    set((state) => {
      const stamped = valid.map((t) => ({
        ...structuredClone(t),
        id: generateId('myic'),
      }));
      const nextList = [...state.myICTemplates, ...stamped];
      persistMyICs(nextList);
      return { myICTemplates: nextList };
    });
    return valid.length;
  },

  undo: () =>
    set((state) => {
      const pageId = state.project.activePageId;
      const stack = state.historyByPage[pageId];
      if (!stack || stack.past.length === 0) return state;

      const previous = stack.past[stack.past.length - 1];
      const currentSnap = cloneActivePageSnapshot(state.project);
      const nextPast = stack.past.slice(0, -1);
      const nextFuture = [currentSnap, ...stack.future.slice(0, MAX_HISTORY - 1)];

      const nextPages = state.project.pages.map((p) =>
        p.id === pageId
          ? {
              ...p,
              components: previous.components,
              wires: previous.wires,
              manualJunctions: previous.manualJunctions,
              timingChart: previous.timingChart,
              truthTable: previous.truthTable,
            }
          : p
      );

      return {
        historyByPage: {
          ...state.historyByPage,
          [pageId]: { past: nextPast, future: nextFuture },
        },
        past: nextPast,
        future: nextFuture,
        project: {
          ...state.project,
          pages: nextPages,
          components: previous.components,
          wires: previous.wires,
        },
        selectedIds: [],
        activeWireDraft: null,
      };
    }),

  redo: () =>
    set((state) => {
      const pageId = state.project.activePageId;
      const stack = state.historyByPage[pageId];
      if (!stack || stack.future.length === 0) return state;

      const next = stack.future[0];
      const currentSnap = cloneActivePageSnapshot(state.project);
      const nextPast = [...stack.past.slice(-(MAX_HISTORY - 1)), currentSnap];
      const nextFuture = stack.future.slice(1);

      const nextPages = state.project.pages.map((p) =>
        p.id === pageId
          ? {
              ...p,
              components: next.components,
              wires: next.wires,
              manualJunctions: next.manualJunctions,
              timingChart: next.timingChart,
              truthTable: next.truthTable,
            }
          : p
      );

      return {
        historyByPage: {
          ...state.historyByPage,
          [pageId]: { past: nextPast, future: nextFuture },
        },
        past: nextPast,
        future: nextFuture,
        project: {
          ...state.project,
          pages: nextPages,
          components: next.components,
          wires: next.wires,
        },
        selectedIds: [],
        activeWireDraft: null,
      };
    }),

  canUndo: () => {
    const s = get();
    return (s.historyByPage[s.project.activePageId]?.past.length ?? 0) > 0;
  },
  canRedo: () => {
    const s = get();
    return (s.historyByPage[s.project.activePageId]?.future.length ?? 0) > 0;
  },

  loadEditProject: (loadedProject, loadedMyICs) => {
    persistMyICs(loadedMyICs);
    persistDefaults(loadedProject.settings.defaults);
    set((state) => ({
      project: loadedProject,
      myICTemplates: loadedMyICs,
      historyByPage: {},
      past: [],
      future: [],
      selectedIds: [],
      activeWireDraft: null,
      placingType: null,
      placingCustomICId: null,
      placingInlineIC: null,
      placingGroupTemplate: null,
      viewportSyncNonce: state.viewportSyncNonce + 1,
    }));
  },

  clearCanvas: () =>
    set((state) => ({
      ...pushPageHistory(state),
      project: withActivePageData(state.project, [], []),
      selectedIds: [],
      activeWireDraft: null,
    })),

  showToast: (message, type = 'success') => {
    const id = Date.now();
    set({ toast: { id, message, type } });
    window.setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3200);
  },

  clearToast: () => set({ toast: null }),
}));

// Debounced automatic backup to localStorage so reloading never loses work
let autoSaveTimer: number | null = null;
useCircuitStore.subscribe((state, prevState) => {
  if (
    state.project !== prevState.project ||
    state.myICTemplates !== prevState.myICTemplates
  ) {
    if (autoSaveTimer !== null) {
      window.clearTimeout(autoSaveTimer);
    }
    autoSaveTimer = window.setTimeout(() => {
      saveAutoBackup(state.project, state.myICTemplates);
    }, 300);
  }
});
