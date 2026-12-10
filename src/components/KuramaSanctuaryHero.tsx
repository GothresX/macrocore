import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Dumbbell,
  Flame,
  Lock,
  Maximize2,
  Moon,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MacroTargets, MascotAccessoryId, MascotSettings } from '../types';
import {
  buildContextualMessage,
  KURAMA_ACCESSORIES,
  KuramaGag,
  KuramaVitals,
} from '../lib/kuramaBrain';
import { KuramaSoundId, playKuramaSound, unlockKuramaAudio } from '../lib/kuramaAudio';
import { KURAMA_RIG_LAYERS, KuramaRig } from './KuramaRig';

export interface KuramaEventSignal {
  id: number;
  type: 'meal_logged' | 'water_logged' | 'weight_logged' | 'hybrid_workout' | 'protein_goal';
  mealName?: string;
  weightKg?: number;
}

interface KuramaSanctuaryHeroProps {
  settings: MascotSettings;
  vitals: KuramaVitals;
  targets: MacroTargets;
  kcalConsumed: number;
  kcalRemaining: number;
  totals: {
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  waterMl: number;
  waterGoalMl: number;
  onAddWater: (deltaMl: number) => void;
  onOpenCamera: () => void;
  externalExpandOpen: boolean;
  onCloseExternalExpand: () => void;
  eventSignal: KuramaEventSignal | null;
  onUpdateSettings: (updater: (prev: MascotSettings) => MascotSettings) => void;
}

type SkyPhase = 'dawn' | 'day' | 'sunset' | 'night';

function getSkyPhase(): SkyPhase {
  const h = new Date().getHours();
  if (h >= 5 && h < 9) return 'dawn';
  if (h >= 9 && h < 17) return 'day';
  if (h >= 17 && h < 19.5) return 'sunset';
  return 'night';
}

const SKY_GRADIENTS: Record<SkyPhase, string> = {
  night: 'linear-gradient(180deg, #000000 0%, #050510 62%, #0c0710 100%)',
  dawn: 'linear-gradient(180deg, #04050e 0%, #110c1c 62%, #24131c 100%)',
  day: 'linear-gradient(180deg, #020409 0%, #090d16 64%, #101219 100%)',
  sunset: 'linear-gradient(180deg, #05030a 0%, #180914 60%, #2b1014 100%)',
};

const GAG_SOUND_MAP: Partial<Record<KuramaGag, KuramaSoundId>> = {
  pet: 'pet',
  eating: 'eat',
  drinking: 'water',
  sleep: 'sleep',
  startled: 'startled',
  cool: 'cool',
  barbell: 'barbell',
  pushups: 'pushups',
  torii_peek: 'peek',
  firefly: 'fetch',
  stretch: 'yawn',
  fetch: 'fetch',
  roll: 'roll',
  tailchase: 'tailchase',
  teleport: 'teleport',
  dead: 'dead',
};

const PLAYGROUND_GAGS: Array<{ id: KuramaGag; emoji: string; label: string }> = [
  { id: 'firefly', emoji: '✨', label: 'Luciérnaga' },
  { id: 'torii_peek', emoji: '⛩️', label: 'Espiar Torii' },
  { id: 'stretch', emoji: '🐾', label: 'Estirarse' },
  { id: 'barbell', emoji: '🏋️', label: 'Pesa' },
  { id: 'pushups', emoji: '💪', label: 'Flexiones' },
  { id: 'cool', emoji: '😎', label: 'Cool' },
  { id: 'sleep', emoji: '😴', label: 'Cojín Zzz' },
  { id: 'eating', emoji: '🍗', label: 'Comer' },
  { id: 'drinking', emoji: '💧', label: 'Beber' },
  { id: 'roll', emoji: '⚪', label: 'Rodar' },
  { id: 'tailchase', emoji: '🌀', label: '9 Colas' },
  { id: 'teleport', emoji: '⚡', label: 'Chakra' },
  { id: 'dead', emoji: '💀', label: 'Drama' },
];

const STARS = [
  { x: 10, y: 14, s: 1.5, d: 0 },
  { x: 24, y: 26, s: 1.2, d: 0.9 },
  { x: 38, y: 12, s: 1.8, d: 1.5 },
  { x: 52, y: 20, s: 1.3, d: 0.4 },
  { x: 64, y: 10, s: 1.6, d: 2.1 },
  { x: 78, y: 24, s: 1.2, d: 1.2 },
  { x: 90, y: 15, s: 1.5, d: 2.6 },
  { x: 46, y: 34, s: 1.1, d: 1.8 },
];

export const KuramaSanctuaryHero: React.FC<KuramaSanctuaryHeroProps> = ({
  settings,
  vitals,
  targets,
  kcalConsumed,
  kcalRemaining,
  totals,
  waterMl,
  waterGoalMl,
  onAddWater,
  onOpenCamera,
  externalExpandOpen,
  onCloseExternalExpand,
  eventSignal,
  onUpdateSettings,
}) => {
  const [gag, setGag] = useState<KuramaGag>(settings.sleeping ? 'sleep' : 'idle');
  const [foxX, setFoxX] = useState<number>(48); // 16..84 (%) across the sanctuary floor
  const [isWalking, setIsWalking] = useState(false);
  const [facingLeft, setFacingLeft] = useState(false);
  const [behindTorii, setBehindTorii] = useState(false);
  const [lanternHit, setLanternHit] = useState(false);
  const [showTeleportFx, setShowTeleportFx] = useState(false);
  const [orbTargetX, setOrbTargetX] = useState<number | null>(null);
  const [message, setMessage] = useState<string>(() =>
    buildContextualMessage('app_open', vitals)
  );
  const [expandedOpen, setExpandedOpen] = useState(false);

  const skyPhase = useMemo(() => getSkyPhase(), []);
  const foxXRef = useRef(foxX);
  const gagRef = useRef(gag);
  const gagTimerRef = useRef<number | null>(null);
  const walkTimerRef = useRef<number | null>(null);
  const pokeRef = useRef({ count: 0, lastAt: 0 });
  const vitalsRef = useRef(vitals);
  const settingsRef = useRef(settings);

  foxXRef.current = foxX;
  gagRef.current = gag;
  vitalsRef.current = vitals;
  settingsRef.current = settings;

  // Preload Live2D Concept C layers cleanly
  useEffect(() => {
    Object.values(KURAMA_RIG_LAYERS).forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  useEffect(() => {
    const unlock = () => unlockKuramaAudio();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    if (externalExpandOpen) setExpandedOpen(true);
  }, [externalExpandOpen]);

  const closeExpanded = () => {
    setExpandedOpen(false);
    onCloseExternalExpand();
  };

  const triggerHaptic = useCallback((pattern: number | number[]) => {
    if (settingsRef.current.haptics && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported browsers
      }
    }
  }, []);

  const triggerSound = useCallback((snd: KuramaSoundId) => {
    playKuramaSound(snd, settingsRef.current.soundEnabled !== false);
  }, []);

  const walkToX = useCallback((destX: number, durationMs = 700) => {
    const clamped = Math.max(16, Math.min(84, destX));
    const dist = Math.abs(clamped - foxXRef.current);
    if (dist < 4) return;
    setFacingLeft(clamped < foxXRef.current);
    setIsWalking(true);
    setFoxX(clamped);
    if (walkTimerRef.current !== null) window.clearTimeout(walkTimerRef.current);
    walkTimerRef.current = window.setTimeout(() => {
      setIsWalking(false);
      walkTimerRef.current = null;
    }, durationMs);
  }, []);

  const triggerScene = useCallback(
    (
      nextGag: KuramaGag,
      opts?: {
        targetX?: number;
        durationMs?: number;
        message?: string;
        playSound?: boolean;
        soundOverride?: KuramaSoundId;
      }
    ) => {
      if (gagTimerRef.current !== null) {
        window.clearTimeout(gagTimerRef.current);
        gagTimerRef.current = null;
      }

      setBehindTorii(nextGag === 'torii_peek');

      // Move Kurama to the matching prop spot in the sanctuary!
      if (opts?.targetX !== undefined) {
        walkToX(opts.targetX, nextGag === 'roll' ? 1400 : 650);
      } else if (nextGag === 'sleep') {
        walkToX(24, 700); // Plush cushion on left
      } else if (nextGag === 'eating') {
        walkToX(68, 650); // Food bowl on right
      } else if (nextGag === 'drinking') {
        walkToX(80, 650); // Water bowl on far right
      } else if (nextGag === 'torii_peek') {
        walkToX(44, 520); // Behind Torii pillar!
      } else if (nextGag === 'roll') {
        walkToX(foxXRef.current < 50 ? 80 : 22, 1600);
      } else if (nextGag === 'teleport') {
        setShowTeleportFx(true);
        triggerHaptic([14, 34, 18]);
        window.setTimeout(() => {
          setFoxX(foxXRef.current < 50 ? 74 : 26);
        }, 420);
        window.setTimeout(() => setShowTeleportFx(false), 950);
      }

      setGag(nextGag);
      gagRef.current = nextGag;

      if (opts?.playSound !== false) {
        const snd = opts?.soundOverride ?? GAG_SOUND_MAP[nextGag];
        if (snd) triggerSound(snd);
      }

      if (nextGag === 'barbell' || nextGag === 'dead') {
        triggerHaptic([22, 28, 38]);
      } else if (nextGag === 'startled') {
        triggerHaptic([24, 18, 24]);
      }

      if (opts?.message) {
        setMessage(opts.message);
      } else if (nextGag !== 'idle') {
        const key = nextGag === 'eating' ? 'meal_logged' : nextGag;
        setMessage(buildContextualMessage(key, vitalsRef.current));
      }

      if (nextGag !== 'idle' && nextGag !== 'sleep') {
        const durations: Record<KuramaGag, number> = {
          idle: 0,
          sleep: 0,
          pet: 2200,
          eating: 3200,
          drinking: 2600,
          startled: 1700,
          cool: 4000,
          barbell: 3600,
          pushups: 3600,
          torii_peek: 3000,
          firefly: 2400,
          stretch: 2400,
          fetch: 1600,
          roll: 1900,
          tailchase: 2500,
          teleport: 1050,
          dead: 3400,
        };
        const dur = opts?.durationMs ?? durations[nextGag];
        gagTimerRef.current = window.setTimeout(() => {
          setBehindTorii(false);
          setGag(settingsRef.current.sleeping ? 'sleep' : 'idle');
          gagRef.current = settingsRef.current.sleeping ? 'sleep' : 'idle';
          gagTimerRef.current = null;
        }, dur);
      }
    },
    [triggerHaptic, triggerSound, walkToX]
  );

  // Sync sleep toggle from settings
  useEffect(() => {
    if (settings.sleeping && gagRef.current !== 'sleep') {
      setFoxX(24);
      setGag('sleep');
    } else if (!settings.sleeping && gagRef.current === 'sleep') {
      setGag('idle');
    }
  }, [settings.sleeping]);

  // Refresh greeting when Hybrid Coach completes or meal count changes on mount
  useEffect(() => {
    if (vitals.hybridDone && vitals.hybridSessionKey !== 'rest') {
      setMessage(buildContextualMessage('app_open', vitals));
    }
  }, [vitals.hybridDone, vitals.hybridSessionKey, vitals]);

  // React live to real MacroCore & Hybrid Coach events
  const lastEventIdRef = useRef(0);
  useEffect(() => {
    if (!eventSignal || eventSignal.id === lastEventIdRef.current) return;
    lastEventIdRef.current = eventSignal.id;

    if (eventSignal.type === 'meal_logged') {
      triggerScene('eating', {
        soundOverride: 'eat',
        message: buildContextualMessage('meal_logged', vitalsRef.current, {
          mealName: eventSignal.mealName,
        }),
      });
    } else if (eventSignal.type === 'protein_goal') {
      triggerScene('cool', {
        targetX: 50,
        durationMs: 4500,
        soundOverride: 'celebrate',
        message: buildContextualMessage('protein_goal', vitalsRef.current),
      });
    } else if (eventSignal.type === 'water_logged') {
      triggerScene('drinking', {
        soundOverride: 'water',
        message: buildContextualMessage('water_logged', vitalsRef.current),
      });
    } else if (eventSignal.type === 'weight_logged') {
      triggerScene('pet', {
        targetX: 50,
        soundOverride: 'pet',
        message: buildContextualMessage('weight_logged', vitalsRef.current, {
          weightKg: eventSignal.weightKg,
        }),
      });
    } else if (eventSignal.type === 'hybrid_workout') {
      triggerScene(vitalsRef.current.hybridSessionKey === 'rest' ? 'cool' : 'pushups', {
        targetX: 50,
        durationMs: 4200,
        soundOverride: 'celebrate',
        message: buildContextualMessage('hybrid_workout', vitalsRef.current),
      });
    }
  }, [eventSignal, triggerScene]);

  // Rich Autonomous Life inside the Kitsune Sanctuary (patrols, firefly leaps, Torii peeks, stretches, naps!)
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (gagRef.current !== 'idle' || settingsRef.current.sleeping) return;
      const roll = Math.random();
      if (roll < 0.42) {
        // Patrol smoothly to a spot in the sanctuary
        walkToX(22 + Math.random() * 58, 900);
      } else {
        const pool: KuramaGag[] = [
          'firefly',
          'torii_peek',
          'stretch',
          'cool',
          'tailchase',
          'roll',
          'teleport',
          'barbell',
        ];
        if (vitalsRef.current.hybridDone) pool.push('pushups', 'pushups');
        if (skyPhase === 'night') pool.push('sleep');
        const pick = pool[Math.floor(Math.random() * pool.length)];
        triggerScene(pick, { playSound: false });
      }
    }, 11500);
    return () => window.clearInterval(interval);
  }, [skyPhase, triggerScene, walkToX]);

  useEffect(() => {
    return () => {
      if (gagTimerRef.current !== null) window.clearTimeout(gagTimerRef.current);
      if (walkTimerRef.current !== null) window.clearTimeout(walkTimerRef.current);
    };
  }, []);

  // Direct interactions on Kurama & Sanctuary Props
  const handleTapKurama = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockKuramaAudio();
    const now = Date.now();
    if (gagRef.current === 'sleep') {
      if (settings.sleeping) {
        onUpdateSettings((prev) => ({ ...prev, sleeping: false }));
      }
      triggerScene('startled', {
        message: buildContextualMessage('startled', vitalsRef.current),
      });
      return;
    }

    if (now - pokeRef.current.lastAt < 650) {
      pokeRef.current.count += 1;
    } else {
      pokeRef.current.count = 1;
    }
    pokeRef.current.lastAt = now;

    if (pokeRef.current.count >= 5) {
      pokeRef.current.count = 0;
      triggerScene('dead');
    } else {
      triggerHaptic(14);
      onUpdateSettings((prev) => ({
        ...prev,
        xp: prev.xp + 3,
        petsCount: prev.petsCount + 1,
      }));
      triggerScene('pet');
    }
  };

  const handleTapLantern = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockKuramaAudio();
    triggerHaptic(10);
    triggerSound('lantern');
    setLanternHit(false);
    window.requestAnimationFrame(() => setLanternHit(true));
    window.setTimeout(() => setLanternHit(false), 1150);
    setMessage(buildContextualMessage('lantern', vitalsRef.current));
  };

  const handleTapTorii = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockKuramaAudio();
    triggerScene('torii_peek');
  };

  const handleTapCushion = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockKuramaAudio();
    if (gagRef.current === 'sleep') {
      onUpdateSettings((prev) => ({ ...prev, sleeping: false }));
      triggerScene('startled');
    } else {
      triggerScene('sleep');
    }
  };

  const handleTapFoodBowl = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockKuramaAudio();
    triggerScene('eating');
  };

  const handleTapWaterBowl = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockKuramaAudio();
    triggerScene('drinking');
  };

  const handleTapFirefly = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockKuramaAudio();
    triggerHaptic(12);
    triggerScene('firefly', { targetX: 50 });
  };

  const handleThrowChakraOrb = (targetPct?: number) => {
    unlockKuramaAudio();
    const dest = targetPct ?? (foxXRef.current < 50 ? 74 : 26);
    setOrbTargetX(dest);
    triggerHaptic(14);
    onUpdateSettings((prev) => ({
      ...prev,
      sleeping: false,
      xp: prev.xp + 4,
    }));
    triggerScene('fetch', {
      targetX: dest,
      durationMs: 1400,
      soundOverride: 'fetch',
      message: buildContextualMessage('fetch', vitalsRef.current),
    });
    window.setTimeout(() => setOrbTargetX(null), 980);
  };

  const toggleAccessory = (id: MascotAccessoryId) => {
    if (!vitals.unlockedAccessories.includes(id)) return;
    unlockKuramaAudio();
    triggerSound('cool');
    onUpdateSettings((prev) => {
      const exists = prev.activeAccessories.includes(id);
      return {
        ...prev,
        activeAccessories: exists
          ? prev.activeAccessories.filter((a) => a !== id)
          : [...prev.activeAccessories, id],
      };
    });
  };

  // Calorie Ring SVG Math (compact 112px ring on left)
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference * (1 - Math.min(1, kcalConsumed / Math.max(1, targets.calories)));

  // Reusable Sanctuary Stage Renderer (used both in Compact Hero right panel AND Full-Width Playground Modal!)
  const renderSanctuaryStage = (isWide: boolean) => {
    const foxPx = isWide ? 114 : 84;
    const waterFillH = Math.max(2, Math.round((vitals.waterPct / 100) * 6));
    const foodMoundOp = vitals.caloriesPct > 5 ? 1 : 0.3;

    return (
      <div
        className={`relative w-full ${isWide ? 'h-[238px]' : 'h-[168px]'} overflow-hidden select-none`}
        onClick={
          isWide
            ? (e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
                handleThrowChakraOrb(Math.max(18, Math.min(82, pct)));
              }
            : undefined
        }
      >
        {/* Horizon Subtle Silhouette Hills */}
        <svg
          viewBox="0 0 320 120"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-4 w-full h-[76%] pointer-events-none opacity-65"
        >
          <path
            d="M0,95 Q65,58 140,84 Q225,48 320,82 L320,120 L0,120 Z"
            fill="#090912"
          />
          <path
            d="M0,104 Q95,78 190,98 Q260,76 320,96 L320,120 L0,120 Z"
            fill="#0d0c14"
          />
        </svg>

        {/* Night Crescent Moon or Sunset Glow */}
        {skyPhase === 'night' && (
          <div className="absolute top-2.5 left-3 pointer-events-none opacity-85">
            <svg width="22" height="22" viewBox="0 0 24 24">
              <path
                d="M15.5 3.5a8.5 8.5 0 1 0 5 15.2A7 7 0 0 1 15.5 3.5Z"
                fill="#fef3c7"
                opacity="0.9"
              />
            </svg>
          </div>
        )}

        {/* Twinkling Stars (Night / Dawn / Sunset) */}
        {skyPhase !== 'day' &&
          STARS.map((st, idx) => (
            <span
              key={idx}
              className="absolute rounded-full bg-zinc-200 pointer-events-none sanctuary-star"
              style={{
                left: `${st.x}%`,
                top: `${st.y}%`,
                width: st.s * 2,
                height: st.s * 2,
                animationDelay: `${st.d}s`,
              }}
            />
          ))}

        {/* Interactive Floating Chakra Fireflies */}
        <button
          type="button"
          onClick={handleTapFirefly}
          aria-label="Atraparlo: luciérnaga de chakra"
          className="absolute top-6 left-[34%] w-6 h-6 flex items-center justify-center cursor-pointer sanctuary-firefly z-20"
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{
              backgroundColor: 'var(--accent)',
              boxShadow: '0 0 10px 2px var(--accent)',
            }}
          />
        </button>
        <span
          className="absolute top-12 right-[22%] w-1.5 h-1.5 rounded-full pointer-events-none sanctuary-firefly"
          style={{
            backgroundColor: 'var(--accent)',
            boxShadow: '0 0 8px 1px var(--accent)',
            animationDelay: '1.8s',
          }}
        />

        {/* Interactive Minimalist Japanese Torii Gate */}
        <button
          type="button"
          onClick={handleTapTorii}
          aria-label="Arco Torii · toca para que Kurama se asome"
          className={`absolute bottom-5 ${isWide ? 'left-[38%] w-32 h-32' : 'left-[22%] w-24 h-24'} ${behindTorii ? 'z-20' : 'z-10'} cursor-pointer group focus:outline-none`}
        >
          <svg viewBox="0 0 120 110" className="w-full h-full overflow-visible">
            {/* Top curved Kasagi beam */}
            <path
              d="M6,18 Q60,28 114,18 L110,27 Q60,35 10,27 Z"
              fill="#1b1116"
              stroke="var(--accent)"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
            {/* Secondary Nuki beam */}
            <rect x="18" y="37" width="84" height="6" rx="2" fill="#171015" stroke="#2c1d24" strokeWidth="1" />
            {/* Center plaque */}
            <rect x="54" y="27" width="12" height="14" rx="2" fill="#120c10" stroke="var(--accent)" strokeOpacity="0.6" strokeWidth="1" />
            {/* Twin pillars */}
            <rect x="26" y="28" width="9" height="78" rx="2" fill="#161015" stroke="#2a1d24" strokeWidth="1" />
            <rect x="85" y="28" width="9" height="78" rx="2" fill="#161015" stroke="#2a1d24" strokeWidth="1" />
          </svg>
        </button>

        {/* Interactive Hanging Glowing Paper Lantern */}
        <button
          type="button"
          onClick={handleTapLantern}
          aria-label="Linterna del santuario · toca para balancearla"
          className={`absolute ${isWide ? 'top-10 left-[57%]' : 'top-9 left-[60%]'} z-20 w-7 h-10 flex flex-col items-center cursor-pointer focus:outline-none ${
            lanternHit ? 'sanctuary-lantern-hit' : 'sanctuary-lantern'
          }`}
        >
          <span className="w-px h-2 bg-zinc-600" />
          <span
            className="w-4 h-5 rounded-md border flex items-center justify-center relative"
            style={{
              backgroundColor: 'var(--accent)',
              borderColor: '#ffffff44',
              boxShadow: lanternHit
                ? '0 0 22px 6px var(--accent)'
                : '0 0 14px 2px var(--accent-glow)',
            }}
          >
            <span className="w-full h-px bg-black/30" />
          </span>
          <span className="w-1 h-1.5 rounded-b-full bg-zinc-400/60" />
        </button>

        {/* Shrine Stone / Tatami Floor */}
        <div
          className="absolute inset-x-0 bottom-0 h-7 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(16,16,22,0.85) 0%, rgba(7,7,10,0.98) 100%)',
            borderTop: '1px solid rgba(255,255,255,0.06)',
          }}
        />

        {/* Interactive Cozy Plush Cushion (Left Floor) */}
        <button
          type="button"
          onClick={handleTapCushion}
          aria-label="Cojín de Kurama · toca para dormir o despertar"
          className={`absolute bottom-2 ${isWide ? 'left-[14%] w-16 h-6' : 'left-[6%] w-12 h-5'} z-10 cursor-pointer focus:outline-none`}
        >
          <svg viewBox="0 0 64 24" className="w-full h-full">
            <ellipse
              cx="32"
              cy="14"
              rx="28"
              ry="8"
              fill="#19161e"
              stroke="var(--accent)"
              strokeOpacity="0.45"
              strokeWidth="1.4"
            />
            <ellipse cx="32" cy="12" rx="20" ry="4.5" fill="#231e2b" />
          </svg>
        </button>

        {/* Interactive Ceramic Food Bowl (Right Floor — fills with daily kcal!) */}
        <button
          type="button"
          onClick={handleTapFoodBowl}
          aria-label="Plato de comida · toca para alimentar a Kurama"
          className={`absolute bottom-2 ${isWide ? 'right-[20%] w-10 h-7' : 'right-[19%] w-9 h-6'} z-20 cursor-pointer focus:outline-none`}
        >
          <svg viewBox="0 0 40 28" className="w-full h-full">
            {/* Steaming food mound */}
            <ellipse cx="20" cy="12" rx="11" ry="5.5" fill="#d97706" opacity={foodMoundOp} />
            <ellipse cx="18" cy="10.5" rx="6" ry="3" fill="#fbbf24" opacity={foodMoundOp * 0.85} />
            {/* Bowl body */}
            <path d="M5,13 L35,13 L30,24 L10,24 Z" fill="#18181f" stroke="#52525b" strokeWidth="1.2" />
            <line x1="8" y1="17" x2="32" y2="17" stroke="var(--accent)" strokeOpacity="0.7" strokeWidth="1.3" />
          </svg>
        </button>

        {/* Interactive Ceramic Water Bowl (Far Right Floor — fills with real waterMl!) */}
        <button
          type="button"
          onClick={handleTapWaterBowl}
          aria-label="Plato de agua · toca para que Kurama beba"
          className={`absolute bottom-2 ${isWide ? 'right-[7%] w-9 h-6' : 'right-[3%] w-8 h-5'} z-20 cursor-pointer focus:outline-none`}
        >
          <svg viewBox="0 0 36 24" className="w-full h-full">
            <rect x="7" y={13 - waterFillH} width="22" height={waterFillH + 2} rx="3" fill="#38bdf8" opacity="0.82" />
            <path d="M4,11 L32,11 L28,21 L8,21 Z" fill="#141720" stroke="#38bdf8" strokeOpacity="0.5" strokeWidth="1.1" />
          </svg>
        </button>

        {/* Bouncing Chakra Orb Toy (Fetch!) */}
        {orbTargetX !== null && (
          <div
            className="absolute bottom-6 z-30 pointer-events-none chakra-orb-fx"
            style={{ left: `${orbTargetX}%`, transform: 'translateX(-50%)' }}
          >
            <div
              className="w-4 h-4 rounded-full"
              style={{
                backgroundColor: 'var(--accent)',
                boxShadow: '0 0 14px 4px var(--accent)',
              }}
            />
          </div>
        )}

        {/* Ground Shadow beneath Kurama */}
        <div
          className="absolute bottom-2.5 h-2.5 rounded-full bg-black/75 blur-[2px] pointer-events-none transition-all duration-700 ease-in-out z-10"
          style={{
            left: `${foxX}%`,
            width: foxPx * 0.62,
            transform: 'translateX(-50%)',
          }}
        />

        {/* Live2D Articulated Concept C Kurama inside his Sanctuary! */}
        <div
          onClick={handleTapKurama}
          role="button"
          tabIndex={0}
          aria-label={`Tocar a ${settings.name}`}
          style={{
            left: `${foxX}%`,
            width: foxPx,
            height: foxPx,
            transform: 'translateX(-50%)',
            transition: `left ${gag === 'roll' ? '1.5s linear' : '0.68s cubic-bezier(0.25, 0.9, 0.35, 1)'}`,
          }}
          className={`absolute bottom-2.5 ${behindTorii ? 'z-10' : 'z-20'} cursor-pointer`}
        >
          <KuramaRig
            name={settings.name}
            gag={gag}
            isWalking={isWalking}
            facingLeft={facingLeft}
            activeAccessories={settings.activeAccessories}
            unlockedAccessories={vitals.unlockedAccessories}
            radiantMood={vitals.mood === 'radiant'}
            showTeleportFx={showTeleportFx}
          />
        </div>
      </div>
    );
  };

  return (
    <>
      {/* ==================== UNIFIED PANORAMIC OLED HERO CARD (HOY) ==================== */}
      <div
        className="rounded-2xl border border-zinc-800/90 overflow-hidden shadow-2xl"
        style={{ background: SKY_GRADIENTS[skyPhase] }}
      >
        {/* Top Panoramic Sky Band: Left Compact Calorie Ring + Right Living Kitsune Sanctuary */}
        <div className="relative flex items-stretch">
          {/* Left: Compact High-Contrast Calorie Ring */}
          <div className="w-[138px] shrink-0 px-3 py-3.5 flex flex-col items-center justify-center relative z-20 bg-gradient-to-r from-black/80 via-black/60 to-transparent">
            <div className="relative w-[108px] h-[108px] flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 112 112">
                <circle cx="56" cy="56" r={radius} fill="rgba(0,0,0,0.45)" stroke="#1a1a22" strokeWidth="8" />
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  style={{ transition: 'stroke-dashoffset 0.35s ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-bold font-mono tabular-nums tracking-tight text-zinc-50 leading-none">
                  {Math.abs(kcalRemaining)}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-zinc-400 mt-1">
                  {kcalRemaining >= 0 ? 'Restantes' : 'Sobre meta'}
                </span>
              </div>
            </div>
            <div className="mt-1 text-[10px] font-mono tabular-nums text-zinc-400">
              <span className="text-zinc-200 font-semibold">{kcalConsumed}</span> / {targets.calories}
            </div>
            <button
              type="button"
              onClick={onOpenCamera}
              className="mt-1.5 px-3 py-1 rounded-full accent-btn text-[11px] flex items-center gap-1.5 shadow-md"
              aria-label="Abrir cámara para registrar comida"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Registrar</span>
            </button>
          </div>

          {/* Right: Interactive Kitsune Sanctuary Stage */}
          <div className="flex-1 min-w-0 relative">
            {/* Subtle Corner Micro-Toolbar (Level, Sound, Expand) */}
            <div className="absolute top-2 right-2 z-30 flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  unlockKuramaAudio();
                  setExpandedOpen(true);
                }}
                className="px-1.5 py-0.5 rounded-full bg-black/75 border border-zinc-800 text-[9px] font-mono text-zinc-300 hover:border-[var(--accent)]"
                title={`Nivel ${vitals.level} · abrir Santuario`}
              >
                Lv.{vitals.level}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  unlockKuramaAudio();
                  const next = settings.soundEnabled === false;
                  onUpdateSettings((prev) => ({ ...prev, soundEnabled: next }));
                  if (next) playKuramaSound('pet', true);
                }}
                className="w-6 h-6 rounded-full bg-black/75 border border-zinc-800 flex items-center justify-center text-zinc-300 hover:border-[var(--accent)]"
                aria-label="Sonido de Kurama"
              >
                {settings.soundEnabled !== false ? (
                  <Volume2 className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                ) : (
                  <VolumeX className="w-3 h-3 text-zinc-500" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  unlockKuramaAudio();
                  setExpandedOpen(true);
                }}
                className="w-6 h-6 rounded-full bg-black/75 border border-zinc-800 flex items-center justify-center text-zinc-300 hover:border-[var(--accent)]"
                aria-label="Expandir Santuario de Kurama"
                title="Expandir Santuario"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>

            {renderSanctuaryStage(false)}
          </div>
        </div>

        {/* Bottom Telemetry & 1-Line Contextual Message Strip inside SAME Hero Card */}
        <div className="bg-[#060609]/95 border-t border-zinc-900 px-4 py-3 space-y-2.5">
          {/* 3-Column Macros */}
          <div className="grid grid-cols-3 gap-3">
            {[
              {
                label: 'Proteína',
                current: Math.round(totals.proteinG),
                target: targets.proteinG,
                colorVar: 'var(--macro-protein)',
              },
              {
                label: 'Carbos',
                current: Math.round(totals.carbsG),
                target: targets.carbsG,
                colorVar: 'var(--macro-carbs)',
              },
              {
                label: 'Grasas',
                current: Math.round(totals.fatG),
                target: targets.fatG,
                colorVar: 'var(--macro-fat)',
              },
            ].map((m) => {
              const pct = Math.min(100, Math.round((m.current / Math.max(1, m.target)) * 100));
              return (
                <div key={m.label} className="space-y-1">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[10.5px] text-zinc-400">{m.label}</span>
                    <span className="text-[10.5px] font-mono tabular-nums text-zinc-200">
                      {m.current}
                      <span className="text-zinc-500">/{m.target}g</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: m.colorVar }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Integrated 1-Line Kurama Message + Quick Water/Fiber */}
          <div className="pt-2 border-t border-zinc-900/90 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                unlockKuramaAudio();
                setExpandedOpen(true);
              }}
              className="flex items-center gap-2 min-w-0 text-left"
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: 'var(--accent)',
                  boxShadow: '0 0 8px var(--accent)',
                }}
              />
              <span className="text-[11px] text-zinc-300 truncate">
                <strong className="text-zinc-100 font-medium">{settings.name}:</strong> {message}
              </span>
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10px] font-mono text-zinc-500 hidden sm:inline">
                Fib {Math.round(totals.fiberG)}g
              </span>
              <button
                type="button"
                onClick={() => onAddWater(250)}
                className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[10px] font-mono text-sky-300 hover:border-sky-500/40"
                title="Sumar 250 ml de agua"
              >
                💧 {(waterMl / 1000).toFixed(1)}/{(waterGoalMl / 1000).toFixed(1)}L +
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ==================== EXPANDED WIDE SANCTUARY PLAYGROUND MODAL (⤢) ==================== */}
      {expandedOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/88 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={closeExpanded}
        >
          <div
            className="w-full max-w-md bg-[#09090b] border border-zinc-800 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Wide Interactive Kitsune Sanctuary Canvas */}
            <div className="relative border-b border-zinc-800" style={{ background: SKY_GRADIENTS[skyPhase] }}>
              <div className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between gap-2 pointer-events-none">
                <div className="flex items-center gap-2 bg-black/75 border border-zinc-800 rounded-full px-2.5 py-1 pointer-events-auto">
                  <span className="text-xs font-semibold text-zinc-100">{settings.name}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full accent-pill">
                    Lv.{vitals.level}
                  </span>
                  <span className="text-[10px] text-zinc-400">{vitals.moodLabel}</span>
                </div>
                <div className="flex items-center gap-1.5 pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => {
                      unlockKuramaAudio();
                      const next = settings.soundEnabled === false;
                      onUpdateSettings((prev) => ({ ...prev, soundEnabled: next }));
                      if (next) playKuramaSound('pet', true);
                    }}
                    className="w-8 h-8 rounded-full bg-black/80 border border-zinc-800 flex items-center justify-center text-zinc-300"
                    aria-label="Sonido"
                  >
                    {settings.soundEnabled !== false ? (
                      <Volume2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                    ) : (
                      <VolumeX className="w-4 h-4 text-zinc-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={closeExpanded}
                    className="w-8 h-8 rounded-full bg-black/80 border border-zinc-800 flex items-center justify-center text-zinc-300"
                    aria-label="Cerrar Santuario"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {renderSanctuaryStage(true)}

              <div className="px-3.5 py-2 bg-black/85 border-t border-zinc-900 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-zinc-200 truncate">{message}</span>
                <span className="text-[10px] text-zinc-500 shrink-0">Toca el cielo/piso para lanzar bola</span>
              </div>
            </div>

            {/* Scrollable Interactive Playground Controls */}
            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Primary Play Actions */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleThrowChakraOrb()}
                  className="py-2.5 rounded-xl accent-btn text-xs flex items-center justify-center gap-1"
                >
                  ⚡ Lanzar bola
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockKuramaAudio();
                    onUpdateSettings((prev) => ({
                      ...prev,
                      sleeping: false,
                      xp: prev.xp + 3,
                      petsCount: prev.petsCount + 1,
                    }));
                    triggerScene('pet');
                  }}
                  className="py-2.5 rounded-xl bg-black border border-zinc-800 text-xs text-zinc-100 flex items-center justify-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  Acariciar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockKuramaAudio();
                    const nextSleep = !settings.sleeping;
                    onUpdateSettings((prev) => ({ ...prev, sleeping: nextSleep }));
                    triggerScene(nextSleep ? 'sleep' : 'startled');
                  }}
                  className="py-2.5 rounded-xl bg-black border border-zinc-800 text-xs text-zinc-200 flex items-center justify-center gap-1"
                >
                  {settings.sleeping ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {settings.sleeping ? 'Despertar' : 'Dormir'}
                </button>
              </div>

              {/* XP & Real-Life Hybrid Coach Status */}
              <div className="bg-black border border-zinc-900 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    Racha {vitals.streakDays} d · Nivel {vitals.level}
                  </span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {vitals.xpInLevel}/{vitals.xpForNext} XP
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((vitals.xpInLevel / vitals.xpForNext) * 100))}%`,
                      backgroundColor: 'var(--accent)',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-zinc-900">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <Dumbbell className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    Hybrid Coach: {vitals.hybridTitle.split('(')[0].trim()}
                  </span>
                  <span className={vitals.hybridDone ? 'text-emerald-400 font-mono' : 'text-zinc-500 font-mono'}>
                    {vitals.hybridDone ? '✓ Completado' : 'Pendiente hoy'}
                  </span>
                </div>
              </div>

              {/* All Sanctuary Animations & Gags */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300">Animaciones y gags del Santuario</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {PLAYGROUND_GAGS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        unlockKuramaAudio();
                        if (g.id !== 'sleep' && settings.sleeping) {
                          onUpdateSettings((prev) => ({ ...prev, sleeping: false }));
                        }
                        triggerScene(g.id);
                      }}
                      className="py-2 px-1.5 rounded-xl bg-black border border-zinc-900 hover:border-zinc-700 text-[11px] text-zinc-200 flex items-center justify-center gap-1 transition-colors"
                    >
                      <span>{g.emoji}</span>
                      <span className="truncate">{g.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Unlockable Accessories */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300">Accesorios desbloqueables</span>
                <div className="grid grid-cols-2 gap-2">
                  {KURAMA_ACCESSORIES.map((acc) => {
                    const unlocked = vitals.unlockedAccessories.includes(acc.id);
                    const equipped = unlocked && settings.activeAccessories.includes(acc.id);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => toggleAccessory(acc.id)}
                        className="p-2.5 rounded-xl border text-left transition-colors disabled:opacity-45"
                        style={
                          equipped
                            ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-border)' }
                            : { backgroundColor: '#000000', borderColor: '#1e1e24' }
                        }
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-medium text-zinc-100">{acc.label}</span>
                          {!unlocked ? (
                            <span className="text-[10px] font-mono text-zinc-500 flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" /> Lv.{acc.unlockLevel}
                            </span>
                          ) : (
                            <span
                              className="text-[10px] font-mono"
                              style={{ color: equipped ? 'var(--accent)' : '#71717a' }}
                            >
                              {equipped ? 'ON' : 'OFF'}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-zinc-500 mt-0.5 leading-snug">{acc.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
