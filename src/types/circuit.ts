import type { ProjectSettings } from './settings';

/** Supported editor modes — designed for Timing Chart & Truth Table expansion */
export type EditorMode = 'circuit' | 'timing-chart' | 'truth-table';
export type PageKind = EditorMode;

/** Orthogonal rotation angles in clockwise degrees */
export type Rotation = 0 | 90 | 180 | 270;

export interface Point {
  x: number;
  y: number;
}

export type ComponentCategory =
  | 'sources'
  | 'passive'
  | 'transistors'
  | 'logic_mil'
  | 'logic_jis'
  | 'instruments'
  | 'ic'
  | 'annotation';

export type ComponentType =
  // Sources & Reference
  | 'dc_source'
  | 'ac_source'
  | 'gnd'
  | 'gnd_slash'
  | 'node_dot'
  // Passive & Semiconductor (New JIS)
  | 'resistor'
  | 'resistor_variable'
  | 'potentiometer'
  | 'capacitor'
  | 'capacitor_polarized'
  | 'capacitor_variable'
  | 'inductor'
  | 'diode'
  | 'zener_diode'
  | 'led'
  | 'switch_spst'
  | 'switch_spdt'
  // Instruments & Power Ports
  | 'voltmeter'
  | 'ammeter'
  | 'osc_probe'
  | 'power_port'
  // Transistors & Op-Amp
  | 'transistor_npn'
  | 'transistor_pnp'
  | 'phototransistor'
  | 'opamp'
  // Logic Gates (Standard MIL) & Flip-Flops
  | 'logic_and_mil'
  | 'logic_or_mil'
  | 'logic_not_mil'
  | 'logic_nand_mil'
  | 'logic_nor_mil'
  | 'logic_xor_mil'
  | 'logic_schmitt_not'
  | 'logic_neg_and'
  | 'ff_rs'
  | 'ff_d'
  | 'ff_t'
  | 'jk_ff_std'
  | 'jk_ff'
  // Logic Gates (New JIS Rectangular)
  | 'logic_and_jis'
  | 'logic_or_jis'
  | 'logic_not_jis'
  | 'logic_nand_jis'
  | 'logic_nor_jis'
  | 'logic_xor_jis'
  // IC & Internal Equivalent Circuit
  | 'custom_ic'
  | 'ic_frame'
  | 'ic_terminal'
  // Standalone Text Annotation
  | 'text_label';

export interface PinDefinition {
  id: string;
  name?: string;
  number?: string;
  /** Local X offset from component origin (must be a multiple of GRID_SIZE = 20) */
  x: number;
  /** Local Y offset from component origin (must be a multiple of GRID_SIZE = 20) */
  y: number;
  side?: 'left' | 'right' | 'top' | 'bottom';
}

export interface FlipFlopConfig {
  /** Show Cp clock input pin */
  showClock: boolean;
  /** Clock pin placement: 'left' (standard J/Cp/K on left) or 'top' (IC internal Cp on top) */
  clockPosition?: 'left' | 'top';
  /** true = falling edge (○▷), false = rising edge (▷) */
  clockFallingEdge: boolean;
  /** Show PR (Preset) pin */
  showPreset: boolean;
  /** true = active-low negation bubble ○ on PR */
  presetInverted: boolean;
  /** Show CLR (Clear/Reset) pin */
  showClear: boolean;
  /** true = active-low negation bubble ○ on CLR */
  clearInverted: boolean;
  /** Show inverted Q̄ output pin (default: true) */
  showQBar?: boolean;
}

export type CustomICPackageType = 'dip' | 'sip';
export type CustomICOrientation = 'vertical' | 'horizontal';
export type CustomICNotchPosition = 'top' | 'right' | 'left' | 'none';
export type CustomICPinSide = 'left' | 'right' | 'top' | 'bottom';

export interface CustomICPin {
  id: string;
  number: string;
  name: string;
  side: CustomICPinSide;
  index: number;
}

export interface CustomICTemplate {
  id: string;
  modelName: string;
  description?: string;
  /** 'dip' = 2 opposing rows (4-40 even pins), 'sip' = single row (1-20 pins) */
  packageType?: CustomICPackageType;
  /** 'vertical' = left/right pins (DIP-16 etc.), 'horizontal' = top/bottom pins (DIP-20 etc.) */
  orientation?: CustomICOrientation;
  /** DIP orientation notch placement */
  notchPosition?: CustomICNotchPosition;
  /** Pin spacing in px (multiple of 20, default 40) */
  pinPitch?: number;
  /** Whether pin numbers are rendered inside the pin rectangles */
  showPinNumbers?: boolean;
  leftPinCount: number;
  rightPinCount: number;
  pins: CustomICPin[];
  /** Body rectangle width in px (multiple of GRID_SIZE) */
  bodyWidth: number;
  /** Body rectangle height in px (multiple of GRID_SIZE) */
  bodyHeight: number;
}

