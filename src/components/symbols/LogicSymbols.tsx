import React from 'react';
import { DEFAULT_STROKE_WIDTH, THIN_STROKE_WIDTH } from '../../constants/grid';
import type { FlipFlopConfig } from '../../types/circuit';
import { getLogicGateInputYs } from '../../utils/geometry';
import { FormattedSvgText } from './FormattedSvgText';
import type { BaseSymbolProps } from './PassiveSymbols';

export type LogicGateKind =
  | 'and'
  | 'or'
  | 'not'
  | 'nand'
  | 'nor'
  | 'xor'
  | 'schmitt_not'
  | 'neg_and';
export type LogicGateStyle = 'mil' | 'jis';

interface LogicSymbolProps extends BaseSymbolProps {
  kind: LogicGateKind;
  style: LogicGateStyle;
  inputCount?: 2 | 3 | 4;
}

const GateLabel: React.FC<{
  label: string;
  value: string;
  showLabel?: boolean;
  showValue?: boolean;
  fontFamily: string;
  fontSizePx: number;
  offsetY: number;
}> = ({
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
  offsetY,
}) => {
  const hasLabel = showLabel && label.trim().length > 0;
  const hasValue = showValue && value.trim().length > 0;
  if (!hasLabel && !hasValue) return null;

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
          y={offsetY + fontSizePx * 0.85}
          textAnchor="middle"
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      )}
    </g>
  );
};

