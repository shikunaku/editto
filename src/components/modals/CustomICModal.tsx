import React, { useMemo, useState } from 'react';
import { Cpu, X } from 'lucide-react';
import { ptToSvgPx } from '../../constants/grid';
import { useCircuitStore } from '../../store/useCircuitStore';
import type {
  CustomICNotchPosition,
  CustomICOrientation,
  CustomICPackageType,
  CustomICPin,
  CustomICTemplate,
} from '../../types/circuit';
import { buildSvgFontFamily } from '../../types/settings';
import { computeCustomICDimensions } from '../../utils/geometry';
import { CustomICBlock } from '../symbols/CustomICBlock';

interface PinRow {
  number: string;
  name: string;
}

function buildDipPinRows(
  totalEvenPins: number,
  orientation: CustomICOrientation
): { sideA: PinRow[]; sideB: PinRow[] } {
  const half = Math.max(2, Math.min(20, Math.round(totalEvenPins / 2)));
  if (orientation === 'vertical') {
    // Counter-clockwise DIP: left top->bottom 1..half, right top->bottom 2*half..half+1
    return {
      sideA: Array.from({ length: half }, (_, i) => ({ number: String(i + 1), name: '' })),
      sideB: Array.from({ length: half }, (_, i) => ({
        number: String(half * 2 - i),
        name: '',
      })),
    };
  }
  // Horizontal DIP: top left->right half..1, bottom left->right half+1..2*half
  return {
    sideA: Array.from({ length: half }, (_, i) => ({ number: String(half - i), name: '' })),
    sideB: Array.from({ length: half }, (_, i) => ({
      number: String(half + 1 + i),
      name: '',
    })),
  };
}

function buildSipPinRows(count: number): PinRow[] {
  const clamped = Math.max(1, Math.min(20, count));
  return Array.from({ length: clamped }, (_, i) => ({
    number: String(i + 1),
    name: '',
  }));
}

