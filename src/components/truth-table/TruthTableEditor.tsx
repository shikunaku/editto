import React, { useEffect, useState } from 'react';
import { Plus, SlidersHorizontal, Table2, Trash2 } from 'lucide-react';
import {
  DEFAULT_STROKE_WIDTH,
  THIN_STROKE_WIDTH,
  ptToSvgPx,
} from '../../constants/grid';
import { useCircuitStore } from '../../store/useCircuitStore';
import type {
  TruthTableData,
  TruthTableOutputVal,
} from '../../types/circuit';
import { buildSvgFontFamily } from '../../types/settings';
import {
  MAX_TRUTH_TABLE_INPUTS,
  createDefaultTruthTableData,
  generateTruthTableRows,
} from '../../utils/logicEvaluator';
import { FormattedSvgText } from '../symbols/FormattedSvgText';

interface TruthTableEditorProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
}

const OUTPUT_CYCLE_ORDER: TruthTableOutputVal[] = [
  '0',
  '1',
  '-',
  'Q_t',
  '~Q_t',
  'X',
];

function nextOutputCellValue(current: TruthTableOutputVal): TruthTableOutputVal {
  const idx = OUTPUT_CYCLE_ORDER.indexOf(current);
  if (idx === -1) return '0';
  return OUTPUT_CYCLE_ORDER[(idx + 1) % OUTPUT_CYCLE_ORDER.length];
}

function isSymbolicFormula(val: string): boolean {
  return val.length > 1 || /[a-zA-Z]/.test(val);
}

/**
 * Interactive SVG-based Truth Table Generator.
 * Renders with the exact report font settings and physical scale (20px = 5mm),
 * exposing `data-export-root="true"` so Word SVG+PNG copy and SVG download work seamlessly.
 */
