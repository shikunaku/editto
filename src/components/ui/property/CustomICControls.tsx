import React from 'react';
import { GRID_SIZE } from '../../../constants/grid';
import type {
  CustomICNotchPosition,
  CustomICTemplate,
} from '../../../types/circuit';
import { createEmptyDIPTemplate } from '../../../utils/geometry';

interface CustomICControlsProps {
  ic: CustomICTemplate;
  onChange: (nextIC: CustomICTemplate) => void;
}

/** Property panel controls for live DIP/SIP pin count, size, pitch, notch, and pin number display */
export const CustomICControls: React.FC<CustomICControlsProps> = ({
  ic,
  onChange,
}) => {
  const patchIC = (patch: Partial<CustomICTemplate>) => onChange({ ...ic, ...patch });
  const isDip = (ic.packageType ?? 'dip') === 'dip';
  const totalPins = ic.leftPinCount + ic.rightPinCount;

  const handleDipPinCountChange = (nextEven: number) => {
    const rebuilt = createEmptyDIPTemplate(nextEven, {
      orientation: ic.orientation ?? 'vertical',
      pinPitch: ic.pinPitch ?? 40,
      showPinNumbers: ic.showPinNumbers,
      bodyWidth: (ic.orientation ?? 'vertical') === 'vertical' ? ic.bodyWidth : undefined,
      bodyHeight:
        (ic.orientation ?? 'vertical') === 'horizontal' ? ic.bodyHeight : undefined,
    });
    const prevNames = new Map(ic.pins.map((p) => [p.id, p.name]));
    rebuilt.pins = rebuilt.pins.map((p) => ({
      ...p,
      name: prevNames.get(p.id) ?? '',
    }));
    patchIC({
      leftPinCount: rebuilt.leftPinCount,
      rightPinCount: rebuilt.rightPinCount,
      pins: rebuilt.pins,
      bodyWidth: rebuilt.bodyWidth,
      bodyHeight: rebuilt.bodyHeight,
    });
  };

  return (
    <div className="space-y-2.5 pt-1.5 border-t border-slate-100">
      <span className="text-[11px] font-semibold text-slate-700 block">
        ICパッケージ設定・リサイズ
      </span>

      {isDip && (
        <div className="space-y-1">
          <span className="text-[10px] text-slate-600 block">
            ピン数 (4〜40 偶数)
          </span>
          <div className="flex items-center gap-1">
            {([8, 14, 16, 20] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => handleDipPinCountChange(cnt)}
                className={`flex-1 py-0.5 text-[10px] rounded border tabular-nums transition-colors ${
                  totalPins === cnt
                    ? 'bg-blue-600 text-white border-blue-600 font-medium'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cnt}
              </button>
            ))}
            <input
              type="number"
              min={4}
              max={40}
              step={2}
              value={totalPins}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v >= 4 && v <= 40 && v % 2 === 0) {
                  handleDipPinCountChange(v);
                }
              }}
              className="w-12 px-1 py-0.5 text-[10px] border border-slate-300 rounded text-center tabular-nums"
            />
          </div>
        </div>
      )}

      <label className="flex items-center justify-between text-[11px] text-slate-700 cursor-pointer">
        <span>ピン番号を表示</span>
        <input
          type="checkbox"
          checked={ic.showPinNumbers !== false}
          onChange={(e) => patchIC({ showPinNumbers: e.target.checked })}
          className="rounded border-slate-300"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] text-slate-600 block">
            幅 ({ic.bodyWidth / GRID_SIZE}マス)
          </span>
          <input
            type="number"
            step={40}
            min={80}
            max={880}
            value={ic.bodyWidth}
            onChange={(e) =>
              patchIC({
                bodyWidth: Math.max(
                  80,
                  Math.round((Number(e.target.value) || 80) / 40) * 40
                ),
              })
            }
            className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md tabular-nums"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] text-slate-600 block">
            高さ ({ic.bodyHeight / GRID_SIZE}マス)
          </span>
          <input
            type="number"
            step={40}
            min={80}
            max={880}
            value={ic.bodyHeight}
            onChange={(e) =>
              patchIC({
                bodyHeight: Math.max(
                  80,
                  Math.round((Number(e.target.value) || 80) / 40) * 40
                ),
              })
            }
            className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md tabular-nums"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] text-slate-600 block">ピン間隔</span>
          <select
            value={ic.pinPitch ?? 40}
            onChange={(e) => patchIC({ pinPitch: Number(e.target.value) })}
            className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value={40}>2マス (40px)</option>
            <option value={20}>1マス (20px)</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] text-slate-600 block">ノッチ</span>
          <select
            value={ic.notchPosition ?? 'top'}
            onChange={(e) =>
              patchIC({ notchPosition: e.target.value as CustomICNotchPosition })
            }
            className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="top">上端</option>
            <option value="right">右端</option>
            <option value="left">左端</option>
            <option value="none">なし</option>
          </select>
        </label>
      </div>
    </div>
  );
};
