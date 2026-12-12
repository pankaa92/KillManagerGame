import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  Flame,
  Gauge,
  Hand,
  HelpCircle,
  KeyRound,
  Lock,
  MapPin,
  Pause,
  Plus,
  RotateCw,
  Shield,
  ShieldAlert,
  Skull,
  Swords,
  Unlock,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { HUDState, WeaponSlotId } from '../game/types';

interface GameHUDProps {
  hud: HUDState;
  largeMarkers?: boolean;
  onPause: () => void;
  onInteract: () => void;
  onFire: () => void;
  onReload: () => void;
  onMelee: () => void;
  onHeavyPunch: () => void;
  onBlockToggle: () => void;
  onGrabSlam: () => void;
  onFinisher: () => void;
  onToggleLockOn: () => void;
  onDodge: () => void;
  onToggleCover: () => void;
  onSelectWeapon: (slot: WeaponSlotId) => void;
  onToggleViewMode: () => void;
}

function formatFloorLabel(floor: number): string {
  if (floor === 0) return 'B1 · Parking';
  if (floor === 1) return 'F1 · Lobby';
  if (floor === 5) return 'F5 · Office';
  if (floor === 10) return 'F10 · Wing';
  if (floor === 15) return 'F15 · Vault';
  if (floor === 19) return 'F19 · Exec';
  if (floor === 20) return 'F20 · Rooftop';
  return `F${floor} · Tower`;
}

