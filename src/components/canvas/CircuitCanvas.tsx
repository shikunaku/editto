import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import {
  GRID_SIZE,
  PIN_SNAP_RADIUS,
  ZOOM_STEP,
  pxToMm,
} from '../../constants/grid';
import { useCanvasViewport } from '../../hooks/useCanvasViewport';
import { useCircuitStore } from '../../store/useCircuitStore';
import type {
  CircuitComponent,
  ComponentType,
  CustomICTemplate,
  Point,
} from '../../types/circuit';
import {
  type Bounds,
  boundsFromPoints,
  boundsIntersect,
  findNearestPin,
  getComponentWorldBounds,
  snapPointToGrid,
  snapToGrid,
  type ResolvedPin,
} from '../../utils/geometry';
import {
  findSnappedPointOnWire,
  getWirePolyline,
  isPointOnSegment,
} from '../../utils/router';
import { SymbolRenderer } from '../symbols/SymbolRenderer';
import { GridLayer } from './GridLayer';
import { SelectionLayer } from './SelectionLayer';
import { WireLayer } from './WireLayer';

interface CircuitCanvasProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
}

const MARQUEE_DRAG_THRESHOLD_PX = 4;

type DragState =
  | {
      kind: 'pan';
      triggerButton: number;
      startClientX: number;
      startClientY: number;
      startOriginX: number;
      startOriginY: number;
      hasMoved: boolean;
    }
  | {
      kind: 'move_group';
      movingIds: string[];
      startWorldX: number;
      startWorldY: number;
      lastSnappedDx: number;
      lastSnappedDy: number;
      hasMoved: boolean;
    }
  | {
      kind: 'resize_frame';
      componentId: string;
      hasMoved: boolean;
    }
  | {
      kind: 'drag_wire_segment';
      wireId: string;
      segmentIndex: number;
      orientation: 'horizontal' | 'vertical';
      startWorldX: number;
      startWorldY: number;
      lastSnappedDelta: number;
      hasMoved: boolean;
    }
  | {
      kind: 'marquee';
      startClientX: number;
      startClientY: number;
      startWorld: Point;
      currentWorld: Point;
      additive: boolean;
      hasMoved: boolean;
    };