export const LogicGateSymbol: React.FC<LogicSymbolProps> = ({
  kind,
  style,
  inputCount = 2,
  rotation,
  label,
  value,
  showLabel,
  showValue,
  fontFamily,
  fontSizePx,
}) => {
  const isSingleInput = kind === 'not' || kind === 'schmitt_not';
  const hasOutputBubble =
    kind === 'not' || kind === 'nand' || kind === 'nor' || kind === 'schmitt_not';
  const inputYs = isSingleInput ? [0] : getLogicGateInputYs(inputCount);
  const isTall = !isSingleInput && inputCount === 4;

  // Schmitt-Trigger Inverter (Triangle + Hysteresis symbol + Output negation bubble)
  if (kind === 'schmitt_not') {
    return (
      <g>
        <g transform={`rotate(${rotation})`}>
          <line
            x1={-60}
            y1={0}
            x2={-24}
            y2={0}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
          <polygon
            points="-24,-20 -24,20 22,0"
            fill="#ffffff"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinejoin="miter"
          />
          {/* Hysteresis symbol inside triangle */}
          <path
            d="M -18 6 L -8 6 L -5 -6 L 2 -6 M -14 6 L -11 -6 L -5 -6"
            fill="none"
            stroke="#000000"
            strokeWidth={THIN_STROKE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx={26.5}
            cy={0}
            r={4.5}
            fill="#ffffff"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
          />
          <line
            x1={31}
            y1={0}
            x2={60}
            y2={0}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
        </g>
        <GateLabel
          label={label}
          value={value}
          showLabel={showLabel}
          showValue={showValue}
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
          offsetY={26}
        />
      </g>
    );
  }

  // Negative-input AND gate (MIL D-shape with negation bubbles on input leads)
  if (kind === 'neg_and') {
    const halfH = isTall ? 48 : 28;
    const arcR = halfH;
    const bodyRightX = isTall ? 32 : 28;
    const arcStartX = bodyRightX - arcR;
    return (
      <g>
        <g transform={`rotate(${rotation})`}>
          {inputYs.map((y, idx) => (
            <g key={idx}>
              <line
                x1={-60}
                y1={y}
                x2={-39}
                y2={y}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              <circle
                cx={-34.5}
                cy={y}
                r={4.5}
                fill="#ffffff"
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
              />
            </g>
          ))}
          <path
            d={`M -30 ${-halfH} L ${arcStartX} ${-halfH} A ${arcR} ${arcR} 0 0 1 ${arcStartX} ${halfH} L -30 ${halfH} Z`}
            fill="#ffffff"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinejoin="miter"
          />
          <line
            x1={bodyRightX}
            y1={0}
            x2={60}
            y2={0}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
        </g>
        <GateLabel
          label={label}
          value={value}
          showLabel={showLabel}
          showValue={showValue}
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
          offsetY={halfH + 8}
        />
      </g>
    );
  }

  // New JIS Rectangular Logic Gates (2 / 3 / 4 input support)
  if (style === 'jis') {
    const jisText =
      kind === 'and' || kind === 'nand'
        ? '&'
        : kind === 'or' || kind === 'nor'
          ? '≥1'
          : kind === 'xor'
            ? '=1'
            : '1';

    const boxX = isSingleInput ? -24 : -30;
    const boxHalfH = isSingleInput ? 20 : isTall ? 50 : 30;
    const boxW = isSingleInput ? 48 : 60;
    const boxH = boxHalfH * 2;
    const rightEdge = boxX + boxW;
    const bubbleCx = rightEdge + 4.5;
    const outStartX = hasOutputBubble ? rightEdge + 9 : rightEdge;

    return (
      <g>
        <g transform={`rotate(${rotation})`}>
          {inputYs.map((y, idx) => (
            <line
              key={idx}
              x1={-60}
              y1={y}
              x2={boxX}
              y2={y}
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinecap="round"
            />
          ))}

          <line
            x1={outStartX}
            y1={0}
            x2={60}
            y2={0}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />

          <rect
            x={boxX}
            y={-boxHalfH}
            width={boxW}
            height={boxH}
            fill="#ffffff"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinejoin="miter"
          />

          {hasOutputBubble && (
            <circle
              cx={bubbleCx}
              cy={0}
              r={4.5}
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
            />
          )}

          <text
            x={0}
            y={isSingleInput ? 5 : -boxHalfH + 22}
            textAnchor="middle"
            fill="#000000"
            fontFamily={fontFamily}
            fontSize={fontSizePx * 1.05}
            transform={`rotate(${-rotation}, 0, ${isSingleInput ? 0 : -boxHalfH + 17})`}
          >
            {jisText}
          </text>
        </g>

        <GateLabel
          label={label}
          value={value}
          showLabel={showLabel}
          showValue={showValue}
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
          offsetY={boxHalfH + 8}
        />
      </g>
    );
  }

  // MIL Standard Logic Gate Symbols (2 / 3 / 4 input support)
  const halfH = isTall ? 48 : 28;
  const andRightX = isTall ? 32 : 28;
  const andArcStartX = andRightX - halfH;

  return (
    <g>
      <g transform={`rotate(${rotation})`}>
        {kind === 'not' ? (
          <>
            <line
              x1={-60}
              y1={0}
              x2={-22}
              y2={0}
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinecap="round"
            />
            <polygon
              points="-22,-18 -22,18 20,0"
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinejoin="miter"
            />
            <circle
              cx={25}
              cy={0}
              r={4.5}
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
            />
            <line
              x1={29.5}
              y1={0}
              x2={60}
              y2={0}
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinecap="round"
            />
          </>
        ) : kind === 'and' || kind === 'nand' ? (
          <>
            {inputYs.map((y, idx) => (
              <line
                key={idx}
                x1={-60}
                y1={y}
                x2={-30}
                y2={y}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
            ))}
            <path
              d={`M -30 ${-halfH} L ${andArcStartX} ${-halfH} A ${halfH} ${halfH} 0 0 1 ${andArcStartX} ${halfH} L -30 ${halfH} Z`}
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinejoin="miter"
            />
            {hasOutputBubble && (
              <circle
                cx={andRightX + 5}
                cy={0}
                r={4.5}
                fill="#ffffff"
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
              />
            )}
            <line
              x1={hasOutputBubble ? andRightX + 9.5 : andRightX}
              y1={0}
              x2={60}
              y2={0}
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinecap="round"
            />
          </>
        ) : (
          // OR / NOR / XOR
          <>
            {inputYs.map((y, idx) => {
              // Extend input leads slightly into the concave back curve of the OR gate
              const ratio = Math.abs(y) / halfH;
              const curveInset = Math.round((1 - ratio * ratio) * 8);
              const endX = kind === 'xor' ? -29 + Math.round(curveInset * 0.4) : -29 + curveInset;
              return (
                <line
                  key={idx}
                  x1={-60}
                  y1={y}
                  x2={endX}
                  y2={y}
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                  strokeLinecap="round"
                />
              );
            })}
            {kind === 'xor' && (
              <path
                d={`M -36 ${-halfH} Q -22 0 -36 ${halfH}`}
                fill="none"
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
            )}
            <path
              d={`M -30 ${-halfH} L -10 ${-halfH} Q 16 ${-halfH + 2} 30 0 Q 16 ${halfH - 2} -10 ${halfH} L -30 ${halfH} Q -16 0 -30 ${-halfH} Z`}
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinejoin="round"
            />
            {hasOutputBubble && (
              <circle
                cx={35}
                cy={0}
                r={4.5}
                fill="#ffffff"
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
              />
            )}
            <line
              x1={hasOutputBubble ? 39.5 : 30}
              y1={0}
              x2={60}
              y2={0}
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinecap="round"
            />
          </>
        )}
      </g>

      <GateLabel
        label={label}
        value={value}
        showLabel={showLabel}
        showValue={showValue}
        fontFamily={fontFamily}
        fontSizePx={fontSizePx}
        offsetY={kind === 'not' ? 24 : halfH + 8}
      />
    </g>
  );
};

export interface FlipFlopSymbolProps extends BaseSymbolProps {
  ffKind: 'rs' | 'd' | 't' | 'jk';
  ffConfig: FlipFlopConfig;
  pinSuffix?: string;
}

/** Format a pin label with an optional batch subscript suffix (e.g. "J" + "0" -> "J_{0}") */
function formatPinLabel(base: string, suffix?: string): string {
  const trimmed = suffix?.trim();
  if (!trimmed) return base;
  return `${base}_{${trimmed}}`;
}

/**
 * Configurable Flip-Flop Block (RS-FF, D-FF, T-FF, JK-FF)
 * Supports dynamic ON/OFF & polarity toggles for Cp (rising ▷ / falling ○▷),
 * PR (Preset), CLR (Clear/Reset), Q̄, and batch pin subscript suffix.
 */
export const FlipFlopSymbol: React.FC<FlipFlopSymbolProps> = ({
  ffKind,
  ffConfig,
  pinSuffix,
  rotation,
  label,
  value,
  showLabel = true,
  showValue = true,
  fontFamily,
  fontSizePx,
}) => {
  const innerFontSize = Math.max(9.5, Math.min(17.5, fontSizePx * 0.78));
  const hasLabel = showLabel && label.trim().length > 0;
  const hasValue = showValue && value.trim().length > 0;
  const pinText = (base: string) => formatPinLabel(base, pinSuffix);

  // JK-FF with top clock (74LS76 IC internal layout: J/PR/Q left, Cp top, K/CLR/Q̄ right)
  if (ffKind === 'jk' && ffConfig.clockPosition === 'top') {
    return (
      <g>
        <g transform={`rotate(${rotation})`}>
          {/* J lead */}
          <line
            x1={-60}
            y1={-20}
            x2={-40}
            y2={-20}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
          {/* Optional PR lead (left middle) */}
          {ffConfig.showPreset && (
            <>
              <line
                x1={-60}
                y1={0}
                x2={ffConfig.presetInverted ? -49 : -40}
                y2={0}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.presetInverted && (
                <circle
                  cx={-44.5}
                  cy={0}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          )}
          {/* Q lead (left bottom) */}
          <line
            x1={-60}
            y1={20}
            x2={-40}
            y2={20}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />

          {/* Optional Cp lead (top center) */}
          {ffConfig.showClock && (
            <>
              <line
                x1={0}
                y1={-60}
                x2={0}
                y2={ffConfig.clockFallingEdge ? -49 : -40}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.clockFallingEdge && (
                <circle
                  cx={0}
                  cy={-44.5}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          )}

          {/* K lead */}
          <line
            x1={40}
            y1={-20}
            x2={60}
            y2={-20}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
          {/* Optional CLR lead (right middle) */}
          {ffConfig.showClear && (
            <>
              <line
                x1={ffConfig.clearInverted ? 49 : 40}
                y1={0}
                x2={60}
                y2={0}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.clearInverted && (
                <circle
                  cx={44.5}
                  cy={0}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          )}
          {/* Optional Q̄ lead */}
          {ffConfig.showQBar !== false && (
            <line
              x1={40}
              y1={20}
              x2={60}
              y2={20}
              stroke="#000000"
              strokeWidth={DEFAULT_STROKE_WIDTH}
              strokeLinecap="round"
            />
          )}

          {/* Body */}
          <rect
            x={-40}
            y={-40}
            width={80}
            height={80}
            fill="#ffffff"
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinejoin="miter"
          />

          {/* Clock edge triangle */}
          {ffConfig.showClock && (
            <polyline
              points="-5,-40 0,-33 5,-40"
              fill="none"
              stroke="#000000"
              strokeWidth={THIN_STROKE_WIDTH}
              strokeLinejoin="miter"
            />
          )}

          {/* Labels */}
          <FormattedSvgText text={pinText('J')} x={-35} y={-16} textAnchor="start" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
          {ffConfig.showPreset && (
            <FormattedSvgText text={pinText('PR')} x={-35} y={4} textAnchor="start" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
          )}
          <FormattedSvgText text={pinText('Q')} x={-35} y={24} textAnchor="start" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
          {ffConfig.showClock && (
            <FormattedSvgText text={pinText('Cp')} x={0} y={-21} textAnchor="middle" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
          )}
          <FormattedSvgText text={pinText('K')} x={35} y={-16} textAnchor="end" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
          {ffConfig.showClear && (
            <FormattedSvgText text={pinText('CLR')} x={35} y={4} textAnchor="end" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
          )}
          {ffConfig.showQBar !== false && (
            <FormattedSvgText text={pinText('~Q')} x={35} y={24} textAnchor="end" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
          )}
        </g>

        {hasLabel && (
          <FormattedSvgText text={label} x={-40} y={-46} textAnchor="start" fontFamily={fontFamily} fontSizePx={fontSizePx * 0.9} />
        )}
        {hasValue && (
          <FormattedSvgText text={value} x={0} y={54} textAnchor="middle" fontFamily={fontFamily} fontSizePx={fontSizePx * 0.9} />
        )}
      </g>
    );
  }

  // Standard left-clock layout (RS-FF, D-FF, T-FF, JK-FF standard) & top-clock D/T-FF
  const isTopClockDT = (ffKind === 'd' || ffKind === 't') && ffConfig.clockPosition === 'top';
  const cpY = ffKind === 'rs' || ffKind === 'jk' ? 0 : 20;
  const topInputLabel =
    ffKind === 'rs' ? 'S' : ffKind === 'jk' ? 'J' : ffKind === 'd' ? 'D' : 'T';
  const bottomInputLabel = ffKind === 'rs' ? 'R' : ffKind === 'jk' ? 'K' : null;

  return (
    <g>
      <g transform={`rotate(${rotation})`}>
        {/* Top-left input (S / J / D / T) */}
        <line
          x1={-60}
          y1={-20}
          x2={-40}
          y2={-20}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />

        {/* Bottom-left input (R for RS-FF, K for JK-FF) */}
        {bottomInputLabel && (
          <line
            x1={-60}
            y1={20}
            x2={-40}
            y2={20}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
        )}

        {/* Optional Cp clock lead (left edge or top center for top-clock D/T-FF) */}
        {ffConfig.showClock &&
          (isTopClockDT ? (
            <>
              <line
                x1={0}
                y1={-60}
                x2={0}
                y2={ffConfig.clockFallingEdge ? -49 : -40}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.clockFallingEdge && (
                <circle
                  cx={0}
                  cy={-44.5}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          ) : (
            <>
              <line
                x1={-60}
                y1={cpY}
                x2={ffConfig.clockFallingEdge ? -49 : -40}
                y2={cpY}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.clockFallingEdge && (
                <circle
                  cx={-44.5}
                  cy={cpY}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          ))}

        {/* Right outputs: Q (-20) & optional Q̄ (+20) */}
        <line
          x1={40}
          y1={-20}
          x2={60}
          y2={-20}
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinecap="round"
        />
        {ffConfig.showQBar !== false && (
          <line
            x1={40}
            y1={20}
            x2={60}
            y2={20}
            stroke="#000000"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
          />
        )}

        {/* Optional PR lead (top center in standard layout, or left middle in top-clock D/T) */}
        {ffConfig.showPreset &&
          (isTopClockDT ? (
            <>
              <line
                x1={-60}
                y1={0}
                x2={ffConfig.presetInverted ? -49 : -40}
                y2={0}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.presetInverted && (
                <circle
                  cx={-44.5}
                  cy={0}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          ) : (
            <>
              <line
                x1={0}
                y1={-60}
                x2={0}
                y2={ffConfig.presetInverted ? -49 : -40}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.presetInverted && (
                <circle
                  cx={0}
                  cy={-44.5}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          ))}

        {/* Optional CLR lead (bottom center in standard layout, or right middle in top-clock D/T) */}
        {ffConfig.showClear &&
          (isTopClockDT ? (
            <>
              <line
                x1={ffConfig.clearInverted ? 49 : 40}
                y1={0}
                x2={60}
                y2={0}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.clearInverted && (
                <circle
                  cx={44.5}
                  cy={0}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          ) : (
            <>
              <line
                x1={0}
                y1={ffConfig.clearInverted ? 49 : 40}
                x2={0}
                y2={60}
                stroke="#000000"
                strokeWidth={DEFAULT_STROKE_WIDTH}
                strokeLinecap="round"
              />
              {ffConfig.clearInverted && (
                <circle
                  cx={0}
                  cy={44.5}
                  r={4.2}
                  fill="#ffffff"
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />
              )}
            </>
          ))}

        {/* 80x80 Block Body */}
        <rect
          x={-40}
          y={-40}
          width={80}
          height={80}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={DEFAULT_STROKE_WIDTH}
          strokeLinejoin="miter"
        />

        {/* Clock edge-trigger triangle */}
        {ffConfig.showClock &&
          (isTopClockDT ? (
            <polyline
              points="-5,-40 0,-33 5,-40"
              fill="none"
              stroke="#000000"
              strokeWidth={THIN_STROKE_WIDTH}
              strokeLinejoin="miter"
            />
          ) : (
            <polyline
              points={`-40,${cpY - 5} -33,${cpY} -40,${cpY + 5}`}
              fill="none"
              stroke="#000000"
              strokeWidth={THIN_STROKE_WIDTH}
              strokeLinejoin="miter"
            />
          ))}

        {/* Internal Pin Labels */}
        <FormattedSvgText text={pinText(topInputLabel)} x={-35} y={-16} textAnchor="start" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
        {bottomInputLabel && (
          <FormattedSvgText text={pinText(bottomInputLabel)} x={-35} y={24} textAnchor="start" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
        )}
        {ffConfig.showClock &&
          (isTopClockDT ? (
            <FormattedSvgText text={pinText('Cp')} x={0} y={-21} textAnchor="middle" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
          ) : (
            <FormattedSvgText text={pinText('Cp')} x={-29} y={cpY + 4} textAnchor="start" fontFamily={fontFamily} fontSizePx={innerFontSize * 0.92} italic />
          ))}
        <FormattedSvgText text={pinText('Q')} x={35} y={-16} textAnchor="end" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
        {ffConfig.showQBar !== false && (
          <FormattedSvgText text={pinText('~Q')} x={35} y={24} textAnchor="end" fontFamily={fontFamily} fontSizePx={innerFontSize} italic />
        )}
        {ffConfig.showPreset &&
          (isTopClockDT ? (
            <FormattedSvgText text={pinText('PR')} x={-35} y={4} textAnchor="start" fontFamily={fontFamily} fontSizePx={innerFontSize * 0.9} italic />
          ) : (
            <FormattedSvgText text={pinText('PR')} x={0} y={-26} textAnchor="middle" fontFamily={fontFamily} fontSizePx={innerFontSize * 0.9} italic />
          ))}
        {ffConfig.showClear &&
          (isTopClockDT ? (
            <FormattedSvgText text={pinText('CLR')} x={35} y={4} textAnchor="end" fontFamily={fontFamily} fontSizePx={innerFontSize * 0.9} italic />
          ) : (
            <FormattedSvgText text={pinText('CLR')} x={0} y={34} textAnchor="middle" fontFamily={fontFamily} fontSizePx={innerFontSize * 0.9} italic />
          ))}
      </g>

      {hasLabel && (
        <FormattedSvgText text={label} x={-40} y={-46} textAnchor="start" fontFamily={fontFamily} fontSizePx={fontSizePx * 0.9} />
      )}
      {hasValue && (
        <FormattedSvgText text={value} x={40} y={54} textAnchor="end" fontFamily={fontFamily} fontSizePx={fontSizePx * 0.9} />
      )}
    </g>
  );
};
