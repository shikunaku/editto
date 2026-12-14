import {
  FLIP_FLOP_TYPES,
  type CircuitComponent,
  type Point,
  type TruthTableData,
  type TruthTableInputBit,
  type TruthTableOutputVal,
  type TruthTableRow,
  type Wire,
} from '../types/circuit';
import {
  getAbsolutePinPosition,
  getComponentPins,
  resolveFFConfig,
} from './geometry';
import {
  computeJunctionPoints,
  getWirePolyline,
  isPointOnSegment,
  pointsEqual,
} from './router';

export const MAX_TRUTH_TABLE_INPUTS = 6; // 2^6 = 64 rows

const LOGIC_GATE_TYPE_SET = new Set<string>([
  'logic_and_mil',
  'logic_or_mil',
  'logic_not_mil',
  'logic_nand_mil',
  'logic_nor_mil',
  'logic_xor_mil',
  'logic_schmitt_not',
  'logic_neg_and',
  'logic_and_jis',
  'logic_or_jis',
  'logic_not_jis',
  'logic_nand_jis',
  'logic_nor_jis',
  'logic_xor_jis',
]);

const FLIP_FLOP_TYPE_SET = new Set<string>(FLIP_FLOP_TYPES);

/** Generate all 2^N binary input combinations in standard ascending order */
export function generateTruthTableRows(
  inputCount: number,
  outputCount: number,
  previousRows?: TruthTableRow[]
): TruthTableRow[] {
  const clampedInputs = Math.max(1, Math.min(MAX_TRUTH_TABLE_INPUTS, inputCount));
  const clampedOutputs = Math.max(1, outputCount);

  const prevMap = new Map<string, TruthTableOutputVal[]>();
  if (previousRows) {
    for (const r of previousRows) {
      prevMap.set(r.inputValues.join(''), r.outputValues);
    }
  }

  const totalRows = 1 << clampedInputs;
  const rows: TruthTableRow[] = [];

  for (let i = 0; i < totalRows; i++) {
    const inputValues: TruthTableInputBit[] = [];
    for (let bit = clampedInputs - 1; bit >= 0; bit--) {
      inputValues.push(((i >> bit) & 1) === 1 ? '1' : '0');
    }

    const key = inputValues.join('');
    const existing = prevMap.get(key);
    const outputValues: TruthTableOutputVal[] = Array.from(
      { length: clampedOutputs },
      (_, idx) => existing?.[idx] ?? '0'
    );

    rows.push({ inputValues, outputValues });
  }

  return rows;
}

/** Create a clean default 2-input, 1-output truth table */
export function createDefaultTruthTableData(
  inputs: string[] = ['A', 'B'],
  outputs: string[] = ['Y'],
  title: string = '真理値表'
): TruthTableData {
  return {
    inputs,
    outputs,
    rows: generateTruthTableRows(inputs.length, outputs.length),
    style: {
      separatorStyle: 'double',
      showSideBorders: false,
      showTitle: false,
      title,
    },
  };
}

// --- Union-Find Disjoint Set for Electrical Net Extraction ---
class DisjointSet {
  private parent: number[];
  constructor(size: number) {
    this.parent = Array.from({ length: size }, (_, i) => i);
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[ra] = rb;
  }
}

type LogicBit = 0 | 1 | null;

/**
 * 3-valued (Kleene) gate evaluation with Controlling Values (0 / 1 / null='X').
 * Enables accurate convergence on feedback loops such as cross-coupled NOR/NAND SR latches:
 * e.g. NOR(1, X) = 0, NAND(0, X) = 1, AND(0, X) = 0, OR(1, X) = 1.
 */
