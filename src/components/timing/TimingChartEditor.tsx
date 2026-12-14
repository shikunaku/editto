import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Clock,
  Copy,
  Plus,
  SlidersHorizontal,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_STROKE_WIDTH,
  THIN_STROKE_WIDTH,
  ptToSvgPx,
} from '../../constants/grid';
import { useCircuitStore } from '../../store/useCircuitStore';
import type {
  TimingChartData,
  TimingLevel,
  TimingSignal,
} from '../../types/circuit';
import { buildSvgFontFamily } from '../../types/settings';
import { createDefaultTimingChartData } from '../../utils/projectStorage';
import { FormattedSvgText } from '../symbols/FormattedSvgText';

interface TimingChartEditorProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
  isRightPanelOpen?: boolean;
}

function makeSignalId(): string {
  return `sig_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function invertSignalName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '~Q';
  if (trimmed.startsWith('~')) return trimmed.slice(1);
  return `~${trimmed}`;
}

/** Build a single continuous SVG path string for a signal's waveform */
function buildWaveformPath(
  values: TimingLevel[],
  startX: number,
  stepWidth: number,
  rowTop: number,
  rowHeight: number
): string {
  if (values.length === 0) return '';

  const yFor = (lvl: TimingLevel): number => {
    if (lvl === '1') return rowTop + 7;
    if (lvl === '0') return rowTop + rowHeight - 7;
    return rowTop + rowHeight / 2; // 'Z' high-impedance middle level
  };

  const parts: string[] = [];
  for (let i = 0; i < values.length; i++) {
    const x0 = startX + i * stepWidth;
    const x1 = x0 + stepWidth;
    const y = yFor(values[i]);
    if (i === 0) {
      parts.push(`M ${x0} ${y} L ${x1} ${y}`);
    } else {
      const prevY = yFor(values[i - 1]);
      if (prevY !== y) {
        parts.push(`L ${x0} ${y}`);
      }
      parts.push(`L ${x1} ${y}`);
    }
  }
  return parts.join(' ');
}

/**
 * Interactive SVG-based Timing Chart Editor.
 * Exposes `<g data-export-root="true">` with inline attributes & physical mm scale
 * so Word SVG+PNG copy and SVG download work identically to circuit schematics.
 */
export const TimingChartEditor: React.FC<TimingChartEditorProps> = ({
  svgRef,
  isRightPanelOpen = true,
}) => {
  const {
    project,
    updateActiveTimingChart,
    pushHistorySnapshot,
  } = useCircuitStore();

  const activePage = project.pages.find((p) => p.id === project.activePageId);
  const chartData: TimingChartData =
    activePage?.timingChart ?? createDefaultTimingChartData();

  const [selectedSignalId, setSelectedSignalId] = useState<string | null>(
    chartData.signals[0]?.id ?? null
  );
  const [paintDrag, setPaintDrag] = useState<{
    signalId: string;
    value: TimingLevel;
  } | null>(null);
  const [hazardBoundaryInput, setHazardBoundaryInput] = useState<number>(
    Math.min(10, Math.max(1, chartData.stepCount - 1))
  );
  const [draftSteps, setDraftSteps] = useState<string>(String(chartData.stepCount));

  // Keep draftSteps & hazardBoundaryInput synced when stepCount changes (e.g. slider / page switch / undo)
  useEffect(() => {
    setDraftSteps(String(chartData.stepCount));
    setHazardBoundaryInput((prev) =>
      Math.max(1, Math.min(Math.max(1, chartData.stepCount - 1), prev))
    );
  }, [chartData.stepCount]);

  // Keep selectedSignalId valid when switching pages or deleting rows
  useEffect(() => {
    if (
      selectedSignalId &&
      !chartData.signals.some((s) => s.id === selectedSignalId)
    ) {
      setSelectedSignalId(chartData.signals[0]?.id ?? null);
    }
  }, [chartData.signals, selectedSignalId]);

  // End continuous drag-painting on mouseup anywhere
  useEffect(() => {
    if (!paintDrag) return;
    const onUp = () => setPaintDrag(null);
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, [paintDrag]);

  const fontFamily = buildSvgFontFamily(project.settings.font);
  const fontSizePx = ptToSvgPx(project.settings.font.fontSizePt);

  const selectedSignal =
    chartData.signals.find((s) => s.id === selectedSignalId) ?? null;

  const setCellValue = (
    signalId: string,
    stepIdx: number,
    value: TimingLevel,
    recordHistory: boolean
  ) => {
    const nextSignals = chartData.signals.map((sig) => {
      if (sig.id !== signalId) return sig;
      if (sig.values[stepIdx] === value) return sig;
      const nextVals = [...sig.values];
      nextVals[stepIdx] = value;
      return { ...sig, values: nextVals };
    });
    updateActiveTimingChart({ ...chartData, signals: nextSignals }, recordHistory);
  };

  const handleToggleHazard = (signalId: string, boundaryIdx: number) => {
    const maxBoundary = Math.max(1, chartData.stepCount - 1);
    const clamped = Math.max(1, Math.min(maxBoundary, Math.round(boundaryIdx)));
    const nextSignals = chartData.signals.map((sig) => {
      if (sig.id !== signalId) return sig;
      const existing = sig.hazards ?? [];
      const hasIt = existing.includes(clamped);
      const nextHazards = hasIt
        ? existing.filter((b) => b !== clamped)
        : [...existing, clamped].sort((a, b) => a - b);
      return { ...sig, hazards: nextHazards };
    });
    updateActiveTimingChart({ ...chartData, signals: nextSignals });
  };

  const handleCellMouseDown = (
    signalId: string,
    stepIdx: number,
    e: React.MouseEvent<SVGRectElement>
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setSelectedSignalId(signalId);

    // Alt + Click inserts or removes a glitch/hazard spike at the nearest step boundary
    if (e.altKey) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      const boundaryIdx = relX >= 0.5 ? stepIdx + 1 : stepIdx;
      handleToggleHazard(signalId, boundaryIdx);
      return;
    }

    const sig = chartData.signals.find((s) => s.id === signalId);
    if (!sig) return;

    const current = sig.values[stepIdx] ?? '0';
    const nextVal: TimingLevel = e.shiftKey
      ? 'Z'
      : current === '1'
        ? '0'
        : '1';

    pushHistorySnapshot();
    setCellValue(signalId, stepIdx, nextVal, false);
    setPaintDrag({ signalId, value: nextVal });
  };

  const handleCellMouseEnter = (signalId: string, stepIdx: number) => {
    if (!paintDrag || paintDrag.signalId !== signalId) return;
    setCellValue(signalId, stepIdx, paintDrag.value, false);
  };

  const handleToggleGuide = (boundaryIdx: number) => {
    const exists = chartData.guides.includes(boundaryIdx);
    const nextGuides = exists
      ? chartData.guides.filter((g) => g !== boundaryIdx)
      : [...chartData.guides, boundaryIdx].sort((a, b) => a - b);
    updateActiveTimingChart({ ...chartData, guides: nextGuides });
  };

  const handleStepCountChange = (nextCount: number) => {
    const clamped = Math.max(8, Math.min(64, Math.round(nextCount)));
    const nextSignals = chartData.signals.map((sig) => {
      // Remove any hazard boundaries outside valid interior range (1 .. clamped - 1)
      const trimmedHazards = sig.hazards?.filter((b) => b > 0 && b < clamped);
      if (sig.values.length === clamped) {
        return trimmedHazards ? { ...sig, hazards: trimmedHazards } : sig;
      }
      if (sig.values.length > clamped) {
        return {
          ...sig,
          values: sig.values.slice(0, clamped),
          hazards: trimmedHazards,
        };
      }
      const extra: TimingLevel[] = Array.from(
        { length: clamped - sig.values.length },
        () => '0'
      );
      return {
        ...sig,
        values: [...sig.values, ...extra],
        hazards: trimmedHazards,
      };
    });
    const nextGuides = chartData.guides.filter((g) => g <= clamped);
    updateActiveTimingChart({
      ...chartData,
      stepCount: clamped,
      signals: nextSignals,
      guides: nextGuides,
    });
  };

  const commitDraftSteps = () => {
    const parsed = Number(draftSteps.trim());
    if (!draftSteps.trim() || Number.isNaN(parsed)) {
      setDraftSteps(String(chartData.stepCount));
      return;
    }
    const clamped = Math.max(8, Math.min(64, Math.round(parsed)));
    setDraftSteps(String(clamped));
    if (clamped !== chartData.stepCount) {
      handleStepCountChange(clamped);
    }
  };

  const handleAddSignal = () => {
    const idx = chartData.signals.length;
    const newSig: TimingSignal = {
      id: makeSignalId(),
      name: `S_${idx}`,
      values: Array.from({ length: chartData.stepCount }, () => '0'),
    };
    updateActiveTimingChart({
      ...chartData,
      signals: [...chartData.signals, newSig],
    });
    setSelectedSignalId(newSig.id);
  };

  const handleDeleteSignal = (id: string) => {
    if (chartData.signals.length <= 1) return;
    const nextSignals = chartData.signals.filter((s) => s.id !== id);
    updateActiveTimingChart({ ...chartData, signals: nextSignals });
  };

  const handleMoveSignal = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= chartData.signals.length) return;
    const nextSignals = [...chartData.signals];
    const [moved] = nextSignals.splice(idx, 1);
    nextSignals.splice(target, 0, moved);
    updateActiveTimingChart({ ...chartData, signals: nextSignals });
  };

  const handleRenameSignal = (id: string, name: string) => {
    const nextSignals = chartData.signals.map((s) =>
      s.id === id ? { ...s, name } : s
    );
    updateActiveTimingChart({ ...chartData, signals: nextSignals });
  };

  const handleGenerateClock = (halfPeriodSteps: 1 | 2 | 4) => {
    if (!selectedSignal) return;
    const nextVals: TimingLevel[] = Array.from(
      { length: chartData.stepCount },
      (_, i) => (Math.floor(i / halfPeriodSteps) % 2 === 0 ? '1' : '0')
    );
    const nextSignals = chartData.signals.map((s) =>
      s.id === selectedSignal.id ? { ...s, values: nextVals } : s
    );
    updateActiveTimingChart({ ...chartData, signals: nextSignals });
  };

  const handleDuplicateInverted = () => {
    if (!selectedSignal) return;
    const idx = chartData.signals.findIndex((s) => s.id === selectedSignal.id);
    const inverted: TimingSignal = {
      id: makeSignalId(),
      name: invertSignalName(selectedSignal.name),
      values: selectedSignal.values.map((v) =>
        v === '1' ? '0' : v === '0' ? '1' : 'Z'
      ),
    };
    const nextSignals = [...chartData.signals];
    nextSignals.splice(idx + 1, 0, inverted);
    updateActiveTimingChart({ ...chartData, signals: nextSignals });
    setSelectedSignalId(inverted.id);
  };

  const handleFillSelected = (level: TimingLevel) => {
    if (!selectedSignal) return;
    const nextSignals = chartData.signals.map((s) =>
      s.id === selectedSignal.id
        ? { ...s, values: Array.from({ length: chartData.stepCount }, () => level) }
        : s
    );
    updateActiveTimingChart({ ...chartData, signals: nextSignals });
  };

  // --- SVG Geometry ---
  const maxNameLen = Math.max(
    ...chartData.signals.map((s) => s.name.replace(/[_{}~]/g, '').length),
    3
  );
  const labelColW = Math.max(64, Math.ceil(fontSizePx * (maxNameLen * 0.72 + 1.6)));
  const rulerH = 24;
  const { stepCount, stepWidth, rowHeight } = chartData;
  const waveAreaW = stepCount * stepWidth;
  const totalRowsH = chartData.signals.length * rowHeight;
  const pad = 20;
  const viewW = labelColW + waveAreaW + pad * 2;
  const viewH = rulerH + totalRowsH + pad * 2;

  return (
    <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden bg-slate-50">
      {/* Center: Interactive SVG Timing Chart Canvas */}
      <div className="flex-1 overflow-auto flex flex-col items-start p-8">
        <div className="mb-3 flex items-center gap-2 text-xs text-slate-500">
          <Activity className="w-3.5 h-3.5 text-emerald-600" />
          <span>
            マス目をクリック＆ドラッグで <strong>0 / 1</strong> を連続描画（
            <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded text-[10px]">
              Shift
            </kbd>
            +クリックで <strong>Z</strong>、
            <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded text-[10px]">
              Alt
            </kbd>
            +境界クリックで<strong>ハザード</strong>） ・ 上部目盛りで縦破線ガイドを切替
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 inline-block">
          <svg
            ref={svgRef}
            width={viewW}
            height={viewH}
            viewBox={`${-pad} ${-pad} ${viewW} ${viewH}`}
            className="block overflow-visible select-none"
          >
            {/* Interactive Top Ruler for Toggling Vertical Timing Guides (excluded from export) */}
            <g data-export-ignore="true">
              {Array.from({ length: stepCount + 1 }, (_, bIdx) => {
                const x = labelColW + bIdx * stepWidth;
                const hasGuide = chartData.guides.includes(bIdx);
                return (
                  <g
                    key={`ruler_${bIdx}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => handleToggleGuide(bIdx)}
                  >
                    <rect
                      x={x - 7}
                      y={0}
                      width={14}
                      height={rulerH}
                      fill="transparent"
                    />
                    <text
                      x={x}
                      y={12}
                      textAnchor="middle"
                      fill={hasGuide ? '#2563eb' : '#94a3b8'}
                      fontSize={10}
                      fontWeight={hasGuide ? '700' : '400'}
                    >
                      {bIdx}
                    </text>
                    <circle
                      cx={x}
                      cy={rulerH - 4}
                      r={hasGuide ? 3 : 2}
                      fill={hasGuide ? '#2563eb' : '#cbd5e1'}
                    />
                  </g>
                );
              })}

              {/* Selected Row Highlight: Label Background + Left Indicator Bar + Subtle Wave Lane Tint (always excluded from export) */}
              {chartData.signals.map((sig, rIdx) => {
                if (sig.id !== selectedSignalId) return null;
                const rowTop = rulerH + rIdx * rowHeight;
                return (
                  <g key={`sel_bg_${sig.id}`} pointerEvents="none">
                    {/* Label Area Highlight Background */}
                    <rect
                      x={0}
                      y={rowTop + 2}
                      width={Math.max(0, labelColW - 4)}
                      height={Math.max(0, rowHeight - 4)}
                      rx={4}
                      fill="rgba(59, 130, 246, 0.14)"
                      stroke="rgba(37, 99, 235, 0.35)"
                      strokeWidth={1}
                    />
                    {/* Left Edge Accent Indicator Bar */}
                    <rect
                      x={0}
                      y={rowTop + 2}
                      width={4}
                      height={Math.max(0, rowHeight - 4)}
                      rx={2}
                      fill="#2563eb"
                    />
                    {/* Subtle Wave Lane Tint */}
                    <rect
                      x={labelColW}
                      y={rowTop}
                      width={waveAreaW}
                      height={rowHeight}
                      fill="rgba(59, 130, 246, 0.045)"
                    />
                  </g>
                );
              })}
            </g>

            {/* Exportable Timing Chart Root */}
            <g data-export-root="true">
              {/* Faint Step Grid Lines (always shown on screen; included in Word/SVG export when showGridInExport is ON) */}
              <g
                data-export-ignore={chartData.showGridInExport ? undefined : 'true'}
                pointerEvents="none"
              >
                {Array.from({ length: stepCount + 1 }, (_, bIdx) => {
                  const x = labelColW + bIdx * stepWidth;
                  return (
                    <line
                      key={`grid_v_${bIdx}`}
                      x1={x}
                      y1={rulerH}
                      x2={x}
                      y2={rulerH + totalRowsH}
                      stroke="#e2e8f0"
                      strokeWidth={0.8}
                    />
                  );
                })}
                {chartData.signals.map((sig, rIdx) => {
                  const rowTop = rulerH + rIdx * rowHeight;
                  return (
                    <line
                      key={`grid_h_${sig.id}`}
                      x1={labelColW}
                      y1={rowTop + rowHeight}
                      x2={labelColW + waveAreaW}
                      y2={rowTop + rowHeight}
                      stroke="#f1f5f9"
                      strokeWidth={0.8}
                    />
                  );
                })}
              </g>
              {/* Vertical Dashed Timing Guides */}
              {chartData.guides.map((bIdx) => {
                if (bIdx < 0 || bIdx > stepCount) return null;
                const x = labelColW + bIdx * stepWidth;
                return (
                  <line
                    key={`guide_${bIdx}`}
                    x1={x}
                    y1={rulerH}
                    x2={x}
                    y2={rulerH + totalRowsH}
                    stroke="#64748b"
                    strokeWidth={THIN_STROKE_WIDTH * 0.85}
                    strokeDasharray="4 3"
                  />
                );
              })}

              {/* Signal Names & Rectangular Waveforms */}
              {chartData.signals.map((sig, rIdx) => {
                const rowTop = rulerH + rIdx * rowHeight;
                const midY = rowTop + rowHeight / 2;
                const wavePath = buildWaveformPath(
                  sig.values,
                  labelColW,
                  stepWidth,
                  rowTop,
                  rowHeight
                );

                return (
                  <g key={sig.id}>
                    {/* Signal Name on Left */}
                    <FormattedSvgText
                      text={sig.name || `S_${rIdx}`}
                      x={labelColW - 10}
                      y={midY + fontSizePx * 0.35}
                      textAnchor="end"
                      fontFamily={fontFamily}
                      fontSizePx={fontSizePx}
                      italic
                    />

                    {/* Waveform Stroke */}
                    {wavePath && (
                      <path
                        d={wavePath}
                        fill="none"
                        stroke="#000000"
                        strokeWidth={DEFAULT_STROKE_WIDTH}
                        strokeLinecap="square"
                        strokeLinejoin="miter"
                      />
                    )}

                    {/* Hazard / Glitch Spike Pulses (0 -> 1 -> 0 thin spike at step boundary) */}
                    {(sig.hazards ?? []).map((bIdx) => {
                      if (bIdx <= 0 || bIdx >= stepCount) return null;
                      const hx = labelColW + bIdx * stepWidth;
                      const yLow = rowTop + rowHeight - 7;
                      const yHigh = rowTop + 7;
                      return (
                        <path
                          key={`haz_${sig.id}_${bIdx}`}
                          d={`M ${hx - 1.2} ${yLow} L ${hx - 1.2} ${yHigh} L ${hx + 1.2} ${yHigh} L ${hx + 1.2} ${yLow}`}
                          fill="none"
                          stroke="#000000"
                          strokeWidth={DEFAULT_STROKE_WIDTH * 0.85}
                          strokeLinejoin="miter"
                        />
                      );
                    })}
                  </g>
                );
              })}
            </g>

            {/* Interactive Hit Cells Overlay for Click & Drag Painting (excluded from export) */}
            <g data-export-ignore="true">
              {chartData.signals.map((sig, rIdx) => {
                const rowTop = rulerH + rIdx * rowHeight;
                return (
                  <g key={`hit_${sig.id}`}>
                    {/* Clicking label selects row */}
                    <rect
                      x={0}
                      y={rowTop}
                      width={labelColW}
                      height={rowHeight}
                      fill="transparent"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedSignalId(sig.id)}
                    />
                    {sig.values.map((_, sIdx) => (
                      <rect
                        key={`cell_${sig.id}_${sIdx}`}
                        x={labelColW + sIdx * stepWidth}
                        y={rowTop}
                        width={stepWidth}
                        height={rowHeight}
                        fill="transparent"
                        style={{ cursor: 'crosshair' }}
                        onMouseDown={(e) => handleCellMouseDown(sig.id, sIdx, e)}
                        onMouseEnter={() => handleCellMouseEnter(sig.id, sIdx)}
                      />
                    ))}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>

      {/* Right Control Sidebar */}
      {isRightPanelOpen && (
      <aside className="w-64 bg-slate-50 border-l border-slate-200 flex flex-col h-full shrink-0 overflow-hidden">
        <div className="px-3 py-2.5 border-b border-slate-200 bg-white flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
          <span className="text-xs font-semibold text-slate-700 tracking-wide">
            タイムチャート設定
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
          {/* Timeline Settings */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
            <span className="font-semibold text-slate-700 block">時間軸設定</span>

            <label className="space-y-1 block">
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>ステップ数 (8〜64)</span>
                <span className="font-semibold tabular-nums">{stepCount}</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={8}
                  max={64}
                  value={stepCount}
                  onChange={(e) => handleStepCountChange(Number(e.target.value))}
                  className="flex-1"
                />
                <input
                  type="number"
                  min={8}
                  max={64}
                  value={draftSteps}
                  onChange={(e) => setDraftSteps(e.target.value)}
                  onBlur={commitDraftSteps}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitDraftSteps();
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-12 px-1.5 py-0.5 text-xs border border-slate-300 rounded text-center tabular-nums"
                />
              </div>
            </label>

            <label className="space-y-1 block">
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>1ステップ幅</span>
                <span className="tabular-nums">{stepWidth}px</span>
              </div>
              <input
                type="range"
                min={20}
                max={60}
                step={5}
                value={stepWidth}
                onChange={(e) =>
                  updateActiveTimingChart({
                    ...chartData,
                    stepWidth: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </label>

            <div className="pt-1 border-t border-slate-100 space-y-2">
              <label className="flex items-center justify-between cursor-pointer text-[11px] text-slate-700">
                <span>出力・コピー時にマス目の薄い線を表示</span>
                <input
                  type="checkbox"
                  checked={Boolean(chartData.showGridInExport)}
                  onChange={(e) =>
                    updateActiveTimingChart({
                      ...chartData,
                      showGridInExport: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300"
                />
              </label>

              <span className="text-[10px] text-slate-500 block">
                縦の破線ガイド一括操作
              </span>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() =>
                    updateActiveTimingChart({
                      ...chartData,
                      guides: Array.from(
                        { length: Math.floor(stepCount / 2) },
                        (_, i) => i * 2 + 1
                      ),
                    })
                  }
                  className="py-1 text-[10px] rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                >
                  奇数境界
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveTimingChart({
                      ...chartData,
                      guides: Array.from(
                        { length: Math.floor(stepCount / 2) },
                        (_, i) => (i + 1) * 2
                      ).filter((g) => g <= stepCount),
                    })
                  }
                  className="py-1 text-[10px] rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                >
                  偶数境界
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveTimingChart({ ...chartData, guides: [] })
                  }
                  className="py-1 text-[10px] rounded border border-slate-200 bg-white hover:bg-red-50 hover:text-red-600 text-slate-600"
                >
                  全消去
                </button>
              </div>
            </div>
          </div>

          {/* Selected Signal Quick Generators */}
          {selectedSignal && (
            <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3 space-y-2.5">
              <span className="font-semibold text-blue-900 block text-[11px]">
                選択信号「{selectedSignal.name}」の操作
              </span>

              <div className="space-y-1">
                <span className="text-[10px] text-blue-800 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  クロック自動生成
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { p: 1, label: '1マス反転' },
                    { p: 2, label: '2マス反転' },
                    { p: 4, label: '4マス反転' },
                  ] as const).map((item) => (
                    <button
                      key={item.p}
                      type="button"
                      onClick={() => handleGenerateClock(item.p)}
                      className="py-1 px-1 text-[10px] rounded border border-blue-200 bg-white hover:bg-blue-100 text-slate-800 font-medium transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleDuplicateInverted}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition-colors shadow-2xs"
              >
                <Copy className="w-3 h-3" />
                反転 (NOT) 行を複製
              </button>

              <div className="grid grid-cols-3 gap-1 pt-0.5">
                {(['0', '1', 'Z'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleFillSelected(lvl)}
                    className="py-1 text-[10px] rounded border border-blue-200 bg-white hover:bg-slate-50 text-slate-700"
                  >
                    全 {lvl}
                  </button>
                ))}
              </div>

              {/* Hazard / Glitch Spike Insertion */}
              <div className="pt-2 border-t border-blue-200/70 space-y-1.5">
                <span className="text-[10px] text-blue-900 font-medium flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-600" />
                  ハザード (スパイク) 挿入 / 解除
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, stepCount - 1)}
                    value={hazardBoundaryInput}
                    onChange={(e) =>
                      setHazardBoundaryInput(
                        Math.max(
                          1,
                          Math.min(Math.max(1, stepCount - 1), Number(e.target.value) || 1)
                        )
                      )
                    }
                    className="w-14 px-1.5 py-1 text-[11px] bg-white border border-blue-200 rounded text-center tabular-nums"
                    title={`ハザードを挿入するステップ境界番号 (1〜${Math.max(1, stepCount - 1)})`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleHazard(selectedSignal.id, hazardBoundaryInput)
                    }
                    className="flex-1 py-1 px-2 text-[10px] rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-medium transition-colors"
                  >
                    {(selectedSignal.hazards ?? []).includes(hazardBoundaryInput)
                      ? `境界 ${hazardBoundaryInput} を解除`
                      : `境界 ${hazardBoundaryInput} に挿入`}
                  </button>
                </div>
                {(selectedSignal.hazards ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {(selectedSignal.hazards ?? []).map((bIdx) => (
                      <button
                        key={bIdx}
                        type="button"
                        onClick={() => handleToggleHazard(selectedSignal.id, bIdx)}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] rounded bg-white border border-amber-300 text-amber-800 hover:bg-red-50 hover:border-red-300 hover:text-red-700"
                        title="クリックでハザードを解除"
                      >
                        ⚡{bIdx} ×
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-[9px] text-blue-800/75">
                  マス目境界を Alt + クリックでも挿入/解除できます
                </p>
              </div>
            </div>
          )}

          {/* Signal Rows List */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">
                信号行 ({chartData.signals.length})
              </span>
              <button
                type="button"
                onClick={handleAddSignal}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded"
              >
                <Plus className="w-3 h-3" />
                追加
              </button>
            </div>

            <div className="space-y-1.5">
              {chartData.signals.map((sig, idx) => {
                const isSelected = sig.id === selectedSignalId;
                return (
                  <div
                    key={sig.id}
                    onClick={() => setSelectedSignalId(sig.id)}
                    className={`flex items-center gap-1 p-1 rounded-md border transition-colors ${
                      isSelected
                        ? 'border-blue-400 bg-blue-50/50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <input
                      type="text"
                      value={sig.name}
                      onChange={(e) => handleRenameSignal(sig.id, e.target.value)}
                      placeholder="例: Cp, Q_0, ~Q_0"
                      className="flex-1 min-w-0 px-1.5 py-0.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMoveSignal(idx, -1);
                      }}
                      className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-25"
                      title="上へ移動"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === chartData.signals.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMoveSignal(idx, 1);
                      }}
                      className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-25"
                      title="下へ移動"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={chartData.signals.length <= 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSignal(sig.id);
                      }}
                      className="p-0.5 text-slate-400 hover:text-red-600 disabled:opacity-25"
                      title="信号を削除"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-slate-400">
              書式: <code>~Q_0</code> で上線、<code>Q_0</code> で下付き文字
            </p>
          </div>
        </div>
      </aside>
      )}
    </div>
  );
};
