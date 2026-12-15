import { GRID_SIZE } from '../constants/grid';
import { PRESET_ICS } from '../constants/presetICs';
import {
  MULTI_INPUT_GATE_TYPES,
  PALETTE_ITEMS,
  type CircuitComponent,
  type ComponentType,
  type FlipFlopConfig,
  type PinDefinition,
  type PinRef,
  type Point,
  type Rotation,
  type Wire,
} from '../types/circuit';
import type { DefaultPlacementSettings } from '../types/settings';
import {
  boundsIntersect,
  getAbsolutePinPosition,
  getComponentPins,
  getComponentWorldBounds,
  resolveFFConfig,
  resolvePinPosition,
  snapToGrid,
  type Bounds,
} from './geometry';
import {
  findNearestGridPointOnPolyline,
  getWirePolyline,
  isDegeneratePolyline,
  pointsEqual,
  routeOrthogonalAStar,
  simplifyOrthogonalPolyline,
} from './router';
import { compactComponentLayout } from './layoutCompactor';

export interface AiComponentSpec {
  id: string;
  type: string;
  label?: string;
  value?: string;
  gridX?: number;
  gridY?: number;
  rotation?: number;
  inputCount?: 2 | 3 | 4;
  pinSuffix?: string;
  ffConfig?: Partial<FlipFlopConfig>;
}

export interface AiConnectionEndSpec {
  componentId: string;
  pin: string;
}

export interface AiConnectionSpec {
  from: AiConnectionEndSpec;
  to: AiConnectionEndSpec;
}

export interface AiCircuitSpec {
  title?: string;
  components: AiComponentSpec[];
  connections: AiConnectionSpec[];
}

export interface AiImportResult {
  title: string;
  components: CircuitComponent[];
  wires: Wire[];
  warnings: string[];
  stats: {
    componentCount: number;
    wireCount: number;
    skippedComponents: number;
    skippedConnections: number;
  };
}

const VALID_COMPONENT_TYPES = new Set<string>(PALETTE_ITEMS.map((item) => item.type));
const MULTI_INPUT_GATE_SET = new Set<ComponentType>(MULTI_INPUT_GATE_TYPES);

const PRESET_IC_BY_KEY = new Map(
  PRESET_ICS.filter((p) => p.kind === 'custom_ic' && p.icTemplate).map((p) => [
    p.icTemplate!.modelName.toLowerCase(),
    p.icTemplate!,
  ])
);

const COMPONENT_TYPE_ALIASES: Record<string, ComponentType> = {
  // Logic gates (MIL defaults)
  and: 'logic_and_mil',
  and_gate: 'logic_and_mil',
  logic_and: 'logic_and_mil',
  or: 'logic_or_mil',
  or_gate: 'logic_or_mil',
  logic_or: 'logic_or_mil',
  not: 'logic_not_mil',
  not_gate: 'logic_not_mil',
  inverter: 'logic_not_mil',
  inv: 'logic_not_mil',
  logic_not: 'logic_not_mil',
  nand: 'logic_nand_mil',
  nand_gate: 'logic_nand_mil',
  logic_nand: 'logic_nand_mil',
  nor: 'logic_nor_mil',
  nor_gate: 'logic_nor_mil',
  logic_nor: 'logic_nor_mil',
  xor: 'logic_xor_mil',
  xor_gate: 'logic_xor_mil',
  logic_xor: 'logic_xor_mil',
  schmitt_not: 'logic_schmitt_not',
  schmitt_inverter: 'logic_schmitt_not',
  neg_and: 'logic_neg_and',
  // Flip-flops
  jkff: 'jk_ff_std',
  jk_flipflop: 'jk_ff_std',
  ff_jk: 'jk_ff_std',
  dff: 'ff_d',
  d_ff: 'ff_d',
  d_flipflop: 'ff_d',
  tff: 'ff_t',
  t_ff: 'ff_t',
  t_flipflop: 'ff_t',
  rsff: 'ff_rs',
  rs_ff: 'ff_rs',
  sr_ff: 'ff_rs',
  rs_flipflop: 'ff_rs',
  // Sources / Passives / Active / Instruments
  dc: 'dc_source',
  battery: 'dc_source',
  voltage_source: 'dc_source',
  ac: 'ac_source',
  ground: 'gnd',
  earth: 'gnd',
  vcc: 'power_port',
  vdd: 'power_port',
  power: 'power_port',
  port: 'power_port',
  clock: 'osc_probe',
  clk: 'osc_probe',
  probe: 'osc_probe',
  node: 'node_dot',
  dot: 'node_dot',
  junction: 'node_dot',
  r: 'resistor',
  res: 'resistor',
  variable_resistor: 'resistor_variable',
  pot: 'potentiometer',
  c: 'capacitor',
  cap: 'capacitor',
  electrolytic_capacitor: 'capacitor_polarized',
  polarized_capacitor: 'capacitor_polarized',
  variable_capacitor: 'capacitor_variable',
  l: 'inductor',
  coil: 'inductor',
  d: 'diode',
  zener: 'zener_diode',
  switch: 'switch_spst',
  spst: 'switch_spst',
  spdt: 'switch_spdt',
  npn: 'transistor_npn',
  pnp: 'transistor_pnp',
  op_amp: 'opamp',
  text: 'text_label',
  label: 'text_label',
};

