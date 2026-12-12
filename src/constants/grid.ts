/**
 * Physical scale & grid constants for Editto.
 *
 * Screen grid: 20px = 1 grid unit
 * Word export:  5mm = 1 grid unit
 * Scale ratio:  4px = 1mm
 */

export const GRID_SIZE = 20;
export const MM_PER_GRID = 5;
export const PX_PER_MM = GRID_SIZE / MM_PER_GRID; // 4 px/mm

/** 1 pt = 25.4 / 72 mm ≈ 0.352778 mm */
export const MM_PER_PT = 25.4 / 72;

/** Convert typographic points (pt) to SVG user units (px) at 1 grid = 20px = 5mm */
export function ptToSvgPx(pt: number): number {
  return Number((pt * MM_PER_PT * PX_PER_MM).toFixed(3));
}

/** Convert SVG user units (px) to physical millimeters (mm) */
export function pxToMm(px: number): number {
  return Number(((px / GRID_SIZE) * MM_PER_GRID).toFixed(3));
}

/** Standard drawing stroke & geometry constants */
export const DEFAULT_STROKE_WIDTH = 1.8;
export const THIN_STROKE_WIDTH = 1.2;
export const WIRE_STROKE_WIDTH = 1.8;
export const JUNCTION_RADIUS = 3.2;
export const PIN_SNAP_RADIUS = 12;
export const EXPORT_PADDING_PX = 16;
export const EXPORT_PNG_SCALE = 4;

/** Canvas zoom limits */
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4.0;
export const ZOOM_STEP = 0.15;
