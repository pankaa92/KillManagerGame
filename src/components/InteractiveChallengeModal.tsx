import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  EyeOff,
  FileSearch,
  FolderCheck,
  Scale,
  ShieldAlert,
  Sparkles,
  Vault,
  X,
} from 'lucide-react';
import { ActiveChallengeType, StoryEndingId } from '../game/types';

interface InteractiveChallengeModalProps {
  challenge: ActiveChallengeType;
  onComplete: (bonusScore: number, chosenEnding?: StoryEndingId) => void;
  onCancel: () => void;
}

interface SyndicateNode {
  id: string;
  label: string;
  detail: string;
  isSyndicate: boolean;
}

const VAULT_NODES: SyndicateNode[] = [
  {
    id: 'n1',
    label: 'NODE-01 · Offshore Shell Wire #990',
    detail: 'Rs. 4.2 Cr routed from employee pension pool to Cayman Holdings (Auth: M. Kamlesh)',
    isSyndicate: true,
  },
  {
    id: 'n2',
    label: 'NODE-02 · Building HVAC Telemetry',
    detail: 'Routine rooftop chiller pressure & floor 12 humidity diagnostic log',
    isSyndicate: false,
  },
  {
    id: 'n3',
    label: 'NODE-03 · Mercenary Payroll #77B',
    detail: 'Biometric black-ops contract signed with Commander Vikram for Floor 15 containment',
    isSyndicate: true,
  },
  {
    id: 'n4',
    label: 'NODE-04 · Blackmail Vault Archive',
    detail: 'Encrypted intimidation dossiers targeting board whistleblowers & regulators',
    isSyndicate: true,
  },
];