function evaluateGateOutput(
  type: CircuitComponent['type'],
  inputs: LogicBit[]
): LogicBit {
  if (inputs.length === 0) return null;
  const hasZero = inputs.some((v) => v === 0);
  const hasOne = inputs.some((v) => v === 1);
  const hasUnknown = inputs.some((v) => v === null);

  switch (type) {
    case 'logic_and_mil':
    case 'logic_and_jis':
      if (hasZero) return 0;
      return hasUnknown ? null : 1;

    case 'logic_nand_mil':
    case 'logic_nand_jis':
      if (hasZero) return 1;
      return hasUnknown ? null : 0;

    case 'logic_or_mil':
    case 'logic_or_jis':
      if (hasOne) return 1;
      return hasUnknown ? null : 0;

    case 'logic_nor_mil':
    case 'logic_nor_jis':
    case 'logic_neg_and':
      if (hasOne) return 0;
      return hasUnknown ? null : 1;

    case 'logic_not_mil':
    case 'logic_not_jis':
    case 'logic_schmitt_not':
      if (inputs[0] === 0) return 1;
      if (inputs[0] === 1) return 0;
      return null;

    case 'logic_xor_mil':
    case 'logic_xor_jis': {
      if (hasUnknown) return null;
      const ones = inputs.filter((v) => v === 1).length;
      return ones % 2 === 1 ? 1 : 0;
    }

    default:
      return null;
  }
}

function evaluateFlipFlopNextState(
  ff: CircuitComponent,
  qPresent: 0 | 1,
  pinVals: Record<string, LogicBit>,
  clockTriggered: boolean
): TruthTableOutputVal {
  const cfg = resolveFFConfig(ff);

  // 1. Asynchronous Preset (PR) / Clear (CLR) priority
  let presetActive = false;
  let clearActive = false;

  if (cfg.showPreset && pinVals.pr !== undefined && pinVals.pr !== null) {
    presetActive = cfg.presetInverted ? pinVals.pr === 0 : pinVals.pr === 1;
  }
  if (cfg.showClear && pinVals.clr !== undefined && pinVals.clr !== null) {
    clearActive = cfg.clearInverted ? pinVals.clr === 0 : pinVals.clr === 1;
  }

  if (presetActive && clearActive) return '-';
  if (presetActive) return '1';
  if (clearActive) return '0';

  // 2. Synchronous evaluation (or async RS-FF when Cp is disabled)
  if (cfg.showClock && !clockTriggered) {
    return qPresent === 1 ? '1' : '0';
  }

  const bitOrZero = (v: LogicBit | undefined): 0 | 1 => (v === 1 ? 1 : 0);

  switch (ff.type) {
    case 'ff_d': {
      const d = bitOrZero(pinVals.d);
      return d === 1 ? '1' : '0';
    }
    case 'ff_t': {
      const t = bitOrZero(pinVals.t);
      const next = t === 1 ? (qPresent === 1 ? 0 : 1) : qPresent;
      return next === 1 ? '1' : '0';
    }
    case 'jk_ff':
    case 'jk_ff_std': {
      const j = bitOrZero(pinVals.j);
      const k = bitOrZero(pinVals.k);
      if (j === 0 && k === 0) return qPresent === 1 ? '1' : '0';
      if (j === 0 && k === 1) return '0';
      if (j === 1 && k === 0) return '1';
      return qPresent === 1 ? '0' : '1'; // (1, 1) toggle
    }
    case 'ff_rs': {
      const s = bitOrZero(pinVals.s);
      const r = bitOrZero(pinVals.r);
      if (s === 0 && r === 0) return qPresent === 1 ? '1' : '0';
      if (s === 0 && r === 1) return '0';
      if (s === 1 && r === 0) return '1';
      return '-'; // (1, 1) forbidden input
    }
    default:
      return qPresent === 1 ? '1' : '0';
  }
}

function findNearbyLabel(
  points: Point[],
  textLabels: CircuitComponent[],
  usedLabelIds: Set<string>,
  maxDist: number = 68
): string | null {
  let best: { id: string; text: string; distSq: number } | null = null;
  const maxDistSq = maxDist * maxDist;

  for (const lbl of textLabels) {
    if (usedLabelIds.has(lbl.id) || !lbl.label.trim()) continue;
    for (const pt of points) {
      const dx = lbl.x - pt.x;
      const dy = lbl.y - pt.y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= maxDistSq && (!best || dSq < best.distSq)) {
        best = { id: lbl.id, text: lbl.label.trim(), distSq: dSq };
      }
    }
  }

  if (best) {
    usedLabelIds.add(best.id);
    return best.text;
  }
  return null;
}

export interface LogicEvaluationResult {
  data: TruthTableData;
  gateCount: number;
  ffCount: number;
  isSequential: boolean;
}

