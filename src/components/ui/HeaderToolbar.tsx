import React, { useRef } from 'react';
import {
  ClipboardCopy,
  Download,
  FolderOpen,
  Grid,
  Hand,
  Info,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from 'lucide-react';
import { useCircuitStore } from '../../store/useCircuitStore';
import { BrandLogo } from './BrandLogo';

interface HeaderToolbarProps {
  onCopyForWord: () => void;
  onDownloadSvg: () => void;
  onSaveProject: () => void;
  onOpenProjectFile: (file: File) => void;
  isLeftPanelOpen: boolean;
  onToggleLeftPanel: () => void;
  canToggleLeftPanel: boolean;
  isRightPanelOpen: boolean;
  onToggleRightPanel: () => void;
}

export const HeaderToolbar: React.FC<HeaderToolbarProps> = ({
  onCopyForWord,
  onDownloadSvg,
  onSaveProject,
  onOpenProjectFile,
  isLeftPanelOpen,
  onToggleLeftPanel,
  canToggleLeftPanel,
  isRightPanelOpen,
  onToggleRightPanel,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    project,
    activeTool,
    placingType,
    past,
    future,
    setProjectName,
    setActiveTool,
    setPlacingComponent,
    setDefaultSettingsModalOpen,
    setAboutModalOpen,
    setAiImportModalOpen,
    undo,
    redo,
    updateGridSettings,
    beautifyWires,
    clearCanvas,
    showToast,
  } = useCircuitStore();

  const activePage = project.pages.find((p) => p.id === project.activePageId);
  const isCircuitPage = (activePage?.kind ?? 'circuit') === 'circuit';

  const handleBeautifyWires = () => {
    const count = beautifyWires();
    if (count > 0) {
      showToast(`${count}本の配線を直角に自動整形しました`, 'success');
    } else {
      showToast('整形が必要な配線はありませんでした', 'info');
    }
  };

  const { grid } = project.settings;

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-3 flex items-center justify-between gap-3 shrink-0 shadow-xs z-20">
      {/* Left: Panel Toggle, Brand, Project Name, Tools & Edit Actions */}
      <div className="flex items-center gap-2.5 min-w-0">
        {canToggleLeftPanel && (
          <button
            type="button"
            onClick={onToggleLeftPanel}
            className={`p-1.5 rounded-lg transition-colors shrink-0 ${
              isLeftPanelOpen
                ? 'bg-slate-100 text-blue-600 hover:bg-slate-200/70'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
            }`}
            title={
              isLeftPanelOpen
                ? '左パネル（部品パレット）を閉じる'
                : '左パネル（部品パレット）を開く'
            }
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <BrandLogo size={28} className="shrink-0 shadow-xs rounded-md" />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-bold text-slate-900 tracking-tight">
                Editto
              </h1>
              <input
                type="text"
                value={project.projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-32 sm:w-44 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-transparent hover:border-slate-200 focus:border-blue-400 rounded focus:outline-none truncate"
                title="プロジェクト名（.edit保存時のファイル名）"
              />
            </div>
            <p className="text-[10px] text-slate-500">実験レポート回路図エディタ</p>
          </div>
        </div>

        <div className="h-6 w-px bg-slate-200 mx-0.5 hidden md:block" />

        {/* Select (V) / Hand Pan (H) / Text Label (A) Tool Toggle (circuit pages only) */}
        <div
          className={`flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0 transition-opacity ${
            !isCircuitPage ? 'opacity-40 pointer-events-none' : ''
          }`}
          aria-disabled={!isCircuitPage}
        >
          <button
            type="button"
            disabled={!isCircuitPage}
            onClick={() => {
              setPlacingComponent(null);
              setActiveTool('select');
            }}
            className={`p-1.5 rounded-md transition-colors ${
              isCircuitPage && activeTool === 'select' && placingType !== 'text_label'
                ? 'bg-white text-blue-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title={isCircuitPage ? '選択ツール (V)' : '回路図ページのみ使用可能'}
          >
            <MousePointer2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!isCircuitPage}
            onClick={() => setActiveTool('pan')}
            className={`p-1.5 rounded-md transition-colors ${
              isCircuitPage && activeTool === 'pan'
                ? 'bg-white text-blue-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title={isCircuitPage ? '手のひらツール (H)' : '回路図ページのみ使用可能'}
          >
            <Hand className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!isCircuitPage}
            onClick={() =>
              setPlacingComponent(placingType === 'text_label' ? null : 'text_label')
            }
            className={`px-2 py-1 rounded-md text-xs font-serif font-bold transition-colors ${
              isCircuitPage && placingType === 'text_label'
                ? 'bg-white text-blue-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title={
              isCircuitPage
                ? 'テキストラベル配置（~Qで上線、Cp_0で下付き文字）'
                : '回路図ページのみ使用可能'
            }
          >
            A
          </button>
        </div>

        <div className="h-6 w-px bg-slate-200 mx-0.5 hidden md:block" />

        {/* Undo / Redo / Grid / Clear */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
            title="元に戻す (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
            title="やり直し (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!isCircuitPage}
            onClick={() => updateGridSettings({ showGrid: !grid.showGrid })}
            className={`p-1.5 rounded-md transition-colors disabled:opacity-35 disabled:pointer-events-none ${
              isCircuitPage && grid.showGrid
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-500 hover:bg-slate-100'
            }`}
            title={isCircuitPage ? 'グリッド表示切替' : '回路図ページのみ使用可能'}
          >
            <Grid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAiImportModalOpen(true)}
            disabled={!isCircuitPage}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 disabled:opacity-35 disabled:pointer-events-none transition-colors"
            title={
              isCircuitPage
                ? '外部AI（Gemini / ChatGPT等）が出力したJSONから回路図を自動生成'
                : '回路図ページのみ使用可能'
            }
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">回路生成</span>
          </button>
          <button
            type="button"
            onClick={handleBeautifyWires}
            disabled={!isCircuitPage || project.wires.length === 0}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-35 disabled:pointer-events-none disabled:hover:bg-transparent transition-colors"
            title={
              isCircuitPage
                ? '配線を自動整形（選択配線がある場合は選択範囲のみ、未選択時はページ全体の非斜線ワイヤーを直角に引き直し）'
                : '回路図ページのみ使用可能'
            }
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">配線を整形</span>
          </button>
          <button
            type="button"
            disabled={!isCircuitPage}
            onClick={() => {
              if (
                project.components.length === 0 &&
                project.wires.length === 0
              )
                return;
              if (
                window.confirm(
                  '現在のページ上のすべての部品と配線を消去しますか？'
                )
              ) {
                clearCanvas();
              }
            }}
            className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-35 disabled:pointer-events-none transition-colors"
            title={isCircuitPage ? '現在のページを全消去' : '回路図ページのみ使用可能'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right: .edit Project Save/Open + Export + Settings + About */}
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept=".edit,.json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onOpenProjectFile(file);
          }}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
          title="プロジェクトファイル (.edit) を開く"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden md:inline">開く</span>
        </button>

        <button
          type="button"
          onClick={onSaveProject}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
          title="プロジェクトを .edit ファイルとして保存 (Ctrl+S)"
        >
          <Save className="w-3.5 h-3.5" />
          <span className="hidden md:inline">保存 (.edit)</span>
        </button>

        <div className="h-5 w-px bg-slate-200 mx-0.5 hidden sm:block" />

        <button
          type="button"
          onClick={onDownloadSvg}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors shadow-2xs"
          title="クリーンSVGファイルとして保存"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">SVG保存</span>
        </button>

        <button
          type="button"
          onClick={onCopyForWord}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold transition-colors shadow-xs"
          title="Word貼り付け用SVG+高解像度PNGをクリップボードへコピー (未選択時 Ctrl+C)"
        >
          <ClipboardCopy className="w-3.5 h-3.5" />
          <span>Word用コピー</span>
        </button>

        <div className="h-5 w-px bg-slate-200 mx-0.5" />

        <button
          type="button"
          onClick={() => setDefaultSettingsModalOpen(true)}
          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-blue-600 transition-colors"
          title="フォント・初期表示プリセット設定"
        >
          <Settings2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setAboutModalOpen(true)}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition-colors"
          title="使い方ガイド・アプリ情報・ライセンス"
        >
          <Info className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleRightPanel}
          className={`p-1.5 rounded-lg transition-colors shrink-0 ${
            isRightPanelOpen
              ? 'bg-slate-100 text-blue-600 hover:bg-slate-200/70'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
          }`}
          title={
            isRightPanelOpen
              ? '右パネル（プロパティ・設定）を閉じる'
              : '右パネル（プロパティ・設定）を開く'
          }
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
