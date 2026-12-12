import React from 'react';
import { DEFAULT_STROKE_WIDTH, THIN_STROKE_WIDTH } from '../../constants/grid';
import { FormattedSvgText } from './FormattedSvgText';
import type { BaseSymbolProps } from './PassiveSymbols';

const VerticalSourceLabels: React.FC<BaseSymbolProps & { offsetX?: number }> = ({
  rotation,
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
  offsetX = 24,
}) => {
  const isHorizontal = rotation === 90 || rotation === 270;
  const hasLabel = showLabel && label.trim().length > 0;
  const hasValue = showValue && value.trim().length > 0;
  if (!hasLabel && !hasValue) return null;

  if (isHorizontal) {
    return (
      <g>
        {hasLabel && (
          <FormattedSvgText
            text={label}
            x={0}
            y={-(offsetX - 2)}
            textAnchor="middle"
            fontFamily={fontFamily}
            fontSizePx={fontSizePx}
          />
        )}
        {hasValue && (
          <FormattedSvgText
            text={value}
            x={0}
            y={offsetX + fontSizePx * 0.7}
            textAnchor="middle"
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
          x={offsetX}
          y={hasValue ? -4 : 4}
          textAnchor="start"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
      {hasValue && (
        <FormattedSvgText
          text={value}
          x={offsetX}
          y={hasLabel ? fontSizePx * 0.9 + 1 : 4}
          textAnchor="start"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
    </g>
  );
};

/** DC Power Source (pins at (0, -40) positive and (0, +40) negative) */
export const DCSourceSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={0}
          y1={-40}
          x2={0}
          y2={-5}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={0}
          y1={5}
          x2={0}
          y2={40}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-16}
          y1={-5}
          x2={16}
          y2={-5}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-9}
          y1={5}
          x2={9}
          y2={5}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH * 1.7}
          strokeLinecap="round"
        />
        <line
          x1={-14}
          y1={-13}
          x2={-8}
          y2={-13}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-11}
          y1={-16}
          x2={-11}
          y2={-10}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      <VerticalSourceLabels {...props} offsetX={22} />
    </g>
  );
};

/** AC Power Source (circle with sine wave ~, pins at (0, -40) and (0, +40)) */
export const ACSourceSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={0}
          y1={-40}
          x2={0}
          y2={-18}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={0}
          y1={18}
          x2={0}
          y2={40}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <circle
          cx={0}
          cy={0}
          r={18}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
        />
        <path
          d="M -10 0 Q -5 -9 0 0 T 10 0"
          fill="none"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      <VerticalSourceLabels {...props} offsetX={24} />
    </g>
  );
};

/** Ground (3-bar type, single pin at (0, -20)) */
export const GNDSymbol: React.FC<BaseSymbolProps> = (props) => {
  const showText = props.showLabel && props.label.trim().length > 0;
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={0}
          y1={-20}
          x2={0}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-14}
          y1={0}
          x2={14}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-9}
          y1={5}
          x2={9}
          y2={5}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-4}
          y1={10}
          x2={4}
          y2={10}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      {showText && (
        <FormattedSvgText
          text={props.label}
          x={0}
          y={24}
          textAnchor="middle"
          fontFamily={props.fontFamily}
          fontSizePx={props.fontSizePx * 0.88}
        />
      )}
    </g>
  );
};

/** Ground (4-diagonal-slash chassis/earth type, single pin at (0, -20)) */
export const GNDSlashSymbol: React.FC<BaseSymbolProps> = (props) => {
  const showText = props.showLabel && props.label.trim().length > 0;
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={0}
          y1={-20}
          x2={0}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-15}
          y1={0}
          x2={15}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-12}
          y1={0}
          x2={-17}
          y2={11}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-4}
          y1={0}
          x2={-9}
          y2={11}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={4}
          y1={0}
          x2={-1}
          y2={11}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={12}
          y1={0}
          x2={7}
          y2={11}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      {showText && (
        <FormattedSvgText
          text={props.label}
          x={0}
          y={25}
          textAnchor="middle"
          fontFamily={props.fontFamily}
          fontSizePx={props.fontSizePx * 0.88}
        />
      )}
    </g>
  );
};

