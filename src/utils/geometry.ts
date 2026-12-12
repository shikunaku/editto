import { GRID_SIZE, PIN_SNAP_RADIUS } from '../constants/grid';
import type {
  CircuitComponent,
  CustomICOrientation,
  CustomICPackageType,
  CustomICTemplate,
  FlipFlopConfig,
  PinDefinition,
  Point,
  Rotation,
} from '../types/circuit';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface ResolvedPin {
  componentId: string;
  pin: PinDefinition;
  point: Point;
}

export interface CustomICPinBoxLayout {
  pinId: string;
  number: string;
  name: string;
  side: 'left' | 'right' | 'top' | 'bottom';
  /** Box rect in local coordinates */
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  /** Outer snap point (for external circuit wiring) */
  outerPoint: Point;
  /** Inner snap point (for internal IC equivalent circuit wiring) */
  innerPoint: Point;
}

/** Snap a scalar coordinate to the nearest grid line */
export function snapToGrid(value: number, gridSize: number = GRID_SIZE): number {
  return Math.round(value / gridSize) * gridSize;
}

/** Snap a 2D point to the nearest grid intersection */
export function snapPointToGrid(point: Point, gridSize: number = GRID_SIZE): Point {
  return {
    x: snapToGrid(point.x, gridSize),
    y: snapToGrid(point.y, gridSize),
  };
}

/**
 * Exact integer rotation matrix for 0 / 90 / 180 / 270 degrees clockwise
 * in SVG coordinates (+X right, +Y down).
 */
export function rotatePoint(point: Point, rotation: Rotation): Point {
  switch (rotation) {
    case 0:
      return { x: point.x, y: point.y };
    case 90:
      return { x: -point.y, y: point.x };
    case 180:
      return { x: -point.x, y: -point.y };
    case 270:
      return { x: point.y, y: -point.x };
  }
}

/** Next clockwise 90-degree rotation */
export function nextRotation(rotation: Rotation): Rotation {
  return (((rotation + 90) % 360) as Rotation);
}

/** Symmetric 20px-grid-aligned input Y offsets for 2, 3, or 4-input logic gates */
export function getLogicGateInputYs(inputCount: 2 | 3 | 4 = 2): number[] {
  if (inputCount === 3) return [-20, 0, 20];
  if (inputCount === 4) return [-40, -20, 20, 40];
  return [-20, 20];
}

/**
 * Compute pin box rectangles and dual snap points (outer + inner) for a CustomICTemplate.
 * Supports both vertical DIP (left/right pins) and horizontal DIP (top/bottom pins).
 * Every outer and inner snap point sits on an exact multiple of GRID_SIZE (20px).
 */