export interface ICFrameData {
  /** Frame width in px (multiple of GRID_SIZE) */
  width: number;
  /** Frame height in px (multiple of GRID_SIZE) */
  height: number;
  /** Border stroke style: dashed or dash-dot */
  lineStyle: 'dashed' | 'dash-dot';
}

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  /** Grid-snapped X coordinate on canvas */
  x: number;
  /** Grid-snapped Y coordinate on canvas */
  y: number;
  rotation: Rotation;
  /** Reference designator or text content (e.g. R1, C1, Vcc, ~Q_0) */
  label: string;
  /** Value or model (e.g. 10kΩ, 0.1μF, 5V, NE555) */
  value: string;
  showLabel?: boolean;
  showValue?: boolean;
  /** Component visual & pin scale (1.0 = standard, 0.75 = compact, 0.5 = mini) */
  scale?: number;
  /** Number of inputs (2 | 3 | 4) for multi-input logic gates */
  inputCount?: 2 | 3 | 4;
  /** Show circular envelope on transistor symbols (default: true) */
  showCircle?: boolean;
  /** Show Vcc / Vee power supply pins on Op-Amp symbol */
  showPowerPins?: boolean;
  /** Polarized capacitor style: 'standard' (parallel plates + '+') or 'jis' (rect plates + '+') */
  polarizedStyle?: 'standard' | 'jis';
  /** Meter AC/DC indicator ('none' | 'dc' | 'ac') for voltmeter & ammeter */
  meterMode?: 'none' | 'dc' | 'ac';
  /** Flip-Flop control pins & polarity configuration */
  ffConfig?: FlipFlopConfig;
  /** Batch subscript suffix appended to Flip-Flop pin labels (e.g. "0" -> J₀, K₀, Q̄₀) */
  pinSuffix?: string;
  /** Force overline bar on text_label */
  overline?: boolean;
  /** Italic styling for text_label */
  italic?: boolean;
  /** Template reference when type === 'custom_ic' */
  customICTemplateId?: string;
  /** Embedded snapshot of custom IC definition for self-contained JSON export */
  customICData?: CustomICTemplate;
  /** Frame configuration when type === 'ic_frame' */
  frameData?: ICFrameData;
}

export interface PinRef {
  componentId: string;
  pinId: string;
}

export interface Wire {
  id: string;
  /** Start pin reference (optional / null if starting on an open grid point or T-junction) */
  fromPin?: PinRef | null;
  /** End pin reference (optional / null if ending on an open grid point or T-junction) */
  toPin?: PinRef | null;
  /** Start point in canvas coordinates (kept in sync with fromPin when attached) */
  fromPoint: Point;
  /** End point in canvas coordinates (kept in sync with toPin when attached) */
  toPoint: Point;
  /** Intermediate vertices (orthogonal corners or diagonal bend points) */
  waypoints: Point[];
  /**
   * When true, segments connect [fromPoint, ...waypoints, toPoint] directly as straight lines
   * (supports mixed orthogonal + diagonal segments without forcing extra L-corners).
   */
  directSegments?: boolean;
  /** True when the user explicitly drew this wire with diagonal (Shift / oblique) segments */
  isDiagonal?: boolean;
}

/**
 * Reusable composite IC / subcircuit template ("My IC" or built-in internal-circuit preset)
 * bundling an IC outer frame, internal gates/FFs, internal wiring, and labels.
 */
export interface MyICGroupTemplate {
  id: string;
  name: string;
  description?: string;
  /** Components normalized relative to (0, 0) on the 20px grid */
  components: CircuitComponent[];
  /** Wires normalized relative to (0, 0) referencing local component IDs */
  wires: Wire[];
}

/** Timing chart logic level per step */
export type TimingLevel = '0' | '1' | 'Z';

export interface TimingSignal {
  id: string;
  /** Signal label (supports ~Q overline & Q_0 subscript via FormattedSvgText) */
  name: string;
  values: TimingLevel[];
  /** Step boundary indices (0..stepCount) where a glitch/hazard spike pulse is rendered */
  hazards?: number[];
}

export interface TimingChartData {
  /** Number of horizontal time steps (8..64, default 16) */
  stepCount: number;
  /** Pixel width of a single step (default 40px = 10mm) */
  stepWidth: number;
  /** Pixel height of a single signal row (default 36px) */
  rowHeight: number;
  signals: TimingSignal[];
  /** Step boundary indices (0..stepCount) where vertical dashed timing guides are drawn */
  guides: number[];
  /** Include faint step grid lines when copying to Word / downloading SVG */
  showGridInExport?: boolean;
}

