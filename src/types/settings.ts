import { EXPORT_PADDING_PX, EXPORT_PNG_SCALE, GRID_SIZE, MM_PER_GRID } from '../constants/grid';

export interface FontSettings {
  /** Font family for Latin alphanumeric characters (e.g. "Times New Roman") */
  latinFont: string;
  /** Font family for Japanese characters (e.g. "游明朝") */
  japaneseFont: string;
  /** Reference font size in pt matching Word body text (default: 10.5pt) */
  fontSizePt: number;
}

export interface GridSettings {
  gridSize: number;
  mmPerGrid: number;
  showGrid: boolean;
  snapToGrid: boolean;
}

export interface ExportSettings {
  paddingPx: number;
  pngScale: number;
}

export interface DefaultPlacementSettings {
  /** Default font family for Latin characters (persisted in localStorage) */
  defaultLatinFont: string;
  /** Default font family for Japanese characters (persisted in localStorage) */
  defaultJapaneseFont: string;
  /** Default reference font size in pt (persisted in localStorage) */
  defaultFontSizePt: number;
  /** Show reference designator (R1, C1, FF1, Tr1...) automatically on placement */
  showInitialLabels: boolean;
  /** Show default component value (10kΩ, 0.1μF...) automatically on placement */
  showInitialValues: boolean;
  defaultResistorValue: string;
  defaultCapacitorValue: string;
  /** Include PR & CLR pins by default on newly placed Flip-Flops */
  ffDefaultPresetClear: boolean;
  /** Default clock pin placement on newly placed Flip-Flops ('left' = standard, 'top' = IC internal) */
  ffDefaultClockPosition: 'left' | 'top';
  /** Clock trigger polarity default: true = falling edge (○▷), false = rising edge (▷) */
  ffDefaultClockFalling: boolean;
  /** Show outer envelope circle by default on newly placed transistors */
  transistorDefaultCircle: boolean;
  /** Show pin numbers by default on newly placed DIP/SIP IC packages */
  dipDefaultShowPinNumbers: boolean;
}

export interface ProjectSettings {
  font: FontSettings;
  grid: GridSettings;
  export: ExportSettings;
  defaults: DefaultPlacementSettings;
}

export const LATIN_FONT_OPTIONS = [
  'Times New Roman',
  'Century',
  'Arial',
  'Calibri',
  'Courier New',
  'Georgia',
] as const;

export const JAPANESE_FONT_OPTIONS = [
  '游明朝',
  'MS 明朝',
  'ヒラギノ明朝 ProN',
  '游ゴシック',
  'MS ゴシック',
  'メイリオ',
] as const;

export const FONT_SIZE_OPTIONS = [8, 9, 10, 10.5, 11, 12, 14, 16] as const;

export const DEFAULT_PLACEMENT_SETTINGS: DefaultPlacementSettings = {
  defaultLatinFont: 'Times New Roman',
  defaultJapaneseFont: '游明朝',
  defaultFontSizePt: 10.5,
  showInitialLabels: true,
  showInitialValues: true,
  defaultResistorValue: '10kΩ',
  defaultCapacitorValue: '0.1μF',
  ffDefaultPresetClear: true,
  ffDefaultClockPosition: 'left',
  ffDefaultClockFalling: true,
  transistorDefaultCircle: true,
  dipDefaultShowPinNumbers: true,
};

export const DEFAULT_PROJECT_SETTINGS: ProjectSettings = {
  font: {
    latinFont: 'Times New Roman',
    japaneseFont: '游明朝',
    fontSizePt: 10.5,
  },
  grid: {
    gridSize: GRID_SIZE,
    mmPerGrid: MM_PER_GRID,
    showGrid: true,
    snapToGrid: true,
  },
  export: {
    paddingPx: EXPORT_PADDING_PX,
    pngScale: EXPORT_PNG_SCALE,
  },
  defaults: { ...DEFAULT_PLACEMENT_SETTINGS },
};

/**
 * Build the combined SVG font-family attribute so Latin and Japanese glyphs
 * automatically resolve to their respective user-selected fonts within the same label.
 */
export function buildSvgFontFamily(font: FontSettings): string {
  return `'${font.latinFont}', '${font.japaneseFont}', serif`;
}