export function getCustomICPinBoxes(template: CustomICTemplate): CustomICPinBoxLayout[] {
  const orientation: CustomICOrientation = template.orientation ?? 'vertical';
  const pitch = template.pinPitch ?? 40;
  const halfW = template.bodyWidth / 2;
  const halfH = template.bodyHeight / 2;
  const layouts: CustomICPinBoxLayout[] = [];

  if (orientation === 'vertical') {
    const maxRows = Math.max(template.leftPinCount, template.rightPinCount, 1);
    const totalSpan = (maxRows - 1) * pitch;
    const startY = snapToGrid(-totalSpan / 2);

    for (const p of template.pins) {
      const y = startY + p.index * pitch;
      const isLeft = p.side === 'left' || p.side === 'top';
      if (isLeft) {
        layouts.push({
          pinId: p.id,
          number: p.number,
          name: p.name,
          side: 'left',
          boxX: -(halfW + GRID_SIZE),
          boxY: y - 8,
          boxW: GRID_SIZE,
          boxH: 16,
          outerPoint: { x: -(halfW + GRID_SIZE), y },
          innerPoint: { x: -halfW, y },
        });
      } else {
        layouts.push({
          pinId: p.id,
          number: p.number,
          name: p.name,
          side: 'right',
          boxX: halfW,
          boxY: y - 8,
          boxW: GRID_SIZE,
          boxH: 16,
          outerPoint: { x: halfW + GRID_SIZE, y },
          innerPoint: { x: halfW, y },
        });
      }
    }
  } else {
    // Horizontal DIP: pins along top edge and bottom edge
    const maxCols = Math.max(template.leftPinCount, template.rightPinCount, 1);
    const totalSpan = (maxCols - 1) * pitch;
    const startX = snapToGrid(-totalSpan / 2);

    for (const p of template.pins) {
      const x = startX + p.index * pitch;
      const isTop = p.side === 'top' || p.side === 'left';
      if (isTop) {
        layouts.push({
          pinId: p.id,
          number: p.number,
          name: p.name,
          side: 'top',
          boxX: x - 8,
          boxY: -(halfH + GRID_SIZE),
          boxW: 16,
          boxH: GRID_SIZE,
          outerPoint: { x, y: -(halfH + GRID_SIZE) },
          innerPoint: { x, y: -halfH },
        });
      } else {
        layouts.push({
          pinId: p.id,
          number: p.number,
          name: p.name,
          side: 'bottom',
          boxX: x - 8,
          boxY: halfH,
          boxW: 16,
          boxH: GRID_SIZE,
          outerPoint: { x, y: halfH + GRID_SIZE },
          innerPoint: { x, y: halfH },
        });
      }
    }
  }

  return layouts;
}

/**
 * Return both outer and inner snap PinDefinitions for a CustomICTemplate
 * so external and internal circuits can both snap directly to each pin box.
 */
export function getCustomICPins(template: CustomICTemplate): PinDefinition[] {
  const boxes = getCustomICPinBoxes(template);
  const pins: PinDefinition[] = [];
  for (const b of boxes) {
    pins.push({
      id: `${b.pinId}_out`,
      name: b.name,
      number: b.number,
      x: b.outerPoint.x,
      y: b.outerPoint.y,
      side: b.side,
    });
    pins.push({
      id: `${b.pinId}_in`,
      name: b.name,
      number: b.number,
      x: b.innerPoint.x,
      y: b.innerPoint.y,
      side: b.side,
    });
  }
  return pins;
}

/**
 * Compute recommended body dimensions (even multiples of GRID_SIZE = 40px so halfW/halfH are multiples of 20px)
 * for a custom IC given orientation, pin counts, and pitch.
 */
export function computeCustomICDimensions(
  firstSideCount: number,
  secondSideCount: number,
  orientation: CustomICOrientation = 'vertical',
  pinPitch: number = 40,
  packageType: CustomICPackageType = 'dip'
): { bodyWidth: number; bodyHeight: number } {
  const maxPins = Math.max(firstSideCount, secondSideCount, 2);
  const requiredSpan = (maxPins + 1) * pinPitch;
  const alignedSpan = Math.max(120, Math.ceil(requiredSpan / 40) * 40);

  if (orientation === 'horizontal') {
    return {
      bodyWidth: alignedSpan,
      bodyHeight: packageType === 'sip' ? 80 : 160,
    };
  }

  return {
    bodyWidth: packageType === 'sip' ? 80 : 160,
    bodyHeight: alignedSpan,
  };
}

/**
 * Create a clean, blank DIP package template (no model label, no signal names)
 * with standard counter-clockwise pin numbering (1..N) and slim 160px body width.
 */