/** Truth table cell value types (supports bits, pulse labels like '↓ 1', '1→0', '-', 'X', and symbolic FF formulas) */
export type TruthTableInputBit = '0' | '1' | (string & {});
export type TruthTableOutputVal =
  | '0'
  | '1'
  | '-'
  | 'Q_t'
  | '~Q_t'
  | 'X'
  | 'Z'
  | (string & {});

export interface TruthTableRow {
  inputValues: TruthTableInputBit[];
  outputValues: TruthTableOutputVal[];
}

export interface TruthTableStyle {
  /** Separator between input & output columns: single solid line, bold line, or double vertical line */
  separatorStyle: 'solid' | 'bold' | 'double';
  /** Draw outer left & right vertical borders (default: false — Japanese academic open-table style) */
  showSideBorders?: boolean;
  showTitle: boolean;
  title: string;
}

/** Data structure for Truth Table pages (persisted in .edit projects) */
export interface TruthTableData {
  inputs: string[];
  outputs: string[];
  rows: TruthTableRow[];
  style: TruthTableStyle;
}

/** Individual schematic / timing-chart / truth-table page inside a multi-page Editto project */
export interface CircuitPage {
  id: string;
  name: string;
  kind: PageKind;
  components: CircuitComponent[];
  wires: Wire[];
  /** User-toggled manual junction dots (●) at 2-wire '+' crossings */
  manualJunctions?: Point[];
  zoom: number;
  pan: Point;
  timingChart?: TimingChartData;
  truthTable?: TruthTableData;
}

/** Root project structure designed for .edit JSON persistence and multi-page expansion */
export interface CircuitProject {
  appName: 'Editto';
  version: '1.0.0';
  projectName: string;
  mode: EditorMode;
  settings: ProjectSettings;
  pages: CircuitPage[];
  activePageId: string;
  /** Mirror of active page's components for convenient consumption */
  components: CircuitComponent[];
  /** Mirror of active page's wires for convenient consumption */
  wires: Wire[];
  customICTemplates: CustomICTemplate[];
  /** Composite "My IC" presets bundled with the project */
  myICTemplates?: MyICGroupTemplate[];
}

export interface PaletteItemMeta {
  type: ComponentType;
  name: string;
  category: ComponentCategory;
  defaultPrefix: string;
  defaultValue: string;
}

export const MULTI_INPUT_GATE_TYPES: ComponentType[] = [
  'logic_and_mil',
  'logic_or_mil',
  'logic_nand_mil',
  'logic_nor_mil',
  'logic_neg_and',
  'logic_and_jis',
  'logic_or_jis',
  'logic_nand_jis',
  'logic_nor_jis',
];

export const TRANSISTOR_TYPES: ComponentType[] = [
  'transistor_npn',
  'transistor_pnp',
  'phototransistor',
];

export const FLIP_FLOP_TYPES: ComponentType[] = ['ff_rs', 'ff_d', 'ff_t', 'jk_ff_std', 'jk_ff'];

