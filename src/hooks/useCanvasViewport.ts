import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from '../constants/grid';
import type { CircuitPage, Point } from '../types/circuit';

interface UseCanvasViewportOptions {
  svgRef: React.RefObject<SVGSVGElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  activePage: CircuitPage | undefined;
  activePageId: string;
  viewportSyncNonce: number;
  onPersistViewport: (zoom: number, pan: Point) => void;
}

/**
 * Manages independent SVG canvas zoom, pan, ResizeObserver viewport sizing,
 * PowerPoint/Google-Slides-style non-passive wheel/trackpad controls,
 * and screen-to-world coordinate conversion.
 */
export function useCanvasViewport({
  svgRef,
  containerRef,
  activePage,
  activePageId,
  viewportSyncNonce,
  onPersistViewport,
}: UseCanvasViewportOptions) {
  const [viewport, setViewport] = useState({ width: 1200, height: 800 });
  const [pan, setPan] = useState<Point>(activePage?.pan ?? { x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(activePage?.zoom ?? 1);

  const panRef = useRef<Point>(pan);
  const zoomRef = useRef<number>(zoom);
  panRef.current = pan;
  zoomRef.current = zoom;

  // Restore saved zoom & pan whenever user switches pages or loads a .edit project
  useEffect(() => {
    if (!activePage) return;
    setZoom(activePage.zoom);
    setPan(activePage.pan);
    zoomRef.current = activePage.zoom;
    panRef.current = activePage.pan;
    // Intentionally triggered only on page switch or explicit project load nonce
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePageId, viewportSyncNonce]);

  // Persist current page's viewport back into the store (debounced)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onPersistViewport(zoom, pan);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [zoom, pan, onPersistViewport]);

  // Track container dimensions for crisp SVG viewBox
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef]);

  // Native non-passive wheel listener (Ctrl/Cmd+Wheel/Pinch = zoom, Shift+Wheel = horiz pan, Wheel/2-finger = 2D pan)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const currentZoom = zoomRef.current;
      const currentPan = panRef.current;

      const unitScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unitScale;
      const dy = e.deltaY * unitScale;

      if (e.ctrlKey || e.metaKey) {
        const rect = svg.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const worldBeforeX = currentPan.x + mouseX / currentZoom;
        const worldBeforeY = currentPan.y + mouseY / currentZoom;

        const isDiscreteWheel = Math.abs(dy) >= 50;
        const factor = isDiscreteWheel
          ? dy < 0
            ? 1 + ZOOM_STEP
            : 1 / (1 + ZOOM_STEP)
          : Math.exp(-dy * 0.01);

        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, currentZoom * factor));
        const nextPan = {
          x: worldBeforeX - mouseX / nextZoom,
          y: worldBeforeY - mouseY / nextZoom,
        };

        zoomRef.current = nextZoom;
        panRef.current = nextPan;
        setZoom(nextZoom);
        setPan(nextPan);
        return;
      }

      if (e.shiftKey) {
        const horizontalDelta = dx !== 0 ? dx : dy;
        const nextPan = {
          x: currentPan.x + horizontalDelta / currentZoom,
          y: currentPan.y,
        };
        panRef.current = nextPan;
        setPan(nextPan);
        return;
      }

      const nextPan = {
        x: currentPan.x + dx / currentZoom,
        y: currentPan.y + dy / currentZoom,
      };
      panRef.current = nextPan;
      setPan(nextPan);
    };

    svg.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      svg.removeEventListener('wheel', handleNativeWheel);
    };
  }, [svgRef]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      return {
        x: panRef.current.x + (clientX - rect.left) / zoomRef.current,
        y: panRef.current.y + (clientY - rect.top) / zoomRef.current,
      };
    },
    [svgRef]
  );

  const zoomAroundCenter = useCallback(
    (factor: number) => {
      const centerX = viewport.width / 2;
      const centerY = viewport.height / 2;
      const currentZoom = zoomRef.current;
      const currentPan = panRef.current;

      const worldCenterX = currentPan.x + centerX / currentZoom;
      const worldCenterY = currentPan.y + centerY / currentZoom;
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, currentZoom * factor));

      setZoom(nextZoom);
      setPan({
        x: worldCenterX - centerX / nextZoom,
        y: worldCenterY - centerY / nextZoom,
      });
    },
    [viewport.width, viewport.height]
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  return {
    viewport,
    pan,
    setPan,
    zoom,
    setZoom,
    viewWidth: viewport.width / zoom,
    viewHeight: viewport.height / zoom,
    viewOriginX: pan.x,
    viewOriginY: pan.y,
    clientToWorld,
    zoomAroundCenter,
    resetView,
  };
}