export function createEmptyDIPTemplate(
  totalEvenPins: number,
  options?: {
    orientation?: CustomICOrientation;
    pinPitch?: number;
    showPinNumbers?: boolean;
    bodyWidth?: number;
    bodyHeight?: number;
  }
): CustomICTemplate {
  const clampedEven = Math.max(4, Math.min(40, Math.round(totalEvenPins / 2) * 2));
  const half = clampedEven / 2;
  const orientation = options?.orientation ?? 'vertical';
  const pinPitch = options?.pinPitch ?? 40;
  const dims = computeCustomICDimensions(half, half, orientation, pinPitch, 'dip');

  const pins =
    orientation === 'vertical'
      ? [
          ...Array.from({ length: half }, (_, i) => ({
            id: `A_${i + 1}`,
            number: String(i + 1),
            name: '',
            side: 'left' as const,
            index: i,
          })),
          ...Array.from({ length: half }, (_, i) => ({
            id: `B_${i + 1}`,
            number: String(clampedEven - i),
            name: '',
            side: 'right' as const,
            index: i,
          })),
        ]
      : [
          ...Array.from({ length: half }, (_, i) => ({
            id: `A_${i + 1}`,
            number: String(half - i),
            name: '',
            side: 'top' as const,
            index: i,
          })),
          ...Array.from({ length: half }, (_, i) => ({
            id: `B_${i + 1}`,
            number: String(half + 1 + i),
            name: '',
            side: 'bottom' as const,
            index: i,
          })),
        ];

  return {
    id: `empty_dip_${clampedEven}`,
    modelName: '',
    packageType: 'dip',
    orientation,
    notchPosition: orientation === 'horizontal' ? 'right' : 'top',
    pinPitch,
    showPinNumbers: options?.showPinNumbers,
    leftPinCount: half,
    rightPinCount: half,
    pins,
    bodyWidth: options?.bodyWidth ?? dims.bodyWidth,
    bodyHeight: options?.bodyHeight ?? dims.bodyHeight,
  };
}

/** Resolve Flip-Flop configuration with sensible defaults per FF type */
export function resolveFFConfig(component: CircuitComponent): FlipFlopConfig {
  const cfg = component.ffConfig;
  const isRS = component.type === 'ff_rs';
  const defaultClockPos: 'left' | 'top' =
    component.type === 'jk_ff' ? 'top' : 'left';
  return {
    showClock: cfg?.showClock ?? !isRS,
    clockPosition: cfg?.clockPosition ?? defaultClockPos,
    clockFallingEdge: cfg?.clockFallingEdge ?? true,
    showPreset: cfg?.showPreset ?? (component.type === 'jk_ff'),
    presetInverted: cfg?.presetInverted ?? true,
    showClear: cfg?.showClear ?? (component.type === 'jk_ff'),
    clearInverted: cfg?.clearInverted ?? true,
    showQBar: cfg?.showQBar ?? true,
  };
}

/**
 * Return local pin definitions for any component type.
 * Every pin coordinate is strictly an integer multiple of GRID_SIZE (20px).
 */
