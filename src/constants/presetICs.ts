import type {
  CircuitComponent,
  CustomICTemplate,
  MyICGroupTemplate,
} from '../types/circuit';

export interface PresetICEntry {
  id: string;
  name: string;
  subtitle: string;
  kind: 'group' | 'custom_ic' | 'component';
  /** Composite IC with internal gates/FFs already placed inside */
  groupTemplate?: MyICGroupTemplate;
  /** Black-box DIP package template */
  icTemplate?: CustomICTemplate;
  /** Standard single component type (e.g. 'opamp') */
  componentType?: 'opamp';
}

function makeDipTemplate(
  id: string,
  modelName: string,
  leftPins: Array<{ number: string; name: string }>,
  rightPins: Array<{ number: string; name: string }>,
  bodyWidth: number,
  bodyHeight: number,
  pinPitch: number = 40
): CustomICTemplate {
  return {
    id,
    modelName,
    packageType: 'dip',
    orientation: 'vertical',
    notchPosition: 'top',
    pinPitch,
    showPinNumbers: true,
    leftPinCount: leftPins.length,
    rightPinCount: rightPins.length,
    bodyWidth,
    bodyHeight,
    pins: [
      ...leftPins.map((p, i) => ({
        id: `L_${i + 1}`,
        number: p.number,
        name: p.name,
        side: 'left' as const,
        index: i,
      })),
      ...rightPins.map((p, i) => ({
        id: `R_${i + 1}`,
        number: p.number,
        name: p.name,
        side: 'right' as const,
        index: i,
      })),
    ],
  };
}

// 1. 74HC00 (Quad 2-input NAND, 14-pin DIP)
const tpl74HC00BlackBox = makeDipTemplate(
  'preset_74hc00_bb',
  '74HC00',
  [
    { number: '1', name: '1A' },
    { number: '2', name: '1B' },
    { number: '3', name: '1Y' },
    { number: '4', name: '2A' },
    { number: '5', name: '2B' },
    { number: '6', name: '2Y' },
    { number: '7', name: 'GND' },
  ],
  [
    { number: '14', name: 'VCC' },
    { number: '13', name: '4B' },
    { number: '12', name: '4A' },
    { number: '11', name: '4Y' },
    { number: '10', name: '3B' },
    { number: '9', name: '3A' },
    { number: '8', name: '3Y' },
  ],
  120,
  320,
  40
);

const tpl74HC00Frame = makeDipTemplate(
  'preset_74hc00_frame',
  '74HC00',
  Array.from({ length: 7 }, (_, i) => ({ number: String(i + 1), name: '' })),
  Array.from({ length: 7 }, (_, i) => ({ number: String(14 - i), name: '' })),
  160,
  360,
  40
);

const group74HC00Internal: MyICGroupTemplate = {
  id: 'preset_74hc00_internal',
  name: '74HC00 (内部NAND×4)',
  description: 'クワッド2入力NANDゲート・14ピンDIP（内部ゲート配置済）',
  components: [
    {
      id: 'ic_pkg',
      type: 'custom_ic',
      x: 0,
      y: 0,
      rotation: 0,
      label: 'IC',
      value: '74HC00',
      showLabel: false,
      showValue: true,
      customICData: tpl74HC00Frame,
    },
    {
      id: 'g1',
      type: 'logic_nand_mil',
      x: -20,
      y: -80,
      rotation: 0,
      label: '',
      value: '',
      showLabel: false,
      showValue: false,
      inputCount: 2,
    },
    {
      id: 'g2',
      type: 'logic_nand_mil',
      x: -20,
      y: 20,
      rotation: 0,
      label: '',
      value: '',
      showLabel: false,
      showValue: false,
      inputCount: 2,
    },
    {
      id: 'g3',
      type: 'logic_nand_mil',
      x: 20,
      y: 100,
      rotation: 180,
      label: '',
      value: '',
      showLabel: false,
      showValue: false,
      inputCount: 2,
    },
    {
      id: 'g4',
      type: 'logic_nand_mil',
      x: 20,
      y: -140,
      rotation: 180,
      label: '',
      value: '',
      showLabel: false,
      showValue: false,
      inputCount: 2,
    },
  ],
  wires: [],
};

