import type {
  CircuitPage,
  CircuitProject,
  CustomICTemplate,
  MyICGroupTemplate,
  PageKind,
  TimingChartData,
} from '../types/circuit';
import {
  DEFAULT_PLACEMENT_SETTINGS,
  DEFAULT_PROJECT_SETTINGS,
  type ProjectSettings,
} from '../types/settings';

const AUTOSAVE_STORAGE_KEY = 'editto_autosave_project_v1';

export interface EditProjectFilePayload {
  appName: 'Editto';
  version: '1.0.0';
  projectName: string;
  mode: CircuitProject['mode'];
  activePageId: string;
  pages: CircuitPage[];
  customICTemplates: CustomICTemplate[];
  myICTemplates: MyICGroupTemplate[];
  settings: ProjectSettings;
}

export function createDefaultTimingChartData(): TimingChartData {
  const stepCount = 16;
  return {
    stepCount,
    stepWidth: 40,
    rowHeight: 36,
    signals: [
      {
        id: 'sig_cp',
        name: 'Cp',
        values: Array.from({ length: stepCount }, (_, i) =>
          i % 2 === 0 ? '1' : '0'
        ),
      },
      {
        id: 'sig_j',
        name: 'J',
        values: Array.from({ length: stepCount }, () => '1'),
      },
      {
        id: 'sig_k',
        name: 'K',
        values: Array.from({ length: stepCount }, () => '1'),
      },
      {
        id: 'sig_q0',
        name: 'Q_0',
        values: Array.from({ length: stepCount }, (_, i) =>
          Math.floor((i + 1) / 2) % 2 === 1 ? '1' : '0'
        ),
      },
    ],
    guides: [1, 3, 5, 7, 9, 11, 13, 15],
    showGridInExport: true,
  };
}

export function createDefaultPage(
  id: string = 'page_1',
  name: string = 'メイン回路',
  kind: PageKind = 'circuit'
): CircuitPage {
  return {
    id,
    name,
    kind,
    components: [],
    wires: [],
    zoom: 1,
    pan: { x: 0, y: 0 },
  };
}

/** Build a clean, human-readable .edit JSON payload */
export function buildEditFilePayload(
  project: CircuitProject,
  myICTemplates: MyICGroupTemplate[]
): EditProjectFilePayload {
  // Ensure the active page reflects the latest live components/wires
  const syncedPages = project.pages.map((p) =>
    p.id === project.activePageId
      ? {
          ...p,
          components: project.components,
          wires: project.wires,
        }
      : p
  );

  return {
    appName: 'Editto',
    version: '1.0.0',
    projectName: project.projectName || '回路図プロジェクト',
    mode: project.mode,
    activePageId: project.activePageId,
    pages: syncedPages,
    customICTemplates: project.customICTemplates,
    myICTemplates,
    settings: project.settings,
  };
}

/** Download the full multi-page project as a `.edit` file */
export function downloadEditProjectFile(
  project: CircuitProject,
  myICTemplates: MyICGroupTemplate[]
): string {
  const payload = buildEditFilePayload(project, myICTemplates);
  const safeName = (payload.projectName || '回路図プロジェクト')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  const filename = safeName.endsWith('.edit') ? safeName : `${safeName}.edit`;

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return filename;
}

/** Parse and normalize a `.edit` (or legacy `.json`) project file */
export function parseEditProjectFile(rawText: string): {
  project: CircuitProject;
  myICTemplates: MyICGroupTemplate[];
} {
  const parsed = JSON.parse(rawText) as Partial<EditProjectFilePayload> & {
    components?: CircuitPage['components'];
    wires?: CircuitPage['wires'];
  };

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('プロジェクトファイルの形式が正しくありません');
  }

  // Merge settings safely with defaults
  const mergedSettings: ProjectSettings = {
    font: {
      ...DEFAULT_PROJECT_SETTINGS.font,
      ...(parsed.settings?.font ?? {}),
    },
    grid: {
      ...DEFAULT_PROJECT_SETTINGS.grid,
      ...(parsed.settings?.grid ?? {}),
    },
    export: {
      ...DEFAULT_PROJECT_SETTINGS.export,
      ...(parsed.settings?.export ?? {}),
    },
    defaults: {
      ...DEFAULT_PLACEMENT_SETTINGS,
      ...(parsed.settings?.defaults ?? {}),
    },
  };

  let pages: CircuitPage[] = [];
  if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
    pages = parsed.pages.map((p, idx) => {
      const kind: PageKind =
        p.kind === 'timing-chart' || p.kind === 'truth-table'
          ? p.kind
          : 'circuit';
      return {
        id: typeof p.id === 'string' && p.id ? p.id : `page_${idx + 1}`,
        name: typeof p.name === 'string' && p.name ? p.name : `ページ ${idx + 1}`,
        kind,
        components: Array.isArray(p.components) ? p.components : [],
        wires: Array.isArray(p.wires) ? p.wires : [],
        zoom: typeof p.zoom === 'number' && p.zoom > 0 ? p.zoom : 1,
        pan:
          p.pan && typeof p.pan.x === 'number' && typeof p.pan.y === 'number'
            ? p.pan
            : { x: 0, y: 0 },
        timingChart: p.timingChart,
        truthTable: p.truthTable,
      };
    });
  } else {
    // Legacy single-page project fallback
    pages = [
      {
        id: 'page_1',
        name: 'メイン回路',
        kind: 'circuit',
        components: Array.isArray(parsed.components) ? parsed.components : [],
        wires: Array.isArray(parsed.wires) ? parsed.wires : [],
        zoom: 1,
        pan: { x: 0, y: 0 },
      },
    ];
  }

  const activePage =
    pages.find((p) => p.id === parsed.activePageId) ?? pages[0];

  const myICTemplates = Array.isArray(parsed.myICTemplates)
    ? parsed.myICTemplates
    : [];

  const project: CircuitProject = {
    appName: 'Editto',
    version: '1.0.0',
    projectName:
      typeof parsed.projectName === 'string' && parsed.projectName.trim()
        ? parsed.projectName.trim()
        : '回路図プロジェクト',
    mode: parsed.mode ?? 'circuit',
    settings: mergedSettings,
    pages,
    activePageId: activePage.id,
    components: structuredClone(activePage.components),
    wires: structuredClone(activePage.wires),
    customICTemplates: Array.isArray(parsed.customICTemplates)
      ? parsed.customICTemplates
      : [],
    myICTemplates,
  };

  return { project, myICTemplates };
}

/** Auto-save full project state to localStorage (reload protection) */
export function saveAutoBackup(
  project: CircuitProject,
  myICTemplates: MyICGroupTemplate[]
): void {
  try {
    const payload = buildEditFilePayload(project, myICTemplates);
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

/** Restore last auto-saved project state from localStorage */
export function loadAutoBackup(): {
  project: CircuitProject;
  myICTemplates: MyICGroupTemplate[];
} | null {
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    return parseEditProjectFile(raw);
  } catch {
    return null;
  }
}