export function getComponentPins(component: CircuitComponent): PinDefinition[] {
  switch (component.type) {
    // 2-terminal horizontal components: pins at (-40, 0) and (+40, 0)
    case 'resistor':
    case 'resistor_variable':
    case 'capacitor':
    case 'capacitor_polarized':
    case 'capacitor_variable':
    case 'inductor':
    case 'diode':
    case 'zener_diode':
    case 'led':
    case 'switch_spst':
    case 'voltmeter':
    case 'ammeter':
      return [
        { id: '1', x: -40, y: 0, side: 'left' },
        { id: '2', x: 40, y: 0, side: 'right' },
      ];

    // 3-terminal potentiometer: ends at (-40, 0) & (40, 0), wiper at (0, -40)
    case 'potentiometer':
      return [
        { id: '1', x: -40, y: 0, side: 'left' },
        { id: '2', x: 40, y: 0, side: 'right' },
        { id: 'wiper', name: 'W', x: 0, y: -40, side: 'top' },
      ];

    // 1-terminal instruments / power ports: pin at bottom (0, 20)
    case 'osc_probe':
    case 'power_port':
      return [{ id: '1', x: 0, y: 20, side: 'bottom' }];

    // SPDT switch (c-contact)
    case 'switch_spdt':
      return [
        { id: 'c', name: 'COM', x: -40, y: 0, side: 'left' },
        { id: 'a', name: 'a', x: 40, y: -20, side: 'right' },
        { id: 'b', name: 'b', x: 40, y: 20, side: 'right' },
      ];

    // Vertical 2-terminal sources
    case 'dc_source':
      return [
        { id: 'pos', name: '+', x: 0, y: -40, side: 'top' },
        { id: 'neg', name: '-', x: 0, y: 40, side: 'bottom' },
      ];
    case 'ac_source':
      return [
        { id: '1', x: 0, y: -40, side: 'top' },
        { id: '2', x: 0, y: 40, side: 'bottom' },
      ];

    // Grounds: single top pin at (0, -20)
    case 'gnd':
    case 'gnd_slash':
      return [{ id: 'gnd', x: 0, y: -20, side: 'top' }];

    // Standalone connection dot (●): single pin at center (0, 0)
    case 'node_dot':
      return [{ id: 'dot', x: 0, y: 0 }];

    // Transistors (B, C, E)
    case 'transistor_npn':
    case 'transistor_pnp':
      return [
        { id: 'b', name: 'B', x: -40, y: 0, side: 'left' },
        { id: 'c', name: 'C', x: 20, y: -40, side: 'top' },
        { id: 'e', name: 'E', x: 20, y: 40, side: 'bottom' },
      ];

    // Phototransistor (C, E)
    case 'phototransistor':
      return [
        { id: 'c', name: 'C', x: 20, y: -40, side: 'top' },
        { id: 'e', name: 'E', x: 20, y: 40, side: 'bottom' },
      ];

    // Op-Amp (+, -, OUT, plus optional Vcc / Vee power pins)
    case 'opamp': {
      const pins: PinDefinition[] = [
        { id: 'in_pos', name: '+', x: -60, y: -20, side: 'left' },
        { id: 'in_neg', name: '-', x: -60, y: 20, side: 'left' },
        { id: 'out', name: 'OUT', x: 60, y: 0, side: 'right' },
      ];
      if (component.showPowerPins) {
        pins.push(
          { id: 'vcc', name: 'Vcc', x: 0, y: -40, side: 'top' },
          { id: 'vee', name: 'Vee', x: 0, y: 40, side: 'bottom' }
        );
      }
      return pins;
    }

    // Multi-input logic gates (2 / 3 / 4 inputs)
    case 'logic_and_mil':
    case 'logic_or_mil':
    case 'logic_nand_mil':
    case 'logic_nor_mil':
    case 'logic_neg_and':
    case 'logic_and_jis':
    case 'logic_or_jis':
    case 'logic_nand_jis':
    case 'logic_nor_jis': {
      const ys = getLogicGateInputYs(component.inputCount ?? 2);
      return [
        ...ys.map((y, idx) => ({
          id: `in${idx + 1}`,
          name: String.fromCharCode(65 + idx),
          x: -60,
          y,
          side: 'left' as const,
        })),
        { id: 'out', name: 'Y', x: 60, y: 0, side: 'right' as const },
      ];
    }

    // 2-input XOR gates
    case 'logic_xor_mil':
    case 'logic_xor_jis':
      return [
        { id: 'in1', name: 'A', x: -60, y: -20, side: 'left' },
        { id: 'in2', name: 'B', x: -60, y: 20, side: 'left' },
        { id: 'out', name: 'Y', x: 60, y: 0, side: 'right' },
      ];

    // 1-input NOT & Schmitt-trigger NOT gates
    case 'logic_not_mil':
    case 'logic_not_jis':
    case 'logic_schmitt_not':
      return [
        { id: 'in1', name: 'A', x: -60, y: 0, side: 'left' },
        { id: 'out', name: 'Y', x: 60, y: 0, side: 'right' },
      ];

    // RS / D / T Flip-Flops (dynamic Cp, clockPosition, PR, CLR pins)
    case 'ff_rs':
    case 'ff_d':
    case 'ff_t': {
      const cfg = resolveFFConfig(component);
      const isTopClock = component.type !== 'ff_rs' && cfg.clockPosition === 'top';
      const pins: PinDefinition[] = [];
      if (component.type === 'ff_rs') {
        pins.push(
          { id: 's', name: 'S', x: -60, y: -20, side: 'left' },
          { id: 'r', name: 'R', x: -60, y: 20, side: 'left' }
        );
        if (cfg.showClock) {
          pins.push({ id: 'cp', name: 'Cp', x: -60, y: 0, side: 'left' });
        }
      } else {
        const inputId = component.type === 'ff_d' ? 'd' : 't';
        const inputName = component.type === 'ff_d' ? 'D' : 'T';
        pins.push({ id: inputId, name: inputName, x: -60, y: -20, side: 'left' });
        if (cfg.showClock) {
          pins.push(
            isTopClock
              ? { id: 'cp', name: 'Cp', x: 0, y: -60, side: 'top' }
              : { id: 'cp', name: 'Cp', x: -60, y: 20, side: 'left' }
          );
        }
      }
      pins.push({ id: 'q', name: 'Q', x: 60, y: -20, side: 'right' });
      if (cfg.showQBar !== false) {
        pins.push({ id: 'qbar', name: '~Q', x: 60, y: 20, side: 'right' });
      }
      if (cfg.showPreset) {
        pins.push(
          isTopClock
            ? { id: 'pr', name: 'PR', x: -60, y: 0, side: 'left' }
            : { id: 'pr', name: 'PR', x: 0, y: -60, side: 'top' }
        );
      }
      if (cfg.showClear) {
        pins.push(
          isTopClock
            ? { id: 'clr', name: 'CLR', x: 60, y: 0, side: 'right' }
            : { id: 'clr', name: 'CLR', x: 0, y: 60, side: 'bottom' }
        );
      }
      return pins;
    }

    // JK Flip-Flop block (supports 'left' standard J/Cp/K layout & 'top' IC-internal layout)
    case 'jk_ff_std':
    case 'jk_ff': {
      const cfg = resolveFFConfig(component);
      if (cfg.clockPosition === 'left') {
        const pins: PinDefinition[] = [
          { id: 'j', name: 'J', x: -60, y: -20, side: 'left' },
          { id: 'k', name: 'K', x: -60, y: 20, side: 'left' },
          { id: 'q', name: 'Q', x: 60, y: -20, side: 'right' },
        ];
        if (cfg.showQBar !== false) {
          pins.push({ id: 'qbar', name: '~Q', x: 60, y: 20, side: 'right' });
        }
        if (cfg.showClock) {
          pins.push({ id: 'cp', name: 'Cp', x: -60, y: 0, side: 'left' });
        }
        if (cfg.showPreset) {
          pins.push({ id: 'pr', name: 'PR', x: 0, y: -60, side: 'top' });
        }
        if (cfg.showClear) {
          pins.push({ id: 'clr', name: 'CLR', x: 0, y: 60, side: 'bottom' });
        }
        return pins;
      }

      const pins: PinDefinition[] = [
        { id: 'j', name: 'J', x: -60, y: -20, side: 'left' },
        { id: 'q', name: 'Q', x: -60, y: 20, side: 'left' },
        { id: 'k', name: 'K', x: 60, y: -20, side: 'right' },
      ];
      if (cfg.showQBar !== false) {
        pins.push({ id: 'qbar', name: '~Q', x: 60, y: 20, side: 'right' });
      }
      if (cfg.showPreset) {
        pins.push({ id: 'pr', name: 'PR', x: -60, y: 0, side: 'left' });
      }
      if (cfg.showClock) {
        pins.push({ id: 'cp', name: 'Cp', x: 0, y: -60, side: 'top' });
      }
      if (cfg.showClear) {
        pins.push({ id: 'clr', name: 'CLR', x: 60, y: 0, side: 'right' });
      }
      return pins;
    }

    // Custom DIP IC (outer + inner snap points on every pin box)
    case 'custom_ic':
      return component.customICData ? getCustomICPins(component.customICData) : [];

    // IC internal frame & standalone text labels have no pins
    case 'ic_frame':
    case 'text_label':
      return [];

    // External terminal (○) acts as a pass-through relay pin at its center (0, 0)
    case 'ic_terminal':
      return [{ id: 'term', x: 0, y: 0 }];
  }
}

