import React, { useState } from 'react';
import { Compass, Film, RotateCcw, ShieldAlert, Trophy } from 'lucide-react';
import { HUDState, StoryEndingId } from '../game/types';

interface VictoryBustedModalProps {
  hud: HUDState;
  onContinueFreeRoam: () => void;
  onRetryFromBusted: () => void;
  onPlayAgain: () => void;
}

const ENDING_META: Record<
  StoryEndingId,
  { badge: string; title: string; summary: string }
> = {
  justice: {
    badge: 'ENDING 1 · WHISTLEBLOWER JUSTICE',
    title: 'SYNDICATE EXPOSED LIVE',
    summary:
      'Supriti broadcast Kamlesh’s entire offshore ledger and blackmail tapes to authorities from the helipad. Police units have locked down ApexCore and Kamlesh is in custody.',
  },
  takeover: {
    badge: 'ENDING 2 · CORRUPTION SHATTERED',
    title: 'APEXCORE RECLAIMED',
    summary:
      'The Board froze Mr. Kamlesh’s shares on the spot and installed an employee-led oversight council. Supriti turned a toxic empire into an honest workplace.',
  },
  ghost: {
    badge: 'ENDING 3 · GHOST OF APEXCORE',
    title: 'VANISHED INTO THE SKYLINE',
    summary:
      'Encrypted dossiers reached prosecutors while Supriti erased every trace of her breach and slipped away into the pre-dawn storm—untouchable.',
  },
};

export const VictoryBustedModal: React.FC<VictoryBustedModalProps> = ({
  hud,
  onContinueFreeRoam,
  onRetryFromBusted,
  onPlayAgain,
}) => {
  const [showCredits, setShowCredits] = useState(false);

  if (hud.mode === 'busted') {
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#090507]/88 pointer-events-auto">
        <div className="w-full max-w-md bg-[#161014] border border-rose-500/35 rounded-2xl p-6 text-center space-y-5 shadow-2xl">
          <div className="mx-auto w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-white">Agent Downed</h2>
            <p className="text-xs text-zinc-300 leading-relaxed">
              {hud.missionNumber === 5 ? (
                <>
                  Mr. Kamlesh overpowered Supriti in close combat. Hold [RMB / C] to Block or
                  time your Parry right before impact, Evade [Space] away from red telegraphs,
                  break his guard with Heavy Punch [F], and trigger Finisher [E] when staggered.
                </>
              ) : (
                <>
                  Enemy fire overwhelmed Supriti&apos;s defenses. Use Cover [C] behind concrete
                  pillars and desks, Dodge Roll [Space] away from shockwaves, and shatter
                  explosive drums [LMB/F].
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onRetryFromBusted}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 text-zinc-950 font-display text-sm font-bold hover:bg-amber-300 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Redeploy Mission</span>
          </button>
        </div>
      </div>
    );
  }

  if (hud.mode === 'victory') {
    const ending = ENDING_META[hud.endingId ?? 'justice'];
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#07090e]/90 pointer-events-auto">
        <div className="w-full max-w-xl bg-[#10141f] border border-amber-400/45 rounded-2xl p-7 text-center space-y-5 shadow-2xl">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-400">
            <Trophy className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-bold tracking-[0.22em] text-amber-400 uppercase">
              KILL YOUR MANAGER · OPERATION COMPLETE
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold text-white tracking-tight">
              {ending.title}
            </h2>
            <p className="font-display text-xs font-bold tracking-widest text-emerald-400 uppercase">
              {ending.badge}
            </p>
            <p className="text-xs text-zinc-300 leading-relaxed pt-1 max-w-md mx-auto">
              {ending.summary}
            </p>
          </div>

          {!showCredits ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-white/10">
              <div>
                <div className="font-mono-tabular text-xl font-bold text-white">
                  {hud.score.toLocaleString()}
                </div>
                <div className="text-[11px] text-zinc-400">Final Score</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-rose-400">
                  {hud.enemiesDefeated}
                </div>
                <div className="text-[11px] text-zinc-400">Hostiles Down</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-amber-400">
                  {hud.destructiblesBroken}
                </div>
                <div className="text-[11px] text-zinc-400">Props Shattered</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-emerald-400">
                  {hud.evidenceCollected}/{hud.totalEvidence}
                </div>
                <div className="text-[11px] text-zinc-400">Syndicate Files</div>
              </div>
            </div>
          ) : (
            <div className="bg-[#0a0d15] border border-white/10 rounded-xl p-4 text-xs text-zinc-300 space-y-2 text-left max-h-48 overflow-y-auto">
              <div className="font-display text-sm font-bold text-amber-300 text-center pb-1 border-b border-white/10">
                END CREDITS · KILL YOUR MANAGER
              </div>
              <div className="grid grid-cols-2 gap-y-1.5">
                <span className="text-zinc-400">Protagonist</span>
                <span className="text-white font-semibold">Supriti (Age 28 · Tactical Specialist)</span>
                <span className="text-zinc-400">Main Antagonist</span>
                <span className="text-white font-semibold">Mr. Kamlesh (Syndicate Director)</span>
                <span className="text-zinc-400">Floor 15 Miniboss</span>
                <span className="text-white font-semibold">Commander Vikram</span>
                <span className="text-zinc-400">Setting</span>
                <span className="text-white font-semibold">20-Floor ApexCore Skyscraper</span>
                <span className="text-zinc-400">Story Outcome</span>
                <span className="text-emerald-400 font-semibold">{ending.title}</span>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onContinueFreeRoam}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 text-zinc-950 font-display text-xs font-bold hover:bg-amber-300 cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Explore Tower</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCredits((v) => !v)}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#181e2e] border border-white/15 text-zinc-200 font-display text-xs font-bold hover:bg-[#222a40] cursor-pointer"
            >
              <Film className="w-4 h-4 text-sky-400" />
              <span>{showCredits ? 'Hide Credits' : 'End Credits'}</span>
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-[#181e2e] border border-white/15 text-zinc-200 font-display text-xs font-bold hover:bg-[#222a40] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>New Run</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
