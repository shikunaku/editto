import React from 'react';
import { DEFAULT_STROKE_WIDTH } from '../../constants/grid';
import type { ICFrameData } from '../../types/circuit';
import { FormattedSvgText } from './FormattedSvgText';

interface ICInternalFrameProps {
  frameData: ICFrameData;
  label: string;
  value: string;
  showLabel?: boolean;
  showValue?: boolean;
  fontFamily: string;
  fontSizePx: number;
}

/**
 * Resizable dashed / dash-dot rectangular frame for drawing IC internal equivalent circuits.
 * Origin is top-left (0, 0) so resizing extends cleanly right & down on the 20px grid.
 */
export const ICInternalFrame: React.FC<ICInternalFrameProps> = ({
  frameData,
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
}) => {
  const dashArray = frameData.lineStyle === 'dash-dot' ? '12 4 2 4' : '8 5';
  const titleParts = [
    showLabel && label.trim() ? label.trim() : '',
    showValue && value.trim() ? value.trim() : '',
  ].filter(Boolean);
  const titleText = titleParts.join(' ');

  return (
    <g>
      <rect
        x={0}
        y={0}
        width={frameData.width}
        height={frameData.height}
        fill="none"
        stroke="#000000"
        strokeWidth={DEFAULT_STROKE_WIDTH * 0.9}
        strokeDasharray={dashArray}
      />
      {titleText && (
        <text
          x={4}
          y={-7}
          textAnchor="start"
          fill="#000000"
          fontFamily={fontFamily}
          fontSize={fontSizePx}
        >
          {titleText}
        </text>
      )}
    </g>
  );
};

interface ICTerminalProps {
  label: string;
  value: string;
  showLabel?: boolean;
  showValue?: boolean;
  fontFamily: string;
  fontSizePx: number;
}

/**
 * External terminal symbol (○) placed on an IC internal frame boundary to relay
 * external and internal wiring. Single pin at (0, 0).
 */
export const ICTerminalSymbol: React.FC<ICTerminalProps> = ({
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
}) => {
  const textParts = [
    showLabel && label.trim() ? label.trim() : '',
    showValue && value.trim() ? value.trim() : '',
  ].filter(Boolean);
  const caption = textParts.join(' ');

  return (
    <g>
      <circle
        cx={0}
        cy={0}
        r={5}
        fill="#ffffff"
        stroke="#000000"
        strokeWidth={DEFAULT_STROKE_WIDTH}
      />
      {caption && (
        <FormattedSvgText
          text={caption}
          x={0}
          y={-11}
          textAnchor="middle"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx * 0.88}
        />
      )}
    </g>
  );
};