/**
 * Dynamically build a comprehensive, always-up-to-date prompt containing every
 * supported ComponentType, its exact pin IDs/names, standard IC presets, layout rules,
 * and the exact JSON schema for external AI tools (Gemini / ChatGPT / Claude).
 */
export function buildAiCircuitPrompt(): string {
  const componentLines: string[] = [];

  for (const item of PALETTE_ITEMS) {
    if (item.type === 'custom_ic' || item.type === 'ic_frame') continue;
    const sampleComp: CircuitComponent = {
      id: '__sample__',
      type: item.type,
      x: 0,
      y: 0,
      rotation: 0,
      label: item.defaultPrefix,
      value: '',
      showLabel: true,
      ffConfig:
        item.type === 'jk_ff_std' ||
        item.type === 'jk_ff' ||
        item.type === 'ff_rs' ||
        item.type === 'ff_d' ||
        item.type === 'ff_t'
          ? {
              showClock: true,
              clockPosition: item.type === 'jk_ff' ? 'top' : 'left',
              clockFallingEdge: true,
              showPreset: true,
              presetInverted: true,
              showClear: true,
              clearInverted: true,
              showQBar: true,
            }
          : undefined,
    };
    const pins = getComponentPins(sampleComp);
    const pinDesc =
      pins.length > 0
        ? pins.map((p) => (p.name && p.name !== p.id ? `${p.id}(${p.name})` : p.id)).join(', ')
        : 'ピンなし（注釈テキスト）';
    const extra = MULTI_INPUT_GATE_SET.has(item.type) ? ' [inputCount: 2|3|4可]' : '';
    componentLines.push(`- \`${item.type}\` (${item.name}): pins = [${pinDesc}]${extra}`);
  }

  const presetIcLines: string[] = [];
  for (const preset of PRESET_ICS) {
    if (preset.kind !== 'custom_ic' || !preset.icTemplate) continue;
    const tpl = preset.icTemplate;
    const pinDesc = tpl.pins
      .map((p) => (p.name ? `${p.number}:${p.name}` : p.number))
      .join(', ');
    presetIcLines.push(`- \`${tpl.modelName}\` (${preset.subtitle}): pins = [${pinDesc}]`);
  }

  return `あなたは電子回路図の解析エキスパートです。
添付された回路図画像（手書き・教科書・実験資料など）を読み取り、Web回路図エディタ「Editto」へ取り込むための **JSONデータのみ** を出力してください。

## 出力ルール（厳守）
1. 出力は **有効なJSONのみ**（\`\`\`json ... \`\`\` のコードブロック1つ）とし、前後に余計な説明文を書かないでください。
2. 座標は **20pxグリッド単位の整数**（\`gridX\`, \`gridY\`）で指定してください。
3. 部品同士が重ならず自動配線・フィードバック線が綺麗に通るよう、**横方向は 4〜6 グリッド間隔（Word貼り付け時に横幅が収まるようコンパクトに）、縦方向は 4〜6 グリッド間隔**の余白を取り、信号が左から右へ流れる自然なレイアウトにしてください。
4. **各ゲートの入力本数を必ず正確に数えてください。** 3本の入力線が入っているゲートには \`"inputCount": 3\` を指定して \`in1\`, \`in2\`, \`in3\` を使い、4本なら \`"inputCount": 4\` で \`in1\`〜\`in4\` を使ってください（上から順に \`in1\`, \`in2\`, \`in3\`, \`in4\`）。
5. **分岐ドット（●）の追跡を正確に行ってください。** 1つの出力ピンから複数箇所へ分岐（T字分岐・フィードバックループ）している場合は、同じ出力ピンを \`from\` にして接続先ごとに \`connections\` のエントリを1つずつ書いてください。
6. 複雑な配線経路座標は書かず、\`connections\` にピン同士の接続リストだけを書いてください（直交自動ルーティングとT字分岐ドットはEditto側で自動生成します）。
7. 回路の外部入力端子・出力端子（\`D\`, \`Cp\`, \`A\`, \`B\`, \`Q\`, \`~Q\`, \`Y\` 等）には \`ic_terminal\`（pin: \`"term"\`）を使い、\`label\` に端子名（上線は \`~Q\`、下付きは \`Q_0\` の記法）を設定してください。電源・基準には \`power_port\` / \`dc_source\` / \`gnd\` を使用してください。
8. 回転角 \`rotation\` は \`0\`, \`90\`, \`180\`, \`270\` のいずれか（通常は \`0\`）。論理ゲートは特に指定がなければ MIL記号（\`logic_nand_mil\` 等）、フリップフロップは左クロック標準型（\`jk_ff_std\`, \`ff_d\`, \`ff_t\`, \`ff_rs\`）を優先してください。

## 出力JSONスキーマ
\`\`\`json
{
  "title": "回路名（例: NAND構成Dフリップフロップ）",
  "components": [
    { "id": "in_d", "type": "ic_terminal", "label": "D", "gridX": 4, "gridY": 14 },
    { "id": "u1", "type": "logic_not_mil", "label": "", "gridX": 10, "gridY": 14 },
    { "id": "u2", "type": "logic_nand_mil", "label": "", "gridX": 22, "gridY": 14, "inputCount": 3 },
    { "id": "out_q", "type": "ic_terminal", "label": "Q", "gridX": 44, "gridY": 8 }
  ],
  "connections": [
    { "from": { "componentId": "in_d", "pin": "term" }, "to": { "componentId": "u1", "pin": "in" } },
    { "from": { "componentId": "u1", "pin": "out" }, "to": { "componentId": "u2", "pin": "in2" } }
  ]
}
\`\`\`

## 使用可能なコンポーネント種別 (\`type\`) とピン名 (\`pin\`) 一覧
※ \`[inputCount: 2|3|4可]\` のゲートは \`inputCount: 3\` で \`in1, in2, in3, out\`、\`inputCount: 4\` で \`in1, in2, in3, in4, out\` が使えます。
${componentLines.join('\n')}

## 使用可能な標準ICプリセット (\`type\` に型番を直接指定可能、\`pin\` はピン番号またはピン名)
${presetIcLines.join('\n')}
`;
}

