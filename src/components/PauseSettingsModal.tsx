import React, { useState } from 'react';
import {
  Camera,
  CloudRain,
  Code2,
  Compass,
  Droplets,
  ExternalLink,
  FlipHorizontal2,
  Info,
  Layers,
  Mail,
  Monitor,
  Palette,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  SunMedium,
  Users,
  Volume2,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import {
  GameSettings,
  GraphicsQuality,
  RENDER_FEATURE_PRESETS,
  RenderFeatureFlags,
  TimeOfDay,
  WeatherType,
} from '../game/types';

type SettingsTab = 'settings' | 'rendering' | 'cast' | 'about';

interface PauseSettingsModalProps {
  isPausedInGame: boolean;
  initialTab?: SettingsTab;
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onResume: () => void;
  onReturnToMenu: () => void;
}

const RENDER_FEATURE_ITEMS: Array<{
  key: keyof RenderFeatureFlags;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    key: 'proceduralNoise',
    label: 'Procedural Noise',
    desc: 'Generated asphalt, marble, carpet, and concrete grain.',
    icon: Waves,
  },
  {
    key: 'normalMaps',
    label: 'Normal Maps',
    desc: 'Surface micro-relief for pores, hair strands, and seams.',
    icon: Layers,
  },
  {
    key: 'roughnessMap',
    label: 'Roughness Map',
    desc: 'Varied matte cloth versus satin leather and wet stone.',
    icon: Droplets,
  },
  {
    key: 'ambientOcclusion',
    label: 'Ambient Occlusion',
    desc: 'Soft crevice shading and grounded contact depth.',
    icon: Shield,
  },
  {
    key: 'hdri',
    label: 'HDRI',
    desc: 'Studio environment lighting for realistic metal and glass.',
    icon: SunMedium,
  },
  {
    key: 'softShadows',
    label: 'Soft Shadows',
    desc: 'Filtered real-time directional shadows across floors.',
    icon: Sun,
  },
  {
    key: 'planarReflection',
    label: 'Planar Reflection',
    desc: 'Live mirror floor reflections in Lobby & Executive Suite.',
    icon: FlipHorizontal2,
  },
  {
    key: 'subsurfaceScattering',
    label: 'Subsurface Scattering',
    desc: 'Warm dermal skin wrap and translucent hair highlights.',
    icon: Sparkles,
  },
  {
    key: 'particles',
    label: 'Particles',
    desc: 'Atmospheric rain, impact sparks, confetti, and papers.',
    icon: CloudRain,
  },
  {
    key: 'volumetricLight',
    label: 'Volumetric Light',
    desc: 'Diagonal god-ray light shafts through glass and rooftop.',
    icon: Sun,
  },
  {
    key: 'motionBlur',
    label: 'Motion Blur',
    desc: 'Velocity-driven streak during rapid turns and dodges.',
    icon: Wind,
  },
  {
    key: 'colorGrade',
    label: 'Color Grade',
    desc: 'Noir split-tone contrast balancing cool shadows and amber.',
    icon: Palette,
  },
];

const CAST_PROFILES = [
  {
    name: 'Supriti',
    role: 'Main Protagonist · Age 28',
    faction: 'Former Senior Analyst',
    accent: 'border-sky-400/50 bg-[#10192b]',
    badgeCls: 'text-sky-300 bg-sky-500/15 border-sky-400/35',
    bio: 'Sharp, resilient specialist in her signature black leather jacket. Master of tactical gunplay, close-quarters hand-to-hand takedowns, and server decryption.',
  },
  {
    name: 'Mr. Kamlesh',
    role: 'Main Antagonist · Age 45',
    faction: 'Syndicate Director',
    accent: 'border-rose-500/45 bg-[#1d1118]',
    badgeCls: 'text-rose-300 bg-rose-500/15 border-rose-400/35',
    bio: 'Corrupt executive who diverted employee bonus pools into shell companies and fortified ApexCore Tower with armed mercenaries.',
  },
  {
    name: 'Commander Vikram',
    role: 'Floor 15 Security Chief',
    faction: 'Black-Ops Enforcers',
    accent: 'border-amber-500/40 bg-[#1b1710]',
    badgeCls: 'text-amber-300 bg-amber-500/15 border-amber-400/35',
    bio: 'Armored head of private security guarding the 15th-floor Blue Server Vault and Master Executive Keycard.',
  },
  {
    name: 'Bunty',
    role: 'Inside Intelligence Ally',
    faction: 'ApexCore Whistleblower',
    accent: 'border-emerald-500/35 bg-[#101c19]',
    badgeCls: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35',
    bio: 'Supriti’s trusted colleague who tipped her off to Kamlesh’s hidden ledgers and floor security blind spots.',
  },
];