export const PALETTE_ITEMS: PaletteItemMeta[] = [
  // Sources & Reference
  { type: 'dc_source', name: '直流電源', category: 'sources', defaultPrefix: 'V', defaultValue: '5V' },
  { type: 'ac_source', name: '交流電源', category: 'sources', defaultPrefix: 'V', defaultValue: '100V' },
  { type: 'gnd', name: 'GND (3本線)', category: 'sources', defaultPrefix: 'GND', defaultValue: '' },
  { type: 'gnd_slash', name: '接地 (斜線4本)', category: 'sources', defaultPrefix: 'GND', defaultValue: '' },
  { type: 'node_dot', name: '接続端子 (●)', category: 'sources', defaultPrefix: '', defaultValue: '' },

  // Passive & Semiconductor (New JIS)
  { type: 'resistor', name: '抵抗器 (新JIS)', category: 'passive', defaultPrefix: 'R', defaultValue: '10kΩ' },
  { type: 'resistor_variable', name: '可変抵抗器 (2端子)', category: 'passive', defaultPrefix: 'VR', defaultValue: '10kΩ' },
  { type: 'potentiometer', name: 'ポテンショメータ (3端子)', category: 'passive', defaultPrefix: 'VR', defaultValue: '10kΩ' },
  { type: 'capacitor', name: 'コンデンサ', category: 'passive', defaultPrefix: 'C', defaultValue: '0.1μF' },
  { type: 'capacitor_polarized', name: '電解コンデンサ', category: 'passive', defaultPrefix: 'C', defaultValue: '100μF' },
  { type: 'capacitor_variable', name: '可変コンデンサ', category: 'passive', defaultPrefix: 'VC', defaultValue: '' },
  { type: 'inductor', name: 'コイル (インダクタ)', category: 'passive', defaultPrefix: 'L', defaultValue: '10mH' },
  { type: 'diode', name: 'ダイオード', category: 'passive', defaultPrefix: 'D', defaultValue: '1N4148' },
  { type: 'zener_diode', name: 'ツェナーダイオード', category: 'passive', defaultPrefix: 'ZD', defaultValue: '5.1V' },
  { type: 'led', name: 'LED', category: 'passive', defaultPrefix: 'LED', defaultValue: '赤' },
  { type: 'switch_spst', name: 'スイッチ (a接点)', category: 'passive', defaultPrefix: 'SW', defaultValue: '' },
  { type: 'switch_spdt', name: 'スイッチ (c接点)', category: 'passive', defaultPrefix: 'SW', defaultValue: '' },

  // Instruments & Power Ports
  { type: 'voltmeter', name: '電圧計 (V)', category: 'instruments', defaultPrefix: 'V', defaultValue: '' },
  { type: 'ammeter', name: '電流計 (A)', category: 'instruments', defaultPrefix: 'A', defaultValue: '' },
  { type: 'osc_probe', name: 'オシロ観測端子', category: 'instruments', defaultPrefix: 'CH', defaultValue: '' },
  { type: 'power_port', name: '電源ポート (Vcc)', category: 'instruments', defaultPrefix: 'VCC', defaultValue: '' },

  // Transistors & Op-Amp
  { type: 'transistor_npn', name: 'NPNトランジスタ', category: 'transistors', defaultPrefix: 'Tr', defaultValue: '2SC1815' },
  { type: 'transistor_pnp', name: 'PNPトランジスタ', category: 'transistors', defaultPrefix: 'Tr', defaultValue: '2SA1015' },
  { type: 'phototransistor', name: 'フォトトランジスタ', category: 'transistors', defaultPrefix: 'PT', defaultValue: '' },
  { type: 'opamp', name: 'オペアンプ', category: 'transistors', defaultPrefix: 'OP', defaultValue: 'LM358' },

  // Logic Gates (MIL) & Flip-Flops
  { type: 'logic_and_mil', name: 'AND (MIL)', category: 'logic_mil', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_or_mil', name: 'OR (MIL)', category: 'logic_mil', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_not_mil', name: 'NOT (MIL)', category: 'logic_mil', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_nand_mil', name: 'NAND (MIL)', category: 'logic_mil', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_nor_mil', name: 'NOR (MIL)', category: 'logic_mil', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_xor_mil', name: 'XOR (MIL)', category: 'logic_mil', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_schmitt_not', name: 'シュミットNOT', category: 'logic_mil', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_neg_and', name: '負論理入力AND', category: 'logic_mil', defaultPrefix: 'U', defaultValue: '' },
  { type: 'ff_rs', name: 'RS-FF', category: 'logic_mil', defaultPrefix: 'FF', defaultValue: '' },
  { type: 'ff_d', name: 'D-FF', category: 'logic_mil', defaultPrefix: 'FF', defaultValue: '' },
  { type: 'ff_t', name: 'T-FF', category: 'logic_mil', defaultPrefix: 'FF', defaultValue: '' },
  { type: 'jk_ff_std', name: 'JK-FF (標準・左Cp)', category: 'logic_mil', defaultPrefix: 'FF', defaultValue: '' },
  { type: 'jk_ff', name: 'JK-FF (IC内部用)', category: 'logic_mil', defaultPrefix: 'FF', defaultValue: '' },

  // Logic Gates (New JIS)
  { type: 'logic_and_jis', name: 'AND (新JIS)', category: 'logic_jis', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_or_jis', name: 'OR (新JIS)', category: 'logic_jis', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_not_jis', name: 'NOT (新JIS)', category: 'logic_jis', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_nand_jis', name: 'NAND (新JIS)', category: 'logic_jis', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_nor_jis', name: 'NOR (新JIS)', category: 'logic_jis', defaultPrefix: 'U', defaultValue: '' },
  { type: 'logic_xor_jis', name: 'XOR (新JIS)', category: 'logic_jis', defaultPrefix: 'U', defaultValue: '' },

  // IC Internal Circuit Helpers
  { type: 'ic_frame', name: 'IC内部フレーム', category: 'ic', defaultPrefix: 'IC', defaultValue: 'NE555 内部回路' },
  { type: 'ic_terminal', name: '外部端子 (○)', category: 'ic', defaultPrefix: 'P', defaultValue: '' },

  // Standalone Text Label
  { type: 'text_label', name: 'テキストラベル', category: 'annotation', defaultPrefix: 'TEXT', defaultValue: '' },
];