/**
 * Strip markdown fences / surrounding prose and parse raw AI text into an AiCircuitSpec.
 */
export function parseAiCircuitJson(rawText: string): {
  spec: AiCircuitSpec | null;
  error: string | null;
} {
  let cleaned = rawText.trim();
  if (!cleaned) {
    return { spec: null, error: 'JSONが入力されていません。AIの出力結果を貼り付けてください。' };
  }

  // Extract content inside ```json ... ``` or ``` ... ``` if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  } else {
    // Fallback: slice from first '{' to last '}'
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }
  }

  // Remove common trailing commas before '}' or ']'
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '不明な構文エラー';
    return {
      spec: null,
      error: `JSONの構文解析に失敗しました: ${msg}`,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      spec: null,
      error: 'ルート要素はJSONオブジェクト（{ "components": [...], "connections": [...] }）である必要があります。',
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.components) || obj.components.length === 0) {
    return {
      spec: null,
      error: '"components" 配列が見つからないか空です。少なくとも1つの部品が必要です。',
    };
  }

  const connections = Array.isArray(obj.connections) ? obj.connections : [];

  return {
    spec: {
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'AI生成回路',
      components: obj.components as AiComponentSpec[],
      connections: connections as AiConnectionSpec[],
    },
    error: null,
  };
}

function normalizeRotation(rot: unknown): Rotation {
  const n = typeof rot === 'number' ? ((Math.round(rot / 90) * 90) % 360 + 360) % 360 : 0;
  if (n === 90 || n === 180 || n === 270) return n;
  return 0;
}

