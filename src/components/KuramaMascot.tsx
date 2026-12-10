import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dumbbell,
  Flame,
  Lock,
  Moon,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MascotAccessoryId, MascotSettings } from '../types';
import {
  buildContextualMessage,
  KURAMA_ACCESSORIES,
  KuramaGag,
  KuramaVitals,
} from '../lib/kuramaBrain';
import { KuramaSoundId, playKuramaSound, unlockKuramaAudio } from '../lib/kuramaAudio';

export interface KuramaEventSignal {
  id: number;
  type: 'meal_logged' | 'water_logged' | 'weight_logged' | 'hybrid_workout' | 'protein_goal';
  mealName?: string;
  weightKg?: number;
}

interface KuramaMascotProps {
  settings: MascotSettings;
  vitals: KuramaVitals;
  isModalOpen: boolean;
  externalHabitatOpen: boolean;
  onCloseExternalHabitat: () => void;
  eventSignal: KuramaEventSignal | null;
  onUpdateSettings: (updater: (prev: MascotSettings) => MascotSettings) => void;
}

const RIG_LAYERS = {
  full: './kurama-c/full.png',
  tailsLeft: './kurama-c/tails_left.png',
  tailTop: './kurama-c/tail_top.png',
  tailsRight: './kurama-c/tails_right.png',
  body: './kurama-c/body.png',
  head: './kurama-c/head.png',
  earLeft: './kurama-c/ear_left.png',
  earRight: './kurama-c/ear_right.png',
};

const FOX_SIZE = 112;

const GAG_BUTTONS: Array<{ id: KuramaGag; emoji: string; label: string }> = [
  { id: 'barbell', emoji: '🏋️', label: 'Pesa' },
  { id: 'pushups', emoji: '💪', label: 'Flexiones' },
  { id: 'cool', emoji: '😎', label: 'Cool' },
  { id: 'sleep', emoji: '😴', label: 'Siesta' },
  { id: 'upsidedown', emoji: '🙃', label: 'De cabeza' },
  { id: 'roll', emoji: '⚪', label: 'Rodar' },
  { id: 'tailchase', emoji: '🌀', label: '9 Colas' },
  { id: 'teleport', emoji: '⚡', label: 'Chakra' },
  { id: 'dead', emoji: '💀', label: 'Drama' },
];

const GAG_SOUND_MAP: Partial<Record<KuramaGag, KuramaSoundId>> = {
  pet: 'pet',
  eating: 'eat',
  sleep: 'sleep',
  startled: 'startled',
  cool: 'cool',
  barbell: 'barbell',
  pushups: 'pushups',
  upsidedown: 'upsidedown',
  roll: 'roll',
  tailchase: 'tailchase',
  teleport: 'teleport',
  dead: 'dead',
};

