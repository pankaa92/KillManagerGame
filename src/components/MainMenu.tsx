import React, { useState } from 'react';
import { Info, Play, SlidersHorizontal } from 'lucide-react';
import { MISSIONS } from '../game/types';

interface MainMenuProps {
  onStartGame: (missionIdx?: number) => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  onStartGame,
  onOpenSettings,
  onOpenAbout,
}) => {
  const [selectedMissionIdx, setSelectedMissionIdx] = useState(0);
  const currentMission = MISSIONS[selectedMissionIdx];

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-auto bg-gradient-to-r from-[#06080f]/95 via-[#06080f]/70 to-transparent overflow-y-auto">
      {/* Clean Minimal Top Bar */}
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-100 bg-[#111623] border border-white/15 rounded-lg hover:border-amber-400/60 hover:bg-[#181f31] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
          <span>Settings &amp; Cast</span>
        </button>
        <button
          type="button"
          onClick={onOpenAbout}
          className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-100 bg-[#111623] border border-white/15 rounded-lg hover:border-amber-400/60 hover:bg-[#181f31] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Info className="w-3.5 h-3.5 text-amber-400" />
          <span>About</span>
        </button>
      </div>

      {/* Focused AAA Title Block */}
      <div className="max-w-xl space-y-6 my-auto py-6">
        <div className="space-y-3">
          <p className="text-xs font-bold tracking-[0.28em] text-rose-400 uppercase">
            Action-Thriller Campaign
          </p>
          <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white leading-[0.94]">
            KILL YOUR
            <span className="block text-amber-400">MANAGER</span>
          </h1>
          <p className="text-sm text-zinc-300 leading-relaxed max-w-md">
            No More Deadlines. No More Excuses. No More Fear.
          </p>
        </div>

        {/* Sleek Operation Selector */}
        <div className="space-y-2.5 bg-[#0b0f1a]/88 border border-white/10 rounded-xl p-4">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold uppercase tracking-wider text-zinc-400">
              Select Mission
            </span>
            <span className="text-amber-300 font-medium">{currentMission.environmentLabel}</span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {MISSIONS.map((m, idx) => {
              const active = selectedMissionIdx === idx;
              return (
                <button
                  key={m.number}
                  type="button"
                  onClick={() => setSelectedMissionIdx(idx)}
                  className={`py-2 px-2 rounded-lg border text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 border-amber-300 text-zinc-950 font-bold'
                      : 'bg-[#121826] border-white/10 text-zinc-300 hover:border-white/30'
                  }`}
                >
                  <div className="font-mono-tabular text-[11px] font-bold">M0{m.number}</div>
                </button>
              );
            })}
          </div>

          <div className="pt-1">
            <div className="font-display text-sm font-bold text-white">
              0{currentMission.number} · {currentMission.title}
            </div>
            <p className="text-xs text-zinc-400 mt-0.5 leading-snug">
              {currentMission.subtitle}
            </p>
          </div>
        </div>

        {/* Clean Primary Launch CTA */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onStartGame(selectedMissionIdx)}
            className="flex items-center gap-2.5 px-8 py-3.5 text-sm font-display font-bold tracking-wide text-zinc-950 bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors cursor-pointer shadow-lg shadow-amber-500/15"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Deploy Mission 0{currentMission.number}</span>
          </button>

          <span className="text-xs text-zinc-400">
            View character dossier inside <strong className="text-zinc-200">Settings &amp; Cast</strong>
          </span>
        </div>
      </div>

      {/* Subtle Bottom Edge */}
      <div className="text-[11px] text-zinc-500 tracking-wide">
        WASD Move · Mouse Aim &amp; Shoot · 1/2/3 Rifle/Pistol/Knife · P FPS/TPS · C Crouch · Tab Guide
      </div>
    </div>
  );
};
