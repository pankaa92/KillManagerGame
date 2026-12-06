import React from 'react';
import { Building2, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';

interface ElevatorModalProps {
  currentFloor: number;
  keycardLevel: number;
  onSelectFloor: (floor: number) => void;
  onClose: () => void;
}

interface FloorSpec {
  floor: number;
  code: string;
  name: string;
  detail: string;
  requiredLevel: number;
  hero: boolean;
}

const HERO_FLOOR_META: Record<number, { name: string; detail: string }> = {
  20: { name: 'Rooftop Helipad', detail: 'Final Boss Showdown · Mr. Kamlesh Extraction Pad' },
  19: { name: 'Executive Suite', detail: "Mr. Kamlesh's Private Office & Syndicate Vault" },
  15: { name: 'Blue Server Vault', detail: 'Commander Vikram Squad & Encrypted Data Core' },
  10: { name: 'Executive Meeting Wing', detail: 'Armored Enforcers & Level-2 Security Terminal' },
  5: { name: 'Open Office Combat Zone', detail: 'Tactical Mercenary Patrols & Cover Pillars' },
  1: { name: 'Grand Atrium & Reception', detail: 'Main Lobby Security Checkpoint & Plaza Exit' },
  0: { name: 'B1 Underground Parking', detail: 'Infiltration Entry, Vehicles & Level-1 Keycard' },
};

const ALL_FLOORS: FloorSpec[] = Array.from({ length: 21 }, (_, idx) => {
  const floor = 20 - idx;
  const requiredLevel = floor >= 19 ? 3 : floor >= 11 ? 2 : floor >= 2 ? 1 : 0;
  const meta = HERO_FLOOR_META[floor];
  return {
    floor,
    code: floor === 0 ? 'B1' : `F${String(floor).padStart(2, '0')}`,
    name: meta ? meta.name : `Corporate Operations Floor ${floor}`,
    detail: meta ? meta.detail : 'Standard office cubicles, glass partitions & stairwell access',
    requiredLevel,
    hero: Boolean(meta),
  };
});

export const ElevatorModal: React.FC<ElevatorModalProps> = ({
  currentFloor,
  keycardLevel,
  onSelectFloor,
  onClose,
}) => {
  const levelLabel =
    keycardLevel >= 3 ? 'EXEC (L3)' : keycardLevel === 2 ? 'LEVEL 2' : keycardLevel === 1 ? 'LEVEL 1' : 'PUBLIC';

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#07090e]/85 pointer-events-auto">
      <div className="w-full max-w-2xl bg-[#10141f] border border-white/15 rounded-2xl p-6 space-y-4 shadow-2xl max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                ApexCore Express Elevator · 20 Floors + B1
              </h2>
              <p className="text-xs text-zinc-400 flex items-center gap-1.5 mt-0.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>Your Security Clearance: <strong className="text-amber-300">{levelLabel}</strong></span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#181e2e] text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Highlighted Tactical Hero Floors */}
        <div className="space-y-1.5 shrink-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            Mission-Critical Floors
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ALL_FLOORS.filter((f) => f.hero).map((f) => {
              const active = f.floor === currentFloor;
              const unlocked = keycardLevel >= f.requiredLevel;
              return (
                <button
                  key={f.floor}
                  type="button"
                  onClick={() => onSelectFloor(f.floor)}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1a2436] border-amber-400 text-white'
                      : unlocked
                        ? 'bg-[#131926] border-emerald-500/30 text-zinc-100 hover:border-emerald-400'
                        : 'bg-[#141118] border-rose-500/25 text-zinc-400 hover:border-rose-400/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-tabular text-xs font-bold text-amber-300">{f.code}</span>
                    {unlocked ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    )}
                  </div>
                  <div className="text-xs font-semibold truncate mt-0.5">{f.name}</div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    {active
                      ? 'Current Floor'
                      : unlocked
                        ? 'Unlocked'
                        : `Req L${f.requiredLevel} Card`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Full Scrollable 21-Level Directory */}
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 shrink-0 pt-1">
          All Tower Levels (B1 – F20)
        </div>
        <div className="space-y-1.5 overflow-y-auto pr-1 flex-1 min-h-0">
          {ALL_FLOORS.map((f) => {
            const active = f.floor === currentFloor;
            const unlocked = keycardLevel >= f.requiredLevel;
            return (
              <button
                key={f.floor}
                type="button"
                onClick={() => onSelectFloor(f.floor)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1a2234] border-amber-400 text-white'
                    : unlocked
                      ? 'bg-[#141926] border-white/10 text-zinc-200 hover:border-white/30'
                      : 'bg-[#121016] border-rose-500/20 text-zinc-400 hover:border-rose-400/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 py-1 rounded text-center font-mono-tabular text-xs font-bold shrink-0 ${
                      f.hero
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                        : 'bg-white/5 text-zinc-300'
                    }`}
                  >
                    {f.code}
                  </span>
                  <div className="min-w-0">
                    <div className="font-display text-xs font-bold truncate">{f.name}</div>
                    <div className="text-[11px] text-zinc-400 truncate">{f.detail}</div>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {active ? (
                    <span className="text-[11px] font-bold text-amber-400">CURRENT</span>
                  ) : unlocked ? (
                    <span className="text-[11px] font-semibold text-emerald-400">ACCESS OK</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400">
                      <Lock className="w-3 h-3" />
                      {f.requiredLevel === 3 ? 'EXEC' : `L${f.requiredLevel}`}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