export const CustomICModal: React.FC = () => {
  const {
    isCustomICModalOpen,
    setCustomICModalOpen,
    addCustomICTemplate,
    setPlacingComponent,
    showToast,
    project,
  } = useCircuitStore();

  const [modelName, setModelName] = useState('DIP-16');
  const [packageType, setPackageType] = useState<CustomICPackageType>('dip');
  const [orientation, setOrientation] = useState<CustomICOrientation>('vertical');
  const [notchPosition, setNotchPosition] = useState<CustomICNotchPosition>('top');
  const [pinPitch, setPinPitch] = useState<number>(40);
  const [showPinNumbers, setShowPinNumbers] = useState<boolean>(
    project.settings.defaults.dipDefaultShowPinNumbers
  );
  const [bodyWidth, setBodyWidth] = useState<number>(160);
  const [bodyHeight, setBodyHeight] = useState<number>(360);
  const [sideAPins, setSideAPins] = useState<PinRow[]>(
    () => buildDipPinRows(16, 'vertical').sideA
  );
  const [sideBPins, setSideBPins] = useState<PinRow[]>(
    () => buildDipPinRows(16, 'vertical').sideB
  );

  const fontFamily = buildSvgFontFamily(project.settings.font);
  const fontSizePx = ptToSvgPx(project.settings.font.fontSizePt);

  const previewTemplate = useMemo<CustomICTemplate>(() => {
    const sideAKey = orientation === 'vertical' ? 'left' : 'top';
    const sideBKey = orientation === 'vertical' ? 'right' : 'bottom';

    const pins: CustomICPin[] = [
      ...sideAPins.map((p, i) => ({
        id: `A_${i + 1}`,
        number: p.number,
        name: p.name,
        side: sideAKey as 'left' | 'top',
        index: i,
      })),
      ...(packageType === 'dip'
        ? sideBPins.map((p, i) => ({
            id: `B_${i + 1}`,
            number: p.number,
            name: p.name,
            side: sideBKey as 'right' | 'bottom',
            index: i,
          }))
        : []),
    ];

    return {
      id: 'preview_ic',
      modelName: modelName.trim() || 'IC',
      packageType,
      orientation,
      notchPosition: packageType === 'sip' ? 'none' : notchPosition,
      pinPitch,
      showPinNumbers,
      leftPinCount: sideAPins.length,
      rightPinCount: packageType === 'dip' ? sideBPins.length : 0,
      pins,
      bodyWidth,
      bodyHeight,
    };
  }, [
    bodyHeight,
    bodyWidth,
    modelName,
    notchPosition,
    orientation,
    packageType,
    pinPitch,
    showPinNumbers,
    sideAPins,
    sideBPins,
  ]);

  if (!isCustomICModalOpen) return null;

  const autoResize = (
    countA: number,
    countB: number,
    nextOrient: CustomICOrientation,
    nextPitch: number,
    nextPkg: CustomICPackageType
  ) => {
    const dims = computeCustomICDimensions(
      countA,
      nextPkg === 'dip' ? countB : 0,
      nextOrient,
      nextPitch,
      nextPkg
    );
    setBodyWidth(dims.bodyWidth);
    setBodyHeight(dims.bodyHeight);
  };

  const applyDipTotalPins = (totalEven: number, nextOrient: CustomICOrientation = orientation) => {
    const clampedEven = Math.max(4, Math.min(40, Math.round(totalEven / 2) * 2));
    const { sideA, sideB } = buildDipPinRows(clampedEven, nextOrient);
    setSideAPins(sideA);
    setSideBPins(sideB);
    autoResize(sideA.length, sideB.length, nextOrient, pinPitch, 'dip');
  };

  const handlePackageTypeChange = (nextPkg: CustomICPackageType) => {
    setPackageType(nextPkg);
    if (nextPkg === 'sip') {
      const rows = buildSipPinRows(Math.min(sideAPins.length, 8) || 3);
      setSideAPins(rows);
      setSideBPins([]);
      setNotchPosition('none');
      setModelName(`SIP-${rows.length}`);
      autoResize(rows.length, 0, orientation, pinPitch, 'sip');
    } else {
      const { sideA, sideB } = buildDipPinRows(16, orientation);
      setSideAPins(sideA);
      setSideBPins(sideB);
      setNotchPosition(orientation === 'horizontal' ? 'right' : 'top');
      setModelName('DIP-16');
      autoResize(sideA.length, sideB.length, orientation, pinPitch, 'dip');
    }
  };

  const handleOrientationChange = (nextOrient: CustomICOrientation) => {
    setOrientation(nextOrient);
    if (packageType === 'dip') {
      setNotchPosition(nextOrient === 'horizontal' ? 'right' : 'top');
      applyDipTotalPins(sideAPins.length + sideBPins.length, nextOrient);
    } else {
      autoResize(sideAPins.length, 0, nextOrient, pinPitch, 'sip');
    }
  };

  const applyQuickPreset = (preset: 'dip8' | 'dip14' | 'dip16' | 'dip20h' | 'sip3') => {
    if (preset === 'sip3') {
      setPackageType('sip');
      setOrientation('vertical');
      setNotchPosition('none');
      setPinPitch(40);
      setModelName('7805');
      setSideAPins([
        { number: '1', name: 'IN' },
        { number: '2', name: 'GND' },
        { number: '3', name: 'OUT' },
      ]);
      setSideBPins([]);
      setBodyWidth(80);
      setBodyHeight(160);
      return;
    }

    setPackageType('dip');
    setPinPitch(40);
    if (preset === 'dip20h') {
      setOrientation('horizontal');
      setNotchPosition('right');
      setModelName('DIP-20');
      const { sideA, sideB } = buildDipPinRows(20, 'horizontal');
      setSideAPins(sideA);
      setSideBPins(sideB);
      setBodyWidth(440);
      setBodyHeight(160);
      return;
    }

    const total = preset === 'dip8' ? 8 : preset === 'dip14' ? 14 : 16;
    setOrientation('vertical');
    setNotchPosition('top');
    setModelName(`DIP-${total}`);
    const { sideA, sideB } = buildDipPinRows(total, 'vertical');
    setSideAPins(sideA);
    setSideBPins(sideB);
    autoResize(sideA.length, sideB.length, 'vertical', 40, 'dip');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `ic_tpl_${Date.now().toString(36)}`;
    const template: CustomICTemplate = {
      ...previewTemplate,
      id,
      modelName: modelName.trim() || 'CUSTOM_IC',
    };
    addCustomICTemplate(template);
    setPlacingComponent('custom_ic', id);
    setCustomICModalOpen(false);
    showToast(`カスタムIC「${template.modelName}」をパレットに追加しました`, 'success');
  };

  const previewHalfW = previewTemplate.bodyWidth / 2 + 56;
  const previewHalfH = previewTemplate.bodyHeight / 2 + 44;
  const sideALabel =
    packageType === 'sip'
      ? '単列ピン'
      : orientation === 'vertical'
        ? '左側のピン'
        : '上側のピン';
  const sideBLabel = orientation === 'vertical' ? '右側のピン' : '下側のピン';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Cpu className="w-4.5 h-4.5 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              汎用ICパッケージ作成（DIP 4〜40ピン / SIP 1列 / 内外両面スナップ）
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCustomICModalOpen(false)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-slate-600 font-medium text-[11px] mr-1">
              クイック作成:
            </span>
            <button
              type="button"
              onClick={() => applyQuickPreset('dip8')}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 text-slate-700 text-[11px]"
            >
              DIP-8 (縦)
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('dip14')}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 text-slate-700 text-[11px]"
            >
              DIP-14 (縦)
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('dip16')}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 text-slate-700 text-[11px]"
            >
              DIP-16 (縦)
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('dip20h')}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 text-slate-700 text-[11px]"
            >
              DIP-20 (横・右ノッチ)
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('sip3')}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 text-slate-700 text-[11px]"
            >
              SIP-3 (レギュレータ)
            </button>
          </div>

          {/* Core Package Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <label className="space-y-1 col-span-2">
              <span className="text-xs font-medium text-slate-700 block">IC型番</span>
              <input
                type="text"
                required
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder="例: 74LS76, ATmega328P"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700 block">配列タイプ</span>
              <select
                value={packageType}
                onChange={(e) =>
                  handlePackageTypeChange(e.target.value as CustomICPackageType)
                }
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="dip">DIP (2列対向)</option>
                <option value="sip">SIP (1列並び)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700 block">配置向き</span>
              <select
                value={orientation}
                onChange={(e) =>
                  handleOrientationChange(e.target.value as CustomICOrientation)
                }
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="vertical">縦型 (左右)</option>
                <option value="horizontal">横型 (上下)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700 block">ノッチ</span>
              <select
                value={notchPosition}
                disabled={packageType === 'sip'}
                onChange={(e) =>
                  setNotchPosition(e.target.value as CustomICNotchPosition)
                }
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:opacity-50"
              >
                <option value="top">上端</option>
                <option value="right">右端</option>
                <option value="left">左端</option>
                <option value="none">なし</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700 block">ピン間隔</span>
              <select
                value={pinPitch}
                onChange={(e) => {
                  const nextPitch = Number(e.target.value);
                  setPinPitch(nextPitch);
                  autoResize(
                    sideAPins.length,
                    sideBPins.length,
                    orientation,
                    nextPitch,
                    packageType
                  );
                }}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value={40}>2グリッド (40px)</option>
                <option value={20}>1グリッド (20px)</option>
              </select>
            </label>
          </div>

          {/* Pin Count + Size + Pin Number Toggle Row */}
          <div className="flex flex-wrap items-center gap-4 text-xs bg-slate-50/70 border border-slate-200/80 rounded-lg px-3 py-2">
            {packageType === 'dip' ? (
              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-700">総ピン数 (4〜40偶数):</span>
                <input
                  type="number"
                  min={4}
                  max={40}
                  step={2}
                  value={sideAPins.length + sideBPins.length}
                  onChange={(e) => applyDipTotalPins(Number(e.target.value) || 4)}
                  className="w-16 px-2 py-1 border border-slate-300 rounded-md bg-white tabular-nums"
                />
              </label>
            ) : (
              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-700">ピン数 (1〜20):</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={sideAPins.length}
                  onChange={(e) => {
                    const rows = buildSipPinRows(Number(e.target.value) || 1);
                    setSideAPins(rows);
                    autoResize(rows.length, 0, orientation, pinPitch, 'sip');
                  }}
                  className="w-16 px-2 py-1 border border-slate-300 rounded-md bg-white tabular-nums"
                />
              </label>
            )}

            <label className="flex items-center gap-1.5">
              <span className="text-slate-600">幅:</span>
              <input
                type="number"
                step={40}
                min={80}
                max={880}
                value={bodyWidth}
                onChange={(e) =>
                  setBodyWidth(
                    Math.max(80, Math.round((Number(e.target.value) || 80) / 40) * 40)
                  )
                }
                className="w-16 px-2 py-1 border border-slate-300 rounded-md bg-white tabular-nums"
              />
              <span className="text-slate-400">px</span>
            </label>

            <label className="flex items-center gap-1.5">
              <span className="text-slate-600">高さ:</span>
              <input
                type="number"
                step={40}
                min={80}
                max={880}
                value={bodyHeight}
                onChange={(e) =>
                  setBodyHeight(
                    Math.max(80, Math.round((Number(e.target.value) || 80) / 40) * 40)
                  )
                }
                className="w-16 px-2 py-1 border border-slate-300 rounded-md bg-white tabular-nums"
              />
              <span className="text-slate-400">px</span>
            </label>

            <label className="flex items-center gap-1.5 cursor-pointer ml-auto">
              <input
                type="checkbox"
                checked={showPinNumbers}
                onChange={(e) => setShowPinNumbers(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span className="font-medium text-slate-700">ピン番号を表示</span>
            </label>
          </div>

          {/* Pin Tables & Live Preview */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div
              className={`${packageType === 'sip' ? 'md:col-span-7' : 'md:col-span-4'} border border-slate-200 rounded-lg p-3 bg-slate-50/50 space-y-2`}
            >
              <div className="text-xs font-semibold text-slate-700">
                {sideALabel} ({sideAPins.length})
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {sideAPins.map((pin, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={pin.number}
                      onChange={(e) =>
                        setSideAPins((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, number: e.target.value } : p
                          )
                        )
                      }
                      className="w-12 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded text-center tabular-nums"
                    />
                    <input
                      type="text"
                      value={pin.name}
                      onChange={(e) =>
                        setSideAPins((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, name: e.target.value } : p
                          )
                        )
                      }
                      placeholder="ピン名 (任意)"
                      className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                    />
                  </div>
                ))}
              </div>
            </div>

            {packageType === 'dip' && (
              <div className="md:col-span-4 border border-slate-200 rounded-lg p-3 bg-slate-50/50 space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  {sideBLabel} ({sideBPins.length})
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {sideBPins.map((pin, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={pin.number}
                        onChange={(e) =>
                          setSideBPins((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, number: e.target.value } : p
                            )
                          )
                        }
                        className="w-12 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded text-center tabular-nums"
                      />
                      <input
                        type="text"
                        value={pin.name}
                        onChange={(e) =>
                          setSideBPins((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, name: e.target.value } : p
                            )
                          )
                        }
                        placeholder="ピン名 (任意)"
                        className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div
              className={`${packageType === 'sip' ? 'md:col-span-5' : 'md:col-span-4'} border border-slate-200 rounded-lg p-3 bg-white flex flex-col items-center justify-center min-h-[240px]`}
            >
              <span className="text-[11px] font-medium text-slate-500 mb-2">
                プレビュー (内外デュアル吸着)
              </span>
              <svg
                viewBox={`${-previewHalfW} ${-previewHalfH} ${previewHalfW * 2} ${previewHalfH * 2}`}
                className="w-full max-h-56"
              >
                <CustomICBlock
                  template={previewTemplate}
                  rotation={0}
                  label=""
                  value={previewTemplate.modelName}
                  showLabel={false}
                  showValue={false}
                  fontFamily={fontFamily}
                  fontSizePx={fontSizePx}
                />
              </svg>
            </div>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCustomICModalOpen(false)}
              className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              キャンセル
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs"
            >
              パレットに追加して配置
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
