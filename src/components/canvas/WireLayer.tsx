import React, { useMemo } from 'react';
import { JUNCTION_RADIUS, WIRE_STROKE_WIDTH } from '../../constants/grid';
import type { ActiveWireDraft } from '../../store/useCircuitStore';
import type { CircuitComponent, Point, Wire } from '../../types/circuit';
import {
  computeDraftSegmentPoints,
  computeJunctionPoints,
  getWirePolyline,
  polylineToSvgPath,
  simplifyOrthogonalPolyline,
} from '../../utils/router';

interface WireLayerProps {
  wires: Wire[];
  components: CircuitComponent[];
  selectedIds: string[];
  activeWireDraft: ActiveWireDraft | null;
  draftDiagonal: boolean;
  cursorWorldPoint: Point | null;
  onSelectWire: (wireId: string, e: React.MouseEvent) => void;
}

/**
 * Renders all committed orthogonal wires, automatic T-junction dots (●),
 * and the interactive live preview while drafting a new wire.
 */
export const WireLayer: React.FC<WireLayerProps> = ({
  wires,
  components,
  selectedIds,
  activeWireDraft,
  draftDiagonal,
  cursorWorldPoint,
  onSelectWire,
}) => {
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
    () => computeJunctionPoints(wires, components),
    [wires, components]
  );

  const draftPathD = useMemo(() => {
    if (!activeWireDraft || !cursorWorldPoint) return null;
    const basePts = [activeWireDraft.fromPoint, ...activeWireDraft.waypoints];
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
      preferHorizontal
    );
    return polylineToSvgPath(simplifyOrthogonalPolyline([...basePts, ...nextSeg]));
  }, [activeWireDraft, cursorWorldPoint, draftDiagonal]);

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

      {/* Automatic T-Junction Dots (●) */}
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
          {activeWireDraft && (
            <circle
              cx={activeWireDraft.fromPoint.x}
              cy={activeWireDraft.fromPoint.y}
              r={4}
              fill="#2563eb"
            />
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
