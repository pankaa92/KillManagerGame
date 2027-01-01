import { useEffect, useRef, useState } from 'react';
import type { GameEngine } from './game/GameEngine';
import {
  GameSettings,
  GraphicsQuality,
  HUDState,
  MISSIONS,
  RENDER_FEATURE_PRESETS,
} from './game/types';
import { MainMenu } from './components/MainMenu';
import { GameHUD } from './components/GameHUD';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { InteractiveChallengeModal } from './components/InteractiveChallengeModal';
import { PauseSettingsModal } from './components/PauseSettingsModal';
import { ElevatorModal } from './components/ElevatorModal';
import { VictoryBustedModal } from './components/VictoryBustedModal';

const INITIAL_HUD: HUDState = {
  mode: 'menu',
  characterId: 'supriti',
  missionNumber: MISSIONS[0].number,
  missionTitle: MISSIONS[0].title,
  missionSubtitle: MISSIONS[0].subtitle,
  stepIndex: 0,
  totalSteps: MISSIONS[0].steps.length,
  objectiveTitle: MISSIONS[0].steps[0].title,
  objectiveDescription: MISSIONS[0].steps[0].description,
  health: 100,
  maxHealth: 100,
  stamina: 100,
  suspicion: 0,
  ammoInMag: 30,
  magSize: 30,
  ammoReserve: 120,
  isReloading: false,
  isAiming: false,
  isInCover: false,
  isDodging: false,
  isCrouching: false,
  isDetected: false,
  hitmarkerActive: false,
  damageFlash: 0,
  aimScreenX: 50,
  aimScreenY: 50,
  keycardLevel: 0,
  currentFloor: 0,
  inVehicle: false,
  vehicleSpeedKmh: 0,
  nearbyPrompt: null,
  nearbySubPrompt: null,
  meleeCooldown: 0,
  dodgeCooldown: 0,
  enemiesDefeated: 0,
  destructiblesBroken: 0,
  evidenceCollected: 0,
  totalEvidence: 4,
  boss: null,
  elevatorRide: null,
  endingId: null,
  timeOfDay: 'night',
  clockLabel: '22:30',
  weather: 'drizzle',
  playerX: 0,
  playerZ: 9.2,
  playerYaw: Math.PI,
  camYaw: Math.PI,
  navDirectionText: 'Go Straight Ahead',
  navDistanceMeters: 12,
  navAngleDeg: 0,
  navLandmarkHint: 'B1 Parking -> Level-1 Card',
  minimapBlips: [],
  activeCutscene: null,
  cutsceneIndex: 0,
  activeChallenge: null,
  toasts: [],
  score: 0,
  isSoftwareRenderer: false,
  viewMode: 'fps',
  activeWeapon: 'rifle',
  weaponName: 'M4A4-Pulse',
  rifleAmmoInMag: 30,
  rifleAmmoReserve: 120,
  pistolAmmoInMag: 12,
  pistolAmmoReserve: 60,
  crosshairSpread: 0,
  pointerLocked: false,
  floorHostilesRemaining: 3,
  killFeed: [],
  meleeBrawlMode: false,
  meleeComboCount: 0,
  meleeComboStep: 0,
  isBlocking: false,
  counterWindowActive: false,
  isLockedOn: false,
  finisherReady: false,
  grabReady: false,
  bossTargetScreen: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HUDState>(INITIAL_HUD);
  const [sceneReady, setSceneReady] = useState(false);
  const [menuSettingsOpen, setMenuSettingsOpen] = useState(false);
  const [menuModalTab, setMenuModalTab] = useState<'settings' | 'cast' | 'about'>('settings');
  const [settings, setSettings] = useState<GameSettings>({
    viewMode: 'fps',
    cameraDistance: 4.8,
    graphicsQuality: 'high',
    renderFeatures: { ...RENDER_FEATURE_PRESETS.high },
    weather: 'drizzle',
    timeOfDay: 'night',
    autoCycleTime: false,
    masterVolume: 0.75,
    musicVolume: 0.45,
    sfxVolume: 0.8,
    mouseSensitivity: 1.0,
    navAssistance: true,
    largeMarkers: false,
    highContrastSigns: false,
    voiceNavigation: false,
  });

  useEffect(() => {
    let disposed = false;
    let engine: GameEngine | null = null;
    let rafId = 0;

    // Defer importing and booting the heavy 3D engine until after the preloader paints
    rafId = requestAnimationFrame(() => {
      import('./game/GameEngine')
        .then(({ GameEngine: EngineClass }) => {
          if (disposed || !canvasMountRef.current) return;
          engine = new EngineClass(
            canvasMountRef.current,
            (nextHud) => {
              setHud(nextHud);
            },
            (recommended: GraphicsQuality) => {
              setSettings((prev) => ({
                ...prev,
                graphicsQuality: recommended,
                renderFeatures: { ...RENDER_FEATURE_PRESETS[recommended] },
              }));
            },
          );
          engineRef.current = engine;
          setSceneReady(true);
        })
        .catch(() => {
          // Keep preloader graceful if dynamic import is interrupted on unmount
        });
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next: GameSettings = { ...prev, ...partial };
      if (partial.graphicsQuality && !partial.renderFeatures) {
        next.renderFeatures = { ...RENDER_FEATURE_PRESETS[partial.graphicsQuality] };
      }
      return next;
    });
    engineRef.current?.updateSettings(partial);
  };

  const handleToggleCover = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }));
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090b10]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Immediate First-Paint Preloader while WebGL Shaders Warm */}
      {!sceneReady && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#090b10] text-slate-100 select-none">
          <div className="text-xs font-semibold tracking-[0.28em] uppercase text-amber-400 mb-3">
            KILL YOUR MANAGER
          </div>
          <div className="w-56 h-1.5 bg-slate-800 rounded-full overflow-hidden mb-3">
            <div className="h-full w-2/3 bg-amber-500 rounded-full" />
          </div>
          <div className="text-xs text-slate-400 tracking-wide">
            Preparing 3D Tactical Arena...
          </div>
        </div>
      )}

      {/* Main Menu */}
      {sceneReady && hud.mode === 'menu' && !menuSettingsOpen && (
        <MainMenu
          onStartGame={(mIdx = 0) => engineRef.current?.startNewGame('supriti', mIdx)}
          onOpenSettings={() => {
            setMenuModalTab('settings');
            setMenuSettingsOpen(true);
          }}
          onOpenAbout={() => {
            setMenuModalTab('about');
            setMenuSettingsOpen(true);
          }}
        />
      )}

      {/* Main Menu Settings & About */}
      {hud.mode === 'menu' && menuSettingsOpen && (
        <PauseSettingsModal
          isPausedInGame={false}
          initialTab={menuModalTab}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResume={() => setMenuSettingsOpen(false)}
          onReturnToMenu={() => setMenuSettingsOpen(false)}
        />
      )}

      {/* Live Gameplay HUD */}
      {hud.mode === 'playing' && (
        <GameHUD
          hud={hud}
          largeMarkers={settings.largeMarkers}
          onPause={() => engineRef.current?.setMode('paused')}
          onInteract={() => engineRef.current?.triggerInteract()}
          onFire={() => engineRef.current?.firePlayerWeapon(true)}
          onReload={() => engineRef.current?.triggerReload()}
          onMelee={() =>
            hud.meleeBrawlMode
              ? engineRef.current?.triggerLightPunch()
              : engineRef.current?.triggerMeleeStrike()
          }
          onHeavyPunch={() => engineRef.current?.triggerHeavyPunch()}
          onBlockToggle={() => engineRef.current?.setBlocking(!hud.isBlocking)}
          onGrabSlam={() => engineRef.current?.triggerGrabSlam()}
          onFinisher={() => engineRef.current?.triggerContextualFinisher()}
          onToggleLockOn={() => engineRef.current?.toggleTargetLock()}
          onDodge={() => engineRef.current?.triggerDodgeRoll()}
          onToggleCover={handleToggleCover}
          onSelectWeapon={(slot) => engineRef.current?.switchWeapon(slot)}
          onToggleViewMode={() => engineRef.current?.toggleViewMode()}
        />
      )}

      {/* Cinematic Story Cutscene Overlay */}
      {hud.mode === 'cutscene' && hud.activeCutscene && (
        <CutsceneOverlay
          lines={hud.activeCutscene}
          index={hud.cutsceneIndex}
          onNext={() => engineRef.current?.advanceCutscene()}
          onSkip={() => engineRef.current?.skipCutscene()}
        />
      )}

      {/* Interactive Vault Decryption, Syndicate Crack & Ending Selector */}
      {hud.mode === 'challenge' && hud.activeChallenge && (
        <InteractiveChallengeModal
          challenge={hud.activeChallenge}
          onComplete={(bonus, chosenEnding) =>
            engineRef.current?.completeChallenge(bonus, chosenEnding)
          }
          onCancel={() => engineRef.current?.cancelChallenge()}
        />
      )}

      {/* Interactive 20-Floor + B1 Elevator Picker */}
      {hud.mode === 'elevator' && (
        <ElevatorModal
          currentFloor={hud.currentFloor}
          keycardLevel={hud.keycardLevel}
          onSelectFloor={(f) => engineRef.current?.selectElevatorFloor(f)}
          onClose={() => engineRef.current?.setMode('playing')}
        />
      )}

      {/* In-Game Pause & Settings Modal */}
      {hud.mode === 'paused' && (
        <PauseSettingsModal
          isPausedInGame={true}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResume={() => engineRef.current?.setMode('playing')}
          onReturnToMenu={() => engineRef.current?.setMode('menu')}
        />
      )}

      {/* Victory / Busted Modals */}
      {(hud.mode === 'victory' || hud.mode === 'busted') && (
        <VictoryBustedModal
          hud={hud}
          onContinueFreeRoam={() => engineRef.current?.continueFreeRoam()}
          onRetryFromBusted={() => engineRef.current?.retryFromBusted()}
          onPlayAgain={() => engineRef.current?.startNewGame('supriti', 0)}
        />
      )}
    </div>
  );
}