export const PauseSettingsModal: React.FC<PauseSettingsModalProps> = ({
  isPausedInGame,
  initialTab = 'settings',
  settings,
  onUpdateSettings,
  onResume,
  onReturnToMenu,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  const times: TimeOfDay[] = ['morning', 'noon', 'sunset', 'night'];
  const weathers: WeatherType[] = ['clear', 'drizzle', 'rain'];
  const qualities: GraphicsQuality[] = ['ultra', 'high', 'balanced'];
  const enabledFxCount = Object.values(settings.renderFeatures).filter(Boolean).length;

  const toggleFeature = (key: keyof RenderFeatureFlags) => {
    onUpdateSettings({
      renderFeatures: {
        ...settings.renderFeatures,
        [key]: !settings.renderFeatures[key],
      },
    });
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#07090e]/85 pointer-events-auto">
      <div className="w-full max-w-3xl bg-[#10141f] border border-white/15 rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4 gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              {isPausedInGame ? 'Game Paused' : 'Settings & Cast'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Adjust camera, rendering effects, weather, audio, and character dossiers
            </p>
          </div>
          <button
            type="button"
            onClick={onResume}
            className="p-2 rounded-lg bg-[#181e2e] border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#090c14] border border-white/10 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex items-center justify-center gap-2 py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-amber-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span>Controls &amp; Env</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rendering')}
            className={`flex items-center justify-center gap-2 py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'rendering'
                ? 'bg-amber-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Rendering</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cast')}
            className={`flex items-center justify-center gap-2 py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'cast'
                ? 'bg-amber-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Cast</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('about')}
            className={`flex items-center justify-center gap-2 py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'about'
                ? 'bg-amber-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>About</span>
          </button>
        </div>

        {activeTab === 'rendering' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Rendering Effects
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {enabledFxCount} of 12 active · Toggle individual graphics passes or pick a preset
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#090c14] border border-white/10 rounded-lg">
                {(
                  [
                    { id: 'balanced', label: 'Smooth Laptop' },
                    { id: 'high', label: 'Balanced' },
                    { id: 'ultra', label: 'Cinematic' },
                  ] as Array<{ id: GraphicsQuality; label: string }>
                ).map((preset) => {
                  const active = settings.graphicsQuality === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          graphicsQuality: preset.id,
                          renderFeatures: { ...RENDER_FEATURE_PRESETS[preset.id] },
                        })
                      }
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-amber-400 text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {RENDER_FEATURE_ITEMS.map(({ key, label, desc, icon: Icon }) => {
                const enabled = settings.renderFeatures[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleFeature(key)}
                    aria-pressed={enabled}
                    className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                      enabled
                        ? 'bg-[#161c2c] border-amber-400/50 hover:border-amber-400/75'
                        : 'bg-[#0b0e17] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              enabled ? 'text-amber-400' : 'text-zinc-500'
                            }`}
                          />
                          <span
                            className={`text-xs font-bold truncate ${
                              enabled ? 'text-white' : 'text-zinc-300'
                            }`}
                          >
                            {label}
                          </span>
                        </div>
                        <span
                          className={`w-7 h-4 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                            enabled ? 'bg-amber-400 justify-end' : 'bg-zinc-700 justify-start'
                          }`}
                        >
                          <span className="w-3 h-3 rounded-full bg-zinc-950 block" />
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-zinc-400">{desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : activeTab === 'about' ? (
          <div className="space-y-4">
            <div className="p-5 rounded-xl bg-[#090c14] border border-white/10 space-y-4">
              <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-rose-400">
                    Developer Credits
                  </p>
                  <h3 className="font-display text-xl font-bold text-white mt-1">
                    KILL YOUR MANAGER
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    No More Deadlines. No More Excuses. No More Fear.
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-300 shrink-0">
                  <Code2 className="w-5 h-5" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-[#101624] border border-white/10 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                    Developed By
                  </div>
                  <div className="font-display text-sm font-bold text-amber-300">
                    Groovy Developer
                  </div>
                </div>

                <a
                  href="mailto:GullyGroovy@gmail.com"
                  className="p-3.5 rounded-xl bg-[#101624] border border-white/10 hover:border-sky-400/50 transition-colors space-y-1 block"
                >
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                    <Mail className="w-3.5 h-3.5 text-sky-400" />
                    <span>Email</span>
                  </div>
                  <div className="text-xs font-semibold text-white break-all">
                    GullyGroovy@gmail.com
                  </div>
                </a>

                <a
                  href="https://www.instagram.com/techwithgroovy/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-xl bg-[#101624] border border-white/10 hover:border-rose-400/50 transition-colors space-y-1 block"
                >
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                    <span>Instagram</span>
                    <ExternalLink className="w-3.5 h-3.5 text-rose-400" />
                  </div>
                  <div className="text-xs font-semibold text-rose-300 break-all">
                    @techwithgroovy
                  </div>
                </a>
              </div>

              <div className="p-3.5 rounded-xl bg-[#101624] border border-white/8 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300">
                <span>Follow updates &amp; connect with Groovy Developer:</span>
                <a
                  href="https://www.instagram.com/techwithgroovy/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4"
                >
                  <span>https://www.instagram.com/techwithgroovy/</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        ) : activeTab === 'cast' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {CAST_PROFILES.map((c) => (
              <div
                key={c.name}
                className={`p-4 rounded-xl border space-y-2 ${c.accent}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-white">{c.name}</h3>
                    <div className="text-[11px] text-zinc-400">{c.role}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${c.badgeCls}`}
                  >
                    {c.faction}
                  </span>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">{c.bio}</p>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Environment: Time of Day & Weather */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <Sun className="w-4 h-4 text-amber-400" />
                    <span>Time of Day</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#090c14] rounded-lg border border-white/10">
                    {times.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onUpdateSettings({ timeOfDay: t })}
                        className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                          settings.timeOfDay === t
                            ? 'bg-amber-400 text-zinc-950 font-bold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center justify-between text-xs text-zinc-300 pt-1 cursor-pointer">
                    <span>Dynamic Day/Night Auto-Cycle</span>
                    <input
                      type="checkbox"
                      checked={settings.autoCycleTime}
                      onChange={(e) => onUpdateSettings({ autoCycleTime: e.target.checked })}
                      className="accent-amber-400 w-4 h-4"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <CloudRain className="w-4 h-4 text-sky-400" />
                    <span>Dynamic Weather</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#090c14] rounded-lg border border-white/10">
                    {weathers.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onUpdateSettings({ weather: w })}
                        className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                          settings.weather === w
                            ? 'bg-sky-400 text-zinc-950 font-bold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <Monitor className="w-4 h-4 text-emerald-400" />
                    <span>Graphics Quality</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#090c14] rounded-lg border border-white/10">
                    {qualities.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onUpdateSettings({ graphicsQuality: q })}
                        className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                          settings.graphicsQuality === q
                            ? 'bg-emerald-400 text-zinc-950 font-bold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rendering')}
                    className="text-xs font-medium text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer pt-1"
                  >
                    Customize all 12 rendering effects ({enabledFxCount} active)
                  </button>
                </div>
              </div>

              {/* Camera & Audio */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <Camera className="w-4 h-4 text-sky-400" />
                    <span>Camera Perspective</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#090c14] rounded-lg border border-white/10">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ viewMode: 'fps' })}
                      className={`py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                        settings.viewMode === 'fps'
                          ? 'bg-sky-400 text-zinc-950 font-bold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      First-Person (CS)
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ viewMode: 'tps' })}
                      className={`py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                        settings.viewMode === 'tps'
                          ? 'bg-sky-400 text-zinc-950 font-bold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Third-Person
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-200">
                    <span className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-amber-400" />
                      <span>Camera Distance</span>
                    </span>
                    <span className="font-mono-tabular text-amber-400">
                      {settings.cameraDistance.toFixed(1)}m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3.0}
                    max={10.5}
                    step={0.2}
                    value={settings.cameraDistance}
                    onChange={(e) =>
                      onUpdateSettings({ cameraDistance: parseFloat(e.target.value) })
                    }
                    className="w-full game-slider"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-200">
                    <span>Aim &amp; Camera Sensitivity</span>
                    <span className="font-mono-tabular text-sky-400">
                      {settings.mouseSensitivity.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.1}
                    value={settings.mouseSensitivity}
                    onChange={(e) =>
                      onUpdateSettings({ mouseSensitivity: parseFloat(e.target.value) })
                    }
                    className="w-full game-slider"
                  />
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <Volume2 className="w-4 h-4 text-amber-400" />
                    <span>3D Audio &amp; Music</span>
                  </div>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs text-zinc-400">
                      <span>Master Volume</span>
                      <span className="font-mono-tabular">{Math.round(settings.masterVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.masterVolume}
                      onChange={(e) =>
                        onUpdateSettings({ masterVolume: parseFloat(e.target.value) })
                      }
                      className="w-full game-slider"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs text-zinc-400">
                      <span>Background Music</span>
                      <span className="font-mono-tabular">{Math.round(settings.musicVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.musicVolume}
                      onChange={(e) =>
                        onUpdateSettings({ musicVolume: parseFloat(e.target.value) })
                      }
                      className="w-full game-slider"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs text-zinc-400">
                      <span>Sound Effects</span>
                      <span className="font-mono-tabular">{Math.round(settings.sfxVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.sfxVolume}
                      onChange={(e) =>
                        onUpdateSettings({ sfxVolume: parseFloat(e.target.value) })
                      }
                      className="w-full game-slider"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Accessibility & Navigation Assistance */}
            <div className="bg-[#090c14] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Compass className="w-4 h-4" />
                  <span>Accessibility &amp; Navigation Assistance</span>
                </div>
                <span className="text-[11px] text-zinc-400">Keyboard &amp; Controller Ready</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-zinc-200">
                <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#101624] border border-white/8 cursor-pointer">
                  <span>Corridor Path Guidance</span>
                  <input
                    type="checkbox"
                    checked={settings.navAssistance}
                    onChange={(e) => onUpdateSettings({ navAssistance: e.target.checked })}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#101624] border border-white/8 cursor-pointer">
                  <span>Larger Objective Markers</span>
                  <input
                    type="checkbox"
                    checked={settings.largeMarkers}
                    onChange={(e) => onUpdateSettings({ largeMarkers: e.target.checked })}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#101624] border border-white/8 cursor-pointer">
                  <span>High-Contrast 3D Signs</span>
                  <input
                    type="checkbox"
                    checked={settings.highContrastSigns}
                    onChange={(e) => onUpdateSettings({ highContrastSigns: e.target.checked })}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#101624] border border-white/8 cursor-pointer">
                  <span>Voice Navigation</span>
                  <input
                    type="checkbox"
                    checked={settings.voiceNavigation}
                    onChange={(e) => onUpdateSettings({ voiceNavigation: e.target.checked })}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
              </div>
            </div>
          </>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
          <div className="text-xs text-zinc-400">
            1/2/3 Weapons · LMB Shoot · RMB/V ADS · P FPS/TPS · C Crouch · Space Dodge · R Reload
          </div>
          <div className="flex items-center gap-3">
            {isPausedInGame && (
              <button
                type="button"
                onClick={onReturnToMenu}
                className="px-4 py-2 rounded-lg bg-[#181e2e] border border-white/10 text-xs font-medium text-zinc-200 hover:bg-[#222a40] cursor-pointer"
              >
                Main Menu
              </button>
            )}
            <button
              type="button"
              onClick={onResume}
              className="px-5 py-2 rounded-lg bg-amber-400 text-zinc-950 font-display text-xs font-bold hover:bg-amber-300 cursor-pointer"
            >
              {isPausedInGame ? 'Resume Game' : 'Apply & Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
