import React from 'react';
import {
  BookmarkPlus,
  ClipboardCopy,
  Layers,
  RotateCw,
  SlidersHorizontal,
  Table2,
  Trash2,
  Wand2,
} from 'lucide-react';
import { GRID_SIZE, pxToMm } from '../../constants/grid';
import { useCircuitStore } from '../../store/useCircuitStore';
import {
  FLIP_FLOP_TYPES,
  MULTI_INPUT_GATE_TYPES,
  PALETTE_ITEMS,
  TRANSISTOR_TYPES,
  type Rotation,
} from '../../types/circuit';
import { evaluateLogicCircuitToTruthTable } from '../../utils/logicEvaluator';
import { findWireCrossings } from '../../utils/router';
import { CustomICControls } from './property/CustomICControls';
import { FlipFlopControls } from './property/FlipFlopControls';

const ROTATIONS: Rotation[] = [0, 90, 180, 270];

function selectedCompScaleAllowed(type: string): boolean {
  return type !== 'ic_frame' && type !== 'custom_ic';
}

interface PropertyPanelProps {
  onCopySelectionForWord?: () => void;
}

export const PropertyPanel: React.FC<PropertyPanelProps> = ({
  onCopySelectionForWord,
}) => {
  const {
    project,
    selectedIds,
    updateComponent,
    rotateComponent,
    rotateSelection,
    deleteSelection,
    clearSelection,
    setSaveMyICModalOpen,
    createTruthTablePage,
    toggleManualJunction,
    beautifyWires,
    showToast,
  } = useCircuitStore();

  const activePage = project.pages.find((p) => p.id === project.activePageId);
  const manualJunctions = activePage?.manualJunctions ?? [];

  const handleSaveAsMyIC = () => {
    setSaveMyICModalOpen(true);
  };

  const handleGenerateTruthTable = () => {
    try {
      const compIds = new Set(selectedComponents.map((c) => c.id));
      // Include wires explicitly selected OR connecting two selected components
      const relevantWires = project.wires.filter((w) => {
        if (selectedSet.has(w.id)) return true;
        const fromIn = Boolean(w.fromPin && compIds.has(w.fromPin.componentId));
        const toIn = Boolean(w.toPin && compIds.has(w.toPin.componentId));
        return fromIn && toIn;
      });
      const res = evaluateLogicCircuitToTruthTable(
        selectedComponents,
        relevantWires,
        project.components,
        manualJunctions
      );
      const tableKindLabel = res.isSequential ? '状態遷移表' : '真理値表';
      const pageTitle = `${activePage?.name ?? '回路'} ${tableKindLabel}`;
      createTruthTablePage(pageTitle, res.data);
      const summary = res.isSequential
        ? `FF ${res.ffCount}個 / ゲート ${res.gateCount}個から状態遷移表（${res.data.inputs.length}変数 / ${res.data.rows.length}行）を生成しました`
        : `論理ゲート ${res.gateCount}個から真理値表（${res.data.inputs.length}入力 / ${res.data.rows.length}行）を生成しました`;
      showToast(summary, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '真理値表の自動生成に失敗しました';
      showToast(msg, 'error');
    }
  };

  const selectedSet = new Set(selectedIds);
  const selectedComponents = project.components.filter((c) => selectedSet.has(c.id));
  const selectedWires = project.wires.filter((w) => selectedSet.has(w.id));
  const totalSelected = selectedComponents.length + selectedWires.length;

  const singleComp =
    totalSelected === 1 && selectedComponents.length === 1
      ? selectedComponents[0]
      : null;
  const singleWire =
    totalSelected === 1 && selectedWires.length === 1 ? selectedWires[0] : null;

  const compMeta = singleComp
    ? PALETTE_ITEMS.find((p) => p.type === singleComp.type)
    : null;

  return (
    <aside className="w-64 bg-slate-50 border-l border-slate-200 flex flex-col h-full shrink-0 overflow-hidden">
      <div className="px-3 py-2.5 border-b border-slate-200 bg-white flex items-center gap-1.5">
        <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
        <span className="text-xs font-semibold text-slate-700 tracking-wide">
          プロパティ
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {totalSelected > 1 ? (
          <div className="space-y-3">
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center gap-2 text-blue-700">
                <Layers className="w-4 h-4 shrink-0" />
                <p className="text-xs font-bold">
                  {totalSelected} 個の要素を選択中
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-slate-50 rounded-md p-2 border border-slate-100">
                  <div className="text-sm font-bold text-slate-800 tabular-nums">
                    {selectedComponents.length}
                  </div>
                  <div className="text-[10px] text-slate-500">部品</div>
                </div>
                <div className="bg-slate-50 rounded-md p-2 border border-slate-100">
                  <div className="text-sm font-bold text-slate-800 tabular-nums">
                    {selectedWires.length}
                  </div>
                  <div className="text-[10px] text-slate-500">配線</div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                選択中の部品をドラッグすると、接続された配線ごと相対位置を保って一括移動できます。
              </p>
            </div>

            {onCopySelectionForWord && (
              <button
                type="button"
                onClick={onCopySelectionForWord}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors shadow-xs"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                選択範囲をWord用コピー (Ctrl+C)
              </button>
            )}

            <button
              type="button"
              onClick={handleGenerateTruthTable}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-violet-300 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-semibold transition-colors"
            >
              <Table2 className="w-3.5 h-3.5" />
              選択回路から真理値表を生成
            </button>

            {selectedWires.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const count = beautifyWires(selectedWires.map((w) => w.id));
                  if (count > 0) {
                    showToast(`${count}本の選択配線を直角に整形しました`, 'success');
                  } else {
                    showToast('選択中の配線はすでに整形されています', 'info');
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5" />
                選択配線を直角に整形
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveAsMyIC}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              選択範囲をマイICとして保存
            </button>

            {selectedComponents.some((c) => c.type !== 'ic_frame') && (
              <button
                type="button"
                onClick={rotateSelection}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
                選択部品を90°回転 (R)
              </button>
            )}

            <button
              type="button"
              onClick={deleteSelection}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              一括削除 (Delete)
            </button>

            <button
              type="button"
              onClick={clearSelection}
              className="w-full py-1.5 px-3 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-200/60 text-[11px] transition-colors"
            >
              選択を解除 (Esc)
            </button>
          </div>
        ) : singleComp ? (
          <>
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    {singleComp.type === 'custom_ic'
                      ? `カスタムIC (${singleComp.customICData?.modelName ?? ''})`
                      : compMeta?.name ?? singleComp.type}
                  </p>
                  <p className="text-[10px] text-slate-500 tabular-nums mt-0.5">
                    位置: ({singleComp.x}, {singleComp.y}) px / (
                    {pxToMm(singleComp.x)}mm, {pxToMm(singleComp.y)}mm)
                  </p>
                </div>
              </div>

              {/* Label (Reference Designator or Standalone Text) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-slate-600">
                    {singleComp.type === 'text_label'
                      ? 'テキスト内容'
                      : '記号 (R1, C1, IC1 等)'}
                  </label>
                  {singleComp.type !== 'text_label' && (
                    <label className="flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={singleComp.showLabel ?? true}
                        onChange={(e) =>
                          updateComponent(singleComp.id, {
                            showLabel: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300"
                      />
                      表示
                    </label>
                  )}
                </div>
                <input
                  type="text"
                  value={singleComp.label}
                  onChange={(e) =>
                    updateComponent(singleComp.id, { label: e.target.value })
                  }
                  placeholder={
                    singleComp.type === 'text_label'
                      ? '例: Vcc, Cp_0, ~Q_0'
                      : '例: R1'
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                {singleComp.type === 'text_label' && (
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    書式: <code className="bg-slate-100 px-1 rounded">~Q</code> または{' '}
                    <code className="bg-slate-100 px-1 rounded">\overline&#123;Q&#125;</code> で上線、
                    <code className="bg-slate-100 px-1 rounded">Cp_0</code> で下付き文字
                  </p>
                )}
              </div>

              {/* Standalone Text Style Toggles (Overline / Italic) */}
              {singleComp.type === 'text_label' && (
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateComponent(singleComp.id, {
                        overline: !(singleComp.overline ?? false),
                      })
                    }
                    className={`py-1.5 px-2 text-[11px] rounded border transition-colors ${
                      singleComp.overline
                        ? 'bg-blue-600 text-white border-blue-600 font-medium'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    上線 (オーバーライン)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateComponent(singleComp.id, {
                        italic: !(singleComp.italic ?? false),
                      })
                    }
                    className={`py-1.5 px-2 text-[11px] rounded border italic transition-colors ${
                      singleComp.italic
                        ? 'bg-blue-600 text-white border-blue-600 font-medium'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    斜体 (Italic)
                  </button>
                </div>
              )}

              {/* Value / Model (hidden for text_label) */}
              {singleComp.type !== 'text_label' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-slate-600">
                      {singleComp.type === 'ic_frame'
                        ? 'IC名・注記'
                        : '定数 / 型番 (10kΩ 等)'}
                    </label>
                    <label className="flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={singleComp.showValue ?? true}
                        onChange={(e) =>
                          updateComponent(singleComp.id, {
                            showValue: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300"
                      />
                      表示
                    </label>
                  </div>
                  <input
                    type="text"
                    value={singleComp.value}
                    onChange={(e) =>
                      updateComponent(singleComp.id, { value: e.target.value })
                    }
                    placeholder="例: 10kΩ, 0.1μF, 5V"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}

              {/* Multi-input selector (2 / 3 / 4 inputs) for logic gates */}
              {MULTI_INPUT_GATE_TYPES.includes(singleComp.type) && (
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-medium text-slate-600 block">
                    入力ピン数
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {([2, 3, 4] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() =>
                          updateComponent(singleComp.id, { inputCount: cnt })
                        }
                        className={`py-1 text-[11px] rounded border tabular-nums transition-colors ${
                          (singleComp.inputCount ?? 2) === cnt
                            ? 'bg-blue-600 text-white border-blue-600 font-medium'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {cnt} 入力
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Transistor outer circle (envelope) toggle */}
              {TRANSISTOR_TYPES.includes(singleComp.type) && (
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-medium text-slate-600 block">
                    外周の円（エンベロープ）
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateComponent(singleComp.id, { showCircle: true })
                      }
                      className={`py-1 text-[11px] rounded border transition-colors ${
                        (singleComp.showCircle ?? true)
                          ? 'bg-blue-600 text-white border-blue-600 font-medium'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      円あり
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateComponent(singleComp.id, { showCircle: false })
                      }
                      className={`py-1 text-[11px] rounded border transition-colors ${
                        !(singleComp.showCircle ?? true)
                          ? 'bg-blue-600 text-white border-blue-600 font-medium'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      円なし
                    </button>
                  </div>
                </div>
              )}

              {/* Polarized Capacitor style switcher (Standard vs New JIS) */}
              {singleComp.type === 'capacitor_polarized' && (
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-medium text-slate-600 block">
                    コンデンサ記号スタイル
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateComponent(singleComp.id, { polarizedStyle: 'standard' })
                      }
                      className={`py-1 text-[10px] rounded border transition-colors ${
                        (singleComp.polarizedStyle ?? 'standard') === 'standard'
                          ? 'bg-blue-600 text-white border-blue-600 font-medium'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      新JIS 平行線 (+)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateComponent(singleComp.id, { polarizedStyle: 'jis' })
                      }
                      className={`py-1 text-[10px] rounded border transition-colors ${
                        singleComp.polarizedStyle === 'jis'
                          ? 'bg-blue-600 text-white border-blue-600 font-medium'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      曲線極板 (+)
                    </button>
                  </div>
                </div>
              )}

              {/* Voltmeter / Ammeter DC/AC auxiliary symbol switcher */}
              {(singleComp.type === 'voltmeter' ||
                singleComp.type === 'ammeter') && (
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-medium text-slate-600 block">
                    直流 / 交流 補助記号
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {([
                      { value: 'none', label: 'なし' },
                      { value: 'dc', label: '直流 (—)' },
                      { value: 'ac', label: '交流 (~)' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          updateComponent(singleComp.id, { meterMode: opt.value })
                        }
                        className={`py-1 text-[10px] rounded border transition-colors ${
                          (singleComp.meterMode ?? 'none') === opt.value
                            ? 'bg-blue-600 text-white border-blue-600 font-medium'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Op-Amp Vcc / Vee power pins toggle */}
              {singleComp.type === 'opamp' && (
                <div className="pt-1 border-t border-slate-100">
                  <label className="flex items-center justify-between text-[11px] text-slate-700 cursor-pointer">
                    <span className="font-medium">電源ピン (Vcc / Vee) を表示</span>
                    <input
                      type="checkbox"
                      checked={singleComp.showPowerPins ?? false}
                      onChange={(e) =>
                        updateComponent(singleComp.id, {
                          showPowerPins: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300"
                    />
                  </label>
                </div>
              )}

              {/* Flip-Flop control pins & polarity customizer */}
              {FLIP_FLOP_TYPES.includes(singleComp.type) && (
                <FlipFlopControls
                  component={singleComp}
                  onChange={(ffConfig) =>
                    updateComponent(singleComp.id, { ffConfig })
                  }
                  onPinSuffixChange={(pinSuffix) =>
                    updateComponent(singleComp.id, { pinSuffix })
                  }
                />
              )}

              {/* Custom DIP / SIP IC Package live customization & resize */}
              {singleComp.type === 'custom_ic' && singleComp.customICData && (
                <CustomICControls
                  ic={singleComp.customICData}
                  onChange={(customICData) =>
                    updateComponent(singleComp.id, { customICData })
                  }
                />
              )}

              {/* Rotation (for non-frame components) */}
              {selectedCompScaleAllowed(singleComp.type) && (
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-medium text-slate-600 block">
                    サイズ（IC内部回路向け縮小）
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {([
                      { value: 1, label: '標準 1.0x' },
                      { value: 0.75, label: '小 0.75x' },
                      { value: 0.5, label: 'ミニ 0.5x' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          updateComponent(singleComp.id, { scale: opt.value })
                        }
                        className={`py-1 text-[10px] rounded border tabular-nums transition-colors ${
                          (singleComp.scale ?? 1) === opt.value
                            ? 'bg-blue-600 text-white border-blue-600 font-medium'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rotation (for non-frame components) */}
              {singleComp.type !== 'ic_frame' && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600">
                      回転角度
                    </span>
                    <button
                      type="button"
                      onClick={() => rotateComponent(singleComp.id)}
                      className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <RotateCw className="w-3 h-3" />
                      90°回転 (R)
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {ROTATIONS.map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() =>
                          updateComponent(singleComp.id, { rotation: deg })
                        }
                        className={`py-1 text-[11px] rounded border tabular-nums transition-colors ${
                          singleComp.rotation === deg
                            ? 'bg-blue-600 text-white border-blue-600 font-medium'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Frame Size & Line Style for IC Internal Frame */}
              {singleComp.type === 'ic_frame' && singleComp.frameData && (
                <div className="space-y-2.5 pt-1 border-t border-slate-100">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-600">
                        幅 ({pxToMm(singleComp.frameData.width)}mm)
                      </span>
                      <input
                        type="number"
                        step={GRID_SIZE}
                        min={80}
                        value={singleComp.frameData.width}
                        onChange={(e) => {
                          const w = Math.max(80, Number(e.target.value) || 80);
                          updateComponent(singleComp.id, {
                            frameData: { ...singleComp.frameData!, width: w },
                          });
                        }}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-600">
                        高さ ({pxToMm(singleComp.frameData.height)}mm)
                      </span>
                      <input
                        type="number"
                        step={GRID_SIZE}
                        min={60}
                        value={singleComp.frameData.height}
                        onChange={(e) => {
                          const h = Math.max(60, Number(e.target.value) || 60);
                          updateComponent(singleComp.id, {
                            frameData: { ...singleComp.frameData!, height: h },
                          });
                        }}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-600">枠線の種類</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['dashed', 'dash-dot'] as const).map((style) => (
                        <button
                          key={style}
                          type="button"
                          onClick={() =>
                            updateComponent(singleComp.id, {
                              frameData: {
                                ...singleComp.frameData!,
                                lineStyle: style,
                              },
                            })
                          }
                          className={`py-1 text-[11px] rounded border transition-colors ${
                            singleComp.frameData?.lineStyle === style
                              ? 'bg-blue-600 text-white border-blue-600 font-medium'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {style === 'dashed' ? '破線' : '一点鎖線'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleGenerateTruthTable}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-violet-300 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-semibold transition-colors"
            >
              <Table2 className="w-3.5 h-3.5" />
              選択回路から真理値表を生成
            </button>

            <button
              type="button"
              onClick={handleSaveAsMyIC}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              選択範囲をマイICとして保存
            </button>

            <button
              type="button"
              onClick={deleteSelection}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              この部品を削除 (Delete)
            </button>
          </>
        ) : singleWire ? (
          <div className="space-y-3">
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
              <p className="text-xs font-bold text-slate-800">選択中の配線</p>
              <p className="text-[11px] text-slate-600">
                経由点数: {singleWire.waypoints.length}
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                選択中の配線上をクリックすると、そのグリッド点からT字分岐配線を開始できます。十字交差（＋）の交点をクリックすると接続ドット（●）を切替できます。
              </p>
            </div>
            {(() => {
              const wireCrossings = findWireCrossings(
                project.wires,
                project.components
              ).filter((c) => c.wireIds.includes(singleWire.id));
              if (wireCrossings.length === 0) return null;
              return (
                <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-700">
                    十字交差の接続ドット (●) 切替
                  </p>
                  <div className="space-y-1.5">
                    {wireCrossings.map((c) => {
                      const isOn = manualJunctions.some(
                        (mp) =>
                          Math.abs(mp.x - c.point.x) <= 1 &&
                          Math.abs(mp.y - c.point.y) <= 1
                      );
                      return (
                        <button
                          key={`${c.point.x}_${c.point.y}`}
                          type="button"
                          onClick={() => toggleManualJunction(c.point)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors ${
                            isOn
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          <span className="tabular-nums">
                            交点 ({c.point.x}, {c.point.y})
                          </span>
                          <span className="whitespace-nowrap">
                            {isOn ? '接続済み (● 導通あり)' : '＋ 立体交差 (絶縁)'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            {!singleWire.isDiagonal && (
              <button
                type="button"
                onClick={() => {
                  const count = beautifyWires([singleWire.id]);
                  if (count > 0) {
                    showToast('配線を直角に整形しました', 'success');
                  } else {
                    showToast('この配線はすでに最適な直角ルートです', 'info');
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5" />
                この配線を直角に整形
              </button>
            )}
            <button
              type="button"
              onClick={deleteSelection}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              この配線を削除 (Delete)
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-700">図面ステータス</p>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-slate-50 rounded-md p-2 border border-slate-100">
                  <div className="text-base font-bold text-slate-800 tabular-nums">
                    {project.components.length}
                  </div>
                  <div className="text-[10px] text-slate-500">配置部品</div>
                </div>
                <div className="bg-slate-50 rounded-md p-2 border border-slate-100">
                  <div className="text-base font-bold text-slate-800 tabular-nums">
                    {project.wires.length}
                  </div>
                  <div className="text-[10px] text-slate-500">配線数</div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 pt-1">
                出力スケール: 20px = 5mm（実寸）
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-700">操作・ショートカット</p>
              <ul className="space-y-1.5 text-[11px] text-slate-600">
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">範囲選択</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    左ドラッグ
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">複数選択 追加/解除</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    Shift+Click
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">90°回転</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    R
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">選択を削除</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    Del / BS
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">戻す / やり直し</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    Ctrl+Z / Y
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">コピー (選択:図面 / 未選択:Word)</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    Ctrl+C
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">選択 / 手のひら</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    V / H
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">グリッド間隔</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    G
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">ズーム</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    Ctrl+ホイール
                  </kbd>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">画面スクロール</span>
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] whitespace-nowrap shrink-0">
                    ホイール / Shift
                  </kbd>
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