// 2. 74HC04 (Hex Inverter, 14-pin DIP)
const tpl74HC04BlackBox = makeDipTemplate(
  'preset_74hc04_bb',
  '74HC04',
  [
    { number: '1', name: '1A' },
    { number: '2', name: '1Y' },
    { number: '3', name: '2A' },
    { number: '4', name: '2Y' },
    { number: '5', name: '3A' },
    { number: '6', name: '3Y' },
    { number: '7', name: 'GND' },
  ],
  [
    { number: '14', name: 'VCC' },
    { number: '13', name: '6A' },
    { number: '12', name: '6Y' },
    { number: '11', name: '5A' },
    { number: '10', name: '5Y' },
    { number: '9', name: '4A' },
    { number: '8', name: '4Y' },
  ],
  120,
  320,
  40
);

const tpl74HC04Frame = makeDipTemplate(
  'preset_74hc04_frame',
  '74HC04',
  Array.from({ length: 7 }, (_, i) => ({ number: String(i + 1), name: '' })),
  Array.from({ length: 7 }, (_, i) => ({ number: String(14 - i), name: '' })),
  160,
  360,
  40
);

const group74HC04Internal: MyICGroupTemplate = {
  id: 'preset_74hc04_internal',
  name: '74HC04 (内部NOT×6)',
  description: 'ヘキサ・インバータ・14ピンDIP（内部ゲート配置済）',
  components: [
    {
      id: 'ic_pkg',
      type: 'custom_ic',
      x: 0,
      y: 0,
      rotation: 0,
      label: 'IC',
      value: '74HC04',
      showLabel: false,
      showValue: true,
      customICData: tpl74HC04Frame,
    },
    ...([-100, -20, 60] as const).map(
      (y, idx): CircuitComponent => ({
        id: `n_l_${idx}`,
        type: 'logic_not_mil',
        x: -20,
        y,
        rotation: 90,
        label: '',
        value: '',
        showLabel: false,
        showValue: false,
      })
    ),
    ...([-100, -20, 60] as const).map(
      (y, idx): CircuitComponent => ({
        id: `n_r_${idx}`,
        type: 'logic_not_mil',
        x: 40,
        y,
        rotation: 90,
        label: '',
        value: '',
        showLabel: false,
        showValue: false,
      })
    ),
  ],
  wires: [],
};

// 3. 74LS76 (Dual JK Flip-Flop, 16-pin DIP)
const tpl74LS76BlackBox = makeDipTemplate(
  'preset_74ls76_bb',
  '74LS76',
  [
    { number: '1', name: '1CK' },
    { number: '2', name: '1PR' },
    { number: '3', name: '1CLR' },
    { number: '4', name: '1J' },
    { number: '5', name: 'VCC' },
    { number: '6', name: '2CK' },
    { number: '7', name: '2PR' },
    { number: '8', name: '2CLR' },
  ],
  [
    { number: '16', name: '1K' },
    { number: '15', name: '1Q' },
    { number: '14', name: '~1Q' },
    { number: '13', name: 'GND' },
    { number: '12', name: '2K' },
    { number: '11', name: '2Q' },
    { number: '10', name: '~2Q' },
    { number: '9', name: '2J' },
  ],
  120,
  360,
  40
);

const tpl74LS76Frame = makeDipTemplate(
  'preset_74ls76_frame',
  '74LS76',
  Array.from({ length: 8 }, (_, i) => ({ number: String(i + 1), name: '' })),
  Array.from({ length: 8 }, (_, i) => ({ number: String(16 - i), name: '' })),
  160,
  360,
  40
);

