import React from 'react';
import { DEFAULT_STROKE_WIDTH, THIN_STROKE_WIDTH } from '../../constants/grid';
import { FormattedSvgText } from './FormattedSvgText';
import type { BaseSymbolProps } from './PassiveSymbols';

const ActiveLabels: React.FC<BaseSymbolProps & { offsetY?: number }> = ({
  rotation,
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
  offsetY = 20,
}) => {
  const isVertical = rotation === 90 || rotation === 270;
  const hasLabel = showLabel && label.trim().length > 0;
  const hasValue = showValue && value.trim().length > 0;
  if (!hasLabel && !hasValue) return null;

  if (isVertical) {
    return (
      <g>
        {hasLabel && (
          <FormattedSvgText
            text={label}
            x={offsetY + 2}
            y={hasValue ? -4 : 4}
            textAnchor="start"
            fontFamily={fontFamily}
            fontSizePx={fontSizePx}
          />
        )}
        {hasValue && (
          <FormattedSvgText
            text={value}
            x={offsetY + 2}
            y={hasLabel ? fontSizePx * 0.9 + 1 : 4}
            textAnchor="start"
            fontFamily={fontFamily}
            fontSizePx={fontSizePx}
          />
        )}
      </g>
    );
  }

  return (
    <g>
      {hasLabel && (
        <FormattedSvgText
          text={label}
          x={0}
          y={-offsetY}
          textAnchor="middle"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
      {hasValue && (
        <FormattedSvgText
          text={value}
          x={0}
          y={offsetY + fontSizePx * 0.75}
          textAnchor="middle"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
    </g>
  );
};

/** Diode (pins at (-40, 0) anode and (+40, 0) cathode) */
export const DiodeSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-10}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={10}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="-10,-11 -10,11 10,0"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />
        <line
          x1={10}
          y1={-11}
          x2={10}
          y2={11}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      <ActiveLabels {...props} offsetY={18} />
    </g>
  );
};

/** Zener Diode (Diode with Z-bent cathode bar, pins at (-40, 0) and (+40, 0)) */
export const ZenerDiodeSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-10}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={10}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="-10,-11 -10,11 10,0"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />
        <path
          d="M 5.5 -14 L 10 -11 L 10 11 L 14.5 14"
          fill="none"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="miter"
        />
      </g>
      <ActiveLabels {...props} offsetY={19} />
    </g>
  );
};

/** LED (Diode + 2 outward light arrows, pins at (-40, 0) and (+40, 0)) */
export const LEDSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-10}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={10}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="-10,-11 -10,11 10,0"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />
        <line
          x1={10}
          y1={-11}
          x2={10}
          y2={11}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        {/* Arrow 1 */}
        <line
          x1={0}
          y1={-15}
          x2={10}
          y2={-25}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="10,-25 4.5,-23.5 8.5,-19.5"
          fill="#000000"
          stroke="#000000"
          strokeWidth={0.5}
        />
        {/* Arrow 2 */}
        <line
          x1={7}
          y1={-15}
          x2={17}
          y2={-25}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="17,-25 11.5,-23.5 15.5,-19.5"
          fill="#000000"
          stroke="#000000"
          strokeWidth={0.5}
        />
      </g>
      <ActiveLabels {...props} offsetY={26} />
    </g>
  );
};

/** SPST Switch (a-contact, pins at (-40, 0) and (+40, 0)) */
export const SwitchSPSTSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-16}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={16}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-14}
          y1={-1}
          x2={14}
          y2={-13}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <circle
          cx={-16}
          cy={0}
          r={2.8}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
        />
        <circle
          cx={16}
          cy={0}
          r={2.8}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
        />
      </g>
      <ActiveLabels {...props} offsetY={18} />
    </g>
  );
};

/** SPDT Switch (c-contact, COM at (-40, 0), throws at (40, -20) and (40, 20)) */
export const SwitchSPDTSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-16}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={16}
          y1={-20}
          x2={40}
          y2={-20}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={16}
          y1={20}
          x2={40}
          y2={20}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-14}
          y1={-1}
          x2={14}
          y2={-18}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <circle
          cx={-16}
          cy={0}
          r={2.8}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
        />
        <circle
          cx={16}
          cy={-20}
          r={2.8}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
        />
        <circle
          cx={16}
          cy={20}
          r={2.8}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
        />
      </g>
      <ActiveLabels {...props} offsetY={28} />
    </g>
  );
};

export interface TransistorSymbolProps extends BaseSymbolProps {
  variant: 'npn' | 'pnp' | 'photo';
  showCircle?: boolean;
}

/**
 * Bipolar & Photo Transistor symbols:
 * - NPN / PNP: B at (-40, 0), C at (20, -40), E at (20, 40)
 * - Phototransistor: C at (20, -40), E at (20, 40) + 2 incoming light arrows
 * Toggling showCircle only hides/shows the outer envelope circle without changing pin coordinates.
 */
