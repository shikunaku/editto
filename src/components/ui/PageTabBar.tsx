import React, { useEffect, useRef, useState } from 'react';
import { Activity, Copy, Cpu, Plus, Table2, X } from 'lucide-react';
import { useCircuitStore } from '../../store/useCircuitStore';
import type { PageKind } from '../../types/circuit';

const PageKindIcon: React.FC<{ kind: PageKind; active?: boolean }> = ({
  kind,
  active = false,
}) => {
  if (kind === 'timing-chart') {
    return (
      <Activity
        className={`w-3.5 h-3.5 shrink-0 ${
          active ? 'text-emerald-600' : 'text-emerald-500/80'
        }`}
      />
    );
  }
  if (kind === 'truth-table') {
    return (
      <Table2
        className={`w-3.5 h-3.5 shrink-0 ${
          active ? 'text-violet-600' : 'text-violet-500/80'
        }`}
      />
    );
  }
  return (
    <Cpu
      className={`w-3.5 h-3.5 shrink-0 ${
        active ? 'text-blue-600' : 'text-slate-400'
      }`}
    />
  );
};

/**
 * Bottom sheet/slide tab bar for switching, adding (Circuit / Timing Chart / Truth Table),
 * renaming (double-click), duplicating, deleting, and drag-reordering pages.
 */
export const PageTabBar: React.FC = () => {
  const {
    project,
    addPage,
    switchPage,
    renamePage,
    duplicatePage,
    deletePage,
    reorderPages,
  } = useCircuitStore();

  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Auto-scroll active page tab into view whenever pages are added or switched
  useEffect(() => {
    const activeEl = tabRefs.current[project.activePageId];
    if (activeEl) {
      activeEl.scrollIntoView({
        inline: 'nearest',
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [project.activePageId, project.pages.length]);

  useEffect(() => {
    if (!isAddMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setIsAddMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsAddMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isAddMenuOpen]);

  const startRename = (pageId: string, currentName: string) => {
    setEditingPageId(pageId);
    setEditingName(currentName);
  };

  const commitRename = () => {
    if (editingPageId && editingName.trim()) {
      renamePage(editingPageId, editingName.trim());
    }
    setEditingPageId(null);
  };

  const handleAddKind = (kind: PageKind) => {
    addPage(kind);
    setIsAddMenuOpen(false);
  };

  return (
    <div className="relative h-9 bg-slate-100 border-t border-slate-200 px-2 flex items-center gap-1 shrink-0 select-none z-20">
      <div className="flex items-center gap-1 overflow-x-auto flex-1 min-w-0 py-0.5">
        {project.pages.map((page, index) => {
          const isActive = page.id === project.activePageId;
          const isEditing = editingPageId === page.id;
          const kind: PageKind = page.kind ?? 'circuit';

          return (
            <div
              key={page.id}
              ref={(el) => {
                tabRefs.current[page.id] = el;
              }}
              draggable={!isEditing}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== index) {
                  reorderPages(dragIndex, index);
                }
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              onClick={() => switchPage(page.id)}
              onDoubleClick={() => startRename(page.id, page.name)}
              className={`group flex items-center gap-1.5 h-7 min-w-[116px] px-2.5 rounded-t-md border text-xs transition-colors cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-white border-slate-300 border-b-white text-slate-900 font-semibold shadow-2xs -mb-[1px]'
                  : 'bg-slate-200/60 border-transparent text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
              title="クリックで切替 / ダブルクリックで名前変更 / ドラッグで並替"
            >
              <PageKindIcon kind={kind} active={isActive} />
              <span className="text-[10px] text-slate-400 tabular-nums">
                {index + 1}:
              </span>

              {isEditing ? (
                <input
                  type="text"
                  autoFocus
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setEditingPageId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-28 px-1 py-0 text-xs bg-white border border-blue-400 rounded text-slate-900 focus:outline-none"
                />
              ) : (
                <span className="max-w-[180px] truncate whitespace-nowrap">{page.name}</span>
              )}

              {/* Duplicate & Delete controls on active or hovered tab */}
              {!isEditing && (
                <div
                  className={`flex items-center gap-0.5 ml-0.5 ${
                    isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  } transition-opacity`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicatePage(page.id);
                    }}
                    className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                    title="このページを複製"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  {project.pages.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          page.components.length === 0 ||
                          window.confirm(`ページ「${page.name}」を削除しますか？`)
                        ) {
                          deletePage(page.id);
                        }
                      }}
                      className="p-0.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                      title="このページを削除"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add New Page Popover Button */}
      <div ref={addMenuRef} className="relative shrink-0 ml-0.5">
        <button
          type="button"
          onClick={() => setIsAddMenuOpen((open) => !open)}
          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium border transition-colors ${
            isAddMenuOpen
              ? 'bg-white border-blue-300 text-blue-700 shadow-2xs'
              : 'text-slate-600 hover:text-blue-700 hover:bg-white border-transparent hover:border-slate-200'
          }`}
          title="新しいページを追加（回路図 / タイムチャート / 真理値表）"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>新規ページ</span>
        </button>

        {isAddMenuOpen && (
          <div className="absolute bottom-9 right-0 w-52 bg-white border border-slate-200 rounded-lg shadow-xl py-1 z-50">
            <button
              type="button"
              onClick={() => handleAddKind('circuit')}
              className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-blue-50 transition-colors"
            >
              <Cpu className="w-4 h-4 text-blue-600 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">
                  回路図ページ
                </div>
                <div className="text-[10px] text-slate-500">
                  電子回路・IC内部回路を作図
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleAddKind('timing-chart')}
              className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-emerald-50 transition-colors"
            >
              <Activity className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">
                  タイムチャートページ
                </div>
                <div className="text-[10px] text-slate-500">
                  ディジタル波形・クロック図
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleAddKind('truth-table')}
              className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-violet-50 transition-colors"
            >
              <Table2 className="w-4 h-4 text-violet-600 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">
                  真理値表ページ
                </div>
                <div className="text-[10px] text-slate-500">
                  論理式・入出力テーブル作成
                </div>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
