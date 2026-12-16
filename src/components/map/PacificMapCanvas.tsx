import React, { useEffect, useRef, useState } from 'react';
import { Compass, Crosshair, Globe, Minus, Plus, RotateCcw, TrainFront } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isPointOnLand } from './coastTiles';
import { drawArmyDivisions, drawLandRoutes } from './landRoutes';
import { WORLD_MAP_H, WORLD_MAP_W } from '../../data/landmasses';
import { getBaseName, getFleetName, getMissionLabel } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { Base, Fleet, isHostile, isNeutral } from '../../types/game';
import {
  buildStaticMapCanvas,
  drawBases,
  drawFleetRoutes,
  drawFleets,
  drawSeaLanes,
} from './mapRenderer';

const MAP_W = WORLD_MAP_W;
const MAP_H = WORLD_MAP_H;
const markerScale = (zoom: number) => Math.min(1, 1.35 / zoom);

/** Converts map pixel coordinates into approximate nautical latitude / longitude text. */
function formatNauticalCoords(mx: number, my: number): string {
  const latDeg = Math.round(((625 - my) / 550) * 75);
  const clampedLat = Math.max(-90, Math.min(90, latDeg));
  const latStr = `${Math.abs(clampedLat)}°${clampedLat >= 0 ? 'N' : 'S'}`;

  // Prime meridian x=240, 180° at x=1640 (1400px = 180°)
  let lonDeg = Math.round(((mx - 240) / 1400) * 180);
  if (lonDeg > 180) lonDeg -= 360;
  if (lonDeg < -180) lonDeg += 360;
  const lonStr = `${Math.abs(lonDeg)}°${lonDeg >= 0 ? 'E' : 'W'}`;
  return `${latStr} · ${lonStr}`;
}