/**
 * Analyze a selected combinational OR sequential (Flip-Flop) logic circuit,
 * extract electrical nets via pin & T-junction connectivity, simulate all 2^N
 * input / present-state combinations via 2-phase evaluation, and return a TruthTableData.
 */
export function evaluateLogicCircuitToTruthTable(
  selectedComponents: CircuitComponent[],
  selectedWires: Wire[],
  allPageComponents: CircuitComponent[],
  manualJunctions: Point[] = []
): LogicEvaluationResult {
  const gates = selectedComponents.filter((c) => LOGIC_GATE_TYPE_SET.has(c.type));
  const flipFlops = selectedComponents.filter((c) =>
    FLIP_FLOP_TYPE_SET.has(c.type)
  );

  if (gates.length === 0 && flipFlops.length === 0) {
    throw new Error(
      '選択範囲に論理ゲートまたはフリップフロップが見つかりません'
    );
  }

  const isSequential = flipFlops.length > 0;

  // Collect pin nodes across all selected components
  interface PinNode {
    nodeIdx: number;
    component: CircuitComponent;
    pinId: string;
    point: Point;
  }

  const pinNodes: PinNode[] = [];
  for (const comp of selectedComponents) {
    const pins = getComponentPins(comp);
    for (const pin of pins) {
      pinNodes.push({
        nodeIdx: pinNodes.length,
        component: comp,
        pinId: pin.id,
        point: getAbsolutePinPosition(comp, pin),
      });
    }
  }

  const wirePolys = selectedWires.map((w, i) => ({
    nodeIdx: pinNodes.length + i,
    wire: w,
    points: getWirePolyline(w, allPageComponents),
  }));

  const dsu = new DisjointSet(pinNodes.length + wirePolys.length);

  // 1. Union touching pins
  for (let i = 0; i < pinNodes.length; i++) {
    for (let j = i + 1; j < pinNodes.length; j++) {
      if (pointsEqual(pinNodes[i].point, pinNodes[j].point, 2.5)) {
        dsu.union(pinNodes[i].nodeIdx, pinNodes[j].nodeIdx);
      }
    }
  }

  // 2. Union wire endpoints meeting end-to-end (collinear continuation / L-corner join)
  //    Note: Pure '+' crossings without a junction dot (●) remain electrically insulated!
  for (let i = 0; i < wirePolys.length; i++) {
    const polyA = wirePolys[i].points;
    if (polyA.length < 2) continue;
    const endsA = [polyA[0], polyA[polyA.length - 1]];

    for (let j = i + 1; j < wirePolys.length; j++) {
      const polyB = wirePolys[j].points;
      if (polyB.length < 2) continue;
      const endsB = [polyB[0], polyB[polyB.length - 1]];

      let connected = false;
      for (const ea of endsA) {
        for (const eb of endsB) {
          if (pointsEqual(ea, eb, 2.5)) {
            connected = true;
            break;
          }
        }
        if (connected) break;
      }
      if (connected) {
        dsu.union(wirePolys[i].nodeIdx, wirePolys[j].nodeIdx);
      }
    }
  }

  // 3. Union wires connected by any visual junction dot (●) — both automatic 3+ way T-junctions
  //    and user-toggled manual '+' crossing junctions — guaranteeing 100% visual/electrical parity
  const wireNodeById = new Map<string, number>();
  for (const wp of wirePolys) {
    wireNodeById.set(wp.wire.id, wp.nodeIdx);
  }
  const activeJunctions = computeJunctionPoints(
    selectedWires,
    allPageComponents,
    manualJunctions
  );
  for (const junc of activeJunctions) {
    const participatingNodes: number[] = [];
    for (const wid of junc.wireIds) {
      const idx = wireNodeById.get(wid);
      if (idx !== undefined) participatingNodes.push(idx);
    }
    for (let k = 1; k < participatingNodes.length; k++) {
      dsu.union(participatingNodes[0], participatingNodes[k]);
    }
  }

  // 3b. Explicitly union all wires AND pins passing through every manual junction dot (●)
  //     using rounded integer grid coordinates to guarantee zero floating-point mismatch (#5)
  for (const mp of manualJunctions) {
    const pt = { x: Math.round(mp.x), y: Math.round(mp.y) };
    const touchingNodes: number[] = [];
    for (const wp of wirePolys) {
      for (let k = 0; k < wp.points.length - 1; k++) {
        if (isPointOnSegment(pt, wp.points[k], wp.points[k + 1], 1.5)) {
          touchingNodes.push(wp.nodeIdx);
          break;
        }
      }
    }
    for (const pn of pinNodes) {
      if (
        Math.round(pn.point.x) === pt.x &&
        Math.round(pn.point.y) === pt.y
      ) {
        touchingNodes.push(pn.nodeIdx);
      }
    }
    for (let k = 1; k < touchingNodes.length; k++) {
      dsu.union(touchingNodes[0], touchingNodes[k]);
    }
  }

  // 4. Union component pins with wires (endpoint match OR wire passing through the pin tip)
  for (const pn of pinNodes) {
    for (const wp of wirePolys) {
      const matchByRef =
        (wp.wire.fromPin?.componentId === pn.component.id &&
          wp.wire.fromPin?.pinId === pn.pinId) ||
        (wp.wire.toPin?.componentId === pn.component.id &&
          wp.wire.toPin?.pinId === pn.pinId);

      if (matchByRef) {
        dsu.union(pn.nodeIdx, wp.nodeIdx);
        continue;
      }

      for (let k = 0; k < wp.points.length - 1; k++) {
        if (isPointOnSegment(pn.point, wp.points[k], wp.points[k + 1], 3)) {
          dsu.union(pn.nodeIdx, wp.nodeIdx);
          break;
        }
      }
    }
  }

  // Track net membership counts (to distinguish wired vs floating PR/CLR pins)
  const netNodeCount = new Map<number, number>();
  for (let i = 0; i < pinNodes.length + wirePolys.length; i++) {
    const r = dsu.find(i);
    netNodeCount.set(r, (netNodeCount.get(r) ?? 0) + 1);
  }

  const gateInputNets = new Map<string, number[]>();
  const gateOutputNet = new Map<string, number>();
  const drivenByGate = new Map<number, CircuitComponent>();
  const drivenByFF = new Map<number, { ff: CircuitComponent; inverted: boolean }>();
  const constantNetVal = new Map<number, 0 | 1>();
  const netConsumedByGateOrFF = new Set<number>();
  const netPoints = new Map<number, Point[]>();
  const ffPinNets = new Map<string, Record<string, number>>();
  const ffClockNet = new Map<string, number>();

  const registerNetPoint = (netId: number, pt: Point) => {
    const arr = netPoints.get(netId);
    if (arr) arr.push(pt);
    else netPoints.set(netId, [pt]);
  };

  for (const wp of wirePolys) {
    const netId = dsu.find(wp.nodeIdx);
    if (wp.points.length > 0) {
      registerNetPoint(netId, wp.points[0]);
      registerNetPoint(netId, wp.points[wp.points.length - 1]);
    }
  }

  for (const pn of pinNodes) {
    const netId = dsu.find(pn.nodeIdx);
    registerNetPoint(netId, pn.point);

    // Constant power rails: Vcc -> 1, GND -> 0
    if (pn.component.type === 'power_port') {
      constantNetVal.set(netId, 1);
    } else if (pn.component.type === 'gnd' || pn.component.type === 'gnd_slash') {
      constantNetVal.set(netId, 0);
    }

    if (LOGIC_GATE_TYPE_SET.has(pn.component.type)) {
      if (pn.pinId === 'out') {
        gateOutputNet.set(pn.component.id, netId);
        drivenByGate.set(netId, pn.component);
      } else if (pn.pinId.startsWith('in')) {
        netConsumedByGateOrFF.add(netId);
        const list = gateInputNets.get(pn.component.id) ?? [];
        list.push(netId);
        gateInputNets.set(pn.component.id, list);
      }
    }

    if (FLIP_FLOP_TYPE_SET.has(pn.component.type)) {
      const map = ffPinNets.get(pn.component.id) ?? {};
      map[pn.pinId] = netId;
      ffPinNets.set(pn.component.id, map);

      if (pn.pinId === 'q') {
        drivenByFF.set(netId, { ff: pn.component, inverted: false });
      } else if (pn.pinId === 'qbar') {
        drivenByFF.set(netId, { ff: pn.component, inverted: true });
      } else if (pn.pinId === 'cp') {
        ffClockNet.set(pn.component.id, netId);
      } else {
        // Data or async control pin (j, k, d, t, s, r, pr, clr)
        netConsumedByGateOrFF.add(netId);
      }
    }
  }

  const isDrivenOrConstant = (netId: number): boolean =>
    drivenByGate.has(netId) ||
    drivenByFF.has(netId) ||
    constantNetVal.has(netId);

  // Collect all FF clock nets that are external (not driven by another FF/gate) so we exclude Cp from input combinations
  const externalClockNets = new Set<number>();
  for (const cpNet of ffClockNet.values()) {
    if (!isDrivenOrConstant(cpNet)) {
      externalClockNets.add(cpNet);
    }
  }

  // Order Flip-Flops deterministically (by pinSuffix if present, else Y then X)
  const orderedFFs = [...flipFlops].sort((a, b) => {
    const sa = a.pinSuffix?.trim();
    const sb = b.pinSuffix?.trim();
    if (sa && sb && sa !== sb) {
      const na = Number(sa);
      const nb = Number(sb);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
      return sa.localeCompare(sb);
    }
    if (Math.abs(a.y - b.y) > 12) return a.y - b.y;
    return a.x - b.x;
  });

  // Identify primary external input nets
  const externalInputNetIds = new Set<number>();

  for (const nets of gateInputNets.values()) {
    for (const netId of nets) {
      if (!isDrivenOrConstant(netId) && !externalClockNets.has(netId)) {
        externalInputNetIds.add(netId);
      }
    }
  }

  const FF_DATA_PINS = new Set(['j', 'k', 'd', 't', 's', 'r']);
  const FF_ASYNC_PINS = new Set(['pr', 'clr']);
  for (const ff of orderedFFs) {
    const map = ffPinNets.get(ff.id) ?? {};
    for (const [pinId, netId] of Object.entries(map)) {
      if (isDrivenOrConstant(netId) || externalClockNets.has(netId)) continue;
      if (FF_DATA_PINS.has(pinId)) {
        externalInputNetIds.add(netId);
      } else if (FF_ASYNC_PINS.has(pinId)) {
        // Include PR/CLR as an external input variable ONLY if explicitly wired
        if ((netNodeCount.get(netId) ?? 1) > 1) {
          externalInputNetIds.add(netId);
        }
      }
    }
  }

  // Detect whether any FF output feeds back into a gate, FF input, or cascaded FF clock
  let hasFeedbackOrCascade = false;
  for (const ffNet of drivenByFF.keys()) {
    if (netConsumedByGateOrFF.has(ffNet)) {
      hasFeedbackOrCascade = true;
      break;
    }
    for (const cpNet of ffClockNet.values()) {
      if (cpNet === ffNet) {
        hasFeedbackOrCascade = true;
        break;
      }
    }
    if (hasFeedbackOrCascade) break;
  }

  // Use textbook Characteristic Table (compressed: Q_t / ~Q_t / 0 / 1 / -) by default
  // when FFs have no feedback loop and external inputs exist; otherwise expand present states.
  const useCharacteristicMode =
    isSequential && !hasFeedbackOrCascade && externalInputNetIds.size > 0;

  const totalInputVars = useCharacteristicMode
    ? externalInputNetIds.size
    : externalInputNetIds.size + orderedFFs.length;
  if (totalInputVars === 0) {
    throw new Error('外部入力端子または状態変数が見つかりません');
  }
  if (totalInputVars > MAX_TRUTH_TABLE_INPUTS) {
    throw new Error(
      `入力変数が合計 ${totalInputVars} 個あります（上限は ${MAX_TRUTH_TABLE_INPUTS} 変数＝64行までです）`
    );
  }

  // Output indicator probes (LED / Oscilloscope probe)
  const probeNetLabel = new Map<number, string>();
  for (const pn of pinNodes) {
    if (pn.component.type === 'osc_probe' || pn.component.type === 'led') {
      const netId = dsu.find(pn.nodeIdx);
      if (
        (drivenByGate.has(netId) || drivenByFF.has(netId)) &&
        !probeNetLabel.has(netId)
      ) {
        probeNetLabel.set(netId, pn.component.label.trim());
      }
    }
  }

  // Primary combinational output nets (gate outputs not consumed by another gate/FF, or with LED/probe)
  const externalOutputNetIds = new Set<number>();
  for (const netId of drivenByGate.keys()) {
    if (!netConsumedByGateOrFF.has(netId) || probeNetLabel.has(netId)) {
      externalOutputNetIds.add(netId);
    }
  }
  if (!isSequential && externalOutputNetIds.size === 0) {
    for (const netId of drivenByGate.keys()) {
      externalOutputNetIds.add(netId);
    }
  }

  const sortNetIds = (ids: Set<number>): number[] =>
    Array.from(ids).sort((a, b) => {
      const ptsA = netPoints.get(a) ?? [{ x: 0, y: 0 }];
      const ptsB = netPoints.get(b) ?? [{ x: 0, y: 0 }];
      const minYA = Math.min(...ptsA.map((p) => p.y));
      const minYB = Math.min(...ptsB.map((p) => p.y));
      if (Math.abs(minYA - minYB) > 8) return minYA - minYB;
      const minXA = Math.min(...ptsA.map((p) => p.x));
      const minXB = Math.min(...ptsB.map((p) => p.x));
      return minXA - minXB;
    });

  const orderedExtInputs = sortNetIds(externalInputNetIds);
  const orderedExtOutputs = sortNetIds(externalOutputNetIds);

  // Detect nearby labels for external inputs & outputs
  const textLabels = allPageComponents.filter(
    (c) =>
      (c.type === 'text_label' || c.type === 'node_dot' || c.type === 'ic_terminal') &&
      c.label.trim().length > 0
  );
  const usedLabelIds = new Set<string>();

  // Name external input pins (if a net directly touches a single FF data pin, use its pin name like J/K/D/T)
  const extInputNames = orderedExtInputs.map((netId, idx) => {
    const pts = netPoints.get(netId) ?? [];
    const found = findNearbyLabel(pts, textLabels, usedLabelIds);
    if (found) return found;

    // Fallback to FF pin name when directly connected to an FF input
    for (const ff of orderedFFs) {
      const map = ffPinNets.get(ff.id) ?? {};
      for (const [pinId, nid] of Object.entries(map)) {
        if (nid === netId) {
          const base = pinId.toUpperCase();
          return ff.pinSuffix?.trim() ? `${base}_{${ff.pinSuffix.trim()}}` : base;
        }
      }
    }
    return String.fromCharCode(65 + idx);
  });

  // Textbook-standard Japanese high school / college headers:
  // Present state: Q_t (or Q_{0, t}), Next state: Q_{t+1} (or Q_{0, t+1})
  const ffPresentHeaders = orderedFFs.map((ff, idx) => {
    const suffix = ff.pinSuffix?.trim();
    if (suffix) return `Q_{${suffix}, t}`;
    return orderedFFs.length === 1 ? 'Q_t' : `Q_{${idx}, t}`;
  });

  const ffNextHeaders = orderedFFs.map((ff, idx) => {
    const suffix = ff.pinSuffix?.trim();
    if (suffix) return `Q_{${suffix}, t+1}`;
    return orderedFFs.length === 1 ? 'Q_{t+1}' : `Q_{${idx}, t+1}`;
  });

  const inputHeaders = useCharacteristicMode
    ? [...extInputNames]
    : [...extInputNames, ...ffPresentHeaders];

  const extOutputNames = orderedExtOutputs.map((netId, idx) => {
    const probeLbl = probeNetLabel.get(netId);
    if (probeLbl) return probeLbl;
    const pts = netPoints.get(netId) ?? [];
    const found = findNearbyLabel(pts, textLabels, usedLabelIds);
    if (found) return found;
    return orderedExtOutputs.length === 1 && !isSequential
      ? 'Y'
      : `Y_${idx + 1}`;
  });

  const outputHeaders = [...ffNextHeaders, ...extOutputNames];

  // --- 2-Phase Simulation over all 2^(extInputs + FFs) combinations ---
  const totalRows = 1 << totalInputVars;
  const rows: TruthTableRow[] = [];
  const maxGateIterations = 50;

  // 3-valued iterative controlling-value propagation (up to 50 iterations)
  const propagateGates = (netVal: Map<number, LogicBit>): boolean => {
    for (let iter = 0; iter < maxGateIterations; iter++) {
      let changed = false;
      for (const gate of gates) {
        const outNet = gateOutputNet.get(gate.id);
        if (outNet === undefined) continue;
        const inNets = gateInputNets.get(gate.id) ?? [];
        const inVals = inNets.map((nid) => netVal.get(nid) ?? null);
        const nextOut = evaluateGateOutput(gate.type, inVals);
        const prevOut = netVal.get(outNet) ?? null;
        if (prevOut !== nextOut) {
          netVal.set(outNet, nextOut);
          changed = true;
        }
      }
      if (!changed) return true;
    }
    return false;
  };

  if (useCharacteristicMode) {
    // Textbook Characteristic Table mode: enumerate external inputs only,
    // symbolically summarizing Q_{t+1} as '0', '1', 'Q_t', '~Q_t', or '-'
    for (let mask = 0; mask < totalRows; mask++) {
      const netVal = new Map<number, LogicBit>();
      const inputValues: TruthTableInputBit[] = [];

      for (const [nid, val] of constantNetVal.entries()) {
        netVal.set(nid, val);
      }

      let bitPos = totalInputVars - 1;
      for (const netId of orderedExtInputs) {
        const bit = ((mask >> bitPos) & 1) as 0 | 1;
        bitPos -= 1;
        netVal.set(netId, bit);
        inputValues.push(bit === 1 ? '1' : '0');
      }

      const stabilized = propagateGates(netVal);

      const ffSymbolicOutputs: TruthTableOutputVal[] = orderedFFs.map((ff, idx) => {
        const map = ffPinNets.get(ff.id) ?? {};
        const pinVals: Record<string, LogicBit> = {};
        for (const [pid, nid] of Object.entries(map)) {
          if (FF_ASYNC_PINS.has(pid) && (netNodeCount.get(nid) ?? 1) <= 1) {
            pinVals[pid] = null;
          } else {
            pinVals[pid] = netVal.get(nid) ?? 0;
          }
        }
        const nextWhen0 = evaluateFlipFlopNextState(ff, 0, pinVals, true);
        const nextWhen1 = evaluateFlipFlopNextState(ff, 1, pinVals, true);
        const presentSym = ffPresentHeaders[idx];

        if (nextWhen0 === '0' && nextWhen1 === '0') return '0';
        if (nextWhen0 === '1' && nextWhen1 === '1') return '1';
        if (nextWhen0 === '0' && nextWhen1 === '1') return presentSym;
        if (nextWhen0 === '1' && nextWhen1 === '0') return `~${presentSym}`;
        return '-';
      });

      const extOutputs: TruthTableOutputVal[] = orderedExtOutputs.map((netId) => {
        if (!stabilized) return 'X';
        const v = netVal.get(netId);
        if (v === 0) return '0';
        if (v === 1) return '1';
        return 'X';
      });

      rows.push({
        inputValues,
        outputValues: [...ffSymbolicOutputs, ...extOutputs],
      });
    }
  } else {
    for (let mask = 0; mask < totalRows; mask++) {
      const netVal = new Map<number, LogicBit>();
      const inputValues: TruthTableInputBit[] = [];

      // Apply constant Vcc / GND rails
      for (const [nid, val] of constantNetVal.entries()) {
        netVal.set(nid, val);
      }

      // Step 1: Assign external input values + FF present states (Q_n and ~Q_n)
      let bitPos = totalInputVars - 1;
      for (const netId of orderedExtInputs) {
        const bit = ((mask >> bitPos) & 1) as 0 | 1;
        bitPos -= 1;
        netVal.set(netId, bit);
        inputValues.push(bit === 1 ? '1' : '0');
      }

      const ffPresentState = new Map<string, 0 | 1>();
      for (const ff of orderedFFs) {
        const qBit = ((mask >> bitPos) & 1) as 0 | 1;
        bitPos -= 1;
        ffPresentState.set(ff.id, qBit);
        inputValues.push(qBit === 1 ? '1' : '0');

        const map = ffPinNets.get(ff.id) ?? {};
        if (map.q !== undefined) netVal.set(map.q, qBit);
        if (map.qbar !== undefined) netVal.set(map.qbar, qBit === 1 ? 0 : 1);
      }

      // Step 2: Propagate combinational gates using present state & external inputs
      const stabilized = propagateGates(netVal);

      // Step 3: Evaluate FF next states (supports both synchronous & ripple clock propagation)
      const ffNextState = new Map<string, TruthTableOutputVal>();
      const prevClockVal = new Map<string, LogicBit>();
      for (const ff of orderedFFs) {
        const cpNet = ffClockNet.get(ff.id);
        prevClockVal.set(ff.id, cpNet !== undefined ? (netVal.get(cpNet) ?? null) : null);
      }

      const nextNetVal = new Map(netVal);
      for (const ff of orderedFFs) {
        const cpNet = ffClockNet.get(ff.id);
        const isCascadedClock =
          cpNet !== undefined && !externalClockNets.has(cpNet) && isDrivenOrConstant(cpNet);
        if (isCascadedClock) continue;

        const map = ffPinNets.get(ff.id) ?? {};
        const pinVals: Record<string, LogicBit> = {};
        for (const [pid, nid] of Object.entries(map)) {
          if (FF_ASYNC_PINS.has(pid) && (netNodeCount.get(nid) ?? 1) <= 1) {
            pinVals[pid] = null;
          } else {
            pinVals[pid] = netVal.get(nid) ?? 0;
          }
        }
        const nextQ = evaluateFlipFlopNextState(
          ff,
          ffPresentState.get(ff.id) ?? 0,
          pinVals,
          true
        );
        ffNextState.set(ff.id, nextQ);
        if (nextQ === '0' || nextQ === '1') {
          const bit: 0 | 1 = nextQ === '1' ? 1 : 0;
          if (map.q !== undefined) nextNetVal.set(map.q, bit);
          if (map.qbar !== undefined) nextNetVal.set(map.qbar, bit === 1 ? 0 : 1);
        }
      }

      for (let pass = 0; pass < orderedFFs.length; pass++) {
        let progress = false;
        for (const ff of orderedFFs) {
          if (ffNextState.has(ff.id)) continue;
          const cpNet = ffClockNet.get(ff.id);
          const cfg = resolveFFConfig(ff);
          const cpPrev = prevClockVal.get(ff.id);
          const cpNext = cpNet !== undefined ? (nextNetVal.get(cpNet) ?? null) : null;
          const triggered =
            cpPrev !== null &&
            cpNext !== null &&
            (cfg.clockFallingEdge
              ? cpPrev === 1 && cpNext === 0
              : cpPrev === 0 && cpNext === 1);

          const map = ffPinNets.get(ff.id) ?? {};
          const pinVals: Record<string, LogicBit> = {};
          for (const [pid, nid] of Object.entries(map)) {
            if (FF_ASYNC_PINS.has(pid) && (netNodeCount.get(nid) ?? 1) <= 1) {
              pinVals[pid] = null;
            } else {
              pinVals[pid] = netVal.get(nid) ?? 0;
            }
          }
          const nextQ = evaluateFlipFlopNextState(
            ff,
            ffPresentState.get(ff.id) ?? 0,
            pinVals,
            triggered
          );
          ffNextState.set(ff.id, nextQ);
          progress = true;
          if (nextQ === '0' || nextQ === '1') {
            const bit: 0 | 1 = nextQ === '1' ? 1 : 0;
            if (map.q !== undefined) nextNetVal.set(map.q, bit);
            if (map.qbar !== undefined) nextNetVal.set(map.qbar, bit === 1 ? 0 : 1);
          }
        }
        if (!progress) break;
      }

      const outputValues: TruthTableOutputVal[] = [
        ...orderedFFs.map((ff) => ffNextState.get(ff.id) ?? '-'),
        ...orderedExtOutputs.map((netId): TruthTableOutputVal => {
          if (!stabilized) return 'X';
          const v = netVal.get(netId);
          if (v === 0) return '0';
          if (v === 1) return '1';
          return 'X';
        }),
      ];

      rows.push({ inputValues, outputValues });
    }
  }

  return {
    data: {
      inputs: inputHeaders,
      outputs: outputHeaders,
      rows,
      style: {
        separatorStyle: 'double',
        showSideBorders: false,
        showTitle: false,
        title: isSequential ? '状態遷移表' : '真理値表',
      },
    },
    gateCount: gates.length,
    ffCount: flipFlops.length,
    isSequential,
  };
}
