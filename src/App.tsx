import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DOORS, FLAT_META, FocusTargetId, ROOMS } from './blueprint/flatData';
import { ControlDock } from './components/ControlDock';
import {
  CeilingMode,
  detectRecommendedQuality,
  DroneStatus,
  FlatSceneController,
  HoveredDoorInfo,
  NavMode,
  QualityMode,
  SunPreset,
} from './three/FlatSceneController';
import { downloadStandaloneHtml } from './utils/exportHtml';

type PadDir = 'up' | 'down' | 'left' | 'right';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<FlatSceneController | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const activePadDirsRef = useRef<Set<PadDir>>(new Set());
  const mountedQualityOnceRef = useRef(false);

  const [qualityMode, setQualityMode] = useState<QualityMode>(() => detectRecommendedQuality());
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const [navMode, setNavMode] = useState<NavMode>('orbit');
  const [ceilingMode, setCeilingMode] = useState<CeilingMode>('cutaway');
  const [sunPreset, setSunPreset] = useState<SunPreset>('morning');
  const [lightsOn, setLightsOn] = useState(false);
  const [activeRoom, setActiveRoom] = useState<FocusTargetId>('overview');
  const [doorStates, setDoorStates] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(DOORS.map((d) => [d.id, false])),
  );
  const [hoveredDoor, setHoveredDoor] = useState<HoveredDoorInfo | null>(null);
  const [droneStatus, setDroneStatus] = useState<DroneStatus>({
    active: false,
    recording: false,
    progress: 0,
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [downloadingHtml, setDownloadingHtml] = useState(false);
  const [downloadingMobileHtml, setDownloadingMobileHtml] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs to preserve lighting & roof selection smoothly when switching between Mobile & HD
  const ceilingModeRef = useRef<CeilingMode>(ceilingMode);
  const sunPresetRef = useRef<SunPreset>(sunPreset);
  const lightsOnRef = useRef<boolean>(lightsOn);
  ceilingModeRef.current = ceilingMode;
  sunPresetRef.current = sunPreset;
  lightsOnRef.current = lightsOn;

  useEffect(() => {
    const coarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
    setIsTouchDevice(Boolean(coarse));
  }, []);

  const showStatusMessage = useCallback((msg: string | null, persist = false) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    setStatusMessage(msg);
    if (msg && !persist) {
      statusTimerRef.current = window.setTimeout(() => {
        setStatusMessage(null);
        statusTimerRef.current = null;
      }, 4600);
    }
  }, []);

  const syncVirtualMove = useCallback(() => {
    const dirs = activePadDirsRef.current;
    const forward = (dirs.has('up') ? 1 : 0) - (dirs.has('down') ? 1 : 0);
    const strafe = (dirs.has('right') ? 1 : 0) - (dirs.has('left') ? 1 : 0);
    controllerRef.current?.setVirtualMove(forward, strafe);
  }, []);

  const handlePadPress = useCallback(
    (dir: PadDir, pressed: boolean) => {
      if (pressed) {
        activePadDirsRef.current.add(dir);
      } else {
        activePadDirsRef.current.delete(dir);
      }
      syncVirtualMove();
    },
    [syncVirtualMove],
  );

  const clearVirtualMove = useCallback(() => {
    if (activePadDirsRef.current.size > 0) {
      activePadDirsRef.current.clear();
      controllerRef.current?.setVirtualMove(0, 0);
    }
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    try {
      setWebglError(null);
      const controller = new FlatSceneController(
        mount,
        {
          onDoorsChange: (states) => setDoorStates(states),
          onHoverDoor: (info) => setHoveredDoor(info),
          onActiveRoomChange: (roomId) => setActiveRoom(roomId),
          onCeilingModeChange: (mode) => setCeilingMode(mode),
          onNavModeChange: (mode) => setNavMode(mode),
          onDroneStatusChange: (status) => setDroneStatus(status),
          onStatusMessage: (msg) =>
            showStatusMessage(msg, Boolean(msg && msg.startsWith('Recording'))),
          onLightsChange: (on) => setLightsOn(on),
          onContextLost: (lost) =>
            setWebglError(
              lost ? 'WebGL graphics context was interrupted. Restoring viewport…' : null,
            ),
        },
        qualityMode,
      );
      controllerRef.current = controller;

      // Preserve user's chosen roof/lighting preset when toggling between Mobile and HD
      if (mountedQualityOnceRef.current) {
        setNavMode('orbit');
        setActiveRoom('overview');
        setHoveredDoor(null);
        setDroneStatus({ active: false, recording: false, progress: 0 });
        setDoorStates(Object.fromEntries(DOORS.map((d) => [d.id, false])));
        activePadDirsRef.current.clear();

        if (ceilingModeRef.current !== 'cutaway') {
          controller.setCeilingMode(ceilingModeRef.current);
        }
        if (sunPresetRef.current !== 'morning') {
          controller.setSunPreset(sunPresetRef.current);
        }
        if (lightsOnRef.current !== (sunPresetRef.current === 'evening')) {
          controller.setLightsOn(lightsOnRef.current);
        }

        showStatusMessage(
          qualityMode === 'mobile'
            ? 'Mobile Lite mode active — lighter textures, shadows & smooth touch walk.'
            : 'HD mode active — full-resolution PBR maps, normal maps & soft shadows.',
        );
      } else {
        mountedQualityOnceRef.current = true;
      }

      return () => {
        if (statusTimerRef.current !== null) {
          window.clearTimeout(statusTimerRef.current);
        }
        activePadDirsRef.current.clear();
        controller.dispose();
        controllerRef.current = null;
      };
    } catch {
      setWebglError(
        '3D WebGL rendering is not available in this browser context. Please enable hardware acceleration and reload.',
      );
    }
  }, [qualityMode, showStatusMessage]);

  useEffect(() => {
    if (navMode !== 'walk') {
      clearVirtualMove();
    }
  }, [navMode, clearVirtualMove]);

  useEffect(() => {
    window.addEventListener('blur', clearVirtualMove);
    return () => window.removeEventListener('blur', clearVirtualMove);
  }, [clearVirtualMove]);

  // Keyboard shortcut 'H' to toggle Zen/Collapsed HUD
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'KeyH' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setHudCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleNavModeChange = useCallback((mode: NavMode) => {
    setNavMode(mode);
    controllerRef.current?.setNavMode(mode);
  }, []);

  const handleCeilingModeChange = useCallback((mode: CeilingMode) => {
    setCeilingMode(mode);
    controllerRef.current?.setCeilingMode(mode);
  }, []);

  const handleSunPresetChange = useCallback((preset: SunPreset) => {
    setSunPreset(preset);
    controllerRef.current?.setSunPreset(preset);
  }, []);

  const handleToggleLights = useCallback(() => {
    setLightsOn((prev) => {
      const next = !prev;
      controllerRef.current?.setLightsOn(next);
      return next;
    });
  }, []);

  const handleQualityModeChange = useCallback((mode: QualityMode) => {
    setQualityMode((prev) => (prev === mode ? prev : mode));
  }, []);

  const handleFocusRoom = useCallback((target: FocusTargetId) => {
    setActiveRoom(target);
    controllerRef.current?.focusRoom(target);
  }, []);

  const handleToggleAllDoors = useCallback(() => {
    const allOpen = Object.values(doorStates).every(Boolean);
    controllerRef.current?.setAllDoorsOpen(!allOpen);
  }, [doorStates]);

  const handleRecordDroneVideo = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    if (droneStatus.recording) {
      ctrl.stopDroneTour();
    } else {
      ctrl.startDroneTour(true);
    }
  }, [droneStatus.recording]);

  const handleDownloadHtml = useCallback(async () => {
    if (downloadingHtml) return;
    setDownloadingHtml(true);
    const result = await downloadStandaloneHtml('hd');
    setDownloadingHtml(false);
    showStatusMessage(result.message);
  }, [downloadingHtml, showStatusMessage]);

  const handleDownloadMobileHtml = useCallback(async () => {
    if (downloadingMobileHtml) return;
    setDownloadingMobileHtml(true);
    const result = await downloadStandaloneHtml('mobile');
    setDownloadingMobileHtml(false);
    showStatusMessage(result.message);
  }, [downloadingMobileHtml, showStatusMessage]);

  const activeRoomSpec =
    activeRoom === 'overview' ? null : ROOMS.find((r) => r.id === activeRoom) ?? null;
  const isEvening = sunPreset === 'evening';
  const dronePct = Math.round(droneStatus.progress * 100);
  const showTouchDpad =
    !webglError && navMode === 'walk' && (qualityMode === 'mobile' || isTouchDevice);

  const showBanner =
    !webglError &&
    (Boolean(statusMessage) ||
      Boolean(hoveredDoor) ||
      droneStatus.active ||
      (navMode === 'walk' && !hudCollapsed));

  return (
    <main className="relative w-screen h-screen overflow-hidden select-none bg-[#dce7f2]">
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 w-full h-full touch-none"
        aria-label="Interactive 3D furnished architectural model of the apartment flat"
      />

      {/* Minimal Top-Left Architectural Title & Unboxed Spec Readout */}
      <header className="fixed top-4 left-4 sm:top-5 sm:left-6 z-10 pointer-events-none max-w-[min(480px,88vw)]">
        <div className="flex items-center gap-2">
          <h1
            className={`font-display text-lg sm:text-xl font-semibold tracking-tight leading-tight transition-colors ${
              isEvening ? 'text-slate-100' : 'text-slate-900'
            }`}
          >
            Flat Blueprint 3D
          </h1>
          {qualityMode === 'mobile' && (
            <span className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-700/90 text-white">
              Mobile Lite
            </span>
          )}
        </div>
        <div
          className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs transition-colors ${
            isEvening ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          <span className="font-mono-tabular">{FLAT_META.netAreaSqFt} sq ft</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{FLAT_META.ceilingHeight} ft ceiling</span>
          <span aria-hidden="true">·</span>
          <span>10 rooms</span>
          <span aria-hidden="true">·</span>
          <span>30 furnished items</span>
        </div>

        {activeRoomSpec && (
          <div className="mt-2 inline-flex items-center gap-2 bg-[#fafaf8]/94 border border-slate-900/12 rounded-md px-2.5 py-1 text-xs text-slate-800 shadow-xs">
            <span className="font-medium">{activeRoomSpec.label}</span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-slate-600">
              {activeRoomSpec.dimensionsText}
            </span>
          </div>
        )}
      </header>

      {/* Mobile Touch Walk D-Pad (shown in Walk mode on phones or Mobile Lite mode) */}
      {showTouchDpad && (
        <div
          className={`fixed left-4 z-20 transition-all duration-200 ${
            hudCollapsed ? 'bottom-14' : 'bottom-[136px] sm:bottom-[152px]'
          }`}
          role="group"
          aria-label="Walk movement pad"
        >
          <div className="grid grid-cols-3 gap-1.5 bg-[#fafaf8]/92 border border-slate-900/14 rounded-xl p-1.5 shadow-md">
            <div />
            <button
              type="button"
              aria-label="Walk forward"
              onPointerDown={(e) => {
                e.preventDefault();
                handlePadPress('up', true);
              }}
              onPointerUp={() => handlePadPress('up', false)}
              onPointerCancel={() => handlePadPress('up', false)}
              onPointerLeave={() => handlePadPress('up', false)}
              className="touch-none select-none w-11 h-11 flex items-center justify-center rounded-lg bg-slate-900/8 active:bg-blue-700 active:text-white text-slate-800 transition-colors cursor-pointer"
            >
              <ArrowUp className="w-5 h-5" aria-hidden="true" />
            </button>
            <div />

            <button
              type="button"
              aria-label="Step left"
              onPointerDown={(e) => {
                e.preventDefault();
                handlePadPress('left', true);
              }}
              onPointerUp={() => handlePadPress('left', false)}
              onPointerCancel={() => handlePadPress('left', false)}
              onPointerLeave={() => handlePadPress('left', false)}
              className="touch-none select-none w-11 h-11 flex items-center justify-center rounded-lg bg-slate-900/8 active:bg-blue-700 active:text-white text-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Walk backward"
              onPointerDown={(e) => {
                e.preventDefault();
                handlePadPress('down', true);
              }}
              onPointerUp={() => handlePadPress('down', false)}
              onPointerCancel={() => handlePadPress('down', false)}
              onPointerLeave={() => handlePadPress('down', false)}
              className="touch-none select-none w-11 h-11 flex items-center justify-center rounded-lg bg-slate-900/8 active:bg-blue-700 active:text-white text-slate-800 transition-colors cursor-pointer"
            >
              <ArrowDown className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Step right"
              onPointerDown={(e) => {
                e.preventDefault();
                handlePadPress('right', true);
              }}
              onPointerUp={() => handlePadPress('right', false)}
              onPointerCancel={() => handlePadPress('right', false)}
              onPointerLeave={() => handlePadPress('right', false)}
              className="touch-none select-none w-11 h-11 flex items-center justify-center rounded-lg bg-slate-900/8 active:bg-blue-700 active:text-white text-slate-800 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Subtle Contextual Interaction & Drone Flight Status Banner above Bottom Dock */}
      {showBanner && (
        <div
          className={`fixed left-1/2 z-10 -translate-x-1/2 pointer-events-none max-w-[94vw] transition-all duration-200 ${
            hudCollapsed ? 'bottom-12' : 'bottom-[136px] sm:bottom-[144px]'
          }`}
        >
          <div className="bg-slate-900/92 text-white text-xs px-3.5 py-1.5 rounded-lg shadow-sm whitespace-nowrap overflow-hidden text-ellipsis flex flex-col gap-1">
            {hoveredDoor ? (
              <span>
                Click to {hoveredDoor.isOpen ? 'close' : 'open'}{' '}
                <strong className="font-medium">{hoveredDoor.label}</strong>
              </span>
            ) : droneStatus.active ? (
              <>
                <div className="flex items-center gap-2">
                  <span>
                    {droneStatus.recording
                      ? 'Recording clean 3D drone video'
                      : 'Full-house drone tour'}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-tabular text-slate-200">{dronePct}%</span>
                  {activeRoomSpec && (
                    <>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-200">{activeRoomSpec.shortLabel}</span>
                    </>
                  )}
                  <span className="text-slate-400 hidden sm:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-400 hidden sm:inline">Esc to exit</span>
                </div>
                <div className="h-0.5 w-full bg-white/15 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-100 ${
                      droneStatus.recording ? 'bg-rose-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${dronePct}%` }}
                  />
                </div>
              </>
            ) : statusMessage ? (
              <span>{statusMessage}</span>
            ) : showTouchDpad ? (
              <span>Use pad to walk · Drag screen to look · Tap any door</span>
            ) : (
              <span>
                WASD / Arrows to walk · Drag to look · Click any door to open or close
              </span>
            )}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Studio Control Dock */}
      {!webglError && (
        <ControlDock
          navMode={navMode}
          ceilingMode={ceilingMode}
          sunPreset={sunPreset}
          lightsOn={lightsOn}
          qualityMode={qualityMode}
          activeRoom={activeRoom}
          doorStates={doorStates}
          droneStatus={droneStatus}
          downloadingHtml={downloadingHtml}
          downloadingMobileHtml={downloadingMobileHtml}
          collapsed={hudCollapsed}
          onToggleCollapse={() => setHudCollapsed((prev) => !prev)}
          onNavModeChange={handleNavModeChange}
          onCeilingModeChange={handleCeilingModeChange}
          onSunPresetChange={handleSunPresetChange}
          onToggleLights={handleToggleLights}
          onQualityModeChange={handleQualityModeChange}
          onFocusRoom={handleFocusRoom}
          onToggleAllDoors={handleToggleAllDoors}
          onRecordDroneVideo={handleRecordDroneVideo}
          onDownloadHtml={handleDownloadHtml}
          onDownloadMobileHtml={handleDownloadMobileHtml}
        />
      )}

      {/* Graceful WebGL Fallback Surface */}
      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#eef3f7] p-6">
          <div className="max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-center">
            <h2 className="font-display text-base font-semibold text-slate-900">
              3D Viewport Unavailable
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{webglError}</p>
          </div>
        </div>
      )}
    </main>
  );
}
