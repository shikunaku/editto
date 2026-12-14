import React from 'react';
import { Settings2, X } from 'lucide-react';
import { useCircuitStore } from '../../store/useCircuitStore';
import {
  DEFAULT_PLACEMENT_SETTINGS,
  FONT_SIZE_OPTIONS,
  JAPANESE_FONT_OPTIONS,
  LATIN_FONT_OPTIONS,
} from '../../types/settings';

/**
 * Modal for configuring default placement presets (labels, values, FF control pins,
 * transistor circle, DIP pin numbers) applied automatically to newly placed components.
 */
export const DefaultSettingsModal: React.FC = () => {
  const {
    isDefaultSettingsModalOpen,
    setDefaultSettingsModalOpen,
    project,
    updateDefaultSettings,
    showToast,
  } = useCircuitStore();

  if (!isDefaultSettingsModalOpen) return null;

  const d = project.settings.defaults;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Settings2 className="w-4.5 h-4.5 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              フォント・初期表示プリセット設定
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDefaultSettingsModalOpen(false)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs max-h-[75vh] overflow-y-auto">
          {/* 0. Default Font & Size Settings */}
          <div className="space-y-2.5">
            <h3 className="font-semibold text-slate-800 border-b border-slate-100 pb-1">
              1. フォント・サイズ設定（現在の図面と次回起動時に適用）
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-600 block">
                  英数字フォント
                </span>
                <select
                  value={d.defaultLatinFont}
                  onChange={(e) =>
                    updateDefaultSettings({ defaultLatinFont: e.target.value })
                  }
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white text-xs"
                >
                  {LATIN_FONT_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-600 block">
                  日本語フォント
                </span>
                <select
                  value={d.defaultJapaneseFont}
                  onChange={(e) =>
                    updateDefaultSettings({ defaultJapaneseFont: e.target.value })
                  }
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white text-xs"
                >
                  {JAPANESE_FONT_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-600 block">
                  基準サイズ (pt)
                </span>
                <select
                  value={d.defaultFontSizePt}
                  onChange={(e) =>
                    updateDefaultSettings({
                      defaultFontSizePt: Number(e.target.value),
                    })
                  }
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white text-xs tabular-nums"
                >
                  {FONT_SIZE_OPTIONS.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}pt
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* 2. Initial Labels & Default Values */}
          <div className="space-y-2.5">
            <h3 className="font-semibold text-slate-800 border-b border-slate-100 pb-1">
              2. 初期ラベル・定数の自動表示
            </h3>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-700">
                配置時に記号名（R1, C1, FF1, Tr1 等）を最初から表示
              </span>
              <input
                type="checkbox"
                checked={d.showInitialLabels}
                onChange={(e) =>
                  updateDefaultSettings({ showInitialLabels: e.target.checked })
                }
                className="rounded border-slate-300"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-700">
                配置時に定数・型番を最初から表示
              </span>
              <input
                type="checkbox"
                checked={d.showInitialValues}
                onChange={(e) =>
                  updateDefaultSettings({ showInitialValues: e.target.checked })
                }
                className="rounded border-slate-300"
              />
            </label>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-600 block">
                  抵抗のデフォルト定数
                </span>
                <input
                  type="text"
                  value={d.defaultResistorValue}
                  onChange={(e) =>
                    updateDefaultSettings({ defaultResistorValue: e.target.value })
                  }
                  placeholder="例: 10kΩ"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-600 block">
                  コンデンサのデフォルト定数
                </span>
                <input
                  type="text"
                  value={d.defaultCapacitorValue}
                  onChange={(e) =>
                    updateDefaultSettings({ defaultCapacitorValue: e.target.value })
                  }
                  placeholder="例: 0.1μF"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                />
              </label>
            </div>
          </div>

          {/* 3. Flip-Flop Defaults */}
          <div className="space-y-2.5">
            <h3 className="font-semibold text-slate-800 border-b border-slate-100 pb-1">
              3. フリップフロップ（FF）のデフォルト仕様
            </h3>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-700">
                新規配置時に PR（プリセット）/ CLR（クリア）ピンを付ける
              </span>
              <input
                type="checkbox"
                checked={d.ffDefaultPresetClear}
                onChange={(e) =>
                  updateDefaultSettings({ ffDefaultPresetClear: e.target.checked })
                }
                className="rounded border-slate-300"
              />
            </label>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-700">クロック（Cp）の初期配置</span>
              <div className="grid grid-cols-2 gap-1.5 w-60 shrink-0">
                <button
                  type="button"
                  onClick={() => updateDefaultSettings({ ffDefaultClockPosition: 'left' })}
                  className={`py-1 px-2 rounded border text-[11px] whitespace-nowrap transition-colors ${
                    (d.ffDefaultClockPosition ?? 'left') === 'left'
                      ? 'bg-blue-600 text-white border-blue-600 font-medium'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  左辺 (標準)
                </button>
                <button
                  type="button"
                  onClick={() => updateDefaultSettings({ ffDefaultClockPosition: 'top' })}
                  className={`py-1 px-2 rounded border text-[11px] whitespace-nowrap transition-colors ${
                    d.ffDefaultClockPosition === 'top'
                      ? 'bg-blue-600 text-white border-blue-600 font-medium'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  上辺 (IC用)
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-700">クロック（Cp）の初期トリガ極性</span>
              <div className="grid grid-cols-2 gap-1.5 w-60 shrink-0">
                <button
                  type="button"
                  onClick={() => updateDefaultSettings({ ffDefaultClockFalling: true })}
                  className={`py-1 px-2 rounded border text-[11px] whitespace-nowrap transition-colors ${
                    d.ffDefaultClockFalling
                      ? 'bg-blue-600 text-white border-blue-600 font-medium'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  立ち下がり (○▷)
                </button>
                <button
                  type="button"
                  onClick={() => updateDefaultSettings({ ffDefaultClockFalling: false })}
                  className={`py-1 px-2 rounded border text-[11px] whitespace-nowrap transition-colors ${
                    !d.ffDefaultClockFalling
                      ? 'bg-blue-600 text-white border-blue-600 font-medium'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  立ち上がり (▷)
                </button>
              </div>
            </div>
          </div>

          {/* 4. Transistor & DIP Package Defaults */}
          <div className="space-y-2.5">
            <h3 className="font-semibold text-slate-800 border-b border-slate-100 pb-1">
              4. トランジスタ ＆ DIPパッケージのデフォルト仕様
            </h3>
            <div className="flex items-center justify-between">
              <span className="text-slate-700">トランジスタの外周円</span>
              <div className="grid grid-cols-2 gap-1.5 w-44">
                <button
                  type="button"
                  onClick={() => updateDefaultSettings({ transistorDefaultCircle: true })}
                  className={`py-1 px-2 rounded border text-[11px] transition-colors ${
                    d.transistorDefaultCircle
                      ? 'bg-blue-600 text-white border-blue-600 font-medium'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  円あり
                </button>
                <button
                  type="button"
                  onClick={() => updateDefaultSettings({ transistorDefaultCircle: false })}
                  className={`py-1 px-2 rounded border text-[11px] transition-colors ${
                    !d.transistorDefaultCircle
                      ? 'bg-blue-600 text-white border-blue-600 font-medium'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  円なし
                </button>
              </div>
            </div>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-700">
                DIP/SIPパッケージのピン番号を初期表示する
              </span>
              <input
                type="checkbox"
                checked={d.dipDefaultShowPinNumbers}
                onChange={(e) =>
                  updateDefaultSettings({ dipDefaultShowPinNumbers: e.target.checked })
                }
                className="rounded border-slate-300"
              />
            </label>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              updateDefaultSettings(DEFAULT_PLACEMENT_SETTINGS);
              showToast('初期設定をデフォルトに戻しました', 'info');
            }}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            初期値にリセット
          </button>
          <button
            type="button"
            onClick={() => setDefaultSettingsModalOpen(false)}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
