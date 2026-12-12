import {
  DEFAULT_STROKE_WIDTH,
  EXPORT_PADDING_PX,
  EXPORT_PNG_SCALE,
  ptToSvgPx,
  pxToMm,
} from '../constants/grid';
import { buildSvgFontFamily, type ProjectSettings } from '../types/settings';

export interface CleanSvgResult {
  svgString: string;
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Strip UI-only attributes and guarantee inline presentation attributes
 * on every primitive so the exported SVG has zero dependency on Tailwind CSS.
 */
function enforceInlineSvgAttributes(
  root: Element,
  defaultFontFamily: string,
  defaultFontSizePx: number
): void {
  const elements = root.querySelectorAll(
    'path, line, rect, circle, polygon, polyline, ellipse, text'
  );

  elements.forEach((el) => {
    el.removeAttribute('class');
    el.removeAttribute('pointer-events');
    el.removeAttribute('style');

    const tag = el.tagName.toLowerCase();
    if (tag === 'text') {
      if (!el.getAttribute('font-family')) {
        el.setAttribute('font-family', defaultFontFamily);
      }
      if (!el.getAttribute('font-size')) {
        el.setAttribute('font-size', String(defaultFontSizePx));
      }
      if (!el.getAttribute('fill')) {
        el.setAttribute('fill', '#000000');
      }
    } else {
      if (!el.getAttribute('stroke')) {
        el.setAttribute('stroke', 'none');
      }
      if (!el.getAttribute('fill')) {
        el.setAttribute('fill', 'none');
      }
      if (
        el.getAttribute('stroke') !== 'none' &&
        !el.getAttribute('stroke-width')
      ) {
        el.setAttribute('stroke-width', String(DEFAULT_STROKE_WIDTH));
      }
    }
  });
}

/**
 * Build a clean, self-contained SVG string from the live canvas SVG:
 * - Excludes grid, selection boxes, hit areas, and hover guides
 * - Auto-trims viewBox to exact content bounding box + padding (16px)
 * - Embeds physical width & height in mm (20px = 5mm)
 */
export function buildCleanSvg(
  liveSvg: SVGSVGElement,
  settings: ProjectSettings,
  filterIds?: string[]
): CleanSvgResult | null {
  const exportRoot = liveSvg.querySelector('[data-export-root="true"]');
  if (!exportRoot) return null;

  const clonedGroup = exportRoot.cloneNode(true) as SVGGElement;

  // Remove all UI-only elements (hit targets, selection glows, wire previews, etc.)
  clonedGroup
    .querySelectorAll('[data-export-ignore="true"]')
    .forEach((node) => node.remove());

  // When copying only a selected subset, remove non-selected elements and unrelated junction dots
  if (filterIds && filterIds.length > 0) {
    const allowed = new Set(filterIds);
    clonedGroup.querySelectorAll('[data-element-id]').forEach((node) => {
      const id = node.getAttribute('data-element-id');
      if (!id || !allowed.has(id)) {
        node.remove();
      }
    });
    clonedGroup.querySelectorAll('[data-junction-wires]').forEach((node) => {
      const wireIds = (node.getAttribute('data-junction-wires') ?? '')
        .split(',')
        .filter(Boolean);
      const selectedCount = wireIds.filter((id) => allowed.has(id)).length;
      if (selectedCount < 2) {
        node.remove();
      }
    });
  }

  // Strip data-* attributes
  clonedGroup.removeAttribute('data-export-root');
  clonedGroup.querySelectorAll('[data-element-id]').forEach((node) => {
    node.removeAttribute('data-element-id');
  });
  clonedGroup.querySelectorAll('[data-junction-wires]').forEach((node) => {
    node.removeAttribute('data-junction-wires');
  });

  const fontFamily = buildSvgFontFamily(settings.font);
  const fontSizePx = ptToSvgPx(settings.font.fontSizePt);
  enforceInlineSvgAttributes(clonedGroup, fontFamily, fontSizePx);

  // Measure exact bounding box by temporarily attaching to an offscreen SVG
  const measureSvg = document.createElementNS(SVG_NS, 'svg');
  measureSvg.setAttribute('xmlns', SVG_NS);
  measureSvg.style.position = 'fixed';
  measureSvg.style.left = '-99999px';
  measureSvg.style.top = '-99999px';
  measureSvg.style.visibility = 'hidden';
  measureSvg.style.pointerEvents = 'none';
  measureSvg.appendChild(clonedGroup);
  document.body.appendChild(measureSvg);

  let bbox: DOMRect;
  try {
    bbox = clonedGroup.getBBox();
  } finally {
    document.body.removeChild(measureSvg);
  }

  if (bbox.width <= 0 && bbox.height <= 0) {
    return null;
  }

  const padding = settings.export.paddingPx ?? EXPORT_PADDING_PX;
  const vx = Number((bbox.x - padding).toFixed(2));
  const vy = Number((bbox.y - padding).toFixed(2));
  const vw = Number((bbox.width + padding * 2).toFixed(2));
  const vh = Number((bbox.height + padding * 2).toFixed(2));

  const widthMm = pxToMm(vw);
  const heightMm = pxToMm(vh);

  const finalSvg = document.createElementNS(SVG_NS, 'svg');
  finalSvg.setAttribute('xmlns', SVG_NS);
  finalSvg.setAttribute('version', '1.1');
  finalSvg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
  finalSvg.setAttribute('width', `${widthMm}mm`);
  finalSvg.setAttribute('height', `${heightMm}mm`);
  finalSvg.appendChild(clonedGroup);

  const serializer = new XMLSerializer();
  const svgString =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    serializer.serializeToString(finalSvg);

  return {
    svgString,
    widthPx: vw,
    heightPx: vh,
    widthMm,
    heightMm,
  };
}

/**
 * Rasterize a clean SVG string to a high-resolution (4x) PNG Blob on a white background.
 */
export async function rasterizeSvgToPngBlob(
  svgString: string,
  widthPx: number,
  heightPx: number,
  scale: number = EXPORT_PNG_SCALE
): Promise<Blob> {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(widthPx * scale));
    canvas.height = Math.max(1, Math.ceil(heightPx * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png')
    );

    if (!pngBlob) {
      throw new Error('Failed to encode PNG blob');
    }
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface CopyResult {
  mode: 'svg+png' | 'png-only';
  widthMm: number;
  heightMm: number;
}

/**
 * Copy the circuit diagram to the system clipboard in both `image/svg+xml` (vector)
 * and 4x `image/png` (high-res raster) simultaneously for seamless pasting into Microsoft Word.
 */
export async function copyCircuitForWord(
  liveSvg: SVGSVGElement,
  settings: ProjectSettings,
  filterIds?: string[]
): Promise<CopyResult> {
  const clean = buildCleanSvg(liveSvg, settings, filterIds);
  if (!clean) {
    throw new Error('コピー対象の部品または配線がキャンバス上にありません');
  }

  const scale = settings.export.pngScale ?? EXPORT_PNG_SCALE;
  const svgBlob = new Blob([clean.svgString], { type: 'image/svg+xml' });
  const pngBlob = await rasterizeSvgToPngBlob(
    clean.svgString,
    clean.widthPx,
    clean.heightPx,
    scale
  );

  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    throw new Error('このブラウザ環境ではクリップボードへの画像書き込みに対応していません');
  }

  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'image/svg+xml': svgBlob,
        'image/png': pngBlob,
      }),
    ]);
    return {
      mode: 'svg+png',
      widthMm: clean.widthMm,
      heightMm: clean.heightMm,
    };
  } catch {
    // Fallback if browser policy disallows image/svg+xml in ClipboardItem
    await navigator.clipboard.write([
      new ClipboardItem({
        'image/png': pngBlob,
      }),
    ]);
    return {
      mode: 'png-only',
      widthMm: clean.widthMm,
      heightMm: clean.heightMm,
    };
  }
}

/**
 * Download the clean, physical-scale SVG file directly to disk.
 */
export function downloadCircuitSvg(
  liveSvg: SVGSVGElement,
  settings: ProjectSettings,
  filename: string = 'circuit.svg'
): { widthMm: number; heightMm: number } {
  const clean = buildCleanSvg(liveSvg, settings);
  if (!clean) {
    throw new Error('保存対象の部品または配線がキャンバス上にありません');
  }

  const blob = new Blob([clean.svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return {
    widthMm: clean.widthMm,
    heightMm: clean.heightMm,
  };
}
