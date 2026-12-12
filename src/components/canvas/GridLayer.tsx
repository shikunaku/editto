import React from 'react';
import { GRID_SIZE } from '../../constants/grid';

interface GridLayerProps {
  gridSize: number;
  showGrid: boolean;
  viewOriginX: number;
  viewOriginY: number;
  viewWidth: number;
  viewHeight: number;
}

/**
 * Always renders crisp 20px minor / 100px major grid lines (1 grid = 20px = 5mm),
 * and overlays subtle subdivision dots when 10px (2.5mm) or 5px (1.25mm) snap is active.
 * Marked with data-export-ignore="true" so it is always excluded from Word/SVG export.
 */
export const GridLayer: React.FC<GridLayerProps> = ({
  gridSize,
  showGrid,
  viewOriginX,
  viewOriginY,
  viewWidth,
  viewHeight,
}) => {
  if (!showGrid) return null;

  const baseSize = GRID_SIZE; // 20px
  const majorSize = baseSize * 5; // 100px
  const pad = majorSize * 2;

  // Build subtle subdivision dots inside each 20x20 cell for 10px or 5px snap modes
  const subDots: Array<{ cx: number; cy: number }> = [];
  if (gridSize === 10 || gridSize === 5) {
    for (let x = 0; x < baseSize; x += gridSize) {
      for (let y = 0; y < baseSize; y += gridSize) {
        if (x === 0 && y === 0) continue; // Skip main 20px line intersection
        subDots.push({ cx: x, cy: y });
      }
    }
  }

  return (
    <g data-export-ignore="true" pointerEvents="none">
      <defs>
        <pattern
          id="editto-grid-minor"
          width={baseSize}
          height={baseSize}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${baseSize} 0 L 0 0 0 ${baseSize}`}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={0.8}
          />
          {subDots.map((dot, idx) => (
            <circle
              key={idx}
              cx={dot.cx}
              cy={dot.cy}
              r={gridSize === 5 ? 0.7 : 0.95}
              fill="#cbd5e1"
            />
          ))}
        </pattern>
        <pattern
          id="editto-grid-major"
          width={majorSize}
          height={majorSize}
          patternUnits="userSpaceOnUse"
        >
          <rect width={majorSize} height={majorSize} fill="url(#editto-grid-minor)" />
          <path
            d={`M ${majorSize} 0 L 0 0 0 ${majorSize}`}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth={1.1}
          />
        </pattern>
      </defs>
      <rect
        x={viewOriginX - pad}
        y={viewOriginY - pad}
        width={viewWidth + pad * 2}
        height={viewHeight + pad * 2}
        fill="url(#editto-grid-major)"
      />
    </g>
  );
};
