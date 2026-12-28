import {
  ChevronDown,
  ChevronUp,
  Compass,
  DoorClosed,
  DoorOpen,
  Download,
  Film,
  Footprints,
  Layers,
  Lightbulb,
  Monitor,
  Moon,
  Smartphone,
  Square,
  Sun,
  Video,
} from 'lucide-react';
import { DOORS, FocusTargetId, ROOMS } from '../blueprint/flatData';
import {
  CeilingMode,
  DroneStatus,
  NavMode,
  QualityMode,
  SunPreset,
} from '../three/FlatSceneController';

interface ControlDockProps {
  navMode: NavMode;
  ceilingMode: CeilingMode;
  sunPreset: SunPreset;
  lightsOn: boolean;
  qualityMode: QualityMode;
  activeRoom: FocusTargetId;
  doorStates: Record<string, boolean>;
  droneStatus: DroneStatus;
  downloadingHtml: boolean;
  downloadingMobileHtml: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavModeChange: (mode: NavMode) => void;
  onCeilingModeChange: (mode: CeilingMode) => void;
  onSunPresetChange: (preset: SunPreset) => void;
  onToggleLights: () => void;
  onQualityModeChange: (mode: QualityMode) => void;
  onFocusRoom: (target: FocusTargetId) => void;
  onToggleAllDoors: () => void;
  onRecordDroneVideo: () => void;
  onDownloadHtml: () => void;
  onDownloadMobileHtml: () => void;
}

