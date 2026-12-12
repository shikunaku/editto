import React from 'react';
import type { Rotation } from '../../types/circuit';

interface TextSegment {
  text: string;
  overline?: boolean;
  subscript?: boolean;
  superscript?: boolean;
}

/**
 * Parse special engineering label syntax:
 * - `\overline{...}` -> overline bar above characters
 * - `~X` (alphanumeric run after `~`) -> overline bar above characters
 * - `_{...}` or `_X` -> subscript rendered via SVG <tspan>
 */
export function parseFormattedText(
  input: string,
  forceOverline: boolean = false
): TextSegment[] {
  const segments: TextSegment[] = [];
  let i = 0;

  while (i < input.length) {
    // \overline{...}
    if (input.startsWith('\\overline{', i)) {
      const closeIdx = input.indexOf('}', i + 10);
      if (closeIdx !== -1) {
        const inner = input.slice(i + 10, closeIdx);
        if (inner) segments.push({ text: inner, overline: true });
        i = closeIdx + 1;
        continue;
      }
    }

    // ~TOKEN (e.g. ~Q, ~PR, ~CLR_0 -> overlines Q / PR / CLR up to _ or space)
    if (input[i] === '~' && i + 1 < input.length) {
      let j = i + 1;
      while (j < input.length && !/[\s_~\\]/.test(input[j])) {
        j += 1;
      }
      if (j > i + 1) {
        segments.push({ text: input.slice(i + 1, j), overline: true });
        i = j;
        continue;
      }
    }

    // _{...} or _X (subscript)
    if (input[i] === '_' && i + 1 < input.length) {
      if (input[i + 1] === '{') {
        const closeIdx = input.indexOf('}', i + 2);
        if (closeIdx !== -1) {
          const inner = input.slice(i + 2, closeIdx);
          if (inner) segments.push({ text: inner, subscript: true });
          i = closeIdx + 1;
          continue;
        }
      } else {
        segments.push({ text: input[i + 1], subscript: true });
        i += 2;
        continue;
      }
    }

    // ^{...} or ^X (superscript, e.g. Q_0^+)
    if (input[i] === '^' && i + 1 < input.length) {
      if (input[i + 1] === '{') {
        const closeIdx = input.indexOf('}', i + 2);
        if (closeIdx !== -1) {
          const inner = input.slice(i + 2, closeIdx);
          if (inner) segments.push({ text: inner, superscript: true });
          i = closeIdx + 1;
          continue;
        }
      } else {
        segments.push({ text: input[i + 1], superscript: true });
        i += 2;
        continue;
      }
    }

    // Plain character run
    let j = i + 1;
    while (
      j < input.length &&
      input[j] !== '_' &&
      input[j] !== '^' &&
      input[j] !== '~' &&
      !input.startsWith('\\overline{', j)
    ) {
      j += 1;
    }
    segments.push({
      text: input.slice(i, j),
      overline: forceOverline,
    });
    i = j;
  }

  return segments;
}

/** Approximate glyph width in SVG px for deterministic Word-compatible overline bar placement */
function estimateTextWidth(text: string, fontSizePx: number): number {
  let units = 0;
  for (const ch of text) {
    if (ch.charCodeAt(0) > 0x2e80) {
      units += 1.0; // CJK full-width
    } else if (/[ilI1.,:;|!]/.test(ch)) {
      units += 0.32;
    } else if (/[MWmwm]/.test(ch)) {
      units += 0.82;
    } else if (/[A-Z]/.test(ch)) {
      units += 0.66;
    } else {
      units += 0.52;
    }
  }
  return units * fontSizePx;
}

interface FormattedSvgTextProps {
  text: string;
  x?: number;
  y?: number;
  textAnchor?: 'start' | 'middle' | 'end';
  fontFamily: string;
  fontSizePx: number;
  fill?: string;
  italic?: boolean;
  forceOverline?: boolean;
}

