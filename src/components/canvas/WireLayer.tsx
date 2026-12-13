import React, { useMemo, useState } from 'react';
import { JUNCTION_RADIUS, WIRE_STROKE_WIDTH } from '../../constants/grid';
import type { ActiveWireDraft } from '../../store/useCircuitStore';
import type { CircuitComponent, Point, Wire } from '../../types/circuit';
import {
  alignWireStartForStraightT,
  computeDraftSegmentPoints,
  computeJunctionPoints,
  findWireCrossings,
  getWirePolyline,
  isDraftPointThreeWayJunction,
  polylineToSvgPath,
  simplifyOrthogonalPolyline,
  trimWirePolylineAgainstExisting,
} from '../../utils/router';
import type { ResolvedPin } from '../../utils/geometry';

interface WireLayerProps {
  wires: Wire[];
  components: CircuitComponent[];
  manualJunctions: Point[];
  gridSize: number;
  selectedIds: string[];
  activeWireDraft: ActiveWireDraft | null;
  draftDiagonal: boolean;
  cursorWorldPoint: Point | null;
  hoveredPin: ResolvedPin | null;
  hoveredWirePoint: Point | null;
  onSelectWire: (wireId: string, e: React.MouseEvent) => void;
  onToggleManualJunction: (point: Point) => void;
}

/**
 * Renders all committed orthogonal wires, automatic T-junction dots (●),
 * and the interactive live preview while drafting a new wire.
 */