export const KuramaMascot: React.FC<KuramaMascotProps> = ({
  settings,
  vitals,
  isModalOpen,
  externalHabitatOpen,
  onCloseExternalHabitat,
  eventSignal,
  onUpdateSettings,
}) => {
  const [gag, setGag] = useState<KuramaGag>(settings.sleeping ? 'sleep' : 'idle');
  const [isWalking, setIsWalking] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragTilt, setDragTilt] = useState(0);
  const [facingLeft, setFacingLeft] = useState(false);
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [bubblePos, setBubblePos] = useState<{ below: boolean; align: 'left' | 'center' | 'right' }>({
    below: false,
    align: 'right',
  });
  const [habitatOpen, setHabitatOpen] = useState(false);
  const [showTeleportRing, setShowTeleportRing] = useState(false);

  const foxElRef = useRef<HTMLDivElement>(null);
  const posRef = useRef<{ x: number; y: number }>({
    x: typeof window !== 'undefined' ? Math.max(12, window.innerWidth - FOX_SIZE - 12) : 254,
    y: typeof window !== 'undefined' ? Math.max(88, window.innerHeight - FOX_SIZE - 94) : 514,
  });
  const targetRef = useRef<{ x: number; y: number } | null>(null);
  const draggingRef = useRef(false);
  const dragStartRef = useRef({ px: 0, py: 0, fx: 0, fy: 0, prevX: 0, moved: false });
  const gagRef = useRef<KuramaGag>(gag);
  const gagTimerRef = useRef<number | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const pokeRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });
  const nextAutoActionRef = useRef<number>(Date.now() + 9500);
  const nextAutoGagRef = useRef<number>(Date.now() + 34000);
  const vitalsRef = useRef(vitals);
  const settingsRef = useRef(settings);
  const modalOpenRef = useRef(isModalOpen);
  const habitatOpenRef = useRef(habitatOpen || externalHabitatOpen);

  vitalsRef.current = vitals;
  settingsRef.current = settings;
  modalOpenRef.current = isModalOpen;
  habitatOpenRef.current = habitatOpen || externalHabitatOpen;
  gagRef.current = gag;

  // Preload all 8 Live2D Concept C layers so every frame renders instantaneously
  useEffect(() => {
    Object.values(RIG_LAYERS).forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  // Unlock Web Audio cleanly on first user interaction anywhere in app
  useEffect(() => {
    const unlock = () => unlockKuramaAudio();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    if (externalHabitatOpen) {
      setHabitatOpen(true);
    }
  }, [externalHabitatOpen]);

  const closeHabitat = () => {
    setHabitatOpen(false);
    onCloseExternalHabitat();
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

  const triggerSound = useCallback((soundId: KuramaSoundId) => {
    playKuramaSound(soundId, settingsRef.current.soundEnabled !== false);
  }, []);

  const updateBubbleAnchor = useCallback(() => {
    if (typeof window === 'undefined') return;
    const { x, y } = posRef.current;
    const below = y < 126;
    const align: 'left' | 'center' | 'right' =
      x < 90 ? 'left' : x > window.innerWidth - FOX_SIZE - 90 ? 'right' : 'center';
    setBubblePos((prev) =>
      prev.below === below && prev.align === align ? prev : { below, align }
    );
  }, []);

  const showBubble = useCallback(
    (text: string, durationMs = 4600) => {
      updateBubbleAnchor();
      setBubbleText(text);
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
      bubbleTimerRef.current = window.setTimeout(() => {
        setBubbleText(null);
        bubbleTimerRef.current = null;
      }, durationMs);
    },
    [updateBubbleAnchor]
  );

  const clampPos = useCallback((x: number, y: number, allowTopPeek = false) => {
    if (typeof window === 'undefined') return { x, y };
    const maxX = Math.max(8, window.innerWidth - FOX_SIZE - 6);
    const minY = allowTopPeek ? -14 : 52;
    const maxY = Math.max(minY + 40, window.innerHeight - FOX_SIZE - 68);
    return {
      x: Math.max(6, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
    };
  }, []);

  const triggerGag = useCallback(
    (
      nextGag: KuramaGag,
      opts?: {
        durationMs?: number;
        message?: string;
        silent?: boolean;
        playSound?: boolean;
        soundOverride?: KuramaSoundId;
      }
    ) => {
      if (gagTimerRef.current !== null) {
        window.clearTimeout(gagTimerRef.current);
        gagTimerRef.current = null;
      }
      setGag(nextGag);
      gagRef.current = nextGag;
      setIsWalking(false);
      targetRef.current = null;

      if (opts?.playSound !== false) {
        const snd = opts?.soundOverride ?? GAG_SOUND_MAP[nextGag];
        if (snd) triggerSound(snd);
      }

      if (nextGag === 'teleport') {
        setShowTeleportRing(true);
        triggerHaptic([14, 35, 18]);
        window.setTimeout(() => {
          if (typeof window !== 'undefined') {
            const nx = 10 + Math.random() * Math.max(40, window.innerWidth - FOX_SIZE - 24);
            const ny = 68 + Math.random() * Math.max(60, window.innerHeight - FOX_SIZE - 154);
            posRef.current = clampPos(nx, ny);
            updateBubbleAnchor();
          }
        }, 420);
        window.setTimeout(() => setShowTeleportRing(false), 950);
      } else if (nextGag === 'upsidedown') {
        if (typeof window !== 'undefined') {
          const nx = Math.max(24, Math.min(window.innerWidth - FOX_SIZE - 24, posRef.current.x));
          posRef.current = clampPos(nx, -14, true);
          updateBubbleAnchor();
        }
      } else if (nextGag === 'roll') {
        if (typeof window !== 'undefined') {
          const goRight = posRef.current.x < window.innerWidth * 0.5;
          const destX = goRight ? window.innerWidth - FOX_SIZE - 14 : 14;
          const destY = Math.max(120, window.innerHeight - FOX_SIZE - 82);
          targetRef.current = clampPos(destX, destY);
          setFacingLeft(!goRight);
        }
      } else if (nextGag === 'barbell' || nextGag === 'dead') {
        triggerHaptic([22, 28, 38]);
      } else if (nextGag === 'startled') {
        triggerHaptic([24, 18, 24]);
      }

      if (!opts?.silent) {
        if (opts?.message) {
          showBubble(opts.message);
        } else if (nextGag !== 'idle') {
          const key = nextGag === 'eating' ? 'meal_logged' : nextGag;
          showBubble(buildContextualMessage(key, vitalsRef.current));
        }
      }

      if (nextGag !== 'idle' && nextGag !== 'sleep') {
        const defaultDur: Record<KuramaGag, number> = {
          idle: 0,
          sleep: 0,
          pet: 2300,
          eating: 3300,
          startled: 1750,
          cool: 4200,
          barbell: 3600,
          pushups: 3600,
          upsidedown: 4400,
          roll: 2400,
          tailchase: 2600,
          teleport: 1050,
          dead: 3500,
        };
        const dur = opts?.durationMs ?? defaultDur[nextGag];
        gagTimerRef.current = window.setTimeout(() => {
          if (nextGag === 'upsidedown') {
            posRef.current = clampPos(posRef.current.x, 76);
          }
          setGag(settingsRef.current.sleeping ? 'sleep' : 'idle');
          gagRef.current = settingsRef.current.sleeping ? 'sleep' : 'idle';
          gagTimerRef.current = null;
        }, dur);
      }
    },
    [clampPos, showBubble, triggerHaptic, triggerSound, updateBubbleAnchor]
  );

  // Sync sleep setting cleanly
  useEffect(() => {
    if (settings.sleeping && gagRef.current !== 'sleep') {
      setGag('sleep');
    } else if (!settings.sleeping && gagRef.current === 'sleep') {
      setGag('idle');
    }
  }, [settings.sleeping]);

  // Greet silently on initial mount (browser audio unlocks on first tap)
  useEffect(() => {
    if (!settings.enabled) return;
    const t = window.setTimeout(() => {
      if (settingsRef.current.sleeping) {
        setGag('sleep');
        return;
      }
      if (vitalsRef.current.hybridDone && vitalsRef.current.hybridSessionKey !== 'rest') {
        triggerGag('pushups', {
          durationMs: 2800,
          playSound: false,
          message: buildContextualMessage('app_open', vitalsRef.current),
        });
      } else {
        showBubble(buildContextualMessage('app_open', vitalsRef.current), 4800);
      }
    }, 850);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.enabled]);

  // React with animation + custom sound to real MacroCore & Hybrid Coach events
  const lastEventIdRef = useRef<number>(0);
  useEffect(() => {
    if (!eventSignal || !settings.enabled || eventSignal.id === lastEventIdRef.current) return;
    lastEventIdRef.current = eventSignal.id;

    if (eventSignal.type === 'meal_logged') {
      triggerGag('eating', {
        soundOverride: 'eat',
        message: buildContextualMessage('meal_logged', vitalsRef.current, {
          mealName: eventSignal.mealName,
        }),
      });
    } else if (eventSignal.type === 'protein_goal') {
      triggerGag('cool', {
        durationMs: 4600,
        soundOverride: 'celebrate',
        message: buildContextualMessage('protein_goal', vitalsRef.current),
      });
    } else if (eventSignal.type === 'water_logged') {
      triggerGag('pet', {
        durationMs: 2200,
        soundOverride: 'water',
        message: buildContextualMessage('water_logged', vitalsRef.current),
      });
    } else if (eventSignal.type === 'weight_logged') {
      triggerGag('pet', {
        durationMs: 2400,
        soundOverride: 'pet',
        message: buildContextualMessage('weight_logged', vitalsRef.current, {
          weightKg: eventSignal.weightKg,
        }),
      });
    } else if (eventSignal.type === 'hybrid_workout') {
      triggerGag(vitalsRef.current.hybridSessionKey === 'rest' ? 'cool' : 'pushups', {
        durationMs: 4200,
        soundOverride: 'celebrate',
        message: buildContextualMessage('hybrid_workout', vitalsRef.current),
      });
    }
  }, [eventSignal, settings.enabled, triggerGag]);

  // Auto-dodge smoothly to top-right edge when FoodLoggerModal opens
  useEffect(() => {
    if (!settings.enabled || typeof window === 'undefined') return;
    if (isModalOpen) {
      targetRef.current = {
        x: Math.max(10, window.innerWidth - FOX_SIZE - 4),
        y: 54,
      };
    }
  }, [isModalOpen, settings.enabled]);

  // 60FPS Omnipotent Free-Roam & Autonomous Surprise Gag Loop
  useEffect(() => {
    if (!settings.enabled) return;
    let rafId = 0;

    const tick = () => {
      const now = Date.now();
      const el = foxElRef.current;

      if (!draggingRef.current) {
        const curGag = gagRef.current;

        if (
          curGag === 'idle' &&
          !modalOpenRef.current &&
          !habitatOpenRef.current &&
          !settingsRef.current.sleeping
        ) {
          if (now > nextAutoGagRef.current) {
            nextAutoGagRef.current = now + 40000 + Math.random() * 26000;
            const pool: KuramaGag[] = [
              'barbell',
              'cool',
              'upsidedown',
              'roll',
              'tailchase',
              'teleport',
              'sleep',
            ];
            if (vitalsRef.current.hybridDone) pool.push('pushups', 'pushups');
            const pick = pool[Math.floor(Math.random() * pool.length)];
            // Autonomous background gags stay quiet unless user interacts so it never interrupts quietly
            triggerGag(pick, {
              silent: pick === 'teleport' || pick === 'roll',
              playSound: false,
            });
          } else if (now > nextAutoActionRef.current && !targetRef.current) {
            nextAutoActionRef.current = now + 10000 + Math.random() * 8000;
            if (typeof window !== 'undefined') {
              const nx = 8 + Math.random() * Math.max(40, window.innerWidth - FOX_SIZE - 18);
              const ny = 60 + Math.random() * Math.max(60, window.innerHeight - FOX_SIZE - 140);
              const clamped = clampPos(nx, ny);
              targetRef.current = clamped;
              setFacingLeft(clamped.x < posRef.current.x);
              setIsWalking(true);
            }
          }
        }

        if (targetRef.current) {
          const dx = targetRef.current.x - posRef.current.x;
          const dy = targetRef.current.y - posRef.current.y;
          const dist = Math.hypot(dx, dy);
          const speed = curGag === 'roll' ? 0.055 : modalOpenRef.current ? 0.14 : 0.032;
          if (dist < 3.5) {
            posRef.current = { x: targetRef.current.x, y: targetRef.current.y };
            targetRef.current = null;
            setIsWalking(false);
            updateBubbleAnchor();
          } else {
            posRef.current = {
              x: posRef.current.x + dx * speed,
              y: posRef.current.y + dy * speed,
            };
          }
        }
      }

      if (el) {
        const allowTop = gagRef.current === 'upsidedown';
        const c = clampPos(posRef.current.x, posRef.current.y, allowTop);
        posRef.current = c;
        const modalScale = modalOpenRef.current ? 0.8 : 1;
        el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) scale(${modalScale})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [settings.enabled, clampPos, triggerGag, updateBubbleAnchor]);

  useEffect(() => {
    return () => {
      if (gagTimerRef.current !== null) window.clearTimeout(gagTimerRef.current);
      if (bubbleTimerRef.current !== null) window.clearTimeout(bubbleTimerRef.current);
    };
  }, []);

  if (!settings.enabled) return null;

  // Touch / Drag / Tap / Poke-5x handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    unlockKuramaAudio();
    draggingRef.current = true;
    setIsDragging(true);
    setIsWalking(false);
    targetRef.current = null;
    dragStartRef.current = {
      px: e.clientX,
      py: e.clientY,
      fx: posRef.current.x,
      fy: posRef.current.y,
      prevX: e.clientX,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const st = dragStartRef.current;
    const dx = e.clientX - st.px;
    const dy = e.clientY - st.py;
    if (Math.hypot(dx, dy) > 7) {
      if (!st.moved) {
        st.moved = true;
        triggerSound('startled');
        showBubble(buildContextualMessage('drag', vitalsRef.current), 2600);
      }
      const vx = e.clientX - st.prevX;
      st.prevX = e.clientX;
      setDragTilt(Math.max(-24, Math.min(24, vx * 2.0)));
      posRef.current = clampPos(st.fx + dx, st.fy + dy, true);
    }
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    setDragTilt(0);
    updateBubbleAnchor();

    if (!dragStartRef.current.moved) {
      const now = Date.now();
      if (gagRef.current === 'sleep') {
        if (settings.sleeping) {
          onUpdateSettings((prev) => ({ ...prev, sleeping: false }));
        }
        triggerGag('startled', {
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
        triggerGag('dead');
      } else {
        triggerHaptic(14);
        onUpdateSettings((prev) => ({
          ...prev,
          xp: prev.xp + 3,
          petsCount: prev.petsCount + 1,
        }));
        triggerGag('pet');
      }
    } else {
      triggerHaptic(12);
      triggerSound('drop');
      nextAutoActionRef.current = Date.now() + 9000;
    }
  };

  const hasAccessory = (id: MascotAccessoryId) =>
    vitals.unlockedAccessories.includes(id) && settings.activeAccessories.includes(id);

  // Live2D facial expression mode
  type FaceMode = 'normal' | 'happy' | 'sleep' | 'startled' | 'dizzy' | 'dead';
  let faceMode: FaceMode = 'normal';
  if (isDragging || gag === 'startled') faceMode = 'startled';
  else if (gag === 'pet' || gag === 'eating' || gag === 'tailchase' || gag === 'pushups')
    faceMode = 'happy';
  else if (gag === 'sleep' || gag === 'roll') faceMode = 'sleep';
  else if (gag === 'barbell') faceMode = 'dizzy';
  else if (gag === 'dead') faceMode = 'dead';

  const showShades = gag === 'cool' || (gag === 'idle' && hasAccessory('cool_idle') && !isDragging);
  const showHeadband = (hasAccessory('headband') || gag === 'pushups') && gag !== 'sleep';
  const showCrown = hasAccessory('crown') && gag !== 'sleep';
  const fastTails =
    isDragging ||
    isWalking ||
    gag === 'pet' ||
    gag === 'eating' ||
    gag === 'pushups' ||
    gag === 'tailchase' ||
    gag === 'startled';

  // Root physical animation class
  let animClass = 'kurama-anim-idle';
  if (isDragging) animClass = '';
  else if (gag === 'pet') animClass = 'kurama-anim-pet';
  else if (gag === 'eating') animClass = 'kurama-anim-eating';
  else if (gag === 'sleep') animClass = 'kurama-anim-sleep';
  else if (gag === 'startled') animClass = 'kurama-anim-startled';
  else if (gag === 'pushups') animClass = 'kurama-anim-pushups';
  else if (gag === 'barbell') animClass = 'kurama-anim-barbell';
  else if (gag === 'tailchase') animClass = 'kurama-anim-tailchase';
  else if (gag === 'roll') animClass = 'kurama-anim-roll';
  else if (gag === 'teleport') animClass = 'kurama-anim-teleport';
  else if (isWalking) animClass = 'kurama-anim-walk';

  const headAnimClass =
    gag === 'pet'
      ? 'k-head-pet'
      : gag === 'eating'
        ? 'k-head-munch'
        : gag === 'sleep' || gag === 'dead'
          ? ''
          : 'k-head-idle';

  const spriteTransform = isDragging
    ? `rotate(${dragTilt}deg) scale(1.06)`
    : gag === 'upsidedown'
      ? 'rotate(180deg)'
      : gag === 'dead'
        ? 'rotate(-92deg) translateY(10px)'
        : facingLeft && isWalking
          ? 'scaleX(-1)'
          : undefined;

  const bubbleAlignClass =
    bubblePos.align === 'left'
      ? 'left-0'
      : bubblePos.align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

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

  return (
    <>
      {/* ==================== OMNIPOTENT LIVE2D CONCEPT C ANIME KURAMA ==================== */}
      <div className="fixed inset-0 pointer-events-none z-40 overflow-hidden" aria-live="polite">
        <div
          ref={foxElRef}
          style={{
            width: FOX_SIZE,
            height: FOX_SIZE,
            transform: `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`,
            willChange: 'transform',
          }}
          className="fixed top-0 left-0 pointer-events-auto touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setHabitatOpen(true);
          }}
          role="button"
          tabIndex={0}
          aria-label={`Mascota ${settings.name} · toca para acariciar o doble toque para abrir ficha`}
        >
          {/* Contextual Speech Bubble ("mensajito") */}
          {bubbleText && !habitatOpen && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setHabitatOpen(true);
              }}
              className={`absolute ${bubblePos.below ? 'top-[calc(100%+4px)]' : 'bottom-[calc(100%+2px)]'} ${bubbleAlignClass} z-50 max-w-[220px] px-3 py-1.5 rounded-2xl bg-[#0a0a0e]/95 border text-left shadow-xl backdrop-blur-md transition-opacity`}
              style={{
                borderColor: 'var(--accent-border)',
                boxShadow: '0 8px 24px rgba(0,0,0,0.85)',
              }}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
                <span className="text-[11px] leading-snug text-zinc-100 font-medium">
                  {bubbleText}
                </span>
              </div>
            </button>
          )}

          {/* Subtle OLED Chakra Aura Behind Kurama */}
          {(hasAccessory('aura') || gag === 'pushups' || gag === 'cool' || vitals.mood === 'radiant') && (
            <div
              className="absolute inset-0 rounded-full pointer-events-none transition-opacity duration-500"
              style={{
                background: 'radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)',
                opacity: gag === 'pushups' || gag === 'cool' ? 0.92 : 0.48,
                filter: 'blur(7px)',
              }}
            />
          )}

          {/* Chakra Teleport Ninja Smoke + Vortex Ring */}
          {showTeleportRing && (
            <>
              <div
                className="absolute inset-0 rounded-full border-2 border-dashed pointer-events-none kurama-fx-chakra"
                style={{ borderColor: 'var(--accent)' }}
              />
              <div className="absolute inset-2 rounded-full bg-white/25 blur-md pointer-events-none kurama-fx-chakra" />
            </>
          )}

          {/* Live2D Articulated Rig Container */}
          <div className={`relative w-full h-full ${animClass}`}>
            <div
              className="relative w-full h-full transition-transform duration-150 drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
              style={{ transform: spriteTransform }}
            >
              {/* Layer 1: Left 4 Tails (independent Live2D sway!) */}
              <img
                src={RIG_LAYERS.tailsLeft}
                alt=""
                draggable={false}
                className={`absolute inset-0 w-full h-full object-contain pointer-events-none ${
                  gag === 'sleep' ? '' : fastTails ? 'k-tail-l-fast' : 'k-tail-l'
                }`}
                style={gag === 'sleep' ? { transform: 'rotate(10deg) scale(0.95)', transformOrigin: '40% 66%' } : undefined}
              />

              {/* Layer 2: Right 4 Tails (independent Live2D mirror sway!) */}
              <img
                src={RIG_LAYERS.tailsRight}
                alt=""
                draggable={false}
                className={`absolute inset-0 w-full h-full object-contain pointer-events-none ${
                  gag === 'sleep' ? '' : fastTails ? 'k-tail-r-fast' : 'k-tail-r'
                }`}
                style={gag === 'sleep' ? { transform: 'rotate(-10deg) scale(0.95)', transformOrigin: '60% 66%' } : undefined}
              />

              {/* Layer 3: Top Center Tail */}
              <img
                src={RIG_LAYERS.tailTop}
                alt=""
                draggable={false}
                className={`absolute inset-0 w-full h-full object-contain pointer-events-none ${
                  gag === 'sleep' ? '' : fastTails ? 'k-tail-t-fast' : 'k-tail-t'
                }`}
              />

              {/* Layer 4: Seated Fluffy Body & Paws */}
              <img
                src={RIG_LAYERS.body}
                alt=""
                draggable={false}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              />

              {/* Layer 5: Articulated Head Group (Head + Independent Twitching Ears + Live Anime Expressions + Accessories!) */}
              <div
                className={`absolute inset-0 w-full h-full pointer-events-none ${headAnimClass}`}
                style={
                  gag === 'sleep'
                    ? { transform: 'translateY(4px) rotate(6deg)', transformOrigin: '50% 60%' }
                    : undefined
                }
              >
                {/* Left & Right Independent Twitching Ears */}
                <img
                  src={RIG_LAYERS.earLeft}
                  alt=""
                  draggable={false}
                  className={`absolute inset-0 w-full h-full object-contain pointer-events-none ${
                    gag === 'sleep' ? '' : 'k-ear-l'
                  }`}
                  style={
                    gag === 'sleep'
                      ? { transform: 'rotate(-13deg)', transformOrigin: '35% 32%' }
                      : isDragging || gag === 'startled'
                        ? { transform: 'rotate(7deg)', transformOrigin: '35% 32%' }
                        : undefined
                  }
                />
                <img
                  src={RIG_LAYERS.earRight}
                  alt=""
                  draggable={false}
                  className={`absolute inset-0 w-full h-full object-contain pointer-events-none ${
                    gag === 'sleep' ? '' : 'k-ear-r'
                  }`}
                  style={
                    gag === 'sleep'
                      ? { transform: 'rotate(13deg)', transformOrigin: '65% 32%' }
                      : isDragging || gag === 'startled'
                        ? { transform: 'rotate(-7deg)', transformOrigin: '65% 32%' }
                        : undefined
                  }
                />

                {/* Base Concept C Anime Head */}
                <img
                  src={RIG_LAYERS.head}
                  alt={settings.name}
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />

                {/* Precision Anime Face Expression & Accessory SVG Overlay (exact 0..100 coordinates mapped to Concept C) */}
                <svg
                  viewBox="0 0 100 100"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {/* Natural Blinking Eyelids during Normal Idle */}
                  {faceMode === 'normal' && !showShades && (
                    <g className="k-blink-lid">
                      <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.6" fill="#fcfdfe" />
                      <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.6" fill="#fcfdfe" />
                      <path
                        d="M32.4,48.2 Q39.2,52.2 45.8,47.8"
                        fill="none"
                        stroke="#3a2d35"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M54.2,47.8 Q60.8,52.2 67.6,48.2"
                        fill="none"
                        stroke="#3a2d35"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </g>
                  )}

                  {/* Happy Anime ^ ^ Eyes + Rosy Anime Blush /// + Joyful Smile */}
                  {faceMode === 'happy' && (
                    <g>
                      <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <path
                        d="M32.8,48.8 Q39.2,41.6 45.6,48.8"
                        fill="none"
                        stroke="#3a2d35"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M54.4,48.8 Q60.8,41.6 67.2,48.8"
                        fill="none"
                        stroke="#3a2d35"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      {/* Cute rosy anime cheeks */}
                      <ellipse cx="33.2" cy="53.6" rx="4.2" ry="2.2" fill="#fb7185" opacity="0.38" />
                      <ellipse cx="66.8" cy="53.6" rx="4.2" ry="2.2" fill="#fb7185" opacity="0.38" />
                      <g stroke="#f43f5e" strokeWidth="0.9" strokeLinecap="round" opacity="0.7">
                        <path d="M31.6,54.6 L32.6,52.6 M33.5,54.6 L34.5,52.6 M65.5,54.6 L66.5,52.6 M67.4,54.6 L68.4,52.6" />
                      </g>
                      {gag === 'eating' && (
                        <>
                          <ellipse cx="50" cy="57.2" rx="7.2" ry="2.6" fill="#fcfdfe" />
                          <path
                            d="M45.5,55.5 Q50,62.4 54.5,55.5 Z"
                            fill="#f4728a"
                            stroke="#3a2d35"
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                        </>
                      )}
                    </g>
                  )}

                  {/* Cozy Sleeping Anime Eyelashes + Translucent Anime Sleep Bubble */}
                  {faceMode === 'sleep' && (
                    <g>
                      <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <path
                        d="M32.8,47.4 Q39.2,52.2 45.6,47.4"
                        fill="none"
                        stroke="#3a2d35"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M54.4,47.4 Q60.8,52.2 67.2,47.4"
                        fill="none"
                        stroke="#3a2d35"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <ellipse cx="33.5" cy="53.4" rx="3.8" ry="1.9" fill="#fb7185" opacity="0.28" />
                      <ellipse cx="66.5" cy="53.4" rx="3.8" ry="1.9" fill="#fb7185" opacity="0.28" />
                      {gag === 'sleep' && (
                        <g className="k-sleep-bubble">
                          <circle
                            cx="54.5"
                            cy="55.2"
                            r="3.6"
                            fill="rgba(186,230,253,0.45)"
                            stroke="rgba(255,255,255,0.8)"
                            strokeWidth="0.9"
                          />
                          <circle cx="53.5" cy="54" r="0.9" fill="#ffffff" />
                        </g>
                      )}
                    </g>
                  )}

                  {/* Startled / Dragging Anime O_O Eyes + Shocked "O" Mouth */}
                  {faceMode === 'startled' && (
                    <g>
                      <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <circle cx="39.2" cy="47.4" r="5.1" fill="#ffffff" stroke="#3a2d35" strokeWidth="1.9" />
                      <circle cx="60.8" cy="47.4" r="5.1" fill="#ffffff" stroke="#3a2d35" strokeWidth="1.9" />
                      <circle cx="39.2" cy="47.4" r="1.9" fill="var(--accent)" />
                      <circle cx="60.8" cy="47.4" r="1.9" fill="var(--accent)" />
                      <circle cx="39.2" cy="47.4" r="0.8" fill="#09090b" />
                      <circle cx="60.8" cy="47.4" r="0.8" fill="#09090b" />
                      <ellipse cx="50" cy="57.4" rx="7.8" ry="2.7" fill="#fcfdfe" />
                      <ellipse cx="50" cy="57.6" rx="2.9" ry="3.4" fill="#f4728a" stroke="#3a2d35" strokeWidth="1.6" />
                    </g>
                  )}

                  {/* Barbell Dizzy Anime > < / Spiral Eyes + Forehead Sweat */}
                  {faceMode === 'dizzy' && (
                    <g>
                      <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <g fill="none" stroke="#3a2d35" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M34.2,44.2 L43.4,47.4 L34.2,50.6" />
                        <path d="M65.8,44.2 L56.6,47.4 L65.8,50.6" />
                      </g>
                      <path
                        d="M66,35 C66,35 69.5,39.5 69.5,41.2 A3.5,3.5 0 0,1 62.5,41.2 C62.5,39.5 66,35 66,35 Z"
                        fill="#38bdf8"
                        stroke="#0369a1"
                        strokeWidth="0.9"
                      />
                    </g>
                  )}

                  {/* Dramatic Fake-Death Crimson Anime X X Eyes + Playful Tongue */}
                  {faceMode === 'dead' && (
                    <g>
                      <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                      <g stroke="var(--accent)" strokeWidth="2.7" strokeLinecap="round">
                        <path d="M34.8,43.4 L43.6,51.4 M43.6,43.4 L34.8,51.4" />
                        <path d="M56.4,43.4 L65.2,51.4 M65.2,43.4 L56.4,51.4" />
                      </g>
                      <path
                        d="M52,57.2 Q56.5,63.2 51.8,63.6 Q48.2,63.2 49.6,57.6 Z"
                        fill="#fb7185"
                        stroke="#3a2d35"
                        strokeWidth="1.2"
                      />
                    </g>
                  )}

                  {/* Cool Glossy Anime Sunglasses (Smooth Drop-in) */}
                  {showShades && (
                    <g className="k-shades-drop">
                      <path
                        d="M29,42.5 L48,42.5 L46.5,52.8 Q37.5,54.2 31,51.5 Z"
                        fill="#09090d"
                        stroke="var(--accent)"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M52,42.5 L71,42.5 L69,51.5 Q62.5,54.2 53.5,52.8 Z"
                        fill="#09090d"
                        stroke="var(--accent)"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                      <line x1="47.5" y1="45" x2="52.5" y2="45" stroke="var(--accent)" strokeWidth="2.1" />
                      {/* Anime white diagonal lens shine */}
                      <path d="M33,44.5 L39,51 M36.5,44.5 L41.5,50" stroke="#ffffff" strokeWidth="1.5" opacity="0.55" strokeLinecap="round" />
                      <path d="M56,44.5 L62,51 M59.5,44.5 L64.5,50" stroke="#ffffff" strokeWidth="1.5" opacity="0.55" strokeLinecap="round" />
                    </g>
                  )}

                  {/* Unlockable Ninja / Gym Headband (Lv. 2+ or Push-ups) */}
                  {showHeadband && (
                    <g>
                      <path
                        d="M35.5,33.5 Q50,27.5 64.5,33.5 L63.5,39.2 Q50,33.5 36.5,39.2 Z"
                        fill="var(--accent)"
                        stroke="#1e1e26"
                        strokeWidth="0.9"
                      />
                      <rect
                        x="43"
                        y="30.5"
                        width="14"
                        height="6.2"
                        rx="1.8"
                        fill="#e2e8f0"
                        stroke="#334155"
                        strokeWidth="1"
                      />
                      <path d="M46.5,33.6 Q50,31.6 53.5,33.6" fill="none" stroke="#1e293b" strokeWidth="1.2" strokeLinecap="round" />
                    </g>
                  )}

                  {/* Unlockable Streak Crown (Lv. 4+) */}
                  {showCrown && (
                    <path
                      d="M40,25 L42.5,15 L47.5,20.5 L50,13 L52.5,20.5 L57.5,15 L60,25 Z"
                      fill="#fbbf24"
                      stroke="#92400e"
                      strokeWidth="1.3"
                      strokeLinejoin="round"
                    />
                  )}
                </svg>
              </div>

              {/* Cute Anime Roasted Chicken Drumstick Prop while Eating */}
              {gag === 'eating' && (
                <svg
                  viewBox="0 0 100 100"
                  className="absolute inset-0 w-full h-full pointer-events-none k-drumstick"
                >
                  <g transform="translate(50 67) rotate(-24)">
                    <rect x="-2" y="4" width="4" height="11" rx="2" fill="#f8fafc" stroke="#3a2d35" strokeWidth="1.2" />
                    <circle cx="-2.2" cy="14.5" r="2.2" fill="#f8fafc" stroke="#3a2d35" strokeWidth="1.1" />
                    <circle cx="2.2" cy="14.5" r="2.2" fill="#f8fafc" stroke="#3a2d35" strokeWidth="1.1" />
                    <ellipse cx="0" cy="-2" rx="8.5" ry="9.5" fill="#d97706" stroke="#3a2d35" strokeWidth="1.6" />
                    <ellipse cx="-2.8" cy="-5" rx="2.6" ry="3.8" fill="#fbbf24" opacity="0.65" />
                  </g>
                </svg>
              )}
            </div>

            {/* Giant Metallic Anime Barbell Gag Prop */}
            {gag === 'barbell' && (
              <svg
                viewBox="0 0 120 120"
                className="absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] pointer-events-none kurama-barbell-prop"
              >
                <line x1="10" y1="38" x2="110" y2="38" stroke="#e4e4e7" strokeWidth="5" strokeLinecap="round" />
                <rect x="12" y="18" width="11" height="40" rx="3" fill="#18181f" stroke="var(--accent)" strokeWidth="2" />
                <rect x="25" y="24" width="7" height="28" rx="2" fill="#272730" stroke="#71717a" strokeWidth="1.2" />
                <rect x="97" y="18" width="11" height="40" rx="3" fill="#18181f" stroke="var(--accent)" strokeWidth="2" />
                <rect x="88" y="24" width="7" height="28" rx="2" fill="#272730" stroke="#71717a" strokeWidth="1.2" />
              </svg>
            )}

            {/* Floating Visual FX: Zzz / Hearts / Dizzy Stars / Sweat / Sparks */}
            {gag === 'sleep' && (
              <div
                className="absolute -top-2 right-1 font-mono font-bold text-xs pointer-events-none kurama-fx-float"
                style={{ color: 'var(--accent)' }}
              >
                Z z z
              </div>
            )}
            {(gag === 'pet' || gag === 'tailchase') && (
              <div
                className="absolute -top-3 inset-x-0 flex justify-center gap-4 text-sm pointer-events-none kurama-fx-float"
                style={{ color: 'var(--accent)' }}
              >
                <span>♥</span>
                <span>✦</span>
              </div>
            )}
            {gag === 'pushups' && (
              <div className="absolute -top-2 right-0 text-xs text-sky-400 pointer-events-none kurama-fx-float">
                💧
              </div>
            )}
            {(gag === 'barbell' || gag === 'dead') && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-12 h-6 pointer-events-none kurama-fx-orbit">
                <span className="absolute left-0 top-0 text-xs text-amber-400">★</span>
                <span className="absolute right-0 bottom-0 text-[11px] text-amber-300">✦</span>
              </div>
            )}
          </div>

          {/* Subtle Level Micro-Badge (opens Habitat sheet) */}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              unlockKuramaAudio();
              setHabitatOpen(true);
            }}
            className="absolute -bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-black/90 border border-zinc-800 text-[9px] font-mono text-zinc-300 hover:border-[var(--accent)] transition-colors"
            title={`Abrir ficha de ${settings.name}`}
          >
            Lv.{vitals.level}
          </button>
        </div>
      </div>

      {/* ==================== KURAMA HABITAT & GAG SHEET MODAL ==================== */}
      {habitatOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={closeHabitat}
        >
          <div
            className="w-full max-w-md bg-[#09090b] border border-zinc-800 rounded-2xl p-4 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-14 h-14 rounded-2xl border border-zinc-800 bg-black p-1 flex items-center justify-center relative overflow-hidden"
                  style={{ boxShadow: '0 0 22px -6px var(--accent-glow)' }}
                >
                  <img
                    src={RIG_LAYERS.full}
                    alt={settings.name}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-zinc-100">{settings.name}</h2>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full accent-pill">
                      Nivel {vitals.level}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{vitals.moodLabel}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    unlockKuramaAudio();
                    const nextOn = settings.soundEnabled === false;
                    onUpdateSettings((prev) => ({ ...prev, soundEnabled: nextOn }));
                    if (nextOn) playKuramaSound('pet', true);
                  }}
                  className="w-8 h-8 rounded-lg border border-zinc-800 flex items-center justify-center text-zinc-300 hover:border-[var(--accent)]"
                  aria-label="Activar o silenciar sonidos de Kurama"
                  title={settings.soundEnabled !== false ? 'Sonidos ON' : 'Sonidos OFF'}
                >
                  {settings.soundEnabled !== false ? (
                    <Volume2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  ) : (
                    <VolumeX className="w-4 h-4 text-zinc-500" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={closeHabitat}
                  className="w-8 h-8 rounded-lg border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-100"
                  aria-label="Cerrar ficha de Kurama"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* XP Progress Bar */}
            <div className="bg-black border border-zinc-900 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  Experiencia (crece con tus registros y entrenos)
                </span>
                <span className="font-mono text-zinc-200 tabular-nums">
                  {vitals.xpInLevel}/{vitals.xpForNext} XP
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((vitals.xpInLevel / vitals.xpForNext) * 100))}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
              </div>
            </div>

            {/* Real-World Synced Vitals (MacroCore + Hybrid Coach) */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-black border border-zinc-900 rounded-xl p-2.5 space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Calorías</span>
                  <span className="font-mono text-zinc-200">{vitals.caloriesPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${vitals.caloriesPct}%`, backgroundColor: 'var(--accent)' }}
                  />
                </div>
              </div>
              <div className="bg-black border border-zinc-900 rounded-xl p-2.5 space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Proteína</span>
                  <span className="font-mono text-zinc-200">{vitals.proteinPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${vitals.proteinPct}%`, backgroundColor: 'var(--macro-protein)' }}
                  />
                </div>
              </div>
              <div className="bg-black border border-zinc-900 rounded-xl p-2.5 space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Agua</span>
                  <span className="font-mono text-zinc-200">{vitals.waterPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-sky-400"
                    style={{ width: `${vitals.waterPct}%` }}
                  />
                </div>
              </div>
              <div className="bg-black border border-zinc-900 rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] text-zinc-500 flex items-center gap-1">
                    <Dumbbell className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                    Hybrid Coach
                  </div>
                  <div className="text-[11px] text-zinc-200 truncate">
                    {vitals.hybridTitle.split('(')[0].trim()}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                    vitals.hybridDone
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-zinc-900 text-zinc-400'
                  }`}
                >
                  {vitals.hybridDone ? 'Hecho' : 'Hoy'}
                </span>
              </div>
            </div>

            {/* Interactive Gag Trigger Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">Animaciones y gags (con sonido)</span>
                <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                  <Flame className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                  Racha {vitals.streakDays} d
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {GAG_BUTTONS.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      unlockKuramaAudio();
                      if (btn.id !== 'sleep' && settings.sleeping) {
                        onUpdateSettings((prev) => ({ ...prev, sleeping: false }));
                      }
                      closeHabitat();
                      window.setTimeout(() => triggerGag(btn.id), 120);
                    }}
                    className="py-2 px-2 rounded-xl bg-black border border-zinc-900 hover:border-zinc-700 text-[11px] text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>{btn.emoji}</span>
                    <span>{btn.label}</span>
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
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'var(--accent-border)',
                            }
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

            {/* Quick Sleep / Pet Controls */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  unlockKuramaAudio();
                  const nextSleep = !settings.sleeping;
                  triggerSound(nextSleep ? 'sleep' : 'startled');
                  onUpdateSettings((prev) => ({
                    ...prev,
                    sleeping: nextSleep,
                  }));
                  closeHabitat();
                }}
                className="py-2.5 rounded-xl bg-black border border-zinc-800 text-xs text-zinc-200 flex items-center justify-center gap-1.5"
              >
                {settings.sleeping ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {settings.sleeping ? 'Despertar' : 'Poner a dormir'}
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
                  closeHabitat();
                  window.setTimeout(() => triggerGag('pet'), 120);
                }}
                className="py-2.5 rounded-xl accent-btn text-xs flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Acariciar (+3 XP)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
