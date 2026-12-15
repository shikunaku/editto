import React from 'react';
import { DEFAULT_STROKE_WIDTH } from '../../constants/grid';
import type {
  CustomICNotchPosition,
  CustomICTemplate,
  Rotation,
} from '../../types/circuit';
import { getCustomICPinBoxes, rotatePoint } from '../../utils/geometry';
import { FormattedSvgText } from './FormattedSvgText';

function rotatePinSide(
  side: 'left' | 'right' | 'top' | 'bottom',
  rotation: Rotation
): 'left' | 'right' | 'top' | 'bottom' {
  const order: Array<'left' | 'top' | 'right' | 'bottom'> = [
    'left',
    'top',
    'right',
    'bottom',
  ];
  const idx = order.indexOf(side);
  const steps = ((rotation / 90) % 4 + 4) % 4;
  return order[(idx + steps) % 4];
}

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
  const pinNameSize = Math.max(8, Math.min(13.5, fontSizePx * 0.65));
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
            </g>
          );
        })}
      </g>

      {/* Upright Pin Name Labels (rendered outside rotate() so text is NEVER upside-down and stays clear of boxes/frames) */}
      {pinBoxes.map((box) => {
        if (!box.name) return null;
        const visualSide = rotatePinSide(box.side, rotation);
        // Anchor just inside the IC body edge (opposite the pin box) with clean padding when room permits,
        // or cleanly outside the pin box for narrow SIP/DIP packages so labels never overlap pin numbers or borders.
        const rotatedOuter = rotatePoint(box.outerPoint, rotation);
        const labelPad = 5;
        let lx = rotatedOuter.x;
        let ly = rotatedOuter.y + pinNameSize * 0.35;
        let anchor: 'start' | 'middle' | 'end' = 'middle';

        if (visualSide === 'left') {
          lx = rotatedOuter.x - labelPad;
          ly = rotatedOuter.y + pinNameSize * 0.35;
          anchor = 'end';
        } else if (visualSide === 'right') {
          lx = rotatedOuter.x + labelPad;
          ly = rotatedOuter.y + pinNameSize * 0.35;
          anchor = 'start';
        } else if (visualSide === 'top') {
          lx = rotatedOuter.x;
          ly = rotatedOuter.y - labelPad;
          anchor = 'middle';
        } else {
          lx = rotatedOuter.x;
          ly = rotatedOuter.y + pinNameSize + labelPad - 1;
          anchor = 'middle';
        }

        return (
          <FormattedSvgText
            key={`lbl_${box.pinId}`}
            text={box.name}
            x={lx}
            y={ly}
            textAnchor={anchor}
            fontFamily={fontFamily}
            fontSizePx={pinNameSize}
          />
        );
      })}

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