/**
 * Pure SVG text renderer supporting overlines (\overline{Q}, ~Q, or toggle)
 * and subscripts (Cp_0, Q_0) via <tspan> and crisp vector overline <line> elements.
 * 100% self-contained with inline attributes for lossless Microsoft Word SVG export.
 */
export const FormattedSvgText: React.FC<FormattedSvgTextProps> = ({
  text,
  x = 0,
  y = 0,
  textAnchor = 'middle',
  fontFamily,
  fontSizePx,
  fill = '#000000',
  italic = false,
  forceOverline = false,
}) => {
  if (!text) return null;

  const segments = parseFormattedText(text, forceOverline);
  const subFontSize = Number((fontSizePx * 0.7).toFixed(2));
  const subDy = Number((fontSizePx * 0.24).toFixed(2));
  const supDy = Number((-fontSizePx * 0.34).toFixed(2));

  // Compute segment horizontal spans for exact overline bar placement
  const widths = segments.map((seg) =>
    estimateTextWidth(
      seg.text,
      seg.subscript || seg.superscript ? subFontSize : fontSizePx
    )
  );
  const totalWidth = widths.reduce((sum, w) => sum + w, 0);

  const startX =
    textAnchor === 'middle'
      ? x - totalWidth / 2
      : textAnchor === 'end'
        ? x - totalWidth
        : x;

  const overlineBars: Array<{ x1: number; x2: number }> = [];
  let cursorX = startX;
  segments.forEach((seg, idx) => {
    const w = widths[idx];
    if (seg.overline && !seg.subscript && !seg.superscript && w > 0) {
      overlineBars.push({ x1: cursorX + 0.5, x2: cursorX + w - 0.5 });
    }
    cursorX += w;
  });

  const barY = Number((y - fontSizePx * 0.84).toFixed(2));

  // Track baseline offset across consecutive <tspan> elements
  let currentOffset = 0;

  return (
    <g>
      <text
        x={x}
        y={y}
        textAnchor={textAnchor}
        fill={fill}
        fontFamily={fontFamily}
        fontSize={fontSizePx}
        fontStyle={italic ? 'italic' : 'normal'}
      >
        {segments.map((seg, idx) => {
          const targetOffset = seg.subscript ? subDy : seg.superscript ? supDy : 0;
          const dy = Number((targetOffset - currentOffset).toFixed(2));
          currentOffset = targetOffset;
          if (seg.subscript || seg.superscript) {
            return (
              <tspan key={idx} fontSize={subFontSize} dy={dy}>
                {seg.text}
              </tspan>
            );
          }
          return (
            <tspan key={idx} dy={dy}>
              {seg.text}
            </tspan>
          );
        })}
      </text>
      {overlineBars.map((bar, idx) => (
        <line
          key={`ov_${idx}`}
          x1={bar.x1}
          y1={barY}
          x2={bar.x2}
          y2={barY}
          stroke={fill}
          strokeWidth={Math.max(1, Number((fontSizePx * 0.08).toFixed(2)))}
          strokeLinecap="butt"
        />
      ))}
    </g>
  );
};

interface TextLabelSymbolProps {
  rotation: Rotation;
  label: string;
  fontFamily: string;
  fontSizePx: number;
  overline?: boolean;
  italic?: boolean;
}

/** Standalone text annotation symbol for arbitrary placement on the schematic */
export const TextLabelSymbol: React.FC<TextLabelSymbolProps> = ({
  rotation,
  label,
  fontFamily,
  fontSizePx,
  overline = false,
  italic = false,
}) => {
  return (
    <g transform={`rotate(${rotation})`}>
      <FormattedSvgText
        text={label || 'Text'}
        x={0}
        y={4}
        textAnchor="middle"
        fontFamily={fontFamily}
        fontSizePx={fontSizePx}
        italic={italic}
        forceOverline={overline}
      />
    </g>
  );
};