function resolveComponentType(rawType: string): {
  type: ComponentType;
  presetIcModel?: string;
} | null {
  const trimmed = rawType.trim();
  if (VALID_COMPONENT_TYPES.has(trimmed)) {
    return { type: trimmed as ComponentType };
  }
  const lower = trimmed.toLowerCase();
  if (VALID_COMPONENT_TYPES.has(lower)) {
    return { type: lower as ComponentType };
  }
  if (PRESET_IC_BY_KEY.has(lower)) {
    return { type: 'custom_ic', presetIcModel: lower };
  }
  const alias = COMPONENT_TYPE_ALIASES[lower];
  if (alias) {
    return { type: alias };
  }
  return null;
}

function resolveAiPinId(comp: CircuitComponent, rawPin: string): PinDefinition | null {
  const pins = getComponentPins(comp);
  if (pins.length === 0) return null;
  // Single-pin components (ic_terminal, node_dot, gnd, power_port, osc_probe) always resolve unambiguously
  if (pins.length === 1) return pins[0];

  const trimmed = String(rawPin).trim();
  const lower = trimmed.toLowerCase();
  const norm = lower.replace(/[~‾¯\s_-]/g, '');

  // 1. Exact ID match
  const byId = pins.find((p) => p.id.toLowerCase() === lower);
  if (byId) return byId;

  // 2. For custom_ic external pins: match pin number (e.g. "1" -> L_1_out) or pin name (e.g. "VCC", "1A")
  if (comp.type === 'custom_ic') {
    const outerPins = pins.filter((p) => p.id.endsWith('_out'));
    const byNum = outerPins.find((p) => p.number?.toLowerCase() === lower);
    if (byNum) return byNum;
    const byName = outerPins.find(
      (p) =>
        p.name?.toLowerCase() === lower ||
        p.name?.toLowerCase().replace(/[~‾¯\s_-]/g, '') === norm
    );
    if (byName) return byName;
  }

  // 3. Exact or normalized pin name match
  const byName = pins.find(
    (p) =>
      p.name?.toLowerCase() === lower ||
      p.name?.toLowerCase().replace(/[~‾¯\s_-]/g, '') === norm
  );
  if (byName) return byName;

  // 4. Common semantic aliases
  const pinAliases: Record<string, string[]> = {
    in1: ['a', 'i1', 'in_1', 'input1', '1', 'p1', 'plus', '+'],
    in2: ['b', 'i2', 'in_2', 'input2', '2', 'p2', 'minus', '-'],
    in3: ['c', 'i3', 'in_3', 'input3', '3'],
    in4: ['d', 'i4', 'in_4', 'input4', '4'],
    in: ['a', 'i', 'input', 'p1', '1'],
    out: ['y', 'o', 'output', 'q', 'p2', '2'],
    cp: ['clk', 'ck', 'clock', 'c'],
    qbar: ['~q', 'qb', 'qn', 'q_bar', 'notq', 'qnot', 'nq'],
    pr: ['pre', 'preset', 'set', '~pr', 's'],
    clr: ['clear', 'rst', 'reset', '~clr', 'r'],
    p1: ['1', 'a', 'anode', 'plus', '+', 'in', 'left', 'top'],
    p2: ['2', 'k', 'cathode', 'minus', '-', 'out', 'right', 'bottom'],
    wiper: ['w', '3', 'mid', 'tap'],
    b: ['base'],
    c: ['collector'],
    e: ['emitter'],
    gnd: ['1', 'p1', 'in', 'top'],
    p: ['1', 'p1', 'in', 'out', 'port'],
  };

  for (const pin of pins) {
    const pid = pin.id.toLowerCase();
    const aliases = pinAliases[pid];
    if (aliases && (aliases.includes(lower) || aliases.includes(norm))) {
      return pin;
    }
  }

  return null;
}

function padBounds(b: Bounds, pad: number): Bounds {
  return {
    minX: b.minX - pad,
    minY: b.minY - pad,
    maxX: b.maxX + pad,
    maxY: b.maxY + pad,
    width: b.width + pad * 2,
    height: b.height + pad * 2,
  };
}

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Convert an AiCircuitSpec into Editto CircuitComponents and orthogonally auto-routed Wires.
 * - Resolves component types, preset ICs, and pins gracefully with warnings for unknown entries.
 * - Automatically nudges overlapping components apart on the 20px grid.
 * - Groups connections into electrical nets and routes them with the obstacle-avoidance A* router,
 *   branching 1-to-many fan-outs cleanly off existing same-net wires.
 */