/** Calculate absolute canvas coordinates of a component's pin taking scale and rotation into account */
export function getAbsolutePinPosition(
  component: CircuitComponent,
  pin: PinDefinition
): Point {
  const scale = component.scale ?? 1;
  const scaled =
    scale === 1
      ? { x: pin.x, y: pin.y }
      : { x: Math.round(pin.x * scale), y: Math.round(pin.y * scale) };
  const rotated = rotatePoint(scaled, component.rotation);
  return {
    x: component.x + rotated.x,
    y: component.y + rotated.y,
  };
}

/** Find a specific pin's absolute coordinates by componentId and pinId */
export function resolvePinPosition(
  components: CircuitComponent[],
  componentId: string,
  pinId: string
): Point | null {
  const comp = components.find((c) => c.id === componentId);
  if (!comp) return null;
  const pin = getComponentPins(comp).find((p) => p.id === pinId);
  if (!pin) return null;
  return getAbsolutePinPosition(comp, pin);
}

/** Collect all absolute pins across all components */
export function getAllAbsolutePins(components: CircuitComponent[]): ResolvedPin[] {
  const result: ResolvedPin[] = [];
  for (const comp of components) {
    const pins = getComponentPins(comp);
    for (const pin of pins) {
      result.push({
        componentId: comp.id,
        pin,
        point: getAbsolutePinPosition(comp, pin),
      });
    }
  }
  return result;
}

