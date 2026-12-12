import { useEffect } from 'react';
import { pxToMm } from '../constants/grid';
import { useCircuitStore } from '../store/useCircuitStore';

interface UseKeyboardShortcutsOptions {
  onCopyForWord: (filterIds?: string[]) => Promise<void>;
  onSaveProject: () => void;
}

/**
 * Registers global editor keyboard shortcuts (Ctrl+S, Ctrl+Z/Y, Ctrl+C/V, G, V, H, R,
 * Delete/Backspace, Esc) and prevents accidental browser-level page zoom.
 */
export function useKeyboardShortcuts({
  onCopyForWord,
  onSaveProject,
}: UseKeyboardShortcutsOptions): void {
  const {
    project,
    selectedIds,
    activeWireDraft,
    placingType,
    placingGroupTemplate,
    isCustomICModalOpen,
    isDefaultSettingsModalOpen,
    isSaveMyICModalOpen,
    isAboutModalOpen,
    setActiveTool,
    updateGridSettings,
    rotateSelection,
    deleteSelection,
    copySelectionToInternalClipboard,
    pasteFromInternalClipboard,
    undo,
    redo,
    cancelWire,
    setPlacingComponent,
    clearSelection,
    showToast,
  } = useCircuitStore();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        isCustomICModalOpen ||
        isDefaultSettingsModalOpen ||
        isSaveMyICModalOpen ||
        isAboutModalOpen
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditingText =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (isEditingText) return;

      const isMod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Prevent browser-level page zoom shortcuts (Ctrl + '+', '-', '=', '0')
      if (isMod && (key === '+' || key === '-' || key === '=' || key === '0')) {
        e.preventDefault();
        return;
      }

      if (isMod && key === 's') {
        e.preventDefault();
        onSaveProject();
        return;
      }

      if (isMod && !e.shiftKey && key === 'z') {
        e.preventDefault();
        undo();
        return;
      }

      if ((isMod && key === 'y') || (isMod && e.shiftKey && key === 'z')) {
        e.preventDefault();
        redo();
        return;
      }

      if (isMod && key === 'c') {
        const textSelection = window.getSelection()?.toString();
        if (!textSelection) {
          e.preventDefault();
          if (selectedIds.length > 0) {
            copySelectionToInternalClipboard();
            void onCopyForWord(selectedIds);
          } else {
            void onCopyForWord();
          }
        }
        return;
      }

      if (isMod && key === 'v') {
        const count = pasteFromInternalClipboard();
        if (count > 0) {
          e.preventDefault();
          showToast(`${count}個の要素を貼り付けました`, 'info');
        }
        return;
      }

      if (!isMod && key === 'g') {
        e.preventDefault();
        const current = project.settings.grid.gridSize;
        const next = current === 20 ? 10 : current === 10 ? 5 : 20;
        updateGridSettings({ gridSize: next });
        showToast(`グリッドスナップ: ${next}px (${pxToMm(next)}mm)`, 'info');
        return;
      }

      if (!isMod && key === 'v') {
        e.preventDefault();
        setActiveTool('select');
        return;
      }

      if (!isMod && key === 'h') {
        e.preventDefault();
        setActiveTool('pan');
        return;
      }

      if (!isMod && key === 'r' && selectedIds.length > 0) {
        e.preventDefault();
        rotateSelection();
        return;
      }

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        deleteSelection();
        return;
      }

      if (e.key === 'Escape') {
        if (activeWireDraft) {
          cancelWire();
        } else if (placingType || placingGroupTemplate) {
          setPlacingComponent(null);
        } else {
          clearSelection();
        }
      }
    };

    const handleGlobalWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('wheel', handleGlobalWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('wheel', handleGlobalWheel);
    };
  }, [
    activeWireDraft,
    cancelWire,
    clearSelection,
    copySelectionToInternalClipboard,
    deleteSelection,
    isAboutModalOpen,
    isCustomICModalOpen,
    isDefaultSettingsModalOpen,
    isSaveMyICModalOpen,
    onCopyForWord,
    onSaveProject,
    pasteFromInternalClipboard,
    placingGroupTemplate,
    placingType,
    project.settings.grid.gridSize,
    redo,
    rotateSelection,
    selectedIds,
    setActiveTool,
    setPlacingComponent,
    showToast,
    undo,
    updateGridSettings,
  ]);
}