export const InteractiveChallengeModal: React.FC<InteractiveChallengeModalProps> = ({
  challenge,
  onComplete,
  onCancel,
}) => {
  // Mission 3: Server Vault Decryption
  const [flaggedNodes, setFlaggedNodes] = useState<string[]>([]);
  const [vaultError, setVaultError] = useState<string | null>(null);

  // Mission 4: Syndicate Vault Override
  const [cipherSeq, setCipherSeq] = useState<number[]>([]);
  const [cipherError, setCipherError] = useState<string | null>(null);

  // Mission 5: Final Story Ending Selector
  const [selectedEnding, setSelectedEnding] = useState<StoryEndingId>('justice');

  if (challenge === 'm3_vault_decrypt') {
    const toggleNode = (node: SyndicateNode) => {
      setVaultError(null);
      if (!node.isSyndicate) {
        setVaultError('HVAC telemetry is clean. Flag only the 3 criminal syndicate data nodes!');
        return;
      }
      setFlaggedNodes((prev) =>
        prev.includes(node.id) ? prev.filter((x) => x !== node.id) : [...prev, node.id],
      );
    };

    const allFlagged = flaggedNodes.length === 3;

    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#050811]/90 pointer-events-auto">
        <div className="w-full max-w-2xl bg-[#0d121d] border border-sky-400/35 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 text-sky-400" />
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Floor 15 Blue Server Vault · Syndicate Decryption
                </h2>
                <p className="text-xs text-zinc-400">
                  Isolate all 3 criminal ledger partitions to extract evidence &amp; mint Master Executive Keycard.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 rounded-lg bg-[#181e2e] text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {VAULT_NODES.map((node) => {
              const active = flaggedNodes.includes(node.id);
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => toggleNode(node)}
                  className={`p-4 rounded-xl border text-left space-y-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-950/60 border-emerald-400 text-white'
                      : 'bg-[#141a29] border-white/10 text-zinc-200 hover:border-sky-400/45'
                  }`}
                >
                  <div className="text-xs font-bold text-amber-300">{node.label}</div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{node.detail}</p>
                  <div className="text-[10px] font-semibold pt-1">
                    {active ? (
                      <span className="text-emerald-300">DECRYPTED &amp; EXTRACTED</span>
                    ) : (
                      <span className="text-sky-300">Click to decrypt partition</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {vaultError && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-950/70 border border-amber-400/40 text-xs text-amber-200">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
              <span>{vaultError}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <span className="font-mono-tabular text-xs text-zinc-300">
              Partitions Extracted: <strong className="text-emerald-400">{flaggedNodes.length} / 3</strong>
            </span>
            <button
              type="button"
              disabled={!allFlagged}
              onClick={() => onComplete(600)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-400 text-zinc-950 font-display text-xs font-bold hover:bg-emerald-300 disabled:opacity-40 cursor-pointer transition-colors"
            >
              <FolderCheck className="w-4 h-4" />
              <span>Mint Executive Keycard (L3)</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (challenge === 'm4_syndicate_choice') {
    const keys = [
      { id: 1, code: 'ALPHA-19', hint: 'Step 1 · Biometric Override' },
      { id: 2, code: 'NEXUS-07', hint: 'Step 2 · Offshore Ledger Key' },
      { id: 3, code: 'APEX-99', hint: 'Step 3 · Master Vault Release' },
    ];
    const pressKey = (id: number) => {
      setCipherError(null);
      if (cipherSeq.includes(id)) return;
      if (id !== cipherSeq.length + 1) {
        setCipherSeq([]);
        setCipherError('Sequence mismatch! Enter override keys in order: ALPHA-19 -> NEXUS-07 -> APEX-99.');
        return;
      }
      setCipherSeq((prev) => [...prev, id]);
    };
    const unlocked = cipherSeq.length === 3;

    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#07090e]/90 pointer-events-auto">
        <div className="w-full max-w-xl bg-[#10141f] border border-amber-400/35 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <Vault className="w-5 h-5 text-amber-400" />
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Floor 19 Executive Vault · Syndicate Ledger Crack
                </h2>
                <p className="text-xs text-zinc-400">
                  Trigger the 3-stage override in sequence to unseal Kamlesh&apos;s private safe.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 rounded-lg bg-[#181e2e] text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5">
            {keys.map((k) => {
              const done = cipherSeq.includes(k.id);
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => pressKey(k.id)}
                  className={`w-full flex items-center justify-between p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    done
                      ? 'bg-emerald-950/60 border-emerald-400 text-white'
                      : 'bg-[#151a27] border-white/10 text-zinc-200 hover:border-amber-400/50'
                  }`}
                >
                  <div>
                    <div className="font-mono-tabular text-xs font-bold text-amber-300">{k.code}</div>
                    <div className="text-xs text-zinc-400 mt-0.5">{k.hint}</div>
                  </div>
                  <CheckCircle2
                    className={`w-5 h-5 ${done ? 'text-emerald-400' : 'text-zinc-600'}`}
                  />
                </button>
              );
            })}
          </div>

          {cipherError && (
            <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-400/40 text-xs text-rose-200">
              {cipherError}
            </div>
          )}

          <button
            type="button"
            disabled={!unlocked}
            onClick={() => onComplete(750)}
            className="w-full py-3 rounded-xl bg-amber-400 text-zinc-950 font-display text-sm font-bold hover:bg-amber-300 disabled:opacity-40 cursor-pointer transition-colors"
          >
            {unlocked
              ? 'Open Safe & Secure Final Rooftop Evidence'
              : 'Enter Override Sequence (1 -> 2 -> 3)'}
          </button>
        </div>
      </div>
    );
  }

  // Mission 5: Final Story Ending Choice (3 Endings)
  const endings: {
    id: StoryEndingId;
    title: string;
    subtitle: string;
    description: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'justice',
      title: 'Whistleblower Justice',
      subtitle: 'Public Broadcast & Police Handover',
      description:
        'Stream Kamlesh’s entire syndicate ledger live to national media and federal authorities from the helipad.',
      icon: <Scale className="w-5 h-5 text-sky-400" />,
    },
    {
      id: 'takeover',
      title: 'Corruption Shattered',
      subtitle: 'Employee Board Reformation',
      description:
        'Present the proof directly to the ApexCore Board to freeze Kamlesh’s assets and hand leadership back to honest staff.',
      icon: <Sparkles className="w-5 h-5 text-amber-400" />,
    },
    {
      id: 'ghost',
      title: 'Ghost of ApexCore',
      subtitle: 'Anonymous Wipe & Vanish',
      description:
        'Deliver encrypted copies to prosecutors, erase your own digital footprint, and disappear into the dawn skyline.',
      icon: <EyeOff className="w-5 h-5 text-emerald-400" />,
    },
  ];

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#07090e]/90 pointer-events-auto">
      <div className="w-full max-w-2xl bg-[#10141f] border border-amber-400/40 rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <FileSearch className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Floor 20 Rooftop Console · Choose Your Ending
              </h2>
              <p className="text-xs text-zinc-400">
                Mr. Kamlesh is defeated. Decide how Supriti closes the ApexCore conspiracy.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg bg-[#181e2e] text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {endings.map((end) => {
            const active = selectedEnding === end.id;
            return (
              <button
                key={end.id}
                type="button"
                onClick={() => setSelectedEnding(end.id)}
                className={`w-full flex items-start gap-3.5 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1a2234] border-amber-400 text-white'
                    : 'bg-[#141926] border-white/10 text-zinc-300 hover:border-white/30'
                }`}
              >
                <div className="p-2.5 rounded-lg bg-black/30 border border-white/10 shrink-0">
                  {end.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-white">{end.title}</span>
                    <span className="text-[11px] text-amber-300 font-medium">{end.subtitle}</span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{end.description}</p>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onComplete(1500, selectedEnding)}
          className="w-full py-3 rounded-xl bg-amber-400 text-zinc-950 font-display text-sm font-bold hover:bg-amber-300 cursor-pointer transition-colors"
        >
          Execute Final Decision
        </button>
      </div>
    </div>
  );
};
