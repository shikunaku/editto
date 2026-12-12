import React, { useMemo } from 'react';
import type { CircuitComponent, Point } from '../../types/circuit';
import {
  type Bounds,
  getAllAbsolutePins,
  getComponentWorldBounds,
  type ResolvedPin,
} from '../../utils/geometry';

interface SelectionLayerProps {
  components: CircuitComponent[];
  selectedIds: string[];
  marqueeRect: Bounds | null;
  hoveredPin: ResolvedPin | null;
  hoveredWirePoint: Point | null;
  isWiring: boolean;
  onStartResizeFrame: (componentId: string, e: React.MouseEvent) => void;
}

/**
 * Interactive overlay for single/multi-selection bounding boxes, IC frame resize handles,
 * right-drag marquee selection rectangle, and pin/wire snap highlight guides.
 * Completely excluded from Word/SVG export.
 */
export const SelectionLayer: React.FC<SelectionLayerProps> = ({
  components,
  selectedIds,
  marqueeRect,
  hoveredPin,
  hoveredWirePoint,
  isWiring,
  onStartResizeFrame,
}) => {
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedComponents = useMemo(
    () => components.filter((c) => selectedSet.has(c.id)),
    [components, selectedSet]
  );
  const allPins = useMemo(() => getAllAbsolutePins(components), [components]);

  return (
    <g data-export-ignore="true">
      {/* Selection outlines for all selected components */}
      {selectedComponents.map((comp) => {
        const bounds = getComponentWorldBounds(comp);
        const pad = comp.type === 'ic_frame' ? 4 : 6;
        const showResizeHandle =
          (comp.type === 'ic_frame' || comp.type === 'custom_ic') &&
          selectedIds.length === 1;

        return (
          <g key={`sel_${comp.id}`}>
            <rect
              x={bounds.minX - pad}
              y={bounds.minY - pad}
              width={bounds.width + pad * 2}
              height={bounds.height + pad * 2}
              fill="rgba(59, 130, 246, 0.05)"
              stroke="#2563eb"
              strokeWidth={1.4}
              strokeDasharray="4 3"
              rx={3}
              pointerEvents="none"
            />
            {showResizeHandle && (
              <rect
                x={bounds.maxX - 5}
                y={bounds.maxY - 5}
                width={10}
                height={10}
                fill="#ffffff"
                stroke="#2563eb"
                strokeWidth={2}
                rx={2}
                style={{ cursor: 'nwse-resize' }}
                onMouseDown={(e) => onStartResizeFrame(comp.id, e)}
              />
            )}
          </g>
        );
      })}

      {/* Subtle pin anchors (stronger while wiring) */}
      {allPins.map((rp) => {
        const isHovered =
          hoveredPin?.componentId === rp.componentId &&
          hoveredPin?.pin.id === rp.pin.id;
        return (
          <circle
            key={`pin_${rp.componentId}_${rp.pin.id}`}
            cx={rp.point.x}
            cy={rp.point.y}
            r={isHovered ? 6 : isWiring ? 3.5 : 2.2}
            fill={
              isHovered
                ? 'rgba(37, 99, 235, 0.22)'
                : isWiring
                  ? '#ffffff'
                  : 'rgba(37, 99, 235, 0.35)'
            }
            stroke={isHovered ? '#2563eb' : isWiring ? '#2563eb' : 'none'}
            strokeWidth={isHovered ? 2 : 1.2}
            pointerEvents="none"
          />
        );
      })}

      {/* Wire T-junction snap highlight */}
      {hoveredWirePoint && !hoveredPin && (
        <g pointerEvents="none">
          <circle
            cx={hoveredWirePoint.x}
            cy={hoveredWirePoint.y}
            r={6}
            fill="rgba(16, 185, 129, 0.22)"
            stroke="#059669"
            strokeWidth={1.8}
          />
          <circle
            cx={hoveredWirePoint.x}
            cy={hoveredWirePoint.y}
            r={2.5}
            fill="#059669"
          />
        </g>
      )}

      {/* Right-drag Marquee Selection Rectangle */}
      {marqueeRect && (
        <rect
          x={marqueeRect.minX}
          y={marqueeRect.minY}
          width={marqueeRect.width}
          height={marqueeRect.height}
          fill="rgba(59, 130, 246, 0.1)"
          stroke="#3b82f6"
          strokeWidth={1.2}
          strokeDasharray="4 4"
          pointerEvents="none"
        />
      )}
    </g>
  );
};
