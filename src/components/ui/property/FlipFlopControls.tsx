import React from 'react';
import type { CircuitComponent, FlipFlopConfig } from '../../../types/circuit';
import { resolveFFConfig } from '../../../utils/geometry';

interface FlipFlopControlsProps {
  component: CircuitComponent;
  onChange: (nextConfig: FlipFlopConfig) => void;
  onPinSuffixChange: (pinSuffix: string) => void;
}

/** Property panel controls for RS / D / T / JK Flip-Flop pins, suffix, clock layout, polarity, and Q̄ visibility */
export const FlipFlopControls: React.FC<FlipFlopControlsProps> = ({
  component,
  onChange,
  onPinSuffixChange,
}) => {
  const ff = resolveFFConfig(component);
  const patchFF = (patch: Partial<FlipFlopConfig>) => onChange({ ...ff, ...patch });

  return (
    <div className="space-y-2.5 pt-1.5 border-t border-slate-100">
      <span className="text-[11px] font-semibold text-slate-700 block">
        制御ピン・極性設定
      </span>

      {/* Batch Pin Subscript Suffix */}
      <label className="space-y-1 block">
        <span className="text-[10px] text-slate-600 block">
          ピン添字（サフィックス）
        </span>
        <input
          type="text"
          value={component.pinSuffix ?? ''}
          onChange={(e) => onPinSuffixChange(e.target.value)}
          placeholder="例: 0, 1, A（J₀, K₀, Q̄₀等）"
          className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </label>

      {/* Clock Position (Left Standard vs Top IC-Internal) for JK / D / T FF */}
      {component.type !== 'ff_rs' && (
        <div className="space-y-1">
          <span className="text-[10px] text-slate-600 block">
            クロック配置レイアウト
          </span>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => patchFF({ clockPosition: 'left' })}
              className={`py-1 text-[10px] rounded border transition-colors ${
                (ff.clockPosition ?? 'left') === 'left'
                  ? 'bg-blue-600 text-white border-blue-600 font-medium'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              左辺 (標準)
            </button>
            <button
              type="button"
              onClick={() => patchFF({ clockPosition: 'top' })}
              className={`py-1 text-[10px] rounded border transition-colors ${
                ff.clockPosition === 'top'
                  ? 'bg-blue-600 text-white border-blue-600 font-medium'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              上辺 (IC用)
            </button>
          </div>
        </div>
      )}

      {/* Clock Cp */}
      <div className="space-y-1">
        <label className="flex items-center justify-between text-[11px] text-slate-700 cursor-pointer">
          <span>Cp (クロック入力)</span>
          <input
            type="checkbox"
            checked={ff.showClock}
            onChange={(e) => patchFF({ showClock: e.target.checked })}
            className="rounded border-slate-300"
          />
        </label>
        {ff.showClock && (
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => patchFF({ clockFallingEdge: true })}
              className={`py-1 text-[10px] rounded border transition-colors ${
                ff.clockFallingEdge
                  ? 'bg-blue-600 text-white border-blue-600 font-medium'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              立ち下がり (○▷)
            </button>
            <button
              type="button"
              onClick={() => patchFF({ clockFallingEdge: false })}
              className={`py-1 text-[10px] rounded border transition-colors ${
                !ff.clockFallingEdge
                  ? 'bg-blue-600 text-white border-blue-600 font-medium'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              立ち上がり (▷)
            </button>
          </div>
        )}
      </div>

      {/* PR (Preset) */}
      <div className="space-y-1">
        <label className="flex items-center justify-between text-[11px] text-slate-700 cursor-pointer">
          <span>PR (プリセット)</span>
          <input
            type="checkbox"
            checked={ff.showPreset}
            onChange={(e) => patchFF({ showPreset: e.target.checked })}
            className="rounded border-slate-300"
          />
        </label>
        {ff.showPreset && (
          <label className="flex items-center justify-between text-[10px] text-slate-500 pl-2 cursor-pointer">
            <span>負論理丸 (○) を付ける</span>
            <input
              type="checkbox"
              checked={ff.presetInverted}
              onChange={(e) => patchFF({ presetInverted: e.target.checked })}
              className="rounded border-slate-300"
            />
          </label>
        )}
      </div>

      {/* CLR (Clear) */}
      <div className="space-y-1">
        <label className="flex items-center justify-between text-[11px] text-slate-700 cursor-pointer">
          <span>CLR (クリア/リセット)</span>
          <input
            type="checkbox"
            checked={ff.showClear}
            onChange={(e) => patchFF({ showClear: e.target.checked })}
            className="rounded border-slate-300"
          />
        </label>
        {ff.showClear && (
          <label className="flex items-center justify-between text-[10px] text-slate-500 pl-2 cursor-pointer">
            <span>負論理丸 (○) を付ける</span>
            <input
              type="checkbox"
              checked={ff.clearInverted}
              onChange={(e) => patchFF({ clearInverted: e.target.checked })}
              className="rounded border-slate-300"
            />
          </label>
        )}
      </div>

      {/* Q̄ (Inverted Output) toggle */}
      <label className="flex items-center justify-between text-[11px] text-slate-700 cursor-pointer pt-0.5">
        <span>Q̄ (反転出力) ピンを表示</span>
        <input
          type="checkbox"
          checked={ff.showQBar !== false}
          onChange={(e) => patchFF({ showQBar: e.target.checked })}
          className="rounded border-slate-300"
        />
      </label>
    </div>
  );
};