export const CircuitCanvas: React.FC<CircuitCanvasProps> = ({ svgRef }) => {
  const {
    project,
    activeTool,
    wireRoutingMode,
    selectedIds,
    viewportSyncNonce,
    placingType,
    placingCustomICId,
    placingInlineIC,
    placingGroupTemplate,
    activeWireDraft,
    setWireRoutingMode,
    setSelection,
    selectSingle,
    toggleSelection,
    clearSelection,
    setPlacingComponent,
    pushHistorySnapshot,
    addComponent,
    placeGroupTemplate,
    moveElementsByDelta,
    finalizeComponentMove,
    updateComponent,
    updateGridSettings,
    updateActivePageViewport,
    startWire,
    addWireWaypoint,
    finishWire,
    cancelWire,
    slideWireSegment,
    toggleManualJunction,
  } = useCircuitStore();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const activePage = project.pages.find((p) => p.id === project.activePageId);
  const {
    pan,
    setPan,
    zoom,
    viewWidth,
    viewHeight,
    viewOriginX,
    viewOriginY,
    clientToWorld,
    zoomAroundCenter,
    resetView,
  } = useCanvasViewport({
    svgRef,
    containerRef,
    activePage,
    activePageId: project.activePageId,
    viewportSyncNonce,
    onPersistViewport: updateActivePageViewport,
  });

  const [cursorWorld, setCursorWorld] = useState<Point | null>(null);
  const cursorWorldRef = useRef<Point | null>(null);
  cursorWorldRef.current = cursorWorld;
  const [hoveredPin, setHoveredPin] = useState<ResolvedPin | null>(null);
  const [hoveredWirePoint, setHoveredWirePoint] = useState<Point | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [shiftPressed, setShiftPressed] = useState(false);

  const gridSize = project.settings.grid.gridSize || GRID_SIZE;
  const isPanMode = activeTool === 'pan' || spacePressed;
  const isDiagonalDraft = wireRoutingMode === 'diagonal' || shiftPressed;

  // Track Spacebar for hand-panning, and Enter/Space to finish an open-ended wire while wiring
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Shift') {
        setShiftPressed(true);
      }

      if (isEditingText) return;

      // While actively drawing a wire, Enter or Space finishes the wire at cursor (or last waypoint)
      if (activeWireDraft && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        const endpoint =
          hoveredPin?.point ??
          cursorWorldRef.current ??
          activeWireDraft.waypoints[activeWireDraft.waypoints.length - 1];
        if (endpoint) {
          const pinRef = hoveredPin
            ? { componentId: hoveredPin.componentId, pinId: hoveredPin.pin.id }
            : null;
          finishWire(pinRef, endpoint, wireRoutingMode === 'diagonal' || e.shiftKey);
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Shift') setShiftPressed(false);
    };
    const onBlur = () => {
      setSpacePressed(false);
      setShiftPressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [activeWireDraft, finishWire, hoveredPin, wireRoutingMode]);

  // Separate frames & DIP IC packages (background layer) from regular components
  // so internal gates (JK-FF, Schmitt triggers, wires) remain freely selectable inside ICs
  const { frameComponents, foregroundComponents } = useMemo(() => {
    const frames: CircuitComponent[] = [];
    const fg: CircuitComponent[] = [];
    for (const c of project.components) {
      if (c.type === 'ic_frame' || c.type === 'custom_ic') frames.push(c);
      else fg.push(c);
    }
    return { frameComponents: frames, foregroundComponents: fg };
  }, [project.components]);

  // Active marquee rectangle in world coordinates (only once drag exceeds threshold)
  const marqueeRect = useMemo<Bounds | null>(() => {
    if (!dragState || dragState.kind !== 'marquee' || !dragState.hasMoved) {
      return null;
    }
    return boundsFromPoints(dragState.startWorld, dragState.currentWorld);
  }, [dragState]);

  // Preview ghost component when placing from palette
  const placingGhost = useMemo<CircuitComponent | null>(() => {
    if (!placingType || !cursorWorld) return null;
    const snapped = snapPointToGrid(cursorWorld, gridSize);
    const tpl =
      placingType === 'custom_ic'
        ? placingInlineIC ??
          project.customICTemplates.find((t) => t.id === placingCustomICId)
        : undefined;
    return {
      id: '__ghost__',
      type: placingType,
      x: snapped.x,
      y: snapped.y,
      rotation: 0,
      label: placingType === 'text_label' ? 'Vcc' : '',
      value: tpl?.modelName ?? '',
      showLabel: placingType === 'text_label',
      showValue: false,
      showCircle: project.settings.defaults.transistorDefaultCircle,
      italic: placingType === 'text_label',
      customICData: tpl,
      frameData:
        placingType === 'ic_frame'
          ? { width: 240, height: 160, lineStyle: 'dashed' }
          : undefined,
    };
  }, [
    placingType,
    placingCustomICId,
    placingInlineIC,
    cursorWorld,
    gridSize,
    project.customICTemplates,
    project.settings.defaults.transistorDefaultCircle,
  ]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const world = clientToWorld(e.clientX, e.clientY);
      const snapped = snapPointToGrid(world, gridSize);
      setCursorWorld(snapped);

      if (dragState) {
        if (dragState.kind === 'pan') {
          const dist = Math.hypot(
            e.clientX - dragState.startClientX,
            e.clientY - dragState.startClientY
          );
          const moved = dragState.hasMoved || dist >= MARQUEE_DRAG_THRESHOLD_PX;
          if (!moved && dragState.triggerButton === 2) {
            return;
          }
          const dx = (e.clientX - dragState.startClientX) / zoom;
          const dy = (e.clientY - dragState.startClientY) / zoom;
          setPan({
            x: dragState.startOriginX - dx,
            y: dragState.startOriginY - dy,
          });
          if (moved && !dragState.hasMoved) {
            setDragState({ ...dragState, hasMoved: true });
          }
          return;
        }

        // On component drag drop, inspect connected wires and re-route ONLY those with genuine anomalies
    if (dragState.kind === 'move_group' && dragState.hasMoved) {
      finalizeComponentMove(dragState.movingIds);
    }

    if (dragState.kind === 'marquee') {
          const dist = Math.hypot(
            e.clientX - dragState.startClientX,
            e.clientY - dragState.startClientY
          );
          const moved = dragState.hasMoved || dist >= MARQUEE_DRAG_THRESHOLD_PX;
          setDragState({
            ...dragState,
            currentWorld: world,
            hasMoved: moved,
          });
          return;
        }

        if (dragState.kind === 'move_group') {
          const totalSnappedDx = snapToGrid(world.x - dragState.startWorldX, gridSize);
          const totalSnappedDy = snapToGrid(world.y - dragState.startWorldY, gridSize);
          const stepX = totalSnappedDx - dragState.lastSnappedDx;
          const stepY = totalSnappedDy - dragState.lastSnappedDy;

          if (stepX !== 0 || stepY !== 0) {
            if (!dragState.hasMoved) {
              pushHistorySnapshot();
            }
            moveElementsByDelta(dragState.movingIds, stepX, stepY);
            setDragState({
              ...dragState,
              lastSnappedDx: totalSnappedDx,
              lastSnappedDy: totalSnappedDy,
              hasMoved: true,
            });
          }
          return;
        }

        if (dragState.kind === 'drag_wire_segment') {
          const totalSnappedDelta = snapToGrid(
            dragState.orientation === 'horizontal'
              ? world.y - dragState.startWorldY
              : world.x - dragState.startWorldX,
            gridSize
          );
          const stepDelta = totalSnappedDelta - dragState.lastSnappedDelta;
          if (stepDelta !== 0) {
            if (!dragState.hasMoved) {
              pushHistorySnapshot();
            }
            slideWireSegment(
              dragState.wireId,
              dragState.segmentIndex,
              dragState.orientation,
              stepDelta
            );
            // If sliding segment 0 inserted a dogleg at index 0, follow the slid segment at index 1
            const nextSegIdx =
              !dragState.hasMoved && dragState.segmentIndex === 0
                ? 1
                : dragState.segmentIndex;
            setDragState({
              ...dragState,
              segmentIndex: nextSegIdx,
              lastSnappedDelta: totalSnappedDelta,
              hasMoved: true,
            });
          }
          return;
        }

        if (dragState.kind === 'resize_frame') {
          const comp = project.components.find((c) => c.id === dragState.componentId);
          if (comp && comp.frameData) {
            const nextW = Math.max(80, snapToGrid(world.x - comp.x, gridSize));
            const nextH = Math.max(60, snapToGrid(world.y - comp.y, gridSize));
            if (nextW !== comp.frameData.width || nextH !== comp.frameData.height) {
              if (!dragState.hasMoved) {
                pushHistorySnapshot();
                setDragState({ ...dragState, hasMoved: true });
              }
              updateComponent(
                comp.id,
                { frameData: { ...comp.frameData, width: nextW, height: nextH } },
                false
              );
            }
          } else if (comp && comp.type === 'custom_ic' && comp.customICData) {
            // Symmetrically resize DIP/SIP body in 40px increments so all pin snaps stay on 20px grid
            const nextW = Math.max(
              80,
              Math.round((Math.abs(world.x - comp.x) * 2) / 40) * 40
            );
            const nextH = Math.max(
              80,
              Math.round((Math.abs(world.y - comp.y) * 2) / 40) * 40
            );
            if (
              nextW !== comp.customICData.bodyWidth ||
              nextH !== comp.customICData.bodyHeight
            ) {
              if (!dragState.hasMoved) {
                pushHistorySnapshot();
                setDragState({ ...dragState, hasMoved: true });
              }
              updateComponent(
                comp.id,
                {
                  customICData: {
                    ...comp.customICData,
                    bodyWidth: nextW,
                    bodyHeight: nextH,
                  },
                },
                false
              );
            }
          }
          return;
        }
      }

      // Pin & wire snap hover feedback (disabled during hand-pan or placement mode)
      if (!placingType && !isPanMode) {
        const pin = findNearestPin(
          project.components,
          world,
          PIN_SNAP_RADIUS / Math.min(zoom, 1.2)
        );
        setHoveredPin(pin);

        if (!pin) {
          // Project onto the hovered wire segment snapped to grid without sliding away from cursor (#1)
          const wireSnap = findSnappedPointOnWire(
            project.wires,
            project.components,
            world,
            gridSize,
            8
          );
          setHoveredWirePoint(wireSnap ? wireSnap.point : null);
        } else {
          setHoveredWirePoint(null);
        }
      } else {
        setHoveredPin(null);
        setHoveredWirePoint(null);
      }
    },
    [
      activeWireDraft,
      clientToWorld,
      dragState,
      gridSize,
      isDiagonalDraft,
      isPanMode,
      moveElementsByDelta,
      placingType,
      project.components,
      project.wires,
      pushHistorySnapshot,
      slideWireSegment,
      updateComponent,
      zoom,
    ]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const world = clientToWorld(e.clientX, e.clientY);

      // Pan via: Middle-click drag (button 1), Right-click drag (button 2),
      // or Left-click drag while Hand tool (H) or Spacebar pan mode is active
      if (e.button === 1 || e.button === 2 || (e.button === 0 && isPanMode)) {
        e.preventDefault();
        setDragState({
          kind: 'pan',
          triggerButton: e.button,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startOriginX: pan.x,
          startOriginY: pan.y,
          hasMoved: e.button !== 2,
        });
        return;
      }

      if (e.button !== 0) return;

      const snapped = snapPointToGrid(world, gridSize);

      // 1. Placing mode: drop composite group or single component on grid
      if (placingGroupTemplate) {
        placeGroupTemplate(placingGroupTemplate, snapped);
        if (!e.shiftKey) {
          setPlacingComponent(null);
        }
        return;
      }

      if (placingType) {
        addComponent(
          placingType,
          snapped,
          placingCustomICId ?? undefined,
          placingInlineIC ?? undefined
        );
        if (!e.shiftKey) {
          setPlacingComponent(null);
        }
        return;
      }

      // 2. Check if clicking a pin (always active while wiring so Shift+Click finishes diagonally on a pin)
      if (activeWireDraft || !e.shiftKey) {
        const pinHit = findNearestPin(
          project.components,
          world,
          PIN_SNAP_RADIUS / Math.min(zoom, 1.2)
        );
        if (pinHit) {
          const pinRef = { componentId: pinHit.componentId, pinId: pinHit.pin.id };
          const useDiagonal = wireRoutingMode === 'diagonal' || e.shiftKey;
          if (activeWireDraft) {
            finishWire(pinRef, pinHit.point, useDiagonal);
          } else {
            startWire(pinRef, pinHit.point);
          }
          return;
        }
      }

      // 3. If actively wiring: click on existing wire finishes T-junction at exact clicked grid point (#1)
      // Holding Shift (or Diagonal mode) draws a direct straight/diagonal segment
      if (activeWireDraft) {
        const useDiagonal = wireRoutingMode === 'diagonal' || e.shiftKey;
        const wireSnap = findSnappedPointOnWire(
          project.wires,
          project.components,
          world,
          gridSize,
          8
        );
        if (wireSnap) {
          finishWire(null, wireSnap.point, useDiagonal);
        } else {
          addWireWaypoint(snapped, useDiagonal);
        }
        return;
      }

      // 4. Hit-test foreground components
      const clickedFg = [...foregroundComponents]
        .reverse()
        .find((c) => {
          const b = getComponentWorldBounds(c);
          return (
            world.x >= b.minX &&
            world.x <= b.maxX &&
            world.y >= b.minY &&
            world.y <= b.maxY
          );
        });

      if (clickedFg) {
        if (e.shiftKey) {
          toggleSelection(clickedFg.id);
          return;
        }
        const alreadySelected = selectedIds.includes(clickedFg.id);
        const movingIds = alreadySelected ? selectedIds : [clickedFg.id];
        if (!alreadySelected) {
          selectSingle(clickedFg.id);
        }
        setDragState({
          kind: 'move_group',
          movingIds,
          startWorldX: world.x,
          startWorldY: world.y,
          lastSnappedDx: 0,
          lastSnappedDy: 0,
          hasMoved: false,
        });
        return;
      }

      // 5. Hit-test existing wire grid point (unselected wire -> start T-branch; selected -> drag handled in handleSelectWire)
      const wireSnap = findSnappedPointOnWire(
        project.wires,
        project.components,
        world,
        gridSize,
        8
      );
      if (wireSnap && hoveredWirePoint) {
        if (e.shiftKey) {
          toggleSelection(wireSnap.wire.id);
          return;
        }
        if (!selectedIds.includes(wireSnap.wire.id)) {
          startWire(null, wireSnap.point);
        }
        return;
      }

      // 6. Hit-test IC frame & DIP IC package borders (interior stays free for internal gates/marquee)
      const clickedFrame = [...frameComponents]
        .reverse()
        .find((c) => {
          const b = getComponentWorldBounds(c);
          const margin = c.type === 'custom_ic' ? 24 : 12;
          const nearLeft =
            Math.abs(world.x - b.minX) <= margin &&
            world.y >= b.minY - 20 &&
            world.y <= b.maxY + 10;
          const nearRight =
            Math.abs(world.x - b.maxX) <= margin &&
            world.y >= b.minY - 10 &&
            world.y <= b.maxY + 10;
          const nearTop =
            Math.abs(world.y - b.minY) <= margin &&
            world.x >= b.minX - 10 &&
            world.x <= b.maxX + 10;
          const nearBottom =
            Math.abs(world.y - b.maxY) <= margin &&
            world.x >= b.minX - 10 &&
            world.x <= b.maxX + 10;
          return nearLeft || nearRight || nearTop || nearBottom;
        });

      if (clickedFrame) {
        if (e.shiftKey) {
          toggleSelection(clickedFrame.id);
          return;
        }
        const alreadySelected = selectedIds.includes(clickedFrame.id);
        const movingIds = alreadySelected ? selectedIds : [clickedFrame.id];
        if (!alreadySelected) {
          selectSingle(clickedFrame.id);
        }
        setDragState({
          kind: 'move_group',
          movingIds,
          startWorldX: world.x,
          startWorldY: world.y,
          lastSnappedDx: 0,
          lastSnappedDy: 0,
          hasMoved: false,
        });
        return;
      }

      // 7. Empty canvas left-click/drag: marquee selection (>= 4px drag) or clear selection (click)
      setDragState({
        kind: 'marquee',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWorld: world,
        currentWorld: world,
        additive: e.shiftKey,
        hasMoved: false,
      });
    },
    [
      activeWireDraft,
      addComponent,
      addWireWaypoint,
      cancelWire,
      clientToWorld,
      finishWire,
      foregroundComponents,
      frameComponents,
      gridSize,
      hoveredWirePoint,
      pan.x,
      pan.y,
      placeGroupTemplate,
      placingCustomICId,
      placingGroupTemplate,
      placingInlineIC,
      placingType,
      project.components,
      project.wires,
      selectSingle,
      selectedIds,
      setPlacingComponent,
      isPanMode,
      startWire,
      toggleSelection,
      wireRoutingMode,
      zoom,
    ]
  );

  const finalizeDrag = useCallback(() => {
    if (!dragState) return;

    // Quick right-click (without dragging >= 4px) cancels active wire or placement mode
    if (dragState.kind === 'pan' && dragState.triggerButton === 2 && !dragState.hasMoved) {
      if (activeWireDraft) cancelWire();
      if (placingType || placingGroupTemplate) setPlacingComponent(null);
    }

    // On component drag drop, inspect connected wires and re-route ONLY those with genuine anomalies
    if (dragState.kind === 'move_group' && dragState.hasMoved) {
      finalizeComponentMove(dragState.movingIds);
    }

    if (dragState.kind === 'marquee') {
      if (dragState.hasMoved) {
        const rect = boundsFromPoints(dragState.startWorld, dragState.currentWorld);
        const matchedIds: string[] = [];
        const matchedCompIds = new Set<string>();

        for (const comp of project.components) {
          if (boundsIntersect(getComponentWorldBounds(comp), rect)) {
            matchedIds.push(comp.id);
            matchedCompIds.add(comp.id);
          }
        }

        const effectiveCompIds = dragState.additive
          ? new Set([...selectedIds, ...matchedCompIds])
          : matchedCompIds;

        // Only include a wire in marquee selection if:
        //  1) Both ends are pinned to selected components (internal wire of the selected group), OR
        //  2) It is an unpinned free wire whose entire polyline lies completely inside the marquee rectangle.
        // Single-ended wires (one end on a selected component, other on an unselected component)
        // and unrelated passing wires are excluded so they are never ripped off stationary pins.
        for (const wire of project.wires) {
          if (wire.fromPin && wire.toPin) {
            if (
              effectiveCompIds.has(wire.fromPin.componentId) &&
              effectiveCompIds.has(wire.toPin.componentId)
            ) {
              matchedIds.push(wire.id);
            }
          } else if (!wire.fromPin && !wire.toPin) {
            const pts = getWirePolyline(wire, project.components);
            const allInside =
              pts.length >= 2 &&
              pts.every(
                (p) =>
                  p.x >= rect.minX &&
                  p.x <= rect.maxX &&
                  p.y >= rect.minY &&
                  p.y <= rect.maxY
              );
            if (allInside) {
              matchedIds.push(wire.id);
            }
          }
        }

        if (dragState.additive) {
          setSelection([...selectedIds, ...matchedIds]);
        } else {
          setSelection(matchedIds);
        }
      } else if (!dragState.additive) {
        // Plain left-click on empty canvas without dragging:
        // If something is selected, clear selection; if nothing is selected, start a free-end wire from that grid point!
        if (selectedIds.length > 0) {
          clearSelection();
        } else {
          const snappedStart = snapPointToGrid(dragState.startWorld, gridSize);
          startWire(null, snappedStart);
        }
      }
    }

    setDragState(null);
  }, [
    activeWireDraft,
    cancelWire,
    clearSelection,
    dragState,
    finalizeComponentMove,
    gridSize,
    placingGroupTemplate,
    placingType,
    project.components,
    project.wires,
    selectedIds,
    setPlacingComponent,
    setSelection,
    startWire,
  ]);

  // Double-click while actively wiring finishes the wire at the snapped open-end grid point
  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!activeWireDraft) return;
      e.preventDefault();
      const world = clientToWorld(e.clientX, e.clientY);
      const snapped = snapPointToGrid(world, gridSize);
      const useDiagonal = wireRoutingMode === 'diagonal' || e.shiftKey;
      const pinHit = findNearestPin(
        project.components,
        world,
        PIN_SNAP_RADIUS / Math.min(zoom, 1.2)
      );
      if (pinHit) {
        finishWire(
          { componentId: pinHit.componentId, pinId: pinHit.pin.id },
          pinHit.point,
          useDiagonal
        );
      } else {
        finishWire(null, snapped, useDiagonal);
      }
    },
    [
      activeWireDraft,
      clientToWorld,
      finishWire,
      gridSize,
      project.components,
      wireRoutingMode,
      zoom,
    ]
  );

  const handleSelectWire = useCallback(
    (wireId: string, e: React.MouseEvent) => {
      // Let right-click or hand-pan mode bubble up to SVG
      if (e.button !== 0 || activeWireDraft || placingType || isPanMode) return;

      const world = clientToWorld(e.clientX, e.clientY);

      // Hit priority #1: Component pin tip ALWAYS takes precedence over existing wire segments
      // so users can start a 2nd wire directly from an already-wired pin (#4).
      if (!e.shiftKey) {
        const pinHit = findNearestPin(
          project.components,
          world,
          PIN_SNAP_RADIUS / Math.min(zoom, 1.2)
        );
        if (pinHit) {
          e.stopPropagation();
          startWire(
            { componentId: pinHit.componentId, pinId: pinHit.pin.id },
            pinHit.point
          );
          return;
        }
      }

      e.stopPropagation();

      if (e.shiftKey) {
        toggleSelection(wireId);
        return;
      }

      // Selected wire: dragging a segment slides it parallelly (no accidental T-branch)
      if (selectedIds.includes(wireId)) {
        const wire = project.wires.find((w) => w.id === wireId);
        if (wire && !wire.isDiagonal) {
          const pts = getWirePolyline(wire, project.components);
          for (let i = 0; i < pts.length - 1; i++) {
            if (!isPointOnSegment(world, pts[i], pts[i + 1], 10)) continue;
            const isHoriz = Math.abs(pts[i].y - pts[i + 1].y) <= 1;
            const isVert = Math.abs(pts[i].x - pts[i + 1].x) <= 1;
            if (isHoriz || isVert) {
              setDragState({
                kind: 'drag_wire_segment',
                wireId,
                segmentIndex: i,
                orientation: isHoriz ? 'horizontal' : 'vertical',
                startWorldX: world.x,
                startWorldY: world.y,
                lastSnappedDelta: 0,
                hasMoved: false,
              });
              return;
            }
          }
        }
        return;
      }

      // Unselected wire: clicking on the wire immediately starts a T-junction branch
      const wireSnap = findSnappedPointOnWire(
        project.wires,
        project.components,
        world,
        gridSize,
        10
      );
      const branchPoint = wireSnap ? wireSnap.point : snapPointToGrid(world, gridSize);
      startWire(null, branchPoint);
    },
    [
      activeWireDraft,
      clientToWorld,
      gridSize,
      placingType,
      project.components,
      project.wires,
      selectSingle,
      selectedIds,
      isPanMode,
      startWire,
      toggleSelection,
      zoom,
    ]
  );

  const handleStartResizeFrame = useCallback(
    (componentId: string, e: React.MouseEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      setDragState({
        kind: 'resize_frame',
        componentId,
        hasMoved: false,
      });
    },
    []
  );

  // Support drag-and-drop directly from ComponentPalette
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/editto-component');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as {
        type: ComponentType;
        customICTemplateId?: string;
        inlineICTemplate?: CustomICTemplate;
      };
      const world = clientToWorld(e.clientX, e.clientY);
      addComponent(
        payload.type,
        world,
        payload.customICTemplateId,
        payload.inlineICTemplate
      );
      setPlacingComponent(null);
    } catch {
      // ignore invalid drag payload
    }
  };

  const cursorStyle =
    dragState?.kind === 'pan' && dragState.hasMoved
      ? 'grabbing'
      : isPanMode
        ? 'grab'
        : dragState?.kind === 'marquee' && dragState.hasMoved
          ? 'crosshair'
          : dragState?.kind === 'move_group'
            ? 'move'
            : dragState?.kind === 'drag_wire_segment'
              ? dragState.orientation === 'horizontal'
                ? 'ns-resize'
                : 'ew-resize'
              : placingType || activeWireDraft || hoveredPin
                ? 'crosshair'
                : 'default';

  const isEmpty = project.components.length === 0 && project.wires.length === 0;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-w-0 h-full bg-white overflow-hidden touch-none"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <svg
        ref={svgRef}
        className="w-full h-full block"
        viewBox={`${viewOriginX} ${viewOriginY} ${viewWidth} ${viewHeight}`}
        style={{ cursor: cursorStyle }}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={finalizeDrag}
        onDoubleClick={handleDoubleClick}
        onMouseLeave={() => {
          if (dragState?.kind === 'marquee') {
            finalizeDrag();
          } else {
            setDragState(null);
          }
          setHoveredPin(null);
          setHoveredWirePoint(null);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* 20px Grid Background (excluded from export) */}
        <GridLayer
          gridSize={gridSize}
          showGrid={project.settings.grid.showGrid}
          viewOriginX={viewOriginX}
          viewOriginY={viewOriginY}
          viewWidth={viewWidth}
          viewHeight={viewHeight}
        />

        {/* Exportable Schematic Root */}
        <g data-export-root="true">
          {/* Layer 1: IC Internal Frames (behind wires & internal symbols) */}
          {frameComponents.map((comp) => (
            <g
              key={comp.id}
              data-element-id={comp.id}
              transform={`translate(${comp.x}, ${comp.y})`}
            >
              <SymbolRenderer
                component={comp}
                fontSettings={project.settings.font}
              />
            </g>
          ))}

          {/* Layer 2: Wires & Automatic / Manual Junctions */}
          <WireLayer
            wires={project.wires}
            components={project.components}
            manualJunctions={activePage?.manualJunctions ?? []}
            gridSize={gridSize}
            selectedIds={selectedIds}
            activeWireDraft={activeWireDraft}
            draftDiagonal={isDiagonalDraft}
            cursorWorldPoint={hoveredPin?.point ?? hoveredWirePoint ?? cursorWorld}
            hoveredPin={hoveredPin}
            hoveredWirePoint={hoveredWirePoint}
            onSelectWire={handleSelectWire}
            onToggleManualJunction={toggleManualJunction}
          />

          {/* Layer 3: Foreground Electronic Components (supports compact/mini scale) */}
          {foregroundComponents.map((comp) => {
            const scale = comp.scale ?? 1;
            const transform =
              scale === 1
                ? `translate(${comp.x}, ${comp.y})`
                : `translate(${comp.x}, ${comp.y}) scale(${scale})`;
            return (
              <g key={comp.id} data-element-id={comp.id} transform={transform}>
                <SymbolRenderer
                  component={comp}
                  fontSettings={project.settings.font}
                />
              </g>
            );
          })}
        </g>

        {/* Placement Ghost Preview (excluded from export) */}
        {placingGhost && (
          <g
            data-export-ignore="true"
            transform={`translate(${placingGhost.x}, ${placingGhost.y})`}
            opacity={0.55}
            pointerEvents="none"
          >
            <SymbolRenderer
              component={placingGhost}
              fontSettings={project.settings.font}
            />
          </g>
        )}

        {/* Composite Group / MyIC Placement Ghost Preview */}
        {placingGroupTemplate && cursorWorld && (
          <g
            data-export-ignore="true"
            transform={`translate(${cursorWorld.x}, ${cursorWorld.y})`}
            opacity={0.5}
            pointerEvents="none"
          >
            {placingGroupTemplate.components.map((c) => {
              const scale = c.scale ?? 1;
              const transform =
                scale === 1
                  ? `translate(${c.x}, ${c.y})`
                  : `translate(${c.x}, ${c.y}) scale(${scale})`;
              return (
                <g key={c.id} transform={transform}>
                  <SymbolRenderer
                    component={c}
                    fontSettings={project.settings.font}
                  />
                </g>
              );
            })}
          </g>
        )}

        {/* Selection Frame, Marquee Rectangle & Pin Snap Guides (excluded from export) */}
        <SelectionLayer
          components={project.components}
          selectedIds={selectedIds}
          marqueeRect={marqueeRect}
          hoveredPin={hoveredPin}
          hoveredWirePoint={hoveredWirePoint}
          isWiring={Boolean(activeWireDraft)}
          onStartResizeFrame={handleStartResizeFrame}
        />
      </svg>

      {/* Helpful empty-state guide overlay */}
      {isEmpty && !placingType && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="bg-white/85 backdrop-blur-sm border border-slate-200 rounded-xl px-6 py-4 text-center shadow-sm max-w-md">
            <p className="text-sm font-semibold text-slate-700">
              左の部品パレットから部品を選択、またはドラッグ＆ドロップ
            </p>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              ピンをクリックして直交配線 ・ 左ドラッグで範囲選択 ・{' '}
              <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px]">
                R
              </kbd>{' '}
              で90°回転 ・{' '}
              <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px]">
                Ctrl+C
              </kbd>{' '}
              でWord用コピー（選択中は選択範囲のみ）
            </p>
          </div>
        </div>
      )}

      {/* Active Mode Banner */}
      {(placingType || placingGroupTemplate || activeWireDraft) && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-md flex items-center gap-2">
          {placingType || placingGroupTemplate ? (
            <span>
              クリックで配置
              {placingGroupTemplate ? `（${placingGroupTemplate.name}）` : ''}
              （Shift押下で連続配置 / 右クリック・Escで解除）
            </span>
          ) : (
            <span>
              配線中（{isDiagonalDraft ? '斜め直線' : '直角'}）：クリックで経由点 ・ Shift押下で斜め直線 ・ ピン/ダブルクリック/Enterで確定
            </span>
          )}
        </div>
      )}

      {/* Bottom-left Scale, Grid Snap, Wire Mode & Coordinate Status Bar */}
      <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] text-slate-600 shadow-sm flex items-center gap-2.5">
        <div className="flex items-center gap-1" title="スナップ間隔切替 (ショートカット: G)">
          <span className="text-slate-500">グリッド:</span>
          {([20, 10, 5] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => updateGridSettings({ gridSize: sz })}
              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums transition-colors ${
                gridSize === sz
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
              title={`${sz}px (${pxToMm(sz)}mm)`}
            >
              {sz}px
            </button>
          ))}
        </div>
        <span className="text-slate-300">|</span>
        <div className="flex items-center gap-1" title="配線モード切替（Shift押下中は一時的に斜め直線）">
          <span className="text-slate-500">配線:</span>
          <button
            type="button"
            onClick={() => setWireRoutingMode('orthogonal')}
            className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
              wireRoutingMode === 'orthogonal'
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            直角
          </button>
          <button
            type="button"
            onClick={() => setWireRoutingMode('diagonal')}
            className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
              wireRoutingMode === 'diagonal'
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            斜め直線
          </button>
        </div>
        <span className="text-slate-300">|</span>
        <span className="tabular-nums text-slate-500 hidden xl:inline">
          1スナップ = {pxToMm(gridSize)}mm
        </span>
        <span className="text-slate-300 hidden xl:inline">|</span>
        <span className="tabular-nums">
          座標:{' '}
          {cursorWorld
            ? `${Math.round(cursorWorld.x)}, ${Math.round(cursorWorld.y)}`
            : '—, —'}
        </span>
      </div>

      {/* Bottom-right Zoom Controls Overlay */}
      <div className="absolute bottom-3 right-3 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg shadow-sm flex items-center divide-x divide-slate-200">
        <button
          type="button"
          onClick={() => zoomAroundCenter(1 / (1 + ZOOM_STEP))}
          className="p-1.5 hover:bg-slate-100 text-slate-600 transition-colors"
          title="縮小"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="px-2.5 text-xs font-medium text-slate-700 tabular-nums min-w-[52px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomAroundCenter(1 + ZOOM_STEP)}
          className="p-1.5 hover:bg-slate-100 text-slate-600 transition-colors"
          title="拡大"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetView}
          className="px-2 py-1.5 hover:bg-slate-100 text-slate-600 text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
          title="100%に戻す"
        >
          <RotateCcw className="w-3 h-3" />
          <span>リセット</span>
        </button>
      </div>
    </div>
  );
};