export const PacificMapCanvas: React.FC = () => {
  const { t, i18n } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const staticChartRef = useRef<ReturnType<typeof buildStaticMapCanvas> | null>(null);

  const bases = useGameStore((s) => s.bases);
  const fleets = useGameStore((s) => s.fleets);
  const ships = useGameStore((s) => s.ships);
  const scenarioId = useGameStore((s) => s.scenarioId);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const factions = useGameStore((s) => s.factions);
  const selectedBaseId = useGameStore((s) => s.selectedBaseId);
  const selectedFleetId = useGameStore((s) => s.selectedFleetId);
  const selectBase = useGameStore((s) => s.selectBase);
  const selectFleet = useGameStore((s) => s.selectFleet);
  const dispatchFleet = useGameStore((s) => s.dispatchFleet);
  const dispatchFleetToSea = useGameStore((s) => s.dispatchFleetToSea);

  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 0.82 });
  const [waypointMode, setWaypointMode] = useState(false);
  const [showLand, setShowLand] = useState(true);
  const [showBorders, setShowBorders] = useState(false);
  const [borders, setBorders] = useState<Path2D | null>(null);
  const landShipments = useGameStore(s => s.landShipments);
  const landLineStates = useGameStore(s => s.landLineStates);
  const divisions = useGameStore(s => s.divisions);
  const regiments = useGameStore(s => s.regiments);
  const dayCount = useGameStore(s => s.dayCount);
  useEffect(() => {
    if (!showBorders || borders) return;
    const controller = new AbortController();
    fetch(import.meta.env.BASE_URL + 'borders-1938.txt', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw Error('Missing border layer');
        return response.text();
      })
      .then(data => {
        const path = new Path2D();
        path.addPath(new Path2D(data), new DOMMatrix().scale(0.1));
        setBorders(path);
      })
      .catch(() => { if (!controller.signal.aborted) setShowBorders(false); });
    return () => controller.abort();
  }, [showBorders, borders]);
  const [dragging, setDragging] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<string | null>(null);
  const dragStartRef = useRef({ mx: 0, my: 0, cx: 0, cy: 0, moved: false });
  const [hoveredInfo, setHoveredInfo] = useState<{
    x: number;
    y: number;
    title: string;
    subtitle: string;
  } | null>(null);

  // Store latest render inputs in a ref so the 60fps animation loop stays stable
  const renderStateRef = useRef({
    showLand, showBorders, borders, landShipments, landLineStates, divisions, regiments, dayCount,
    bases,
    fleets,
    ships,
    camera,
    selectedBaseId,
    selectedFleetId,
    playerFaction,
    scenarioId,
    factions,
    supplyTag: t('map.supplyTag'),
  });

  renderStateRef.current = {
    showLand, showBorders, borders, landShipments, landLineStates, divisions, regiments, dayCount,
    bases,
    fleets,
    ships,
    camera,
    selectedBaseId,
    selectedFleetId,
    playerFaction,
    scenarioId,
    factions,
    supplyTag: t('map.supplyTag'),
  };

  // Build or rebuild cached static chart when language changes
  useEffect(() => {
    staticChartRef.current = buildStaticMapCanvas({
      equator: t('map.equator'),
      pacific: t('map.oceans.pacific'),
      indian: t('map.oceans.indian'),
      atlantic: t('map.oceans.atlantic'),
    });
  }, [i18n.language, t]);

  // Fit initial view once container mounts
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const fitZoom = Math.min(w / MAP_W, h / MAP_H) * 0.96;
    const clampedZoom = Math.max(0.42, Math.min(1.15, fitZoom));
    setCamera({
      zoom: clampedZoom,
      x: (w - MAP_W * clampedZoom) / 2,
      y: (h - MAP_H * clampedZoom) / 2,
    });
  }, []);

  // Keep canvas sized cleanly on container resize + run smooth 60fps dynamic overlay loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let width = container.clientWidth;
    let height = container.clientHeight;
    const syncSize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = container.clientWidth;
      height = container.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    syncSize();

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(container);

    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = window.devicePixelRatio || 1;
        const timeSec = (now - startTime) / 1000;
        const st = renderStateRef.current;

        ctx.save();
        ctx.scale(dpr, dpr);

        // Deep abyssal outer table backdrop (visible if zoomed out past chart edges)
        const bgGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          60,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.85
        );
        bgGrad.addColorStop(0, '#0f253b');
        bgGrad.addColorStop(1, '#07121e');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // Camera world transform
        ctx.translate(st.camera.x, st.camera.y);
        ctx.scale(st.camera.zoom, st.camera.zoom);

        // 1. Pre-rendered Vintage Nautical World Chart
        staticChartRef.current?.(ctx);
        if (st.showBorders && st.borders) {
          ctx.save();
          ctx.strokeStyle = 'rgba(94, 48, 40, 0.68)';
          ctx.lineWidth = 1.15 / st.camera.zoom;
          ctx.setLineDash([4 / st.camera.zoom, 2 / st.camera.zoom]);
          ctx.stroke(st.borders);
          ctx.restore();
        }
        const scale = markerScale(st.camera.zoom);

        // 2. Curved Sea Lanes (highlights connected lanes on base selection)
        drawSeaLanes(ctx, st.bases, st.selectedBaseId);
        if (st.showLand) drawLandRoutes(ctx, st, st.camera.zoom);

        // 3. Animated Fleet Routes, Waypoints & Radar Patrol Sweeps
        drawFleetRoutes(
          ctx,
          st.fleets,
          st.bases,
          st.playerFaction,
          st.selectedFleetId,
          timeSec
        );

        // 4. Strategic Naval Bases & Label Plates
        const playerOpTarget = st.factions[st.playerFaction].currentOperation?.targetBaseId;
        drawBases(
          ctx,
          st.bases,
          st.playerFaction,
          st.selectedBaseId,
          playerOpTarget,
          timeSec,
          scale
        );

        // 4b. Army Divisions (stationed badges & marching/supplying counters)
        drawArmyDivisions(ctx, st, st.camera.zoom);

        // 5. Warship Fleet Tokens & Sea Wakes
        drawFleets(
          ctx,
          st.fleets,
          st.bases,
          st.playerFaction,
          st.selectedFleetId,
          st.supplyTag,
          timeSec,
          scale
        );

        ctx.restore();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, []);

  const screenToMap = (sx: number, sy: number) => ({
    mx: (sx - camera.x) / camera.zoom,
    my: (sy - camera.y) / camera.zoom,
  });

  // Hit-testing helper
  const findHit = (clientX: number, clientY: number): { base?: Base; fleet?: Fleet } => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return {};
    const { mx, my } = screenToMap(clientX - rect.left, clientY - rect.top);

    const scale = markerScale(camera.zoom);
    // Check fleets first
    const dockedOffsets: Record<string, number> = {};
    for (const fleet of Object.values(fleets)) {
      if (fleet.shipIds.length === 0) continue;
      let fx = fleet.x;
      let fy = fleet.y;
      if (fleet.baseId) {
        const count = dockedOffsets[fleet.baseId] ?? 0;
        dockedOffsets[fleet.baseId] = count + 1;
        fx += (20 + count * 18) * scale;
        fy -= 16 * scale;
      }
      if (Math.hypot(mx - fx, my - fy) <= 16 * scale) {
        return { fleet };
      }
    }

    // Check bases
    for (const base of Object.values(bases)) {
      if (Math.hypot(mx - base.x, my - base.y) <= 18 * scale) {
        return { base };
      }
    }
    return {};
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setDragging(true);
    dragStartRef.current = {
      mx: e.clientX,
      my: e.clientY,
      cx: camera.x,
      cy: camera.y,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const { mx, my } = screenToMap(e.clientX - rect.left, e.clientY - rect.top);
      if (mx >= 0 && mx <= MAP_W && my >= 0 && my <= MAP_H) {
        setCursorCoords(formatNauticalCoords(mx, my));
      } else {
        setCursorCoords(null);
      }
    }

    if (dragging) {
      const dx = e.clientX - dragStartRef.current.mx;
      const dy = e.clientY - dragStartRef.current.my;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragStartRef.current.moved = true;
      }
      setCamera((c) => ({
        ...c,
        x: dragStartRef.current.cx + dx,
        y: dragStartRef.current.cy + dy,
      }));
      return;
    }

    const hit = findHit(e.clientX, e.clientY);
    if (!rect) return;
    if (hit.fleet) {
      setHoveredInfo({
        x: e.clientX - rect.left + 14,
        y: e.clientY - rect.top - 10,
        title: `${getFleetName(hit.fleet)} (${hit.fleet.faction})`,
        subtitle: t('map.hoverFleetSubtitle', {
          count: hit.fleet.shipIds.length,
          mission: getMissionLabel(hit.fleet.mission),
        }),
      });
    } else if (hit.base) {
      const locBaseName = getBaseName(hit.base);
      const title =
        locBaseName === hit.base.englishName
          ? locBaseName
          : `${locBaseName} (${hit.base.englishName})`;
      const baseId = hit.base.id;
      const stationedCount = Object.values(divisions ?? {}).filter(
        (d) => d.baseId === baseId
      ).length;
      setHoveredInfo({
        x: e.clientX - rect.left + 14,
        y: e.clientY - rect.top - 10,
        title,
        subtitle: t('map.hoverBaseSubtitle', {
          faction: hit.base.faction,
          fuel: hit.base.fuel,
          ammo: hit.base.ammo,
          garrison: stationedCount,
        }),
      });
    } else {
      setHoveredInfo(null);
    }
  };

  const issueMapOrderAt = (clientX: number, clientY: number) => {
    const selFleet = selectedFleetId ? fleets[selectedFleetId] : null;
    if (!selFleet || selFleet.faction !== playerFaction) return false;

    const hit = findHit(clientX, clientY);
    if (hit.base) {
      if (isNeutral(hit.base.faction, playerFaction, scenarioId)) return false;
      const mission = isHostile(hit.base.faction, playerFaction, scenarioId) ? 'INVADE' : 'MOVE';
      dispatchFleet(selFleet.id, hit.base.id, mission);
      return true;
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return false;
    const { mx, my } = screenToMap(clientX - rect.left, clientY - rect.top);
    if (mx < 10 || mx > MAP_W - 10 || my < 10 || my > MAP_H - 10) return false;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || isPointOnLand(ctx, mx, my)) return false;

    dispatchFleetToSea(selFleet.id, mx, my);
    return true;
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    setDragging(false);
    if (!dragStartRef.current.moved) {
      if (waypointMode && e.button === 0) {
        if (issueMapOrderAt(e.clientX, e.clientY)) {
          setWaypointMode(false);
          return;
        }
      }
      const hit = findHit(e.clientX, e.clientY);
      if (hit.fleet) {
        selectFleet(hit.fleet.id);
      } else if (hit.base) {
        selectBase(hit.base.id);
      }
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    issueMapOrderAt(e.clientX, e.clientY);
  };

  // Cursor-centered smooth zoom
  const zoomAtPoint = (factor: number, sx?: number, sy?: number) => {
    const el = containerRef.current;
    if (!el) return;
    const pivotX = sx ?? el.clientWidth / 2;
    const pivotY = sy ?? el.clientHeight / 2;
    setCamera((c) => {
      const nextZoom = Math.max(0.35, Math.min(6, c.zoom * factor));
      const ratio = nextZoom / c.zoom;
      return {
        zoom: nextZoom,
        x: pivotX - (pivotX - c.x) * ratio,
        y: pivotY - (pivotY - c.y) * ratio,
      };
    });
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomAtPoint(factor, e.clientX - rect.left, e.clientY - rect.top);
  };

  const jumpToRegion = (centerX: number, centerY: number, zoom = 0.82) => {
    const el = containerRef.current;
    if (!el) return;
    setCamera({
      zoom,
      x: el.clientWidth / 2 - centerX * zoom,
      y: el.clientHeight / 2 - centerY * zoom,
    });
  };

  const resetCamera = () => {
    const el = containerRef.current;
    if (!el) return;
    const fitZoom = Math.min(el.clientWidth / MAP_W, el.clientHeight / MAP_H) * 0.96;
    const clampedZoom = Math.max(0.32, Math.min(1.15, fitZoom));
    setCamera({
      zoom: clampedZoom,
      x: (el.clientWidth - MAP_W * clampedZoom) / 2,
      y: (el.clientHeight - MAP_H * clampedZoom) / 2,
    });
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full select-none overflow-hidden bg-[#07121e]"
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onContextMenu={handleContextMenu}
        onMouseLeave={() => {
          setDragging(false);
          setHoveredInfo(null);
          setCursorCoords(null);
        }}
        onWheel={handleWheel}
        className={`block h-full w-full ${
          waypointMode ? 'cursor-crosshair' : dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      />

      {/* Hover Tooltip */}
      {hoveredInfo && (
        <div
          className="pointer-events-none absolute z-20 rounded-md border border-[#c5a059]/85 bg-[#0c1b2e]/95 px-3 py-1.5 text-xs text-[#f3e6c8] shadow-xl backdrop-blur-sm"
          style={{ left: hoveredInfo.x, top: hoveredInfo.y }}
        >
          <div className="font-bold text-[#f6d98c]">{hoveredInfo.title}</div>
          <div className="text-[11px] text-[#c7d6e6]">{hoveredInfo.subtitle}</div>
        </div>
      )}

      {/* Nautical Coordinate & Zoom Readout Bottom-Right */}
      <div className="pointer-events-none absolute bottom-4 right-4 z-10 hidden items-center gap-2 rounded-md border border-[#c5a059]/45 bg-[#0c1b2e]/85 px-2.5 py-1 font-mono text-[11px] text-[#dfd1b2] shadow-lg backdrop-blur-sm sm:flex">
        <span>{cursorCoords ?? '0°N · 180°E'}</span>
        <span className="h-3 w-px bg-[#c5a059]/35" />
        <span className="text-[#c5a059]">{Math.round(camera.zoom * 100)}%</span>
      </div>

      {/* Map Controls Bottom-Left */}
      <div className="absolute bottom-16 left-4 z-10 flex items-center gap-1 rounded border border-[#c5a059]/60 bg-[#0c1b2e]/90 p-1 text-[11px] text-[#f3e6c8]">
        <button aria-pressed={showLand} title={t('rail.toggle')} onClick={() => setShowLand(!showLand)}
          className="flex items-center gap-1 rounded px-2 py-1 aria-pressed:bg-[#c5a059] aria-pressed:text-[#102136]">
          <TrainFront size={14} />{t('rail.title')}
        </button>
        <button aria-pressed={showBorders} onClick={() => setShowBorders(!showBorders)}
          className="rounded px-2 py-1 aria-pressed:bg-[#c5a059] aria-pressed:text-[#102136]">
          {t('rail.borders')}
        </button>
      </div>
      <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 rounded-md border border-[#c5a059]/65 bg-[#0c1b2e]/90 p-1.5 text-[#f3e6c8] shadow-xl backdrop-blur-md">
        <button
          onClick={() => zoomAtPoint(1.18)}
          className="rounded p-1.5 transition-colors hover:bg-white/10"
          title={t('map.zoomIn')}
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          onClick={() => zoomAtPoint(0.84)}
          className="rounded p-1.5 transition-colors hover:bg-white/10"
          title={t('map.zoomOut')}
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          onClick={resetCamera}
          className="rounded p-1.5 transition-colors hover:bg-white/10"
          title={t('map.resetCamera')}
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <div className="mx-1 h-4 w-px bg-[#c5a059]/40" />
        <div className="hidden items-center gap-1 md:flex">
          <Globe className="h-3.5 w-3.5 text-[#c5a059]" />
          <button
            onClick={() => jumpToRegion(320, 340, 0.88)}
            className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] transition-colors hover:bg-[#c5a059]/25"
          >
            {t('map.regions.europeAtlantic')}
          </button>
          <button
            onClick={() => jumpToRegion(860, 620, 0.88)}
            className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] transition-colors hover:bg-[#c5a059]/25"
          >
            {t('map.regions.indianOcean')}
          </button>
          <button
            onClick={() => jumpToRegion(1620, 520, 0.82)}
            className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] transition-colors hover:bg-[#c5a059]/25"
          >
            {t('map.regions.pacific')}
          </button>
          <button
            onClick={() => jumpToRegion(2420, 460, 0.85)}
            className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] transition-colors hover:bg-[#c5a059]/25"
          >
            {t('map.regions.americasCanal')}
          </button>
        </div>
        <div className="mx-1 h-4 w-px bg-[#c5a059]/40" />
        <button
          onClick={() => setWaypointMode((w) => !w)}
          className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold transition-colors ${
            waypointMode
              ? 'bg-[#5ef2d6] text-[#0d1b2a]'
              : 'bg-white/10 text-[#f3e6c8] hover:bg-white/20'
          }`}
          title={t('map.waypointTitle')}
        >
          <Crosshair className="h-3.5 w-3.5" />
          {waypointMode ? t('map.waypointActive') : t('map.waypointIdle')}
        </button>
        <div className="mx-1 h-4 w-px bg-[#c5a059]/40" />
        <div className="hidden items-center gap-2 px-1 text-[10px] xl:flex">
          <Compass className="h-3.5 w-3.5 text-[#c5a059]" />
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#c0392b]" /> IJN
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#5c6670]" /> KMS
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#1f6aa5]" /> USN
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#2e8b57]" /> RN
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#d97706]" /> USSR
          </span>
        </div>
      </div>
    </div>
  );
};