const group74LS76Internal: MyICGroupTemplate = {
  id: 'preset_74ls76_internal',
  name: '74LS76 (内部JK-FF×2)',
  description: 'デュアルJKフリップフロップ・16ピンDIP（内部JK-FF×2配置済）',
  components: [
    {
      id: 'ic_pkg',
      type: 'custom_ic',
      x: 0,
      y: 0,
      rotation: 0,
      label: 'IC',
      value: '74LS76',
      showLabel: false,
      showValue: true,
      customICData: tpl74LS76Frame,
    },
    {
      id: 'ff1',
      type: 'jk_ff',
      x: 0,
      y: -80,
      rotation: 0,
      label: '',
      value: '',
      showLabel: false,
      showValue: false,
      pinSuffix: '0',
      ffConfig: {
        showClock: true,
        clockFallingEdge: true,
        showPreset: true,
        presetInverted: true,
        showClear: true,
        clearInverted: true,
      },
    },
    {
      id: 'ff2',
      type: 'jk_ff',
      x: 0,
      y: 80,
      rotation: 0,
      label: '',
      value: '',
      showLabel: false,
      showValue: false,
      pinSuffix: '1',
      ffConfig: {
        showClock: true,
        clockFallingEdge: true,
        showPreset: true,
        presetInverted: true,
        showClear: true,
        clearInverted: true,
      },
    },
  ],
  wires: [],
};

// 4. NE555 (Timer IC, 8-pin DIP)
const tplNE555 = makeDipTemplate(
  'preset_ne555',
  'NE555',
  [
    { number: '1', name: 'GND' },
    { number: '2', name: 'TRIG' },
    { number: '3', name: 'OUT' },
    { number: '4', name: 'RESET' },
  ],
  [
    { number: '8', name: 'VCC' },
    { number: '7', name: 'DISCH' },
    { number: '6', name: 'THRES' },
    { number: '5', name: 'CONT' },
  ],
  120,
  200,
  40
);

/** Built-in standard experimental IC presets (internal-circuit & black-box editions) */
export const PRESET_ICS: PresetICEntry[] = [
  {
    id: 'preset_74ls76_int',
    name: '74LS76 (内部回路)',
    subtitle: 'JK-FF×2・16ピンDIP',
    kind: 'group',
    groupTemplate: group74LS76Internal,
  },
  {
    id: 'preset_74ls76_box',
    name: '74LS76 (DIP枠)',
    subtitle: '16ピンDIP・ピン名付',
    kind: 'custom_ic',
    icTemplate: tpl74LS76BlackBox,
  },
  {
    id: 'preset_74hc00_int',
    name: '74HC00 (内部回路)',
    subtitle: 'NAND×4・14ピンDIP',
    kind: 'group',
    groupTemplate: group74HC00Internal,
  },
  {
    id: 'preset_74hc00_box',
    name: '74HC00 (DIP枠)',
    subtitle: '14ピンDIP・ピン名付',
    kind: 'custom_ic',
    icTemplate: tpl74HC00BlackBox,
  },
  {
    id: 'preset_74hc04_int',
    name: '74HC04 (内部回路)',
    subtitle: 'NOT×6・14ピンDIP',
    kind: 'group',
    groupTemplate: group74HC04Internal,
  },
  {
    id: 'preset_74hc04_box',
    name: '74HC04 (DIP枠)',
    subtitle: '14ピンDIP・ピン名付',
    kind: 'custom_ic',
    icTemplate: tpl74HC04BlackBox,
  },
  {
    id: 'preset_ne555',
    name: 'NE555',
    subtitle: 'タイマーIC・8ピンDIP',
    kind: 'custom_ic',
    icTemplate: tplNE555,
  },
  {
    id: 'preset_opamp',
    name: 'オペアンプ',
    subtitle: '汎用三角形IC (+ / - / OUT)',
    kind: 'component',
    componentType: 'opamp',
  },
];