export const WireLayer: React.FC<WireLayerProps> = ({
  wires,
  components,
  manualJunctions,
  gridSize,
  selectedIds,
  activeWireDraft,
  draftDiagonal,
  cursorWorldPoint,
  hoveredPin,
  hoveredWirePoint,
  onSelectWire,
  onToggleManualJunction,
}) => {
  const [hoveredCrossingKey, setHoveredCrossingKey] = useState<string | null>(null);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const renderedWires = useMemo(
    () =>
      wires.map((wire) => {
        const points = getWirePolyline(wire, components);
        return {
          wire,
          pathD: polylineToSvgPath(points),
        };
      }),
    [wires, components]
  );

  const junctions = useMemo(
    () => computeJunctionPoints(wires, components, manualJunctions),
    [wires, components, manualJunctions]
  );

  const crossings = useMemo(
    () => findWireCrossings(wires, components),
    [wires, components]
  );

  const autoJunctionKeySet = useMemo(() => {
    const s = new Set<string>();
    for (const j of junctions) {
      if (!j.isManual) s.add(`${j.point.x},${j.point.y}`);
    }
    return s;
  }, [junctions]);

  const manualJunctionKeySet = useMemo(() => {
    const s = new Set<string>();
    for (const j of junctions) {
      if (j.isManual) s.add(`${j.point.x},${j.point.y}`);
    }
    return s;
  }, [junctions]);

  const draftPolyline = useMemo(() => {
    if (!activeWireDraft || !cursorWorldPoint) return null;
    const toPin = hoveredPin
      ? { componentId: hoveredPin.componentId, pinId: hoveredPin.pin.id }
      : null;

    // If starting from an existing wire with no waypoints yet and connecting straight to a pin,
    // slide the branch root along the existing wire to eliminate 1–2 grid cranks.
    const effectiveStart =
      !draftDiagonal &&
      !activeWireDraft.fromPin &&
      activeWireDraft.waypoints.length === 0 &&
      toPin
        ? alignWireStartForStraightT(
            activeWireDraft.fromPoint,
            cursorWorldPoint,
            wires,
            components,
            gridSize
          )
        : activeWireDraft.fromPoint;

    const basePts = [effectiveStart, ...activeWireDraft.waypoints];
    const last = basePts[basePts.length - 1];
    let preferHorizontal = true;
    if (basePts.length >= 2) {
      const prev = basePts[basePts.length - 2];
      if (Math.abs(prev.y - last.y) <= 0.5 && Math.abs(prev.x - last.x) > 0.5) {
        preferHorizontal = false;
      }
    }
    const nextSeg = computeDraftSegmentPoints(
      last,
      cursorWorldPoint,
      draftDiagonal,
      preferHorizontal,
      {
        components,
        wires,
        gridSize,
        fromPin: activeWireDraft.waypoints.length === 0 ? activeWireDraft.fromPin : null,
        toPin,
      }
    );
    const raw = simplifyOrthogonalPolyline([...basePts, ...nextSeg]);
    if (draftDiagonal) return raw;
    return trimWirePolylineAgainstExisting(raw, wires, components, {
      fromPin: activeWireDraft.fromPin,
      toPin,
    });
  }, [
    activeWireDraft,
    components,
    cursorWorldPoint,
    draftDiagonal,
    gridSize,
    hoveredPin,
    wires,
  ]);

  const draftPathD = useMemo(
    () => (draftPolyline && draftPolyline.length >= 2 ? polylineToSvgPath(draftPolyline) : null),
    [draftPolyline]
  );

  // Live T-junction black dot preview at the trimmed start & end coordinates
  const draftStartPoint = draftPolyline?.[0] ?? activeWireDraft?.fromPoint ?? null;
  const draftEndPoint =
    draftPolyline && draftPolyline.length >= 2
      ? draftPolyline[draftPolyline.length - 1]
      : hoveredWirePoint;

  const draftStartIsJunction = useMemo(() => {
    if (!activeWireDraft || !draftStartPoint || !draftPolyline) return false;
    return isDraftPointThreeWayJunction(draftStartPoint, draftPolyline, wires, components);
  }, [activeWireDraft, draftStartPoint, draftPolyline, wires, components]);

  const draftEndJunctionPoint = useMemo(() => {
    if (!activeWireDraft || !draftEndPoint || !draftPolyline || hoveredPin) return null;
    return isDraftPointThreeWayJunction(draftEndPoint, draftPolyline, wires, components)
      ? draftEndPoint
      : null;
  }, [activeWireDraft, draftEndPoint, draftPolyline, hoveredPin, wires, components]);

  return (
    <g>
      {/* Committed Wires */}
      {renderedWires.map(({ wire, pathD }) => {
        const isSelected = selectedSet.has(wire.id);
        return (
          <g key={wire.id} data-element-id={wire.id}>
            {/* Wide invisible hit target for easy selection (excluded from export) */}
            <path
              d={pathD}
              fill="none"
              stroke="transparent"
              strokeWidth={12}
              strokeLinecap="round"
              strokeLinejoin="round"
              data-export-ignore="true"
              style={{ cursor: 'pointer' }}
              onMouseDown={(e) => onSelectWire(wire.id, e)}
            />
            {/* Selection glow (excluded from export) */}
            {isSelected && (
              <path
                d={pathD}
                fill="none"
                stroke="#3b82f6"
                strokeWidth={WIRE_STROKE_WIDTH + 4}
                strokeOpacity={0.35}
                strokeLinecap="round"
                strokeLinejoin="round"
                data-export-ignore="true"
                pointerEvents="none"
              />
            )}
            {/* Actual exported wire stroke */}
            <path
              d={pathD}
              fill="none"
              stroke="#000000"
              strokeWidth={WIRE_STROKE_WIDTH}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          </g>
        );
      })}

      {/* Automatic & Manual T/Cross Junction Dots (●) */}
      {junctions.map((junc, idx) => (
        <circle
          key={`junc_${junc.point.x}_${junc.point.y}_${idx}`}
          cx={junc.point.x}
          cy={junc.point.y}
          r={JUNCTION_RADIUS}
          fill="#000000"
          stroke="none"
          data-junction-wires={junc.wireIds.join(',')}
          pointerEvents="none"
        />
      ))}

      {/* Interactive '+' Crossing Targets for Manual Junction Dot Toggle (excluded from export) */}
      {!activeWireDraft &&
        crossings.map((cross) => {
          const key = `${cross.point.x},${cross.point.y}`;
          if (autoJunctionKeySet.has(key)) return null;
          const isManualOn = manualJunctionKeySet.has(key);
          const isHovered = hoveredCrossingKey === key;
          return (
            <g key={`cross_${key}`} data-export-ignore="true">
              {isHovered && (
                <circle
                  cx={cross.point.x}
                  cy={cross.point.y}
                  r={JUNCTION_RADIUS + 4}
                  fill={
                    isManualOn
                      ? 'rgba(239, 68, 68, 0.16)'
                      : 'rgba(37, 99, 235, 0.18)'
                  }
                  stroke={isManualOn ? '#ef4444' : '#2563eb'}
                  strokeWidth={1.3}
                  pointerEvents="none"
                />
              )}
              <circle
                cx={cross.point.x}
                cy={cross.point.y}
                r={8}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredCrossingKey(key)}
                onMouseLeave={() =>
                  setHoveredCrossingKey((prev) => (prev === key ? null : prev))
                }
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onToggleManualJunction(cross.point);
                }}
              >
                <title>
                  {isManualOn
                    ? 'クリックで接続ドット (●) を解除（立体交差にする）'
                    : 'クリックで接続ドット (●) を追加（4方向接続にする）'}
                </title>
              </circle>
            </g>
          );
        })}

      {/* Active Wire Draft Preview (excluded from export) */}
      {draftPathD && (
        <g data-export-ignore="true" pointerEvents="none">
          <path
            d={draftPathD}
            fill="none"
            stroke="#2563eb"
            strokeWidth={WIRE_STROKE_WIDTH}
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {draftStartPoint &&
            (draftStartIsJunction ? (
              <g>
                <circle
                  cx={draftStartPoint.x}
                  cy={draftStartPoint.y}
                  r={JUNCTION_RADIUS + 3}
                  fill="rgba(37, 99, 235, 0.2)"
                  stroke="#2563eb"
                  strokeWidth={1.2}
                />
                <circle
                  cx={draftStartPoint.x}
                  cy={draftStartPoint.y}
                  r={JUNCTION_RADIUS}
                  fill="#000000"
                />
              </g>
            ) : (
              <circle
                cx={draftStartPoint.x}
                cy={draftStartPoint.y}
                r={4}
                fill="#2563eb"
              />
            ))}
          {draftEndJunctionPoint && (
            <g>
              <circle
                cx={draftEndJunctionPoint.x}
                cy={draftEndJunctionPoint.y}
                r={JUNCTION_RADIUS + 3.5}
                fill="rgba(16, 185, 129, 0.22)"
                stroke="#059669"
                strokeWidth={1.4}
              />
              <circle
                cx={draftEndJunctionPoint.x}
                cy={draftEndJunctionPoint.y}
                r={JUNCTION_RADIUS}
                fill="#000000"
              />
            </g>
          )}
          {activeWireDraft?.waypoints.map((wp, i) => (
            <circle
              key={`wp_${i}`}
              cx={wp.x}
              cy={wp.y}
              r={3}
              fill="#ffffff"
              stroke="#2563eb"
              strokeWidth={1.5}
            />
          ))}
        </g>
      )}
    </g>
  );
};