/** Standalone Connection Terminal Dot (●, single pin at (0, 0)) */
export const NodeDotSymbol: React.FC<BaseSymbolProps> = (props) => {
  const showText = props.showLabel && props.label.trim().length > 0;
  return (
    <g>
      <circle
        cx={0}
        cy={0}
        r={3.8}
        fill="#000000"
        stroke="none"
      />
      {showText && (
        <FormattedSvgText
          text={props.label}
          x={0}
          y={-9}
          textAnchor="middle"
          fontFamily={props.fontFamily}
          fontSizePx={props.fontSizePx * 0.9}
        />
      )}
    </g>
  );
};

/** Voltmeter (V) / Ammeter (A) 2-terminal circular instrument with optional DC (—) / AC (~) mark */
export const MeterSymbol: React.FC<
  BaseSymbolProps & { meterKind: 'V' | 'A'; meterMode?: 'none' | 'dc' | 'ac' }
> = ({ meterKind, meterMode = 'none', ...props }) => {
  const hasLabel = props.showLabel && props.label.trim().length > 0;
  const hasValue = props.showValue && props.value.trim().length > 0;
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-18}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={18}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <circle
          cx={0}
          cy={0}
          r={18}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
        />
        {/* Keep meter letter & DC/AC mark upright regardless of component rotation */}
        <g transform={`rotate(${-props.rotation})`}>
          <text
            x={0}
            y={meterMode === 'none' ? 5 : 2}
            textAnchor="middle"
            fill="#000000"
            fontFamily={props.fontFamily}
            fontSize={props.fontSizePx * 1.05}
            fontWeight="600"
          >
            {meterKind}
          </text>
          {meterMode === 'dc' && (
            <line
              x1={-7}
              y1={8.5}
              x2={7}
              y2={8.5}
              stroke="#000000"
              strokeWidth={THIN_STROKE_WIDTH}
              strokeLinecap="round"
            />
          )}
          {meterMode === 'ac' && (
            <path
              d="M -7 9 Q -3.5 5 0 9 T 7 9"
              fill="none"
              stroke="#000000"
              strokeWidth={THIN_STROKE_WIDTH}
              strokeLinecap="round"
            />
          )}
        </g>
      </g>

      {hasLabel && (
        <FormattedSvgText
          text={props.label}
          x={0}
          y={-23}
          textAnchor="middle"
          fontFamily={props.fontFamily}
          fontSizePx={props.fontSizePx * 0.9}
        />
      )}
      {hasValue && (
        <FormattedSvgText
          text={props.value}
          x={0}
          y={23 + props.fontSizePx * 0.78}
          textAnchor="middle"
          fontFamily={props.fontFamily}
          fontSizePx={props.fontSizePx * 0.9}
        />
      )}
    </g>
  );
};

/** Oscilloscope Probe / Observation Terminal (1-pin at (0, 20), displays CH1 / CH2 etc.) */
export const OscProbeSymbol: React.FC<BaseSymbolProps> = (props) => {
  const showText = props.showLabel && props.label.trim().length > 0;
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={0}
          y1={20}
          x2={0}
          y2={6}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="0,12 -3.5,5 3.5,5"
          fill="#000000"
          stroke="#000000"
          strokeWidth={0.5}
        />
        <circle
          cx={0}
          cy={-2}
          r={8}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
        />
        <path
          d="M -4 -2 Q -2 -6 0 -2 T 4 -2"
          fill="none"
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      {showText && (
        <FormattedSvgText
          text={props.label}
          x={0}
          y={-15}
          textAnchor="middle"
          fontFamily={props.fontFamily}
          fontSizePx={props.fontSizePx * 0.92}
        />
      )}
    </g>
  );
};

/** Power Supply Port Symbol (1-pin at (0, 20) with T-bar + editable Vcc / +5V label) */
export const PowerPortSymbol: React.FC<BaseSymbolProps> = (props) => {
  const showText = props.showLabel && props.label.trim().length > 0;
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={0}
          y1={20}
          x2={0}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-12}
          y1={0}
          x2={12}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH * 1.15}
          strokeLinecap="round"
        />
      </g>
      {showText && (
        <FormattedSvgText
          text={props.label}
          x={0}
          y={-7}
          textAnchor="middle"
          fontFamily={props.fontFamily}
          fontSizePx={props.fontSizePx}
          italic
        />
      )}
    </g>
  );
};