export function ControlDock({
  navMode,
  ceilingMode,
  sunPreset,
  lightsOn,
  qualityMode,
  activeRoom,
  doorStates,
  droneStatus,
  downloadingHtml,
  downloadingMobileHtml,
  collapsed,
  onToggleCollapse,
  onNavModeChange,
  onCeilingModeChange,
  onSunPresetChange,
  onToggleLights,
  onQualityModeChange,
  onFocusRoom,
  onToggleAllDoors,
  onRecordDroneVideo,
  onDownloadHtml,
  onDownloadMobileHtml,
}: ControlDockProps) {
  const openCount = Object.values(doorStates).filter(Boolean).length;
  const totalDoors = DOORS.length;
  const allOpen = openCount === totalDoors;
  const dronePct = Math.round(droneStatus.progress * 100);

  return (
    <div
      className={`fixed bottom-3 sm:bottom-4 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center pointer-events-none max-w-[min(1260px,96vw)] w-max transition-transform duration-[260ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
        collapsed ? 'translate-y-[calc(100%-28px)]' : 'translate-y-0'
      }`}
    >
      {/* Attached Collapse / Expand Tab */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Show Controls' : 'Hide Controls'}
        className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-[#fafaf8]/96 border border-b-0 border-slate-900/12 rounded-t-lg shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Unified Horizontal Architectural Control Dock */}
      <div className="pointer-events-auto w-full bg-[#fafaf8]/96 border border-slate-900/12 rounded-xl shadow-[0_14px_38px_rgba(15,23,42,0.18)] px-3 sm:px-3.5 py-2 sm:py-2.5 flex flex-col gap-1.5 sm:gap-2">
        {/* Primary Controls Row (single scrollable bar on narrow mobile screens, wraps gracefully on desktop) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-[92vw] sm:flex-wrap sm:overflow-visible sm:justify-between sm:gap-x-2.5 sm:gap-y-2">
          {/* Navigation Mode: Orbit | Walk | Drone */}
          <div className="flex items-center gap-0.5 bg-slate-900/6 p-0.5 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => onNavModeChange('orbit')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                navMode === 'orbit'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Orbit</span>
            </button>
            <button
              type="button"
              onClick={() => onNavModeChange('walk')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                navMode === 'walk'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Walk</span>
            </button>
            <button
              type="button"
              onClick={() => onNavModeChange(navMode === 'drone' ? 'orbit' : 'drone')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                navMode === 'drone'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Drone</span>
            </button>
          </div>

          <div className="h-5 w-px bg-slate-900/10 shrink-0" aria-hidden="true" />

          {/* Quality Mode: Mobile Lite | HD */}
          <div
            className="flex items-center gap-0.5 bg-slate-900/6 p-0.5 rounded-lg shrink-0"
            role="group"
            aria-label="Graphics quality mode"
          >
            <button
              type="button"
              onClick={() => onQualityModeChange('mobile')}
              aria-pressed={qualityMode === 'mobile'}
              title="Fast Mobile Lite mode — lighter textures, shadows & touch D-pad"
              className={`flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                qualityMode === 'mobile'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mobile</span>
            </button>
            <button
              type="button"
              onClick={() => onQualityModeChange('hd')}
              aria-pressed={qualityMode === 'hd'}
              title="Full HD mode — high-res PBR maps, normal maps & soft shadows"
              className={`flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                qualityMode === 'hd'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
              <span>HD</span>
            </button>
          </div>

          <div className="h-5 w-px bg-slate-900/10 shrink-0" aria-hidden="true" />

          {/* Ceiling Cutaway Mode */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-0.5 bg-slate-900/6 p-0.5 rounded-lg">
              {(
                [
                  { id: 'cutaway', label: 'Cutaway' },
                  { id: 'full', label: 'Full Roof' },
                  { id: 'low', label: 'Section' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onCeilingModeChange(opt.id)}
                  className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                    ceilingMode === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-5 w-px bg-slate-900/10 shrink-0" aria-hidden="true" />

          {/* Interactive Doors Batch Control */}
          <button
            type="button"
            onClick={onToggleAllDoors}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:text-slate-950 bg-slate-900/6 hover:bg-slate-900/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            {allOpen ? (
              <DoorClosed className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
            ) : (
              <DoorOpen className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
            )}
            <span>{allOpen ? 'Close Doors' : 'Open Doors'}</span>
            <span className="font-mono-tabular text-[11px] text-slate-500">
              {openCount}/{totalDoors}
            </span>
          </button>

          <div className="h-5 w-px bg-slate-900/10 shrink-0" aria-hidden="true" />

          {/* Lighting Time + Ceiling Lamps Toggle */}
          <div className="flex items-center gap-1.5 shrink-0">
            {sunPreset === 'evening' ? (
              <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            )}
            <div className="flex items-center gap-0.5 bg-slate-900/6 p-0.5 rounded-lg">
              {(
                [
                  { id: 'morning', label: 'Morning' },
                  { id: 'noon', label: 'Noon' },
                  { id: 'afternoon', label: 'Afternoon' },
                  { id: 'evening', label: 'Evening' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSunPresetChange(opt.id)}
                  className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                    sunPreset === opt.id
                      ? opt.id === 'evening'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleLights}
              aria-pressed={lightsOn}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                lightsOn
                  ? 'bg-amber-500 text-white shadow-xs hover:bg-amber-600'
                  : 'bg-slate-900/6 text-slate-700 hover:bg-slate-900/10'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lightsOn ? 'Lights On' : 'Lights'}</span>
            </button>
          </div>

          <div className="h-5 w-px bg-slate-900/10 shrink-0" aria-hidden="true" />

          {/* Export Actions: Save Drone Video, Mobile Lite HTML, & Full HD HTML */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRecordDroneVideo}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                droneStatus.recording
                  ? 'bg-rose-600 text-white hover:bg-rose-700 shadow-xs'
                  : 'bg-slate-900 text-white hover:bg-slate-800 shadow-xs'
              }`}
            >
              {droneStatus.recording ? (
                <>
                  <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                  <span className="font-mono-tabular">Stop &amp; Save · {dronePct}%</span>
                </>
              ) : (
                <>
                  <Video className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Drone Video</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onDownloadMobileHtml}
              disabled={downloadingMobileHtml}
              title="Download ultra-lightweight Mobile Lite HTML file for phones and tablets"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-900 hover:text-emerald-950 bg-emerald-600/12 hover:bg-emerald-600/20 disabled:opacity-55 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>{downloadingMobileHtml ? 'Saving…' : 'Mobile HTML'}</span>
            </button>

            <button
              type="button"
              onClick={onDownloadHtml}
              disabled={downloadingHtml}
              title="Download full HD standalone HTML file"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:text-slate-950 bg-slate-900/6 hover:bg-slate-900/10 disabled:opacity-55 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              <Download className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
              <span>{downloadingHtml ? 'Saving…' : 'HD HTML'}</span>
            </button>
          </div>
        </div>

        {/* Hairline Separator */}
        <div className="h-px w-full bg-slate-900/8" aria-hidden="true" />

        {/* Room Focus Camera Presets Strip */}
        <div
          className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[92vw]"
          role="tablist"
          aria-label="Room camera focus presets"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeRoom === 'overview'}
            onClick={() => onFocusRoom('overview')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
              activeRoom === 'overview'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/6'
            }`}
          >
            Overview
          </button>

          {ROOMS.map((room) => {
            const isActive = activeRoom === room.id;
            return (
              <button
                key={room.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onFocusRoom(room.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                  isActive
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/6'
                }`}
              >
                {room.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