export function generateCircuitFromAiSpec(
  spec: AiCircuitSpec,
  defaults: DefaultPlacementSettings
): AiImportResult {
  const warnings: string[] = [];
  const components: CircuitComponent[] = [];
  const idMap = new Map<string, CircuitComponent>();
  let skippedComponents = 0;

  // Pre-scan connections to detect needed FF control pins AND multi-input gate pin counts (3 or 4 inputs)
  const neededPinsByComp = new Map<string, Set<string>>();
  for (const conn of spec.connections) {
    for (const end of [conn?.from, conn?.to]) {
      if (!end?.componentId || !end?.pin) continue;
      let set = neededPinsByComp.get(end.componentId);
      if (!set) {
        set = new Set();
        neededPinsByComp.set(end.componentId, set);
      }
      set.add(String(end.pin).trim().toLowerCase());
    }
  }

  const placedBounds: Bounds[] = [];
  const COLLISION_PAD = 0; // getComponentWorldBounds already includes full pin extent

  // 1. Create and place components on 20px grid with automatic overlap avoidance
  spec.components.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      skippedComponents++;
      warnings.push(`components[${idx}]: 無効なオブジェクトのためスキップしました。`);
      return;
    }

    const aiId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `c${idx + 1}`;
    const rawType = typeof raw.type === 'string' ? raw.type : '';
    const resolved = resolveComponentType(rawType);

    if (!resolved) {
      skippedComponents++;
      warnings.push(
        `部品 "${aiId}" の種別 "${rawType}" は未対応のためスキップしました。`
      );
      return;
    }

    const paletteMeta = PALETTE_ITEMS.find((p) => p.type === resolved.type);
    const defaultGridX = 6 + (idx % 4) * 12;
    const defaultGridY = 6 + Math.floor(idx / 4) * 8;
    const x = snapToGrid(
      (typeof raw.gridX === 'number' && Number.isFinite(raw.gridX) ? raw.gridX : defaultGridX) *
        GRID_SIZE,
      GRID_SIZE
    );
    const y = snapToGrid(
      (typeof raw.gridY === 'number' && Number.isFinite(raw.gridY) ? raw.gridY : defaultGridY) *
        GRID_SIZE,
      GRID_SIZE
    );

    const refPins = neededPinsByComp.get(aiId) ?? new Set<string>();
    let resolvedInputCount: 2 | 3 | 4 | undefined;
    if (MULTI_INPUT_GATE_SET.has(resolved.type)) {
      let count: 2 | 3 | 4 =
        raw.inputCount === 3 || raw.inputCount === 4 ? raw.inputCount : 2;
      if (refPins.has('in4') || refPins.has('i4') || refPins.has('in_4') || refPins.has('d')) {
        count = 4;
      } else if (
        count < 3 &&
        (refPins.has('in3') || refPins.has('i3') || refPins.has('in_3') || refPins.has('c'))
      ) {
        count = 3;
      }
      resolvedInputCount = count;
    }

    const hasExplicitLabel = typeof raw.label === 'string';
    const labelText = hasExplicitLabel
      ? raw.label!
      : resolved.presetIcModel
        ? resolved.presetIcModel.toUpperCase()
        : paletteMeta?.defaultPrefix
          ? `${paletteMeta.defaultPrefix}${idx + 1}`
          : aiId.toUpperCase();

    const comp: CircuitComponent = {
      id: genId('comp'),
      type: resolved.type,
      x,
      y,
      rotation: normalizeRotation(raw.rotation),
      label: labelText,
      value: typeof raw.value === 'string' ? raw.value : '',
      showLabel: hasExplicitLabel
        ? labelText.trim().length > 0
        : defaults.showInitialLabels,
      showValue: Boolean(raw.value),
      pinSuffix: typeof raw.pinSuffix === 'string' ? raw.pinSuffix : undefined,
      inputCount: resolvedInputCount,
    };

    if (resolved.presetIcModel) {
      const tpl = PRESET_IC_BY_KEY.get(resolved.presetIcModel);
      if (tpl) {
        comp.customICData = structuredClone(tpl);
        comp.customICData.showPinNumbers = defaults.dipDefaultShowPinNumbers;
      }
    }

    // Configure flip-flop control pins based on explicit ffConfig + referenced connections
    if (
      resolved.type === 'jk_ff_std' ||
      resolved.type === 'jk_ff' ||
      resolved.type === 'ff_rs' ||
      resolved.type === 'ff_d' ||
      resolved.type === 'ff_t'
    ) {
      const baseCfg = resolveFFConfig(comp);
      const mergedCfg: FlipFlopConfig = {
        ...baseCfg,
        ...(raw.ffConfig ?? {}),
      };
      if (refPins.has('cp') || refPins.has('clk') || refPins.has('clock')) {
        mergedCfg.showClock = true;
      }
      if (refPins.has('pr') || refPins.has('preset') || refPins.has('pre')) {
        mergedCfg.showPreset = true;
      }
      if (refPins.has('clr') || refPins.has('clear') || refPins.has('rst') || refPins.has('reset')) {
        mergedCfg.showClear = true;
      }
      if (refPins.has('qbar') || refPins.has('~q') || refPins.has('qb')) {
        mergedCfg.showQBar = true;
      }
      comp.ffConfig = mergedCfg;
    }

    // Avoid overlapping previously placed components (nudge right/down in 2-grid steps)
    let attempts = 0;
    while (attempts < 24) {
      const myBounds = padBounds(getComponentWorldBounds(comp), COLLISION_PAD);
      const overlaps = placedBounds.some((b) => boundsIntersect(myBounds, b));
      if (!overlaps) break;
      comp.x += GRID_SIZE * 2;
      attempts++;
      if (attempts % 8 === 0) {
        comp.x = x;
        comp.y += GRID_SIZE * 4;
      }
    }

    placedBounds.push(padBounds(getComponentWorldBounds(comp), COLLISION_PAD));
    components.push(comp);
    idMap.set(aiId, comp);
  });

  // 2. Resolve valid connections FIRST so layout compaction can align connected pins horizontally
  interface ResolvedConn {
    fromPin: PinRef;
    toPin: PinRef;
    fromKey: string;
    toKey: string;
    fromPt: Point;
    toPt: Point;
  }

  const resolvedConns: ResolvedConn[] = [];
  let skippedConnections = 0;

  spec.connections.forEach((conn, idx) => {
    if (!conn?.from?.componentId || !conn?.to?.componentId) {
      skippedConnections++;
      warnings.push(`connections[${idx}]: from / to の指定が不完全なためスキップしました。`);
      return;
    }

    const fromComp = idMap.get(conn.from.componentId);
    const toComp = idMap.get(conn.to.componentId);
    if (!fromComp || !toComp) {
      skippedConnections++;
      warnings.push(
        `connections[${idx}]: 部品 "${!fromComp ? conn.from.componentId : conn.to.componentId}" が見つかりません。`
      );
      return;
    }

    const fromPinDef = resolveAiPinId(fromComp, conn.from.pin);
    const toPinDef = resolveAiPinId(toComp, conn.to.pin);
    if (!fromPinDef || !toPinDef) {
      skippedConnections++;
      const badComp = !fromPinDef ? conn.from.componentId : conn.to.componentId;
      const badPin = !fromPinDef ? conn.from.pin : conn.to.pin;
      warnings.push(
        `connections[${idx}]: 部品 "${badComp}" にピン "${badPin}" が見つかりません。`
      );
      return;
    }

    const fromPt = resolvePinPosition(components, fromComp.id, fromPinDef.id);
    const toPt = resolvePinPosition(components, toComp.id, toPinDef.id);
    if (!fromPt || !toPt || pointsEqual(fromPt, toPt)) {
      skippedConnections++;
      return;
    }

    resolvedConns.push({
      fromPin: { componentId: fromComp.id, pinId: fromPinDef.id },
      toPin: { componentId: toComp.id, pinId: toPinDef.id },
      fromKey: `${fromComp.id}:${fromPinDef.id}`,
      toKey: `${toComp.id}:${toPinDef.id}`,
      fromPt,
      toPt,
    });
  });

  // Pin-aligned 2D column-aware compaction (pulls connected pins to straight horizontal lines
  // and tightens horizontal column width to Word-friendly textbook proportions)
  const compacted = compactComponentLayout(components, [], [], {
    maxColGap: 20,
    maxRowGap: 20,
    gridSize: GRID_SIZE,
    connectionPairs: resolvedConns.map((rc) => ({
      fromCompId: rc.fromPin.componentId,
      fromPinId: rc.fromPin.pinId,
      toCompId: rc.toPin.componentId,
      toPinId: rc.toPin.pinId,
    })),
  });
  if (compacted.movedCount > 0) {
    for (let i = 0; i < components.length; i++) {
      components[i].x = compacted.components[i].x;
      components[i].y = compacted.components[i].y;
    }
    // Re-resolve pin coordinates after compaction
    for (const rc of resolvedConns) {
      rc.fromPt =
        resolvePinPosition(components, rc.fromPin.componentId, rc.fromPin.pinId) ??
        rc.fromPt;
      rc.toPt =
        resolvePinPosition(components, rc.toPin.componentId, rc.toPin.pinId) ??
        rc.toPt;
    }
  }

  // Sort connections shortest-first so direct stage-to-stage wires take clean straight interior paths
  // and long outer feedback loops cleanly route around the top/bottom perimeter.
  resolvedConns.sort((a, b) => {
    const da = Math.abs(a.fromPt.x - a.toPt.x) + Math.abs(a.fromPt.y - a.toPt.y);
    const db = Math.abs(b.fromPt.x - b.toPt.x) + Math.abs(b.fromPt.y - b.toPt.y);
    return da - db;
  });

  // Union-Find over pin keys to group 1-to-many fan-outs into the same electrical net
  const pinKeyToIdx = new Map<string, number>();
  const getPinIdx = (k: string): number => {
    let i = pinKeyToIdx.get(k);
    if (i === undefined) {
      i = pinKeyToIdx.size;
      pinKeyToIdx.set(k, i);
    }
    return i;
  };
  for (const rc of resolvedConns) {
    getPinIdx(rc.fromKey);
    getPinIdx(rc.toKey);
  }
  const dsuParent = Array.from({ length: pinKeyToIdx.size }, (_, i) => i);
  const find = (x: number): number => {
    while (dsuParent[x] !== x) {
      dsuParent[x] = dsuParent[dsuParent[x]];
      x = dsuParent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) dsuParent[ra] = rb;
  };
  for (const rc of resolvedConns) {
    union(getPinIdx(rc.fromKey), getPinIdx(rc.toKey));
  }

  // Collect all component pin tip positions for obstacle blocking
  const allPinTips: Array<{ key: string; point: Point }> = [];
  for (const comp of components) {
    for (const pin of getComponentPins(comp)) {
      allPinTips.push({
        key: `${comp.id}:${pin.id}`,
        point: getAbsolutePinPosition(comp, pin),
      });
    }
  }

  // 3. Route each connection with obstacle-avoidance orthogonal A* (with T-branch sharing for 1-to-many nets)
  const wires: Wire[] = [];
  const wireNetIdMap = new Map<string, number>();

  for (const rc of resolvedConns) {
    const netId = find(getPinIdx(rc.fromKey));
    const otherNetWires = wires.filter((w) => wireNetIdMap.get(w.id) !== netId);
    const sameNetWires = wires.filter((w) => wireNetIdMap.get(w.id) === netId);

    const blockedPoints = allPinTips
      .filter((p) => p.key !== rc.fromKey && p.key !== rc.toKey)
      .map((p) => p.point);

    let wireStart = rc.fromPt;
    let wireFromPin: PinRef | null = rc.fromPin;
    const wireToPin: PinRef | null = rc.toPin;

    // For 1-to-many nets: if the same net already has a routed wire, try branching cleanly
    // as a T-junction from the nearest interior grid point on that same-net wire to `toPin`.
    let routed: Point[] = [];
    if (sameNetWires.length > 0) {
      let bestBranchPt: Point | null = null;
      let bestDistSq = Infinity;
      const otherNetPolys = otherNetWires.map((ow) => getWirePolyline(ow, components));
      const hitsOtherNet = (pt: Point): boolean => {
        for (const op of otherNetPolys) {
          for (let k = 0; k < op.length - 1; k++) {
            const a = op[k];
            const b = op[k + 1];
            const minX = Math.min(a.x, b.x) - 2.5;
            const maxX = Math.max(a.x, b.x) + 2.5;
            const minY = Math.min(a.y, b.y) - 2.5;
            const maxY = Math.max(a.y, b.y) + 2.5;
            if (pt.x < minX || pt.x > maxX || pt.y < minY || pt.y > maxY) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const lenSq = dx * dx + dy * dy;
            if (lenSq < 1e-6) {
              if (pointsEqual(pt, a, 2.5)) return true;
            } else if (Math.abs((pt.x - a.x) * dy - (pt.y - a.y) * dx) / Math.sqrt(lenSq) <= 2.5) {
              return true;
            }
          }
        }
        return false;
      };

      for (const sw of sameNetWires) {
        const poly = getWirePolyline(sw, components);
        // Sample all 20px grid points along `poly` (not just the single closest point, which
        // might be a pin tip like NOT.in) so 1-pin terminals like Cp exit with 1 single wire
        // and branch cleanly 1+ grid away with a T-junction dot (●).
        const candidates: Point[] = [];
        const nearest = findNearestGridPointOnPolyline(poly, rc.toPt, GRID_SIZE);
        if (nearest) candidates.push(nearest);

        for (let segIdx = 0; segIdx < poly.length - 1; segIdx++) {
          const a = poly[segIdx];
          const b = poly[segIdx + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const segLen = Math.hypot(dx, dy);
          if (segLen < GRID_SIZE) continue;
          const steps = Math.floor(segLen / GRID_SIZE);
          for (let s = 1; s < steps; s++) {
            const pt: Point = {
              x: snapToGrid(a.x + (dx * s) / steps, GRID_SIZE),
              y: snapToGrid(a.y + (dy * s) / steps, GRID_SIZE),
            };
            candidates.push(pt);
          }
        }

        for (const candidate of candidates) {
          // Avoid branching on a pin tip OR on a '+' crossing with another net (prevents accidental short)
          const hitsAnyPin = allPinTips.some((p) => pointsEqual(p.point, candidate, 1.5));
          if (hitsAnyPin || hitsOtherNet(candidate)) continue;
          const dSq = (candidate.x - rc.toPt.x) ** 2 + (candidate.y - rc.toPt.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestBranchPt = candidate;
          }
        }
      }

      const directDistSq = (rc.fromPt.x - rc.toPt.x) ** 2 + (rc.fromPt.y - rc.toPt.y) ** 2;
      if (bestBranchPt && bestDistSq < directDistSq * 1.15) {
        let branchRouted = routeOrthogonalAStar(bestBranchPt, rc.toPt, components, {
          wires: sameNetWires,
          forbiddenWires: otherNetWires,
          blockedPoints,
          strictAvoidance: true,
          gridSize: GRID_SIZE,
          fromPin: null,
          toPin: rc.toPin,
        });
        if (branchRouted.length === 0) {
          branchRouted = routeOrthogonalAStar(bestBranchPt, rc.toPt, components, {
            wires: sameNetWires,
            forbiddenWires: otherNetWires,
            blockedPoints,
            strictAvoidance: true,
            gridSize: 10,
            fromPin: null,
            toPin: rc.toPin,
          });
        }
        if (branchRouted.length > 0) {
          wireStart = bestBranchPt;
          wireFromPin = null;
          routed = branchRouted;
        }
      }
    }

    // Standard pin-to-pin strict obstacle-avoidance orthogonal A* route (20px grid first)
    if (routed.length === 0) {
      routed = routeOrthogonalAStar(rc.fromPt, rc.toPt, components, {
        wires: sameNetWires,
        forbiddenWires: otherNetWires,
        blockedPoints,
        strictAvoidance: true,
        gridSize: GRID_SIZE,
        fromPin: rc.fromPin,
        toPin: rc.toPin,
      });
    }

    // Dense cross-coupled feedback fallback: retry with strictAvoidance on 10px fine subgrid
    // so parallel feedback lanes thread cleanly between tightly stacked logic gates without shorts
    if (routed.length === 0) {
      routed = routeOrthogonalAStar(rc.fromPt, rc.toPt, components, {
        wires: sameNetWires,
        forbiddenWires: otherNetWires,
        blockedPoints,
        strictAvoidance: true,
        gridSize: 10,
        fromPin: rc.fromPin,
        toPin: rc.toPin,
      });
    }

    // Last-resort fallback without strictAvoidance if extremely congested
    if (routed.length === 0) {
      routed = routeOrthogonalAStar(rc.fromPt, rc.toPt, components, {
        wires: sameNetWires,
        blockedPoints,
        gridSize: 10,
        fromPin: rc.fromPin,
        toPin: rc.toPin,
      });
    }

    const fullPoly = simplifyOrthogonalPolyline([wireStart, ...routed]);
    if (isDegeneratePolyline(fullPoly)) {
      skippedConnections++;
      continue;
    }

    const newWire: Wire = {
      id: genId('wire'),
      fromPin: wireFromPin,
      toPin: wireToPin,
      fromPoint: fullPoly[0],
      toPoint: fullPoly[fullPoly.length - 1],
      waypoints: fullPoly.slice(1, -1),
      directSegments: true,
    };
    wires.push(newWire);
    wireNetIdMap.set(newWire.id, netId);
  }

  return {
    title: spec.title || 'AI生成回路',
    components,
    wires,
    warnings,
    stats: {
      componentCount: components.length,
      wireCount: wires.length,
      skippedComponents,
      skippedConnections,
    },
  };
}