/** Find the closest pin within snapRadius */
export function findNearestPin(
  components: CircuitComponent[],
  point: Point,
  snapRadius: number = PIN_SNAP_RADIUS
): ResolvedPin | null {
  let closest: ResolvedPin | null = null;
  let minDistSq = snapRadius * snapRadius;

  for (const comp of components) {
    const pins = getComponentPins(comp);
    for (const pin of pins) {
      const abs = getAbsolutePinPosition(comp, pin);
      const dx = abs.x - point.x;
      const dy = abs.y - point.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= minDistSq) {
        minDistSq = distSq;
        closest = { componentId: comp.id, pin, point: abs };
      }
    }
  }
  return closest;
}

/** Local unrotated bounding box for selection frame and hit testing */
export function getComponentLocalBounds(component: CircuitComponent): Bounds {
  switch (component.type) {
    case 'resistor':
    case 'resistor_variable':
    case 'capacitor':
    case 'capacitor_polarized':
    case 'capacitor_variable':
    case 'inductor':
    case 'diode':
    case 'zener_diode':
    case 'led':
    case 'switch_spst':
    case 'voltmeter':
    case 'ammeter':
      return { minX: -40, minY: -22, maxX: 40, maxY: 22, width: 80, height: 44 };

    case 'potentiometer':
      return { minX: -40, minY: -40, maxX: 40, maxY: 22, width: 80, height: 62 };

    case 'osc_probe':
    case 'power_port':
      return { minX: -18, minY: -18, maxX: 18, maxY: 20, width: 36, height: 38 };

    case 'switch_spdt':
      return { minX: -40, minY: -28, maxX: 40, maxY: 28, width: 80, height: 56 };

    case 'dc_source':
    case 'ac_source':
      return { minX: -24, minY: -40, maxX: 24, maxY: 40, width: 48, height: 80 };

    case 'gnd':
    case 'gnd_slash':
      return { minX: -20, minY: -20, maxX: 20, maxY: 16, width: 40, height: 36 };

    case 'node_dot':
      return { minX: -10, minY: -10, maxX: 10, maxY: 10, width: 20, height: 20 };

    case 'transistor_npn':
    case 'transistor_pnp':
    case 'phototransistor':
      return { minX: -40, minY: -40, maxX: 30, maxY: 40, width: 70, height: 80 };

    case 'opamp':
      return { minX: -60, minY: -40, maxX: 60, maxY: 40, width: 120, height: 80 };

    case 'logic_and_mil':
    case 'logic_or_mil':
    case 'logic_nand_mil':
    case 'logic_nor_mil':
    case 'logic_neg_and':
    case 'logic_and_jis':
    case 'logic_or_jis':
    case 'logic_nand_jis':
    case 'logic_nor_jis': {
      const halfH = component.inputCount === 4 ? 52 : 34;
      return { minX: -60, minY: -halfH, maxX: 60, maxY: halfH, width: 120, height: halfH * 2 };
    }

    case 'logic_xor_mil':
    case 'logic_xor_jis':
      return { minX: -60, minY: -34, maxX: 60, maxY: 34, width: 120, height: 68 };

    case 'logic_not_mil':
    case 'logic_not_jis':
    case 'logic_schmitt_not':
      return { minX: -60, minY: -26, maxX: 60, maxY: 26, width: 120, height: 52 };

    case 'ff_rs':
    case 'ff_d':
    case 'ff_t':
    case 'jk_ff_std':
      return { minX: -60, minY: -60, maxX: 60, maxY: 60, width: 120, height: 120 };

    case 'jk_ff':
      return { minX: -60, minY: -60, maxX: 60, maxY: 60, width: 120, height: 120 };

    case 'custom_ic': {
      const w = component.customICData?.bodyWidth ?? 200;
      const h = component.customICData?.bodyHeight ?? 200;
      const isHoriz = component.customICData?.orientation === 'horizontal';
      const halfW = w / 2 + (isHoriz ? 4 : GRID_SIZE);
      const halfH = h / 2 + (isHoriz ? GRID_SIZE : 4);
      return {
        minX: -halfW,
        minY: -halfH,
        maxX: halfW,
        maxY: halfH,
        width: halfW * 2,
        height: halfH * 2,
      };
    }

    case 'ic_frame': {
      const w = component.frameData?.width ?? 240;
      const h = component.frameData?.height ?? 160;
      return { minX: 0, minY: 0, maxX: w, maxY: h, width: w, height: h };
    }

    case 'ic_terminal':
      return { minX: -12, minY: -12, maxX: 12, maxY: 12, width: 24, height: 24 };

    case 'text_label': {
      const len = Math.max(2, (component.label || 'Text').replace(/\\overline\{|\}|[~_{}]/g, '').length);
      const halfW = Math.max(18, len * 5.5);
      return { minX: -halfW, minY: -14, maxX: halfW, maxY: 8, width: halfW * 2, height: 22 };
    }
  }
}

