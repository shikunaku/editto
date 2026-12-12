import React from 'react';
import { DEFAULT_STROKE_WIDTH } from '../../constants/grid';
import type {
  CustomICNotchPosition,
  CustomICTemplate,
  Rotation,
} from '../../types/circuit';
import { getCustomICPinBoxes } from '../../utils/geometry';
import { FormattedSvgText } from './FormattedSvgText';

interface CustomICBlockProps {
  template: CustomICTemplate;
  rotation: Rotation;
  label: string;
  value: string;
  showLabel?: boolean;
  showValue?: boolean;
  fontFamily: string;
  fontSizePx: number;
}

/**
 * DIP-style IC package frame with pin-number boxes along its border.
 * Supports vertical (left/right pins) and horizontal (top/bottom pins) orientations,
 * configurable notch placement (top / right / left / none), and dual snap points
 * (outer + inner edge of every pin box) for both external and internal equivalent circuits.
 */
export const CustomICBlock: React.FC<CustomICBlockProps> = ({
  template,
  rotation,
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
}) => {
  const halfW = template.bodyWidth / 2;
  const halfH = template.bodyHeight / 2;
  const orientation = template.orientation ?? 'vertical';
  const notch: CustomICNotchPosition =
    template.notchPosition ?? (orientation === 'horizontal' ? 'right' : 'top');
  const pinBoxes = getCustomICPinBoxes(template);
  const pinNumSize = Math.max(8.5, Math.min(11.5, fontSizePx * 0.72));
  const pinNameSize = Math.max(8, fontSizePx * 0.65);
  const notchR = 14;

  const renderNotch = () => {
    switch (notch) {
      case 'top':
        return (
          <path
            d={`M ${-notchR} ${-halfH} A ${notchR} ${notchR} 0 0 0 ${notchR} ${-halfH}`}
            fill="none"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH * 0.9}
          />
        );
      case 'right':
        return (
          <path
            d={`M ${halfW} ${-notchR} A ${notchR} ${notchR} 0 0 0 ${halfW} ${notchR}`}
            fill="none"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH * 0.9}
          />
        );
      case 'left':
        return (
          <path
            d={`M ${-halfW} ${-notchR} A ${notchR} ${notchR} 0 0 1 ${-halfW} ${notchR}`}
            fill="none"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH * 0.9}
          />
        );
      case 'none':
        return null;
    }
  };

  const titleParts = [
    showLabel && label.trim() ? label.trim() : '',
    showValue && value.trim() ? value.trim() : '',
  ].filter(Boolean);
  const headerText = titleParts.join(' ');

  return (
    <g>
      <g transform={`rotate(${rotation})`}>
        {/* Outer IC Package Frame (transparent fill so grid & internal gates remain visible) */}
        <rect
          x={-halfW}
          y={-halfH}
          width={template.bodyWidth}
          height={template.bodyHeight}
          fill="none"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />

        {/* Orientation Notch */}
        {renderNotch()}

        {/* Pin Number Boxes along the perimeter */}
        {pinBoxes.map((box) => {
          const cx = box.boxX + box.boxW / 2;
          const cy = box.boxY + box.boxH / 2;
          const showNum = template.showPinNumbers !== false;
          return (
            <g key={box.pinId}>
              <rect
                x={box.boxX}
                y={box.boxY}
                width={box.boxW}
                height={box.boxH}
                fill="#ffffff"
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH * 0.9}
                strokeLinejoin="miter"
              />
              {showNum && box.number && (
                <text
                  x={cx}
                  y={cy + pinNumSize * 0.35}
                  textAnchor="middle"
                  fill="#000000"
                  fontFamily={fontFamily}
                  fontSize={pinNumSize}
                  transform={`rotate(${-rotation}, ${cx}, ${cy})`}
                >
                  {box.number}
                </text>
              )}
              {box.name && (
                <FormattedSvgText
                  text={box.name}
                  x={
                    box.side === 'left'
                      ? box.boxX - 4
                      : box.side === 'right'
                        ? box.boxX + box.boxW + 4
                        : cx
                  }
                  y={
                    box.side === 'top'
                      ? box.boxY - 4
                      : box.side === 'bottom'
                        ? box.boxY + box.boxH + pinNameSize + 2
                        : cy + pinNameSize * 0.35
                  }
                  textAnchor={
                    box.side === 'left'
                      ? 'end'
                      : box.side === 'right'
                        ? 'start'
                        : 'middle'
                  }
                  fontFamily={fontFamily}
                  fontSizePx={pinNameSize}
                />
              )}
            </g>
          );
        })}
      </g>

      {/* Optional IC Reference / Model Header above the package */}
      {headerText && (
        <FormattedSvgText
          text={headerText}
          x={0}
          y={
            -(rotation === 90 || rotation === 270
              ? halfW + (orientation === 'vertical' ? 26 : 8)
              : halfH + (orientation === 'horizontal' ? 28 : 8))
          }
          textAnchor="middle"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
    </g>
  );
};