export const TruthTableEditor: React.FC<TruthTableEditorProps> = ({ svgRef }) => {
  const { project, updateActiveTruthTable } = useCircuitStore();
  const activePage = project.pages.find((p) => p.id === project.activePageId);
  const tableData: TruthTableData =
    activePage?.truthTable ?? createDefaultTruthTableData();

  const [focusedCell, setFocusedCell] = useState<{
    rowIdx: number;
    colIdx: number;
  } | null>(null);

  const fontFamily = buildSvgFontFamily(project.settings.font);
  const fontSizePx = ptToSvgPx(project.settings.font.fontSizePt);

  // Keyboard editing for focused output cell (0, 1, X, Z, Arrow navigation)
  useEffect(() => {
    if (!focusedCell) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }

      const { rowIdx, colIdx } = focusedCell;
      const key = e.key.toUpperCase();

      if (
        key === '0' ||
        key === '1' ||
        e.key === '-' ||
        key === 'X' ||
        key === 'Z' ||
        key === 'Q'
      ) {
        e.preventDefault();
        const nextVal: TruthTableOutputVal =
          e.key === '-' ? '-' : key === 'Q' ? 'Q_t' : (key as TruthTableOutputVal);
        const nextRows = tableData.rows.map((r, rIdx) =>
          rIdx === rowIdx
            ? {
                ...r,
                outputValues: r.outputValues.map((v, cIdx) =>
                  cIdx === colIdx ? nextVal : v
                ),
              }
            : r
        );
        updateActiveTruthTable({ ...tableData, rows: nextRows });
        if (rowIdx + 1 < tableData.rows.length) {
          setFocusedCell({ rowIdx: rowIdx + 1, colIdx });
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedCell({
          rowIdx: Math.min(tableData.rows.length - 1, rowIdx + 1),
          colIdx,
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedCell({ rowIdx: Math.max(0, rowIdx - 1), colIdx });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusedCell({
          rowIdx,
          colIdx: Math.min(tableData.outputs.length - 1, colIdx + 1),
        });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusedCell({ rowIdx, colIdx: Math.max(0, colIdx - 1) });
      } else if (e.key === 'Escape') {
        setFocusedCell(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedCell, tableData, updateActiveTruthTable]);

  const handleToggleOutputCell = (rowIdx: number, colIdx: number) => {
    setFocusedCell({ rowIdx, colIdx });
    const nextRows = tableData.rows.map((r, rIdx) =>
      rIdx === rowIdx
        ? {
            ...r,
            outputValues: r.outputValues.map((v, cIdx) =>
              cIdx === colIdx ? nextOutputCellValue(v) : v
            ),
          }
        : r
    );
    updateActiveTruthTable({ ...tableData, rows: nextRows });
  };

  const handleSetFocusedCellValue = (val: string) => {
    if (!focusedCell) return;
    const { rowIdx, colIdx } = focusedCell;
    const nextRows = tableData.rows.map((r, rIdx) =>
      rIdx === rowIdx
        ? {
            ...r,
            outputValues: r.outputValues.map((v, cIdx) =>
              cIdx === colIdx ? val : v
            ),
          }
        : r
    );
    updateActiveTruthTable({ ...tableData, rows: nextRows });
  };

  const handleAddInput = () => {
    if (tableData.inputs.length >= MAX_TRUTH_TABLE_INPUTS) return;
    const nextName = String.fromCharCode(65 + tableData.inputs.length);
    const nextInputs = [...tableData.inputs, nextName];
    updateActiveTruthTable({
      ...tableData,
      inputs: nextInputs,
      rows: generateTruthTableRows(nextInputs.length, tableData.outputs.length),
    });
    setFocusedCell(null);
  };

  const handleRemoveInput = (idx: number) => {
    if (tableData.inputs.length <= 1) return;
    const nextInputs = tableData.inputs.filter((_, i) => i !== idx);
    updateActiveTruthTable({
      ...tableData,
      inputs: nextInputs,
      rows: generateTruthTableRows(nextInputs.length, tableData.outputs.length),
    });
    setFocusedCell(null);
  };

  const handleRenameInput = (idx: number, val: string) => {
    const nextInputs = tableData.inputs.map((name, i) => (i === idx ? val : name));
    updateActiveTruthTable({ ...tableData, inputs: nextInputs });
  };

  const handleAddOutput = () => {
    const nextName =
      tableData.outputs.length === 0 ? 'Y' : `Y_${tableData.outputs.length + 1}`;
    const nextOutputs = [...tableData.outputs, nextName];
    const nextRows = tableData.rows.map((r) => ({
      ...r,
      outputValues: [...r.outputValues, '0' as TruthTableOutputVal],
    }));
    updateActiveTruthTable({
      ...tableData,
      outputs: nextOutputs,
      rows: nextRows,
    });
  };

  const handleRemoveOutput = (idx: number) => {
    if (tableData.outputs.length <= 1) return;
    const nextOutputs = tableData.outputs.filter((_, i) => i !== idx);
    const nextRows = tableData.rows.map((r) => ({
      ...r,
      outputValues: r.outputValues.filter((_, i) => i !== idx),
    }));
    updateActiveTruthTable({
      ...tableData,
      outputs: nextOutputs,
      rows: nextRows,
    });
    setFocusedCell(null);
  };

  const handleRenameOutput = (idx: number, val: string) => {
    const nextOutputs = tableData.outputs.map((name, i) =>
      i === idx ? val : name
    );
    updateActiveTruthTable({ ...tableData, outputs: nextOutputs });
  };

  // --- SVG Table Geometry (aligned cleanly to 20px = 5mm report scale) ---
  const numIn = tableData.inputs.length;
  const numOut = tableData.outputs.length;
  const totalCols = numIn + numOut;
  const maxHeaderLen = Math.max(
    ...tableData.inputs.map((s) => s.replace(/[_{}~]/g, '').length),
    ...tableData.outputs.map((s) => s.replace(/[_{}~]/g, '').length),
    2
  );
  const colW = Math.max(
    46,
    Math.ceil(fontSizePx * Math.max(3.2, maxHeaderLen * 0.78 + 1.2))
  );
  const headerH = Math.max(30, Math.ceil(fontSizePx * 2.15));
  const rowH = Math.max(26, Math.ceil(fontSizePx * 1.9));

  const titleOffsetY = tableData.style.showTitle && tableData.style.title.trim()
    ? Math.ceil(fontSizePx * 1.9)
    : 0;
  const tableW = totalCols * colW;
  const tableH = headerH + tableData.rows.length * rowH;
  const sepX = numIn * colW;

  const pad = 24;
  const viewW = tableW + pad * 2;
  const viewH = tableH + titleOffsetY + pad * 2;

  return (
    <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden bg-slate-50">
      {/* Center: Interactive SVG Truth Table Canvas */}
      <div
        className="flex-1 overflow-auto flex flex-col items-center justify-start p-8"
        onClick={() => setFocusedCell(null)}
      >
        <div className="mb-3 flex items-center gap-2 text-xs text-slate-500">
          <Table2 className="w-3.5 h-3.5 text-violet-600" />
          <span>
            出力セルをクリックで <strong>0 → 1 → - → Q_t → ~Q_t → X</strong> 切替（キーボード{' '}
            <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded text-[10px]">
              0
            </kbd>{' '}
            <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded text-[10px]">
              1
            </kbd>{' '}
            <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded text-[10px]">
              -
            </kbd>{' '}
            <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded text-[10px]">
              X
            </kbd>{' '}
            直接入力可）
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 inline-block">
          <svg
            ref={svgRef}
            width={viewW}
            height={viewH}
            viewBox={`${-pad} ${-pad} ${viewW} ${viewH}`}
            className="block overflow-visible"
          >
            <g data-export-root="true">
              {/* Optional Table Title */}
              {tableData.style.showTitle && tableData.style.title.trim() && (
                <FormattedSvgText
                  text={tableData.style.title}
                  x={tableW / 2}
                  y={fontSizePx * 0.9}
                  textAnchor="middle"
                  fontFamily={fontFamily}
                  fontSizePx={fontSizePx * 1.05}
                />
              )}

              <g transform={`translate(0, ${titleOffsetY})`}>
                {/* White background (no border stroke; outer lines drawn explicitly below) */}
                <rect
                  x={0}
                  y={0}
                  width={tableW}
                  height={tableH}
                  fill="#ffffff"
                  stroke="none"
                />

                {/* Top Horizontal Outer Line */}
                <line
                  x1={0}
                  y1={0}
                  x2={tableW}
                  y2={0}
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />

                {/* Bottom Horizontal Outer Line */}
                <line
                  x1={0}
                  y1={tableH}
                  x2={tableW}
                  y2={tableH}
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />

                {/* Optional Left & Right Outer Vertical Borders (default OFF: open academic table) */}
                {tableData.style.showSideBorders && (
                  <>
                    <line
                      x1={0}
                      y1={0}
                      x2={0}
                      y2={tableH}
                      stroke="#000000"
                      strokeWidth={DEFAULT_STROKE_WIDTH}
                    />
                    <line
                      x1={tableW}
                      y1={0}
                      x2={tableW}
                      y2={tableH}
                      stroke="#000000"
                      strokeWidth={DEFAULT_STROKE_WIDTH}
                    />
                  </>
                )}

                {/* Header Bottom Line (thick academic divider) */}
                <line
                  x1={0}
                  y1={headerH}
                  x2={tableW}
                  y2={headerH}
                  stroke="#000000"
                  strokeWidth={DEFAULT_STROKE_WIDTH}
                />

                {/* Horizontal Row Lines */}
                {tableData.rows.map((_, rIdx) => {
                  if (rIdx === tableData.rows.length - 1) return null;
                  const y = headerH + (rIdx + 1) * rowH;
                  return (
                    <line
                      key={`h_${rIdx}`}
                      x1={0}
                      y1={y}
                      x2={tableW}
                      y2={y}
                      stroke="#000000"
                      strokeWidth={THIN_STROKE_WIDTH * 0.75}
                    />
                  );
                })}

                {/* Inner Vertical Column Lines (excluding Input/Output boundary) */}
                {Array.from({ length: totalCols - 1 }, (_, i) => i + 1).map(
                  (colIdx) => {
                    if (colIdx === numIn) return null;
                    const x = colIdx * colW;
                    return (
                      <line
                        key={`v_${colIdx}`}
                        x1={x}
                        y1={0}
                        x2={x}
                        y2={tableH}
                        stroke="#000000"
                        strokeWidth={THIN_STROKE_WIDTH * 0.75}
                      />
                    );
                  }
                )}

                {/* Input / Output Boundary Separator (Solid / Bold / Double) */}
                {tableData.style.separatorStyle === 'double' ? (
                  <>
                    <line
                      x1={sepX - 1.5}
                      y1={0}
                      x2={sepX - 1.5}
                      y2={tableH}
                      stroke="#000000"
                      strokeWidth={THIN_STROKE_WIDTH}
                    />
                    <line
                      x1={sepX + 1.5}
                      y1={0}
                      x2={sepX + 1.5}
                      y2={tableH}
                      stroke="#000000"
                      strokeWidth={THIN_STROKE_WIDTH}
                    />
                  </>
                ) : tableData.style.separatorStyle === 'bold' ? (
                  <line
                    x1={sepX}
                    y1={0}
                    x2={sepX}
                    y2={tableH}
                    stroke="#000000"
                    strokeWidth={DEFAULT_STROKE_WIDTH * 1.4}
                  />
                ) : (
                  <line
                    x1={sepX}
                    y1={0}
                    x2={sepX}
                    y2={tableH}
                    stroke="#000000"
                    strokeWidth={THIN_STROKE_WIDTH * 0.9}
                  />
                )}

                {/* Header Texts */}
                {tableData.inputs.map((name, idx) => (
                  <FormattedSvgText
                    key={`in_h_${idx}`}
                    text={name || `I_${idx + 1}`}
                    x={idx * colW + colW / 2}
                    y={headerH / 2 + fontSizePx * 0.35}
                    textAnchor="middle"
                    fontFamily={fontFamily}
                    fontSizePx={fontSizePx}
                    italic
                  />
                ))}
                {tableData.outputs.map((name, idx) => (
                  <FormattedSvgText
                    key={`out_h_${idx}`}
                    text={name || `Y_${idx + 1}`}
                    x={(numIn + idx) * colW + colW / 2}
                    y={headerH / 2 + fontSizePx * 0.35}
                    textAnchor="middle"
                    fontFamily={fontFamily}
                    fontSizePx={fontSizePx}
                    italic
                  />
                ))}

                {/* Data Cells */}
                {tableData.rows.map((row, rIdx) => {
                  const rowTop = headerH + rIdx * rowH;
                  const textY = rowTop + rowH / 2 + fontSizePx * 0.35;

                  return (
                    <g key={`row_${rIdx}`}>
                      {/* Input Bits */}
                      {row.inputValues.map((bit, cIdx) => (
                        <text
                          key={`in_${rIdx}_${cIdx}`}
                          x={cIdx * colW + colW / 2}
                          y={textY}
                          textAnchor="middle"
                          fill="#000000"
                          fontFamily={fontFamily}
                          fontSize={fontSizePx}
                        >
                          {bit}
                        </text>
                      ))}

                      {/* Output Values (clickable cells) */}
                      {row.outputValues.map((val, cIdx) => {
                        const cellX = (numIn + cIdx) * colW;
                        const isFocused =
                          focusedCell?.rowIdx === rIdx &&
                          focusedCell?.colIdx === cIdx;
                        return (
                          <g key={`out_${rIdx}_${cIdx}`}>
                            {/* Interactive click target & focus highlight (excluded from export) */}
                            <rect
                              x={cellX + 1.5}
                              y={rowTop + 1}
                              width={colW - 3}
                              height={rowH - 2}
                              fill={
                                isFocused
                                  ? 'rgba(59, 130, 246, 0.16)'
                                  : 'transparent'
                              }
                              stroke={isFocused ? '#2563eb' : 'none'}
                              strokeWidth={isFocused ? 1.5 : 0}
                              data-export-ignore="true"
                              style={{ cursor: 'pointer' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleOutputCell(rIdx, cIdx);
                              }}
                            />
                            <g pointerEvents="none">
                              <FormattedSvgText
                                text={val}
                                x={cellX + colW / 2}
                                y={textY}
                                textAnchor="middle"
                                fontFamily={fontFamily}
                                fontSizePx={fontSizePx}
                                italic={isSymbolicFormula(val) && val !== 'X' && val !== 'Z'}
                              />
                            </g>
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* Right Control Sidebar */}
      <aside className="w-64 bg-slate-50 border-l border-slate-200 flex flex-col h-full shrink-0 overflow-hidden">
        <div className="px-3 py-2.5 border-b border-slate-200 bg-white flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
          <span className="text-xs font-semibold text-slate-700 tracking-wide">
            真理値表設定
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
          {/* Focused Output Cell Direct Editor */}
          {focusedCell && (
            <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3 space-y-1.5">
              <span className="font-semibold text-blue-900 block text-[11px]">
                選択中の出力セル（行 {focusedCell.rowIdx + 1}）
              </span>
              <input
                type="text"
                value={
                  tableData.rows[focusedCell.rowIdx]?.outputValues[
                    focusedCell.colIdx
                  ] ?? ''
                }
                onChange={(e) => handleSetFocusedCellValue(e.target.value)}
                placeholder="例: 0, 1, -, Q_t, ~Q_t"
                className="w-full px-2 py-1 text-xs bg-white border border-blue-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {(['0', '1', '-', 'Q_t', '~Q_t', 'X'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSetFocusedCellValue(preset)}
                    className="px-1.5 py-0.5 text-[10px] rounded border border-blue-200 bg-white hover:bg-blue-100 text-slate-700"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input Variables */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">
                入力変数 ({tableData.inputs.length}/{MAX_TRUTH_TABLE_INPUTS})
              </span>
              <button
                type="button"
                disabled={tableData.inputs.length >= MAX_TRUTH_TABLE_INPUTS}
                onClick={handleAddInput}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-40 px-2 py-0.5 rounded"
              >
                <Plus className="w-3 h-3" />
                追加
              </button>
            </div>
            <div className="space-y-1.5">
              {tableData.inputs.map((name, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => handleRenameInput(idx, e.target.value)}
                    placeholder={`例: A, ~A, A_0`}
                    className="flex-1 min-w-0 px-2 py-1 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    disabled={tableData.inputs.length <= 1}
                    onClick={() => handleRemoveInput(idx)}
                    className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                    title="入力を削除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-slate-400">
              行数: {tableData.rows.length} 行（2^{tableData.inputs.length} 通り）
            </p>
          </div>

          {/* Output Variables */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">
                出力変数 ({tableData.outputs.length})
              </span>
              <button
                type="button"
                onClick={handleAddOutput}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded"
              >
                <Plus className="w-3 h-3" />
                追加
              </button>
            </div>
            <div className="space-y-1.5">
              {tableData.outputs.map((name, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => handleRenameOutput(idx, e.target.value)}
                    placeholder="例: Y, Q_0, ~Q_0"
                    className="flex-1 min-w-0 px-2 py-1 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    disabled={tableData.outputs.length <= 1}
                    onClick={() => handleRemoveOutput(idx)}
                    className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                    title="出力を削除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-slate-400">
              書式: <code>~Q</code> で上線、<code>Q_0</code> で下付き文字
            </p>
          </div>

          {/* Table Style Options */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
            <span className="font-semibold text-slate-700 block">表スタイル</span>

            <div className="space-y-1">
              <span className="text-[11px] text-slate-600 block">
                左右の外枠線
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateActiveTruthTable({
                      ...tableData,
                      style: { ...tableData.style, showSideBorders: false },
                    })
                  }
                  className={`py-1 text-[11px] rounded border transition-colors ${
                    !tableData.style.showSideBorders
                      ? 'bg-blue-600 text-white border-blue-600 font-medium'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  なし (標準)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveTruthTable({
                      ...tableData,
                      style: { ...tableData.style, showSideBorders: true },
                    })
                  }
                  className={`py-1 text-[11px] rounded border transition-colors ${
                    tableData.style.showSideBorders
                      ? 'bg-blue-600 text-white border-blue-600 font-medium'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  あり
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-slate-600 block">
                入出力の区切り線
              </span>
              <div className="grid grid-cols-3 gap-1">
                {([
                  { value: 'solid', label: '実線' },
                  { value: 'bold', label: '太線' },
                  { value: 'double', label: '二重線' },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      updateActiveTruthTable({
                        ...tableData,
                        style: { ...tableData.style, separatorStyle: opt.value },
                      })
                    }
                    className={`py-1 text-[11px] rounded border transition-colors ${
                      tableData.style.separatorStyle === opt.value
                        ? 'bg-blue-600 text-white border-blue-600 font-medium'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-1 border-t border-slate-100">
              <label className="flex items-center justify-between cursor-pointer text-[11px] text-slate-700">
                <span>タイトルを表示</span>
                <input
                  type="checkbox"
                  checked={tableData.style.showTitle}
                  onChange={(e) =>
                    updateActiveTruthTable({
                      ...tableData,
                      style: { ...tableData.style, showTitle: e.target.checked },
                    })
                  }
                  className="rounded border-slate-300"
                />
              </label>
              {tableData.style.showTitle && (
                <input
                  type="text"
                  value={tableData.style.title}
                  onChange={(e) =>
                    updateActiveTruthTable({
                      ...tableData,
                      style: { ...tableData.style, title: e.target.value },
                    })
                  }
                  placeholder="例: 表1 NANDゲートの真理値表"
                  className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md"
                />
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