/** World-space bounding box of a component after scale, rotation, and translation */
export function getComponentWorldBounds(component: CircuitComponent): Bounds {
  const local = getComponentLocalBounds(component);
  const scale = component.scale ?? 1;
  const minXLocal = local.minX * scale;
  const minYLocal = local.minY * scale;
  const maxXLocal = local.maxX * scale;
  const maxYLocal = local.maxY * scale;

  const corners = [
    rotatePoint({ x: minXLocal, y: minYLocal }, component.rotation),
    rotatePoint({ x: maxXLocal, y: minYLocal }, component.rotation),
    rotatePoint({ x: maxXLocal, y: maxYLocal }, component.rotation),
    rotatePoint({ x: minXLocal, y: maxYLocal }, component.rotation),
  ];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const c of corners) {
    const wx = component.x + c.x;
    const wy = component.y + c.y;
    if (wx < minX) minX = wx;
    if (wy < minY) minY = wy;
    if (wx > maxX) maxX = wx;
    if (wy > maxY) maxY = wy;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/** Construct a normalized Bounds from any two corner points */
export function boundsFromPoints(a: Point, b: Point): Bounds {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxX = Math.max(a.x, b.x);
  const maxY = Math.max(a.y, b.y);
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/** Check whether two axis-aligned bounding boxes intersect or touch */
export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return (
    a.minX <= b.maxX &&
    a.maxX >= b.minX &&
    a.minY <= b.maxY &&
    a.maxY >= b.minY
  );
}