function formatShortFloor(floor: number): string {
  if (floor === 0) return 'B1';
  return `F${String(floor).padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  largeMarkers = false,
  onPause,
  onInteract,
  onFire,
  onReload,
  onMelee,
  onHeavyPunch,
  onBlockToggle,
  onGrabSlam,
  onFinisher,
  onToggleLockOn,
  onDodge,
  onToggleCover,
  onSelectWeapon,
  onToggleViewMode,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setGuideOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const playerBlip = hud.minimapBlips.find((b) => b.kind === 'player');
  const objectiveBlip = hud.minimapBlips.find((b) => b.kind === 'objective');
  const facingDeg = -(hud.camYaw * 180) / Math.PI;
  const isDanger = hud.suspicion > 50 || hud.isDetected;
  const hpPct = Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100));
  const stmPct = Math.max(0, Math.min(100, hud.stamina));

  const crosshairGapPx =
    hud.activeWeapon === 'knife'
      ? 3
      : Math.max(
          2,
          Math.round(
            (hud.isAiming ? 3 : hud.isCrouching ? 4 : 6) + hud.crosshairSpread * 11,
          ),
        );
  const tickLenPx = hud.isAiming ? 6 : 8;

  const keycardBadge =
    hud.keycardLevel >= 3
      ? { label: 'EXEC', cls: 'bg-rose-500/20 border-rose-400/50 text-rose-300' }
      : hud.keycardLevel === 2
        ? { label: 'L2', cls: 'bg-sky-500/20 border-sky-400/50 text-sky-300' }
        : hud.keycardLevel === 1
          ? { label: 'L1', cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300' }
          : { label: 'NONE', cls: 'bg-zinc-900 border-white/10 text-zinc-400' };

  const weaponSlots: Array<{
    id: WeaponSlotId;
    keyNum: string;
    name: string;
    tag: string;
  }> = [
    {
      id: 'rifle',
      keyNum: '1',
      name: 'M4A4-Pulse',
      tag: `${hud.rifleAmmoInMag}/${hud.rifleAmmoReserve}`,
    },
    {
      id: 'pistol',
      keyNum: '2',
      name: 'USP-S Tactical',
      tag: `${hud.pistolAmmoInMag}/${hud.pistolAmmoReserve}`,
    },
    {
      id: 'knife',
      keyNum: '3',
      name: 'Combat Knife',
      tag: '+16% SPD',
    },
  ];

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 md:p-4 select-none">
      {/* DAMAGE EDGE FLASH OVERLAY */}
      {hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none z-0 border-[10px] border-rose-600/80"
          style={{
            opacity: Math.min(0.85, hud.damageFlash),
            boxShadow: 'inset 0 0 90px rgba(225, 29, 72, 0.75)',
          }}
        />
      )}

      {/* COUNTER-STRIKE CROSSHAIR (M1-M4) OR LOCK-ON DIAMOND RETICLE (FINAL BOSS BRAWL) */}
      {!hud.inVehicle && !hud.elevatorRide && !hud.meleeBrawlMode && (
        <div
          className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10"
          style={{ left: `${hud.aimScreenX}%`, top: `${hud.aimScreenY}%` }}
        >
          <div className="relative w-16 h-16 flex items-center justify-center">
            {/* Top Tick */}
            <span
              className="absolute left-1/2 -translate-x-1/2 w-[2px] bg-[#4ade80] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
              style={{
                height: `${tickLenPx}px`,
                bottom: `calc(50% + ${crosshairGapPx}px)`,
              }}
            />
            {/* Bottom Tick */}
            <span
              className="absolute left-1/2 -translate-x-1/2 w-[2px] bg-[#4ade80] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
              style={{
                height: `${tickLenPx}px`,
                top: `calc(50% + ${crosshairGapPx}px)`,
              }}
            />
            {/* Left Tick */}
            <span
              className="absolute top-1/2 -translate-y-1/2 h-[2px] bg-[#4ade80] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
              style={{
                width: `${tickLenPx}px`,
                right: `calc(50% + ${crosshairGapPx}px)`,
              }}
            />
            {/* Right Tick */}
            <span
              className="absolute top-1/2 -translate-y-1/2 h-[2px] bg-[#4ade80] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
              style={{
                width: `${tickLenPx}px`,
                left: `calc(50% + ${crosshairGapPx}px)`,
              }}
            />
            {/* Center Micro-Dot */}
            <span className="w-[2px] h-[2px] bg-[#4ade80]" />

            {/* CS Hitmarker X */}
            {hud.hitmarkerActive && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="absolute w-4 h-[2px] bg-rose-400 rotate-45" />
                <span className="absolute w-4 h-[2px] bg-rose-400 -rotate-45" />
              </div>
            )}
          </div>
        </div>
      )}

      {hud.meleeBrawlMode && !hud.elevatorRide && hud.isLockedOn && hud.bossTargetScreen?.visible && (
        <div
          className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10"
          style={{
            left: `${hud.bossTargetScreen.x}%`,
            top: `${hud.bossTargetScreen.y}%`,
          }}
        >
          <div className="relative w-11 h-11 flex items-center justify-center">
            <span
              className={`w-7 h-7 rotate-45 border-2 ${
                hud.finisherReady
                  ? 'border-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.75)]'
                  : 'border-rose-400/85 shadow-[0_0_8px_rgba(244,63,94,0.55)]'
              }`}
            />
            <span className="absolute w-1.5 h-1.5 rounded-full bg-amber-300" />
            {hud.hitmarkerActive && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="absolute w-5 h-[2px] bg-amber-300 rotate-45" />
                <span className="absolute w-5 h-[2px] bg-amber-300 -rotate-45" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTLE POINTER-LOCK HINT IN FPS MODE WHEN UNLOCKED */}
      {hud.viewMode === 'fps' && !hud.pointerLocked && !hud.inVehicle && !hud.elevatorRide && (
        <div className="fixed top-[54%] left-1/2 -translate-x-1/2 pointer-events-none z-10">
          <div className="px-2.5 py-1 rounded bg-[#090d16]/88 border border-white/15 text-[11px] font-medium text-zinc-200 shadow-lg">
            Click viewport for Counter-Strike mouse aim · <span className="text-sky-300 font-semibold">[P]</span> TPS
          </div>
        </div>
      )}

      {/* CINEMATIC ELEVATOR SEQUENCE OVERLAY */}
      {hud.elevatorRide && (
        <div className="fixed inset-x-0 top-1/4 flex justify-center pointer-events-none z-20 px-4">
          <div className="bg-[#080b12]/95 border border-emerald-400/50 rounded-xl px-7 py-5 shadow-2xl text-center space-y-2 min-w-[260px]">
            <div className="text-[10px] font-bold tracking-[0.25em] uppercase text-emerald-400">
              ApexCore Glass Shaft Express
            </div>
            <div className="flex items-center justify-center gap-4">
              <span className="font-mono-tabular text-sm text-zinc-400">
                {formatShortFloor(hud.elevatorRide.fromFloor)}
              </span>
              <span className="text-zinc-600">&rarr;</span>
              <span className="font-mono-tabular text-4xl font-bold text-white tracking-tight">
                {formatShortFloor(hud.elevatorRide.currentDisplayFloor)}
              </span>
              <span className="text-zinc-600">&rarr;</span>
              <span className="font-mono-tabular text-sm text-amber-300 font-bold">
                {formatShortFloor(hud.elevatorRide.toFloor)}
              </span>
            </div>
            <div className="text-xs text-zinc-300">
              Destination: <strong className="text-white">{formatFloorLabel(hud.elevatorRide.toFloor)}</strong>
            </div>
          </div>
        </div>
      )}

      {/* TOP ROW: CS Radar (Left) | CS Match Banner (Center) | Controls & Kill Feed (Right) */}
      <div className="flex items-start justify-between gap-3">
        {/* TOP-LEFT: CS Tactical Circular Radar + GPS Turn-by-Turn Strip + Active Objective */}
        <div className="flex flex-col gap-2 w-60 sm:w-64 pointer-events-auto">
          <div className="flex items-center gap-2.5 bg-[#090d14]/92 border border-white/15 rounded-xl p-2 shadow-xl">
            {/* Circular CS Radar Viewport */}
            <div className="relative w-24 h-24 rounded-full bg-[#06090f] border-2 border-sky-400/35 overflow-hidden shrink-0">
              <svg viewBox="-28 -28 56 56" className="w-full h-full">
                {/* Tower Footprint */}
                <rect
                  x="-14"
                  y="-14"
                  width="28"
                  height="26"
                  fill={hud.currentFloor === 0 ? '#111827' : '#131d2e'}
                  stroke="#64748b"
                  strokeWidth="0.9"
                />
                {/* Main Corridors */}
                <rect x="-3.1" y="-13.6" width="3.0" height="25.2" fill="#1e293b" />
                <rect x="2.7" y="-13.6" width="3.0" height="25.2" fill="#1e293b" />
                <rect x="-13.6" y="4.7" width="27.2" height="3.0" fill="#1e293b" />
                <rect x="-13.6" y="-10.3" width="27.2" height="3.0" fill="#1e293b" />

                {/* Dashed Path Line */}
                {playerBlip && objectiveBlip && (
                  <line
                    x1={playerBlip.x}
                    y1={playerBlip.z}
                    x2={objectiveBlip.x}
                    y2={objectiveBlip.z}
                    stroke="#facc15"
                    strokeWidth="1.2"
                    strokeDasharray="2.0 1.6"
                    opacity="0.9"
                  />
                )}

                {hud.minimapBlips.map((b, idx) => {
                  if (b.kind === 'elevator') {
                    return (
                      <g key={idx} transform={`translate(${b.x}, ${b.z})`}>
                        <rect x="-2.4" y="-2.4" width="4.8" height="4.8" rx="0.8" fill="#22c55e" />
                        <text x="0" y="1.4" textAnchor="middle" fontSize="3.8" fontWeight="bold" fill="#052e16">
                          L
                        </text>
                      </g>
                    );
                  }
                  if (b.kind === 'stairs') {
                    return (
                      <g key={idx} transform={`translate(${b.x}, ${b.z})`}>
                        <rect x="-2.1" y="-2.1" width="4.2" height="4.2" rx="0.8" fill="#38bdf8" />
                        <text x="0" y="1.35" textAnchor="middle" fontSize="3.4" fontWeight="bold" fill="#082f49">
                          S
                        </text>
                      </g>
                    );
                  }
                  if (b.kind === 'reception') {
                    return (
                      <g key={idx} transform={`translate(${b.x}, ${b.z})`}>
                        <rect x="-2.0" y="-2.0" width="4.0" height="4.0" rx="0.8" fill="#e2e8f0" />
                        <text x="0" y="1.3" textAnchor="middle" fontSize="3.3" fontWeight="bold" fill="#0f172a">
                          R
                        </text>
                      </g>
                    );
                  }
                  if (b.kind === 'objective') {
                    const s = largeMarkers ? 1.45 : 1.0;
                    return (
                      <g key={idx} transform={`translate(${b.x}, ${b.z}) scale(${s})`}>
                        <polygon points="0,-3.2 3.2,0 0,3.2 -3.2,0" fill="#facc15" stroke="#422006" strokeWidth="0.5" />
                      </g>
                    );
                  }
                  if (b.kind === 'player') {
                    return (
                      <g key={idx} transform={`translate(${b.x}, ${b.z}) rotate(${facingDeg})`}>
                        <polygon points="0,-4.4 3.1,3.0 0,1.4 -3.1,3.0" fill="#38bdf8" stroke="#082f49" strokeWidth="0.5" />
                      </g>
                    );
                  }
                  if (b.kind === 'boss') {
                    return (
                      <g key={idx} transform={`translate(${b.x}, ${b.z})`}>
                        <polygon points="0,-3.3 3.3,0 0,3.3 -3.3,0" fill="#f43f5e" stroke="#ffffff" strokeWidth="0.6" />
                      </g>
                    );
                  }
                  if (b.kind === 'pickup') {
                    return <rect key={idx} x={b.x - 1.3} y={b.z - 1.3} width="2.6" height="2.6" fill="#4ade80" rx="0.5" />;
                  }
                  return <circle key={idx} cx={b.x} cy={b.z} r={1.85} fill="#ef4444" />;
                })}
              </svg>
            </div>

            {/* GPS Turn-by-Turn Callout */}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-300">
                <span>{formatFloorLabel(hud.currentFloor)}</span>
                <span className="font-mono-tabular text-amber-300">{hud.navDistanceMeters}m</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-6 h-6 rounded bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                  <ArrowUp
                    className="w-3.5 h-3.5 text-amber-300 transition-transform duration-100"
                    style={{ transform: `rotate(${hud.navAngleDeg}deg)` }}
                  />
                </div>
                <span className="font-display text-xs font-bold text-white truncate">
                  {hud.navDirectionText}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-zinc-400 truncate">
                <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">{hud.navLandmarkHint}</span>
              </div>
            </div>
          </div>

          {/* Concise Mission Objective Strip */}
          <div className="bg-[#090d14]/92 border border-white/12 rounded-lg px-3 py-2 shadow-lg">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <span>OP 0{hud.missionNumber} · {hud.missionTitle}</span>
              <span className="font-mono-tabular text-zinc-400">
                {hud.stepIndex + 1}/{hud.totalSteps}
              </span>
            </div>
            <div className="text-xs font-semibold text-white mt-0.5 leading-snug">
              {hud.objectiveTitle}
            </div>
          </div>
        </div>

        {/* TOP-RIGHT: View Toggle, Guide, Pause + CS Kill Feed */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#090d14]/92 border border-white/12 rounded-lg text-xs text-zinc-300 shadow-lg">
              <span className="font-mono-tabular font-semibold text-white">{hud.clockLabel}</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="capitalize text-zinc-300">{hud.weather}</span>
            </div>

            {hud.meleeBrawlMode ? (
              <button
                type="button"
                onClick={onToggleLockOn}
                title="Toggle Target Lock-On (R)"
                className={`flex items-center gap-1 px-2.5 py-1.5 border rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-lg ${
                  hud.isLockedOn
                    ? 'bg-rose-950/90 border-rose-400/50 text-rose-200 hover:bg-rose-900/90'
                    : 'bg-[#090d14]/92 border-white/15 text-zinc-300 hover:bg-[#141c2c]'
                }`}
              >
                {hud.isLockedOn ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                <span>{hud.isLockedOn ? 'LOCKED [R]' : 'FREE [R]'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleViewMode}
                title="Toggle First-Person CS / Third-Person (P)"
                className="flex items-center gap-1 px-2.5 py-1.5 bg-[#090d14]/92 border border-sky-400/35 rounded-lg text-xs font-semibold text-sky-300 hover:bg-[#141c2c] transition-colors cursor-pointer shadow-lg"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{hud.viewMode === 'fps' ? 'FPS' : 'TPS'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              title="Open Tactical Field Guide (Tab)"
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[#090d14]/92 border border-white/12 rounded-lg text-xs font-semibold text-amber-300 hover:bg-[#171d2c] transition-colors cursor-pointer shadow-lg"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Guide</span>
            </button>

            <button
              type="button"
              onClick={onPause}
              title="Pause Menu (Esc)"
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[#090d14]/92 border border-white/12 rounded-lg text-xs font-semibold text-zinc-200 hover:bg-[#171d2c] transition-colors cursor-pointer shadow-lg"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </button>
          </div>

          {/* Counter-Strike Kill Feed */}
          {hud.killFeed.length > 0 && (
            <div className="flex flex-col items-end gap-1 pointer-events-none">
              {hud.killFeed.map((kf) => (
                <div
                  key={kf.id}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-[#090d14]/90 border border-rose-500/45 rounded text-[11px] font-semibold shadow-lg"
                >
                  <span className="text-sky-300">{kf.killer}</span>
                  <span className="text-zinc-400 text-[10px]">[{kf.weapon}]</span>
                  {kf.headshot && (
                    <Crosshair className="w-3 h-3 text-rose-400 shrink-0" aria-label="Headshot" />
                  )}
                  <span className="text-amber-300">{kf.victim}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TOP-CENTER: CS Round / Sector Header + Boss Bar + Toasts */}
      <div className="fixed top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none max-w-md w-full px-3 z-20">
        {/* Counter-Strike Match Header */}
        <div className="flex items-center bg-[#090d14]/92 border border-white/15 rounded-lg overflow-hidden shadow-xl">
          <div className="px-3 py-1.5 bg-sky-500/15 border-r border-white/10 text-center">
            <div className="text-[9px] font-bold tracking-wider uppercase text-sky-300">SUPRITI</div>
            <div className="font-mono-tabular text-sm font-bold text-white leading-tight">
              {hud.enemiesDefeated} KO
            </div>
          </div>

          <div className="px-4 py-1.5 text-center min-w-[78px]">
            <div className="font-mono-tabular text-sm font-bold text-amber-300 leading-tight">
              {formatShortFloor(hud.currentFloor)}
            </div>
            <div className="text-[9px] uppercase tracking-wider text-zinc-400">
              OP 0{hud.missionNumber}
            </div>
          </div>

          <div className="px-3 py-1.5 bg-amber-500/15 border-l border-white/10 text-center">
            <div className="text-[9px] font-bold tracking-wider uppercase text-amber-300">HOSTILES</div>
            <div className="font-mono-tabular text-sm font-bold text-white leading-tight">
              {hud.floorHostilesRemaining}
            </div>
          </div>
        </div>

        {hud.boss && (
          <div className="w-full bg-[#10090e]/95 border border-rose-500/50 rounded-xl px-4 py-2.5 shadow-2xl space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Skull className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="font-display font-bold text-white truncate">{hud.boss.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[10px] font-bold text-rose-300">
                  PHASE {hud.boss.phase}
                </span>
                <span className="font-mono-tabular text-xs font-bold text-rose-200">
                  {Math.max(0, Math.round(hud.boss.hp))}/{hud.boss.maxHp}
                </span>
              </div>
            </div>
            <div className="h-2.5 bg-zinc-900 rounded-sm overflow-hidden border border-white/10">
              <div
                className="h-full bg-gradient-to-r from-rose-600 to-amber-400 transition-all duration-100"
                style={{ width: `${Math.max(0, Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100))}%` }}
              />
            </div>

            {hud.boss.stamina !== undefined && hud.boss.maxStamina !== undefined && (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span
                    className={
                      hud.boss.postureState === 'staggered'
                        ? 'text-amber-300 font-bold'
                        : hud.boss.postureState === 'blocking'
                          ? 'text-sky-300'
                          : hud.boss.postureState === 'enraged'
                            ? 'text-rose-300'
                            : 'text-zinc-400'
                    }
                  >
                    {hud.boss.postureState === 'staggered'
                      ? 'STAGGERED — PRESS [E] FINISHER'
                      : hud.boss.postureState === 'blocking'
                        ? 'GUARDING — USE [F] HEAVY PUNCH'
                        : hud.boss.postureState === 'enraged'
                          ? 'DESPERATE RAGE PHASE'
                          : hud.boss.postureState === 'recovering'
                            ? 'WINDED — OPEN FOR STRIKES'
                            : 'AGGRESSIVE STANCE'}
                  </span>
                  <span className="font-mono-tabular text-zinc-400">
                    OFFICE DMG {hud.boss.envDamagePct ?? 0}%
                  </span>
                </div>
                <div className="h-1.5 bg-zinc-900 rounded-sm overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-sky-400 transition-all duration-100"
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.boss.stamina / Math.max(1, hud.boss.maxStamina)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {hud.boss.telegraphText && (
              <div className="mt-1 px-2.5 py-1 rounded bg-rose-500/20 border border-rose-400/50 text-[11px] font-bold text-amber-200 text-center tracking-wide">
                {hud.boss.telegraphText}
              </div>
            )}
          </div>
        )}

        {hud.toasts.map((t) => (
          <div
            key={t.id}
            className={`px-3.5 py-1.5 rounded-lg border text-xs font-medium text-center shadow-xl ${
              t.tone === 'combat'
                ? 'bg-amber-950/95 border-amber-400/50 text-amber-100'
                : t.tone === 'warning'
                  ? 'bg-rose-950/95 border-rose-400/50 text-rose-100'
                  : t.tone === 'success'
                    ? 'bg-emerald-950/95 border-emerald-400/50 text-emerald-100'
                    : 'bg-[#090d14]/95 border-white/15 text-zinc-100'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* BOTTOM AREA: CS Vitals (Left) | Prompt & Dock (Center) | CS Weapon Slots & Ammo (Right) */}
      <div className="relative flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3">
        {/* BOTTOM-LEFT: Counter-Strike Health + Kevlar/Stamina + Keycard + Score */}
        <div className="w-full max-w-[290px] bg-[#090d14]/92 border border-white/15 rounded-xl p-3 space-y-2 shadow-xl pointer-events-auto self-start lg:self-end">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
                <Plus className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <div className="font-mono-tabular text-2xl font-bold leading-none text-white">
                  <span className={hpPct < 30 ? 'text-rose-400' : 'text-white'}>
                    {Math.max(0, Math.round(hud.health))}
                  </span>
                </div>
                <div className="h-1.5 w-20 bg-zinc-800 mt-1 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${hpPct < 30 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-sky-400" />
              </div>
              <div>
                <div className="font-mono-tabular text-2xl font-bold leading-none text-sky-300">
                  {Math.round(hud.stamina)}
                </div>
                <div className="h-1.5 w-20 bg-zinc-800 mt-1 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-100"
                    style={{ width: `${stmPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1.5 border-t border-white/10 text-[11px] gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {hud.meleeBrawlMode ? (
                hud.isBlocking ? (
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300 font-bold text-[10px]">
                    GUARDING
                  </span>
                ) : hud.counterWindowActive ? (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold text-[10px]">
                    COUNTER READY
                  </span>
                ) : hud.isDodging ? (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold text-[10px]">
                    EVADE
                  </span>
                ) : (
                  <span className="text-rose-300 font-bold text-[10px] tracking-wide">
                    HAND-TO-HAND
                  </span>
                )
              ) : hud.isInCover ? (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300 font-bold text-[10px]">
                  COVER
                </span>
              ) : hud.isCrouching ? (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-sky-300 font-bold text-[10px]">
                  CROUCH
                </span>
              ) : isDanger ? (
                <span className="flex items-center gap-1 text-rose-400 font-bold">
                  <ShieldAlert className="w-3 h-3" />
                  <span>COMBAT</span>
                </span>
              ) : (
                <span className="text-zinc-300 font-semibold">
                  {hud.inVehicle ? 'Apex GT' : hud.isDodging ? 'Dodge' : 'Ready'}
                </span>
              )}
            </div>

            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold flex items-center gap-1 ${keycardBadge.cls}`}>
              <KeyRound className="w-2.5 h-2.5" />
              {keycardBadge.label}
            </span>

            <span className="font-mono-tabular font-bold text-emerald-400 shrink-0">
              ${hud.score.toLocaleString()}
            </span>
          </div>
        </div>

        {/* BOTTOM-CENTER: Contextual Interact / Finisher Banner + Speedometer + Quick Controls */}
        <div className="flex flex-col items-center gap-2 lg:mx-auto">
          {hud.meleeBrawlMode && hud.finisherReady && (
            <button
              type="button"
              onClick={onFinisher}
              className="pointer-events-auto px-6 py-2.5 bg-amber-400 border-2 border-white rounded-xl text-center hover:bg-amber-300 transition-colors cursor-pointer shadow-2xl"
            >
              <div className="font-display text-sm font-black tracking-wide text-zinc-950">
                [E] EXECUTE CINEMATIC FINISHER!
              </div>
              <div className="text-[11px] font-semibold text-zinc-900">
                Kamlesh is staggered — click or press E
              </div>
            </button>
          )}

          {hud.nearbyPrompt && !(hud.meleeBrawlMode && hud.finisherReady) && (
            <button
              type="button"
              onClick={onInteract}
              className="pointer-events-auto px-5 py-2.5 bg-[#090d14]/95 border-2 border-amber-400 rounded-xl text-center hover:bg-[#161c2a] transition-colors cursor-pointer shadow-xl"
            >
              <div className="font-display text-sm font-bold text-amber-300">
                {hud.nearbyPrompt}
              </div>
              {hud.nearbySubPrompt && (
                <div className="text-[11px] text-zinc-300 mt-0.5">{hud.nearbySubPrompt}</div>
              )}
            </button>
          )}

          {hud.inVehicle && (
            <div className="px-4 py-1.5 bg-[#090d14]/95 border border-white/15 rounded-lg flex items-center gap-2.5 text-xs shadow-lg">
              <Gauge className="w-4 h-4 text-amber-400" />
              <span className="font-mono-tabular text-base font-bold text-white">
                {hud.vehicleSpeedKmh}
              </span>
              <span className="text-zinc-300">km/h · Apex GT EV · [WASD] Drive · [E] Exit</span>
            </div>
          )}

          <div className="flex flex-col items-center pointer-events-auto">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="flex items-center gap-1 px-2.5 py-0.5 bg-[#090d14]/90 border border-b-0 border-white/12 rounded-t-md text-[10px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3 h-3" />
                  <span>{hud.meleeBrawlMode ? 'Combat Moves' : 'Quick Controls'}</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3 h-3" />
                  <span>Hide</span>
                </>
              )}
            </button>

            {!dockCollapsed && hud.meleeBrawlMode && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 bg-[#090d14]/92 border border-white/12 rounded-xl shadow-xl">
                <button
                  type="button"
                  onClick={onMelee}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151b28] border border-white/10 text-xs font-semibold text-zinc-100 hover:bg-[#1d2536] cursor-pointer whitespace-nowrap"
                >
                  <Swords className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">LMB</kbd>
                </button>
                <button
                  type="button"
                  onClick={onHeavyPunch}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151b28] border border-white/10 text-xs font-semibold text-zinc-100 hover:bg-[#1d2536] cursor-pointer whitespace-nowrap"
                >
                  <Flame className="w-3.5 h-3.5 text-rose-400" />
                  <span>Heavy</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">F</kbd>
                </button>
                <button
                  type="button"
                  onClick={onBlockToggle}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    hud.isBlocking
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-[#151b28] border-white/10 text-zinc-100 hover:bg-[#1d2536]'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  <span>Block</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">RMB</kbd>
                </button>
                <button
                  type="button"
                  onClick={onDodge}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151b28] border border-white/10 text-xs font-semibold text-zinc-100 hover:bg-[#1d2536] cursor-pointer whitespace-nowrap"
                >
                  <Wind className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Evade</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">Space</kbd>
                </button>
                <button
                  type="button"
                  onClick={onGrabSlam}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151b28] border border-white/10 text-xs font-semibold text-zinc-100 hover:bg-[#1d2536] cursor-pointer whitespace-nowrap"
                >
                  <Hand className="w-3.5 h-3.5 text-amber-300" />
                  <span>Slam</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">G</kbd>
                </button>
                <button
                  type="button"
                  onClick={onFinisher}
                  disabled={!hud.finisherReady}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-400 text-zinc-950 text-xs font-bold hover:bg-amber-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Finisher</span>
                  <kbd className="px-1 bg-black/20 rounded text-[10px] font-mono-tabular">E</kbd>
                </button>
              </div>
            )}

            {!dockCollapsed && !hud.meleeBrawlMode && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 bg-[#090d14]/92 border border-white/12 rounded-xl shadow-xl">
                <button
                  type="button"
                  onClick={onInteract}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-zinc-950 text-xs font-bold hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>Interact</span>
                  <kbd className="px-1 bg-zinc-950/20 rounded text-[10px] font-mono-tabular">E</kbd>
                </button>

                <button
                  type="button"
                  onClick={onFire}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151b28] border border-white/10 text-xs font-semibold text-zinc-200 hover:bg-[#1d2536] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                  <span>Fire</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">LMB</kbd>
                </button>

                <button
                  type="button"
                  onClick={onToggleCover}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    hud.isInCover || hud.isCrouching
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-[#151b28] border-white/10 text-zinc-200 hover:bg-[#1d2536]'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Crouch</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">C</kbd>
                </button>

                <button
                  type="button"
                  onClick={onDodge}
                  disabled={hud.dodgeCooldown > 0}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151b28] border border-white/10 text-xs font-semibold text-zinc-200 hover:bg-[#1d2536] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Wind className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{hud.dodgeCooldown > 0 ? `${hud.dodgeCooldown.toFixed(1)}s` : 'Dodge'}</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">Space</kbd>
                </button>

                <button
                  type="button"
                  onClick={onMelee}
                  disabled={hud.meleeCooldown > 0}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151b28] border border-white/10 text-xs font-semibold text-zinc-200 hover:bg-[#1d2536] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Swords className="w-3.5 h-3.5 text-rose-400" />
                  <span>{hud.meleeCooldown > 0 ? `${hud.meleeCooldown.toFixed(1)}s` : 'Knife'}</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">Q</kbd>
                </button>

                <button
                  type="button"
                  onClick={onReload}
                  disabled={hud.isReloading || hud.activeWeapon === 'knife'}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151b28] border border-white/10 text-xs font-semibold text-zinc-200 hover:bg-[#1d2536] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCw className="w-3.5 h-3.5 text-sky-400" />
                  <span>Reload</span>
                  <kbd className="px-1 bg-black/35 rounded text-[10px] font-mono-tabular">R</kbd>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM-RIGHT: HAND-TO-HAND COMBAT PANEL (M5) OR COUNTER-STRIKE WEAPON RACK (M1-M4) */}
        {hud.meleeBrawlMode ? (
          <div className="w-full max-w-[295px] bg-[#090d14]/92 border border-rose-500/35 rounded-xl p-3 space-y-2 pointer-events-auto self-end shadow-xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
              <div>
                <div className="text-[10px] font-bold tracking-wider uppercase text-amber-300">
                  Executive Brawl · 1v1
                </div>
                <div className="font-display text-sm font-bold text-white">
                  {(hud.meleeComboCount ?? 0) > 0
                    ? `${hud.meleeComboCount} HIT COMBO`
                    : 'Close-Quarters Combat'}
                </div>
              </div>
              {hud.counterWindowActive && (
                <span className="px-2 py-0.5 rounded bg-amber-400 text-zinc-950 text-[10px] font-black">
                  COUNTER!
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={onMelee}
                className="flex items-center justify-between px-2 py-1.5 rounded bg-[#141a28] border border-white/10 text-zinc-100 hover:bg-[#1d2538] cursor-pointer"
              >
                <span className="font-semibold">
                  Light {(hud.meleeComboStep ?? 0) > 0 ? `(${hud.meleeComboStep}/3)` : ''}
                </span>
                <kbd className="px-1 rounded bg-white/10 text-[10px] font-mono-tabular text-amber-300">LMB/Q</kbd>
              </button>

              <button
                type="button"
                onClick={onHeavyPunch}
                className="flex items-center justify-between px-2 py-1.5 rounded bg-[#141a28] border border-white/10 text-zinc-100 hover:bg-[#1d2538] cursor-pointer"
              >
                <span className="font-semibold">Heavy Break</span>
                <kbd className="px-1 rounded bg-white/10 text-[10px] font-mono-tabular text-rose-300">F</kbd>
              </button>

              <button
                type="button"
                onClick={onBlockToggle}
                className={`flex items-center justify-between px-2 py-1.5 rounded border cursor-pointer ${
                  hud.isBlocking
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-[#141a28] border-white/10 text-zinc-100 hover:bg-[#1d2538]'
                }`}
              >
                <span className="font-semibold">Block / Parry</span>
                <kbd className="px-1 rounded bg-white/10 text-[10px] font-mono-tabular text-sky-300">RMB/C</kbd>
              </button>

              <button
                type="button"
                onClick={onDodge}
                className="flex items-center justify-between px-2 py-1.5 rounded bg-[#141a28] border border-white/10 text-zinc-100 hover:bg-[#1d2538] cursor-pointer"
              >
                <span className="font-semibold">Evade</span>
                <kbd className="px-1 rounded bg-white/10 text-[10px] font-mono-tabular text-emerald-300">Space</kbd>
              </button>

              <button
                type="button"
                onClick={onGrabSlam}
                className={`flex items-center justify-between px-2 py-1.5 rounded border cursor-pointer ${
                  hud.grabReady
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-100'
                    : 'bg-[#141a28] border-white/10 text-zinc-300 hover:bg-[#1d2538]'
                }`}
              >
                <span className="font-semibold">Grab &amp; Slam</span>
                <kbd className="px-1 rounded bg-white/10 text-[10px] font-mono-tabular text-amber-300">G</kbd>
              </button>

              <button
                type="button"
                onClick={onFinisher}
                disabled={!hud.finisherReady}
                className={`flex items-center justify-between px-2 py-1.5 rounded border cursor-pointer ${
                  hud.finisherReady
                    ? 'bg-amber-400 border-white text-zinc-950 font-bold'
                    : 'bg-[#141a28] border-white/10 text-zinc-400 opacity-60'
                }`}
              >
                <span>Finisher</span>
                <kbd className="px-1 rounded bg-black/20 text-[10px] font-mono-tabular">E</kbd>
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[270px] flex flex-col gap-1.5 pointer-events-auto self-end">
            {/* Weapon Slot Selector [1] [2] [3] */}
            <div className="flex flex-col gap-1">
              {weaponSlots.map((slot) => {
                const active = hud.activeWeapon === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => onSelectWeapon(slot.id)}
                    className={`flex items-center justify-between px-2.5 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0c1322]/95 border-amber-400/75 text-white font-bold shadow-md'
                        : 'bg-[#090d14]/75 border-white/10 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <kbd
                        className={`px-1 rounded text-[10px] font-mono-tabular ${
                          active ? 'bg-amber-400 text-zinc-950 font-bold' : 'bg-white/10 text-zinc-300'
                        }`}
                      >
                        {slot.keyNum}
                      </kbd>
                      <span>{slot.name}</span>
                    </span>
                    <span className="font-mono-tabular text-[10px] text-zinc-300">{slot.tag}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Ammo & Status Box */}
            <div className="bg-[#090d14]/92 border border-white/15 rounded-xl px-3.5 py-2.5 shadow-xl flex items-baseline justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold tracking-wider uppercase text-amber-300">
                  {hud.weaponName}
                </div>
                <div className="text-[10px] text-zinc-400">
                  {hud.isReloading
                    ? 'RELOADING...'
                    : hud.activeWeapon === 'knife'
                      ? 'MELEE · FAST RUN'
                      : hud.isAiming
                        ? 'ADS ZOOM'
                        : 'LMB FIRE · R RELOAD'}
                </div>
              </div>

              {hud.activeWeapon === 'knife' ? (
                <div className="font-mono-tabular text-lg font-bold text-sky-300">MELEE</div>
              ) : (
                <div className="font-mono-tabular">
                  <span className={`text-3xl font-bold leading-none ${hud.ammoInMag <= 5 ? 'text-rose-400' : 'text-white'}`}>
                    {String(hud.ammoInMag).padStart(2, '0')}
                  </span>
                  <span className="text-sm text-zinc-500 mx-1">/</span>
                  <span className="text-base font-semibold text-zinc-300">{hud.ammoReserve}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* INTERACTIVE TACTICAL FIELD GUIDE MODAL (Tab) */}
      {guideOpen && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4 pointer-events-auto">
          <div className="w-full max-w-2xl bg-[#0e121b] border border-white/15 rounded-2xl p-6 space-y-5 shadow-2xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  ApexCore Counter-Strike Field Guide
                </h2>
                <p className="text-xs text-zinc-400">
                  Supriti&apos;s tactical arsenal and controls across the 20-story ApexCore Skyscraper.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {hud.meleeBrawlMode ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-[#151a26] border border-white/10 rounded-xl p-4 space-y-2">
                  <h3 className="font-display text-sm font-bold text-rose-300">
                    Final Boss Hand-to-Hand Tactics
                  </h3>
                  <ul className="space-y-1.5 text-zinc-300 leading-relaxed">
                    <li>1. Chain <span className="text-amber-300 font-semibold">[LMB / Q]</span> Light Strikes into a 3-hit combo, then break Kamlesh&apos;s block with <span className="text-rose-300 font-semibold">[F] Heavy Punch</span>.</li>
                    <li>2. Hold <span className="text-sky-300 font-semibold">[RMB / C]</span> to Block, or tap just before impact for a Timed Parry Stagger.</li>
                    <li>3. Evade <span className="text-emerald-300 font-semibold">[Space]</span> right as Kamlesh attacks to activate a Counter Bonus.</li>
                    <li>4. Slam Kamlesh into desks &amp; chairs with <span className="text-amber-300 font-semibold">[G]</span>, and press <span className="text-white font-semibold">[E]</span> when staggered for a slow-mo Finisher!</li>
                  </ul>
                </div>

                <div className="bg-[#151a26] border border-white/10 rounded-xl p-4 space-y-2">
                  <h3 className="font-display text-sm font-bold text-sky-300">
                    Brawl Controls Reference
                  </h3>
                  <div className="grid grid-cols-2 gap-y-1.5 text-zinc-300">
                    <span>Move / Footwork</span><span className="font-mono-tabular text-white">W A S D</span>
                    <span>Light 3-Hit Combo</span><span className="font-mono-tabular text-white">LMB / Q</span>
                    <span>Heavy Guard-Break</span><span className="font-mono-tabular text-white">F / Shift+LMB</span>
                    <span>Block / Timed Parry</span><span className="font-mono-tabular text-white">RMB / C</span>
                    <span>Evade Dodge</span><span className="font-mono-tabular text-white">Space</span>
                    <span>Grab &amp; Slam</span><span className="font-mono-tabular text-white">G</span>
                    <span>Cinematic Finisher</span><span className="font-mono-tabular text-white">E (When Staggered)</span>
                    <span>Target Lock-On</span><span className="font-mono-tabular text-white">R</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-[#151a26] border border-white/10 rounded-xl p-4 space-y-2">
                  <h3 className="font-display text-sm font-bold text-amber-300">
                    Counter-Strike Loadout &amp; Tactics
                  </h3>
                  <ul className="space-y-1.5 text-zinc-300 leading-relaxed">
                    <li>1. <span className="text-amber-300 font-semibold">[1] M4A4-Pulse</span>: Hold Left-Click for full-auto rifle spray; tap or crouch for tight accuracy.</li>
                    <li>2. <span className="text-sky-300 font-semibold">[2] USP-S Tactical</span>: Suppressed sidearm with lethal headshot multiplier &amp; smaller noise radius.</li>
                    <li>3. <span className="text-emerald-300 font-semibold">[3] Combat Knife</span>: Instant melee slash +16% sprint &amp; movement speed boost.</li>
                    <li>4. Click inside the game window to lock Counter-Strike mouse look; press <span className="text-white font-semibold">[P]</span> anytime for Third-Person view.</li>
                  </ul>
                </div>

                <div className="bg-[#151a26] border border-white/10 rounded-xl p-4 space-y-2">
                  <h3 className="font-display text-sm font-bold text-sky-300">
                    Controls Reference
                  </h3>
                  <div className="grid grid-cols-2 gap-y-1.5 text-zinc-300">
                    <span>Move / Strafe</span><span className="font-mono-tabular text-white">W A S D</span>
                    <span>Switch Weapon</span><span className="font-mono-tabular text-white">1 / 2 / 3 / Wheel</span>
                    <span>Shoot / Spray</span><span className="font-mono-tabular text-white">Left Click / F</span>
                    <span>ADS Zoom</span><span className="font-mono-tabular text-white">Right Click / V</span>
                    <span>FPS / TPS View</span><span className="font-mono-tabular text-white">P</span>
                    <span>Crouch / Cover</span><span className="font-mono-tabular text-white">C</span>
                    <span>Dodge Roll</span><span className="font-mono-tabular text-white">Space</span>
                    <span>Quick Knife</span><span className="font-mono-tabular text-white">Q</span>
                    <span>Reload / Interact</span><span className="font-mono-tabular text-white">R / E</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="px-5 py-2 rounded-lg bg-amber-400 text-zinc-950 text-xs font-bold hover:bg-amber-300 cursor-pointer"
              >
                Back to Action (Tab)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
