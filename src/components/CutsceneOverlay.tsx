import React from 'react';
import { ChevronRight, FastForward } from 'lucide-react';
import { CutsceneLine } from '../game/types';

interface CutsceneOverlayProps {
  lines: CutsceneLine[];
  index: number;
  onNext: () => void;
  onSkip: () => void;
}

export const CutsceneOverlay: React.FC<CutsceneOverlayProps> = ({
  lines,
  index,
  onNext,
  onSkip,
}) => {
  const line = lines[index];
  if (!line) return null;

  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-between pointer-events-auto">
      {/* Top Cinematic Letterbox Bar */}
      <div className="h-14 md:h-20 bg-[#050609] border-b border-white/10 flex items-center justify-between px-6">
        <span className="text-xs tracking-widest uppercase text-zinc-400">
          Story Sequence · {index + 1} / {lines.length}
        </span>
        <button
          type="button"
          onClick={onSkip}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-[#131722] border border-white/10 rounded-lg cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>Skip</span>
        </button>
      </div>

      {/* Bottom Cinematic Letterbox Dialogue Box */}
      <div className="bg-[#050609]/95 border-t border-white/10 px-6 py-6 md:px-14 md:py-8">
        <div className="max-w-4xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-xs">
              <span
                className={`font-display text-base font-bold ${
                  line.speaker.includes('Kamlesh')
                    ? 'text-rose-400'
                    : line.speaker.includes('Vikram')
                      ? 'text-orange-400'
                      : line.speaker === 'Supriti'
                        ? 'text-sky-400'
                        : line.speaker === 'Bunty'
                          ? 'text-amber-300'
                          : line.speaker === 'CEO'
                            ? 'text-emerald-400'
                            : 'text-zinc-200'
                }`}
              >
                {line.speaker}
              </span>
              <span aria-hidden="true" className="text-zinc-600">
                ·
              </span>
              <span className="text-zinc-400">{line.role}</span>
            </div>
            <p className="text-base md:text-lg text-zinc-100 leading-relaxed max-w-3xl">
              {line.text}
            </p>
          </div>

          <button
            type="button"
            onClick={onNext}
            className="flex items-center gap-2 px-5 py-2.5 bg-amber-400 text-zinc-950 font-display text-sm font-bold rounded-lg hover:bg-amber-300 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>
              {index < lines.length - 1
                ? 'Continue'
                : line.mood === 'exhausted' ||
                    line.role.includes('Ending') ||
                    line.role.includes('Aftermath')
                  ? 'Continue'
                  : 'Deploy'}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
