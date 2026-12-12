import React, { useEffect, useState } from 'react';
import { BookmarkPlus, X } from 'lucide-react';
import { useCircuitStore } from '../../store/useCircuitStore';

/**
 * Dialog for registering the currently selected canvas elements (IC frame + internal
 * gates + internal wires + labels) as a reusable "My IC" preset in the left palette.
 */
export const SaveMyICModal: React.FC = () => {
  const {
    isSaveMyICModalOpen,
    setSaveMyICModalOpen,
    project,
    selectedIds,
    saveSelectionAsMyIC,
    showToast,
  } = useCircuitStore();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const selectedSet = new Set(selectedIds);
  const selectedComps = project.components.filter((c) => selectedSet.has(c.id));
  const selectedWires = project.wires.filter((w) => selectedSet.has(w.id));

  useEffect(() => {
    if (!isSaveMyICModalOpen) return;
    const state = useCircuitStore.getState();
    const selSet = new Set(state.selectedIds);
    const primaryIC = state.project.components.find(
      (c) => selSet.has(c.id) && c.type === 'custom_ic'
    );
    const suggested =
      primaryIC?.value?.trim() ||
      primaryIC?.customICData?.modelName?.trim() ||
      'マイIC';
    setName(suggested);
    setDescription('');
  }, [isSaveMyICModalOpen]);

  if (!isSaveMyICModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const saved = saveSelectionAsMyIC(name.trim(), description.trim() || undefined);
    if (saved) {
      showToast(`「${saved.name}」をマイICパレットに登録しました`, 'success');
    }
    setSaveMyICModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <BookmarkPlus className="w-4.5 h-4.5 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900">
              選択範囲をマイICとして保存
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setSaveMyICModalOpen(false)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg px-3 py-2 text-[11px] text-amber-900">
            登録対象: 部品 <strong>{selectedComps.length}個</strong> / 配線{' '}
            <strong>{selectedWires.length}本</strong>（相対座標・内部配線・回転状態を保持して保存します）
          </div>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-700 block">
              プリセット名 <span className="text-red-500">*</span>
            </span>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例: 74LS540 (シュミット8ch), 74LS76 (JK-FF×2)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-700 block">
              メモ・説明（任意）
            </span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="例: 実験3で使用する20ピンDIP"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>登録先カテゴリ: 左パレット「マイIC (保存済み)」</span>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSaveMyICModalOpen(false)}
              className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              キャンセル
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs"
            >
              マイICに登録
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
