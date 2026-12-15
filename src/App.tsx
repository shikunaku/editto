import React, { useCallback, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { CircuitCanvas } from './components/canvas/CircuitCanvas';
import { AboutModal } from './components/modals/AboutModal';
import { AiImportModal } from './components/modals/AiImportModal';
import { CustomICModal } from './components/modals/CustomICModal';
import { DefaultSettingsModal } from './components/modals/DefaultSettingsModal';
import { SaveMyICModal } from './components/modals/SaveMyICModal';
import { TimingChartEditor } from './components/timing/TimingChartEditor';
import { TruthTableEditor } from './components/truth-table/TruthTableEditor';
import { ComponentPalette } from './components/ui/ComponentPalette';
import { HeaderToolbar } from './components/ui/HeaderToolbar';
import { PageTabBar } from './components/ui/PageTabBar';
import { PropertyPanel } from './components/ui/PropertyPanel';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useCircuitStore } from './store/useCircuitStore';
import {
  downloadEditProjectFile,
  parseEditProjectFile,
} from './utils/projectStorage';
import { copyCircuitForWord, downloadCircuitSvg } from './utils/wordExporter';

export const App: React.FC = () => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [isLeftPanelOpen, setIsLeftPanelOpen] = useState(true);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);

  const {
    project,
    myICTemplates,
    selectedIds,
    loadEditProject,
    showToast,
    toast,
  } = useCircuitStore();

  const handleCopyForWord = useCallback(
    async (filterIds?: string[]) => {
      const svg = svgRef.current;
      if (!svg) return;
      try {
        const res = await copyCircuitForWord(svg, project.settings, filterIds);
        const formatLabel =
          res.mode === 'svg+png' ? 'SVG + 4x PNG' : '4x 高解像度PNG';
        const scopeLabel =
          filterIds && filterIds.length > 0
            ? `選択範囲(${filterIds.length}個)をコピーしました（Ctrl+V / Word貼付対応）`
            : 'Word用にコピーしました';
        showToast(
          `${scopeLabel} (${formatLabel} / ${res.widthMm}mm × ${res.heightMm}mm)`,
          'success'
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'クリップボードへのコピーに失敗しました';
        showToast(msg, 'error');
      }
    },
    [project.settings, showToast]
  );

  const handleDownloadSvg = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      const activePage = project.pages.find((p) => p.id === project.activePageId);
      const safeName = (activePage?.name || 'circuit').replace(/[\\/:*?"<>|]/g, '_');
      const res = downloadCircuitSvg(svg, project.settings, `${safeName}.svg`);
      showToast(
        `SVGを保存しました (${res.widthMm}mm × ${res.heightMm}mm)`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SVGの保存に失敗しました';
      showToast(msg, 'error');
    }
  }, [project.activePageId, project.pages, project.settings, showToast]);

  const handleSaveProject = useCallback(() => {
    try {
      const filename = downloadEditProjectFile(project, myICTemplates);
      showToast(`プロジェクトを保存しました (${filename})`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'プロジェクトの保存に失敗しました';
      showToast(msg, 'error');
    }
  }, [myICTemplates, project, showToast]);

  const handleOpenProjectFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const { project: loadedProject, myICTemplates: loadedMyICs } =
          parseEditProjectFile(text);
        loadEditProject(loadedProject, loadedMyICs);
        showToast(
          `「${loadedProject.projectName}」（${loadedProject.pages.length}ページ）を読み込みました`,
          'success'
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : '.edit ファイルの読み込みに失敗しました';
        showToast(msg, 'error');
      }
    },
    [loadEditProject, showToast]
  );

  useKeyboardShortcuts({
    onCopyForWord: handleCopyForWord,
    onSaveProject: handleSaveProject,
  });

  const activePage = project.pages.find((p) => p.id === project.activePageId);
  const activePageKind = activePage?.kind ?? 'circuit';

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-100 select-none">
      {/* Top Toolbar */}
      <HeaderToolbar
        onCopyForWord={() => void handleCopyForWord()}
        onDownloadSvg={handleDownloadSvg}
        onSaveProject={handleSaveProject}
        onOpenProjectFile={(file) => void handleOpenProjectFile(file)}
        isLeftPanelOpen={isLeftPanelOpen}
        onToggleLeftPanel={() => setIsLeftPanelOpen((v) => !v)}
        canToggleLeftPanel={activePageKind === 'circuit'}
        isRightPanelOpen={isRightPanelOpen}
        onToggleRightPanel={() => setIsRightPanelOpen((v) => !v)}
      />

      {/* Main Workspace (switches cleanly by active page kind) */}
      <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden">
        {activePageKind === 'circuit' && isLeftPanelOpen && <ComponentPalette />}

        {/* Center Column: Active Page Editor + Bottom Page Tabs */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {activePageKind === 'circuit' ? (
            <CircuitCanvas svgRef={svgRef} />
          ) : activePageKind === 'truth-table' ? (
            <TruthTableEditor
              svgRef={svgRef}
              isRightPanelOpen={isRightPanelOpen}
            />
          ) : (
            <TimingChartEditor
              svgRef={svgRef}
              isRightPanelOpen={isRightPanelOpen}
            />
          )}
          <PageTabBar />
        </div>

        {activePageKind === 'circuit' && isRightPanelOpen && (
          <PropertyPanel
            onCopySelectionForWord={() =>
              void handleCopyForWord(selectedIds.length > 0 ? selectedIds : undefined)
            }
          />
        )}
      </div>

      {/* Modals */}
      <CustomICModal />
      <DefaultSettingsModal />
      <SaveMyICModal />
      <AboutModal />
      <AiImportModal />

      {/* Bottom Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
        >
          <div
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium border ${
              toast.type === 'success'
                ? 'bg-slate-900 text-white border-slate-700'
                : toast.type === 'error'
                  ? 'bg-red-600 text-white border-red-700'
                  : 'bg-blue-600 text-white border-blue-700'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-100 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-blue-100 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
