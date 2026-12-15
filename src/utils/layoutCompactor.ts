import { GRID_SIZE } from '../constants/grid';
import type { CircuitComponent, Point, Wire } from '../types/circuit';
import {
  getComponentPins,
  getComponentWorldBounds,
  resolvePinPosition,
  snapToGrid,
} from './geometry';

interface Interval {
  min: number;
  max: number;
}

interface BandShift {
  origMin: number;
  origMax: number;
  shift: number;
}

function mergeIntervals(intervals: Interval[]): Interval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.min - b.min);
  const merged: Interval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i];
    const last = merged[merged.length - 1];
    if (curr.min <= last.max) {
      if (curr.max > last.max) last.max = curr.max;
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function computeBandShifts(
  intervals: Interval[],
  maxGap: number,
  gridSize: number
): BandShift[] {
  const merged = mergeIntervals(intervals);
  if (merged.length <= 1) return [];

  const bands: BandShift[] = [
    { origMin: merged[0].min, origMax: merged[0].max, shift: 0 },
  ];
  let cumulativeShift = 0;

  for (let i = 1; i < merged.length; i++) {
    const gap = merged[i].min - merged[i - 1].max;
    if (gap > maxGap) {
      const excess = snapToGrid(gap - maxGap, gridSize);
      if (excess > 0) {
        cumulativeShift -= excess;
      }
    }
    bands.push({
      origMin: merged[i].min,
      origMax: merged[i].max,
      shift: cumulativeShift,
    });
  }

  return bands;
}

function lookupAxisShift(coord: number, bands: BandShift[]): number {
  if (bands.length === 0) return 0;
  for (const b of bands) {
    if (coord >= b.origMin - 1 && coord <= b.origMax + 1) {
      return b.shift;
    }
  }
  for (let i = bands.length - 1; i >= 0; i--) {
    if (coord > bands[i].origMax) {
      return bands[i].shift;
    }
  }
  return bands[0].shift;
}

function getBodyVerticalHalfHeight(comp: CircuitComponent): number {
  const b = getComponentWorldBounds(comp);
  // Logic gates & FFs: use tight visual body half-height so stacked gates can wrap FFs closely
  if (
    comp.type.startsWith('logic_') &&
    comp.type !== 'logic_not_mil' &&
    comp.type !== 'logic_not_jis' &&
    comp.type !== 'logic_schmitt_not'
  ) {
    return comp.inputCount === 4 ? 46 : 30;
  }
  if (
    comp.type === 'logic_not_mil' ||
    comp.type === 'logic_not_jis' ||
    comp.type === 'logic_schmitt_not'
  ) {
    return 24;
  }
  if (
    comp.type === 'ic_terminal' ||
    comp.type === 'node_dot' ||
    comp.type === 'power_port' ||
    comp.type === 'osc_probe'
  ) {
    // 10 + 10 + 20 (maxRowGap) = 40px, matching exact Q / ~Q pin pitch on FFs
    return 10;
  }
  return Math.max(20, Math.round(b.height / 2));
}

/**
 * Pin-aligned 2D column-aware layout compaction:
 * 1. Groups components into X-columns (by overlapping X-intervals).
 * 2. Within each X-column, pulls components vertically toward the Y of the pins they
 *    connect to in adjacent columns (aligning 1-pin terminals directly to straight lines,
 *    and packing stacked gates tightly around FFs with safe per-column clearance).
 * 3. Compresses excessive horizontal empty gaps between X-columns down to `maxColGap`
 *    (default 20px = 1 grid between pin tips) for crisp, Word-report-friendly width.
 */
export function compactComponentLayout(
  components: CircuitComponent[],
  wires: Wire[],
  manualJunctions: Point[] = [],
  options?: {
    maxColGap?: number;
    maxRowGap?: number;
    gridSize?: number;
    /** Optional explicit connection pairs (used during AI import before wires are routed) */
    connectionPairs?: Array<{
      fromCompId: string;
      fromPinId: string;
      toCompId: string;
      toPinId: string;
    }>;
  }
): {
  components: CircuitComponent[];
  wires: Wire[];
  manualJunctions: Point[];
  movedCount: number;
} {
  if (components.length <= 1) {
    return { components, wires, manualJunctions, movedCount: 0 };
  }

  const maxColGap = options?.maxColGap ?? 20; // 1 grid (20px) between pin tips — textbook Word width
  const maxRowGap = options?.maxRowGap ?? 20; // 1 grid (20px) vertical gap within a column
  const gridSize = options?.gridSize ?? GRID_SIZE;

  const workingComps = components.map((c) => ({ ...c }));
  const compById = new Map(workingComps.map((c) => [c.id, c]));

  // Build component-to-component pin connection list from existing wires OR explicit AI pairs
  interface PinLink {
    aCompId: string;
    aPinId: string;
    bCompId: string;
    bPinId: string;
  }
  const links: PinLink[] = [];
  if (options?.connectionPairs) {
    for (const p of options.connectionPairs) {
      links.push({
        aCompId: p.fromCompId,
        aPinId: p.fromPinId,
        bCompId: p.toCompId,
        bPinId: p.toPinId,
      });
    }
  } else {
    for (const w of wires) {
      if (w.fromPin && w.toPin) {
        links.push({
          aCompId: w.fromPin.componentId,
          aPinId: w.fromPin.pinId,
          bCompId: w.toPin.componentId,
          bPinId: w.toPin.pinId,
        });
      }
    }
  }

  // Group components into X-columns using merged X-intervals
  const boundsList = workingComps.map((c) => ({
    comp: c,
    bounds: getComponentWorldBounds(c),
  }));
  const xMerged = mergeIntervals(
    boundsList.map((b) => ({ min: b.bounds.minX, max: b.bounds.maxX }))
  );

  const colIndexOfComp = new Map<string, number>();
  const columns: CircuitComponent[][] = xMerged.map(() => []);
  for (const { comp, bounds } of boundsList) {
    const cx = (bounds.minX + bounds.maxX) / 2;
    let colIdx = xMerged.findIndex((iv) => cx >= iv.min - 1 && cx <= iv.max + 1);
    if (colIdx < 0) colIdx = 0;
    colIndexOfComp.set(comp.id, colIdx);
    columns[colIdx].push(comp);
  }

  // Step 1: Per-column pin-aligned Y-packing (2 relaxation passes so chains converge cleanly)
  const yDeltaByCompId = new Map<string, number>();
  for (const c of workingComps) yDeltaByCompId.set(c.id, 0);

  for (let pass = 0; pass < 2; pass++) {
    for (let colIdx = 0; colIdx < columns.length; colIdx++) {
      const colComps = columns[colIdx];
      if (colComps.length === 0) continue;

      // Keep top-to-bottom order strictly preserved within each column
      colComps.sort((a, b) => a.y - b.y);

      // Compute desired Y for each component in this column from its connected pins in OTHER columns
      const desiredYs: number[] = colComps.map((comp) => {
        const isSinglePin = getComponentPins(comp).length === 1;
        const targets: number[] = [];

        for (const link of links) {
          let myPinId: string | null = null;
          let otherCompId: string | null = null;
          let otherPinId: string | null = null;

          if (link.aCompId === comp.id && link.bCompId !== comp.id) {
            myPinId = link.aPinId;
            otherCompId = link.bCompId;
            otherPinId = link.bPinId;
          } else if (link.bCompId === comp.id && link.aCompId !== comp.id) {
            myPinId = link.bPinId;
            otherCompId = link.aCompId;
            otherPinId = link.aPinId;
          }
          if (!myPinId || !otherCompId || !otherPinId) continue;

          const otherCol = colIndexOfComp.get(otherCompId);
          // Only pull toward adjacent columns (ignore long outer feedback loops across 3+ columns)
          if (otherCol === undefined || Math.abs(otherCol - colIdx) > 1) continue;

          const otherComp = compById.get(otherCompId);
          if (!otherComp) continue;

          const myPinPos = resolvePinPosition(workingComps, comp.id, myPinId);
          const otherPinPos = resolvePinPosition(workingComps, otherCompId, otherPinId);
          if (!myPinPos || !otherPinPos) continue;

          const myPinLocalY = myPinPos.y - comp.y;
          targets.push(otherPinPos.y - myPinLocalY);
        }

        if (targets.length === 0) return comp.y;
        // Single-pin terminals snap straight to their connected pin; multi-pin gates average
        const avg = targets.reduce((s, v) => s + v, 0) / targets.length;
        return snapToGrid(isSinglePin ? targets[0] : avg, gridSize);
      });

      // Resolve vertical non-overlap within this column while keeping top-to-bottom order
      const placedY = [...desiredYs];
      // Forward pass (push lower items down if overlapping)
      for (let i = 1; i < colComps.length; i++) {
        const minDist =
          getBodyVerticalHalfHeight(colComps[i - 1]) +
          getBodyVerticalHalfHeight(colComps[i]) +
          maxRowGap;
        const requiredY = snapToGrid(placedY[i - 1] + minDist, gridSize);
        if (placedY[i] < requiredY) {
          placedY[i] = requiredY;
        }
      }
      // Backward pass (if everything got pushed down, recenter around average desiredY)
      if (colComps.length > 1) {
        const avgDesired =
          desiredYs.reduce((s, v) => s + v, 0) / desiredYs.length;
        const avgPlaced = placedY.reduce((s, v) => s + v, 0) / placedY.length;
        const recenter = snapToGrid(avgDesired - avgPlaced, gridSize);
        if (recenter !== 0) {
          for (let i = 0; i < placedY.length; i++) {
            placedY[i] += recenter;
          }
        }
      }

      for (let i = 0; i < colComps.length; i++) {
        const c = colComps[i];
        const dy = placedY[i] - c.y;
        if (dy !== 0) {
          c.y = placedY[i];
          yDeltaByCompId.set(c.id, (yDeltaByCompId.get(c.id) ?? 0) + dy);
        }
      }
    }
  }

  // Step 2: Horizontal X-column gap compression
  const updatedBoundsList = workingComps.map((c) => ({
    comp: c,
    bounds: getComponentWorldBounds(c),
  }));
  const xBands = computeBandShifts(
    updatedBoundsList.map((b) => ({ min: b.bounds.minX, max: b.bounds.maxX })),
    maxColGap,
    gridSize
  );

  let movedCount = 0;
  for (let i = 0; i < workingComps.length; i++) {
    const c = workingComps[i];
    const bounds = updatedBoundsList[i].bounds;
    const cx = (bounds.minX + bounds.maxX) / 2;
    const dx = lookupAxisShift(cx, xBands);
    if (dx !== 0) {
      c.x = snapToGrid(c.x + dx, gridSize);
    }
    if (c.x !== components[i].x || c.y !== components[i].y) {
      movedCount += 1;
    }
  }

  if (movedCount === 0) {
    return { components, wires, manualJunctions, movedCount: 0 };
  }

  const shiftPointX = (pt: Point): Point => ({
    x: snapToGrid(pt.x + lookupAxisShift(pt.x, xBands), gridSize),
    y: pt.y,
  });

  const nextWires = wires.map((w) => ({
    ...w,
    fromPoint: w.fromPin ? w.fromPoint : shiftPointX(w.fromPoint),
    toPoint: w.toPin ? w.toPoint : shiftPointX(w.toPoint),
    waypoints: w.waypoints.map(shiftPointX),
  }));

  const nextManualJunctions = manualJunctions.map(shiftPointX);

  return {
    components: workingComps,
    wires: nextWires,
    manualJunctions: nextManualJunctions,
    movedCount,
  };
}
