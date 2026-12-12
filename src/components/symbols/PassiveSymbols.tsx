import React from 'react';
import { DEFAULT_STROKE_WIDTH, THIN_STROKE_WIDTH } from '../../constants/grid';
import type { Rotation } from '../../types/circuit';
import { FormattedSvgText } from './FormattedSvgText';

export interface BaseSymbolProps {
  rotation: Rotation;
  label: string;
  value: string;
  showLabel?: boolean;
  showValue?: boolean;
  fontFamily: string;
  fontSizePx: number;
}

/** Helper to render upright label & value for 2-terminal horizontal components */
const HorizontalComponentLabels: React.FC<{
  rotation: Rotation;
  label: string;
  value: string;
  showLabel?: boolean;
  showValue?: boolean;
  fontFamily: string;
  fontSizePx: number;
  offsetY?: number;
}> = ({
  rotation,
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
  offsetY = 16,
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
          y={-(offsetY - 2)}
          textAnchor="middle"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
      {hasValue && (
        <FormattedSvgText
          text={value}
          x={0}
          y={offsetY + fontSizePx * 0.72}
          textAnchor="middle"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
    </g>
  );
};

/** New JIS Resistor (Rectangle only, pins at (-40, 0) and (+40, 0)) */
export const ResistorSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-20}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={20}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <rect
          x={-20}
          y={-8}
          width={40}
          height={16}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />
      </g>
      <HorizontalComponentLabels {...props} offsetY={16} />
    </g>
  );
};

/** Capacitor (Parallel plates, pins at (-40, 0) and (+40, 0)) */
export const CapacitorSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-5}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={5}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-5}
          y1={-14}
          x2={-5}
          y2={14}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={5}
          y1={-14}
          x2={5}
          y2={14}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      <HorizontalComponentLabels {...props} offsetY={20} />
    </g>
  );
};

/** 2-Terminal Variable Resistor (New JIS rectangle + diagonal arrow) */
export const VariableResistorSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-20}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={20}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <rect
          x={-20}
          y={-8}
          width={40}
          height={16}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />
        <line
          x1={-15}
          y1={15}
          x2={15}
          y2={-15}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="15,-15 9.5,-13.5 13.5,-9.5"
          fill="#000000"
          stroke="#000000"
          strokeWidth={0.5}
        />
      </g>
      <HorizontalComponentLabels {...props} offsetY={20} />
    </g>
  );
};

/** 3-Terminal Potentiometer (New JIS rectangle + top wiper arrow pin at (0, -40)) */
export const PotentiometerSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-20}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={20}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <rect
          x={-20}
          y={-8}
          width={40}
          height={16}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />
        {/* Wiper stem from (0, -40) down to top of resistor at (0, -8) */}
        <line
          x1={0}
          y1={-40}
          x2={0}
          y2={-11}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="0,-8 -4,-15 4,-15"
          fill="#000000"
          stroke="#000000"
          strokeWidth={0.5}
        />
      </g>
      <HorizontalComponentLabels {...props} offsetY={20} />
    </g>
  );
};

/** Polarized (Electrolytic) Capacitor — default 'standard' is New JIS (2 straight parallel plates + '+'), optional 'jis' is curved cathode plate + '+' */
export const PolarizedCapacitorSymbol: React.FC<
  BaseSymbolProps & { polarizedStyle?: 'standard' | 'jis' }
> = ({ polarizedStyle = 'standard', ...props }) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-5}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={5}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        {/* Positive straight plate */}
        <line
          x1={-5}
          y1={-14}
          x2={-5}
          y2={14}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        {/* Negative plate: New JIS straight parallel plate (default) or curved plate */}
        {polarizedStyle === 'jis' ? (
          <path
            d="M 7 -14 Q 2 0 7 14"
            fill="none"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
        ) : (
          <line
            x1={5}
            y1={-14}
            x2={5}
            y2={14}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
        )}
        {/* Plus polarity mark on positive side */}
        <line
          x1={-16}
          y1={-11}
          x2={-10}
          y2={-11}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-13}
          y1={-14}
          x2={-13}
          y2={-8}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      <HorizontalComponentLabels {...props} offsetY={20} />
    </g>
  );
};

/** Variable Capacitor (parallel plates + diagonal arrow) */
export const VariableCapacitorSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-5}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={5}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-5}
          y1={-14}
          x2={-5}
          y2={14}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={5}
          y1={-14}
          x2={5}
          y2={14}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={-15}
          y1={15}
          x2={15}
          y2={-15}
          stroke="#000000"
          strokeWidth={THIN_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <polygon
          points="15,-15 9.5,-13.5 13.5,-9.5"
          fill="#000000"
          stroke="#000000"
          strokeWidth={0.5}
        />
      </g>
      <HorizontalComponentLabels {...props} offsetY={20} />
    </g>
  );
};

/** Inductor / Coil (4 semicircular loops, pins at (-40, 0) and (+40, 0)) */
export const InductorSymbol: React.FC<BaseSymbolProps> = (props) => {
  return (
    <g>
      <g transform={`rotate(${props.rotation})`}>
        <line
          x1={-40}
          y1={0}
          x2={-24}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <path
          d="M -24 0 A 6 7.5 0 0 1 -12 0 A 6 7.5 0 0 1 0 0 A 6 7.5 0 0 1 12 0 A 6 7.5 0 0 1 24 0"
          fill="none"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        <line
          x1={24}
          y1={0}
          x2={40}
          y2={0}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
      </g>
      <HorizontalComponentLabels {...props} offsetY={16} />
    </g>
  );
};