export const TransistorSymbol: React.FC<TransistorSymbolProps> = ({
  variant,
  showCircle = true,
  rotation,
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
}) => {
  const hasLabel = showLabel && label.trim().length > 0;
  const hasValue = showValue && value.trim().length > 0;

  return (
    <g>
      <g transform={`rotate(${rotation})`}>
        {/* Optional outer envelope circle */}
        {showCircle && (
          <circle
            cx={6}
            cy={0}
            r={23}
            fill="#ffffff"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
          />
        )}

        {/* Base lead (NPN & PNP only) */}
        {variant !== 'photo' && (
          <line
            x1={-40}
            y1={0}
            x2={-4}
            y2={0}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
        )}

        {/* Base vertical bar */}
        <line
          x1={-4}
          y1={-13}
          x2={-4}
          y2={13}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH * 1.45}
          strokeLinecap="round"
        />

        {/* Collector diagonal + vertical lead to (20, -40) */}
        <line
          x1={-4}
          y1={-6}
          x2={20}
          y2={-20}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={20}
          y1={-20}
          x2={20}
          y2={-40}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />

        {/* Emitter diagonal + vertical lead to (20, 40) */}
        <line
          x1={-4}
          y1={6}
          x2={20}
          y2={20}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={20}
          y1={20}
          x2={20}
          y2={40}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />

        {/* Emitter Arrow */}
        {variant === 'pnp' ? (
          /* PNP: arrow pointing inward toward base (-4, 6) */
          <polygon
            points="1,9 9.5,9.5 6.5,15"
            fill="#000000"
            stroke="#000000"
            strokeWidth={0.6}
          />
        ) : (
          /* NPN & Phototransistor: arrow pointing outward toward emitter (20, 20) */
          <polygon
            points="17,18.2 8.5,17.7 11.5,12.2"
            fill="#000000"
            stroke="#000000"
            strokeWidth={0.6}
          />
        )}

        {/* Incoming light arrows for Phototransistor */}
        {variant === 'photo' && (
          <>
            <line
              x1={-36}
              y1={-17}
              x2={-21}
              y2={-7}
              stroke="#000000"
              strokeWidth={THIN_STROKE_WIDTH}
              strokeLinecap="round"
            />
            <polygon
              points="-21,-7 -26.5,-7.5 -23.5,-11.8"
              fill="#000000"
              stroke="#000000"
              strokeWidth={0.5}
            />
            <line
              x1={-36}
              y1={-4}
              x2={-21}
              y2={6}
              stroke="#000000"
              strokeWidth={THIN_STROKE_WIDTH}
              strokeLinecap="round"
            />
            <polygon
              points="-21,6 -26.5,5.5 -23.5,1.2"
              fill="#000000"
              stroke="#000000"
              strokeWidth={0.5}
            />
          </>
        )}
      </g>

      {/* Upright labels to the right of the transistor */}
      {(hasLabel || hasValue) && (
        <g>
          {hasLabel && (
            <FormattedSvgText
              text={label}
              x={33}
              y={hasValue ? -4 : 4}
              textAnchor="start"
              fontFamily={fontFamily}
              fontSizePx={fontSizePx}
            />
          )}
          {hasValue && (
            <FormattedSvgText
              text={value}
              x={33}
              y={hasLabel ? fontSizePx * 0.9 + 1 : 4}
              textAnchor="start"
              fontFamily={fontFamily}
              fontSizePx={fontSizePx}
            />
          )}
        </g>
      )}
    </g>
  );
};

export interface OpAmpSymbolProps extends BaseSymbolProps {
  showPowerPins?: boolean;
}

/**
 * Operational Amplifier (Op-Amp) triangle symbol:
 * - Non-inverting (+) at (-60, -20), Inverting (-) at (-60, 20), Output at (60, 0)
 * - Optional Vcc (0, -40) and Vee (0, 40) power supply pins
 */
export const OpAmpSymbol: React.FC<OpAmpSymbolProps> = ({
  showPowerPins = false,
  rotation,
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
}) => {
  const hasLabel = showLabel && label.trim().length > 0;
  const hasValue = showValue && value.trim().length > 0;
  const powerLabelSize = Math.max(8.5, fontSizePx * 0.72);

  return (
    <g>
      <g transform={`rotate(${rotation})`}>
        {/* Input leads */}
        <line
          x1={-60}
          y1={-20}
          x2={-34}
          y2={-20}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-60}
          y1={20}
          x2={-34}
          y2={20}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />

        {/* Output lead */}
        <line
          x1={34}
          y1={0}
          x2={60}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />

        {/* Optional Vcc / Vee power pins */}
        {showPowerPins && (
          <>
            <line
              x1={0}
              y1={-40}
              x2={0}
              y2={-17}
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinecap="round"
            />
            <line
              x1={0}
              y1={17}
              x2={0}
              y2={40}
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinecap="round"
            />
            <FormattedSvgText
              text="Vcc"
              x={5}
              y={-28}
              textAnchor="start"
              fontFamily={fontFamily}
              fontSizePx={powerLabelSize}
            />
            <FormattedSvgText
              text="Vee"
              x={5}
              y={35}
              textAnchor="start"
              fontFamily={fontFamily}
              fontSizePx={powerLabelSize}
            />
          </>
        )}

        {/* Triangular Op-Amp body */}
        <polygon
          points="-34,-34 -34,34 34,0"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />

        {/* Plus (+) sign at non-inverting input */}
        <line
          x1={-27}
          y1={-20}
          x2={-19}
          y2={-20}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-23}
          y1={-24}
          x2={-23}
          y2={-16}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />

        {/* Minus (-) sign at inverting input */}
        <line
          x1={-27}
          y1={20}
          x2={-19}
          y2={20}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>

      {hasLabel && (
        <FormattedSvgText
          text={label}
          x={-34}
          y={-38}
          textAnchor="start"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
      {hasValue && (
        <FormattedSvgText
          text={value}
          x={-34}
          y={46}
          textAnchor="start"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
    </g>
  );
};
