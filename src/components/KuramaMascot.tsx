import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dumbbell,
  Flame,
  Lock,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { MascotAccessoryId, MascotSettings } from '../types';
import {
  buildContextualMessage,
  KURAMA_ACCESSORIES,
  KuramaGag,
  KuramaPose,
  KuramaVitals,
} from '../lib/kuramaBrain';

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

const SPRITE_URLS: Record<KuramaPose, string> = {
  idle: './kurama/idle.png',
  happy: './kurama/happy.png',
  sleep: './kurama/sleep.png',
  startled: './kurama/startled.png',
  eating: './kurama/eating.png',
  cool: './kurama/cool.png',
};

const FOX_SIZE = 106;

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
    x: typeof window !== 'undefined' ? Math.max(12, window.innerWidth - FOX_SIZE - 14) : 260,
    y: typeof window !== 'undefined' ? Math.max(88, window.innerHeight - FOX_SIZE - 94) : 520,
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

  // Preload all 6 Pixar PNG sprites for 0ms lag transitions
  useEffect(() => {
    Object.values(SPRITE_URLS).forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  // Sync external habitat trigger from Settings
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
      opts?: { durationMs?: number; message?: string; silent?: boolean }
    ) => {
      if (gagTimerRef.current !== null) {
        window.clearTimeout(gagTimerRef.current);
        gagTimerRef.current = null;
      }
      setGag(nextGag);
      gagRef.current = nextGag;
      setIsWalking(false);
      targetRef.current = null;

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
          pet: 2200,
          eating: 3200,
          startled: 1700,
          cool: 4000,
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
    [clampPos, showBubble, triggerHaptic, updateBubbleAnchor]
  );

  // Sync sleep setting cleanly
  useEffect(() => {
    if (settings.sleeping && gagRef.current !== 'sleep') {
      setGag('sleep');
    } else if (!settings.sleeping && gagRef.current === 'sleep') {
      setGag('idle');
    }
  }, [settings.sleeping]);

  // Greet once cleanly on initial mount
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
          message: buildContextualMessage('app_open', vitalsRef.current),
        });
      } else {
        showBubble(buildContextualMessage('app_open', vitalsRef.current), 4800);
      }
    }, 900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.enabled]);

  // React to real MacroCore & Hybrid Coach events from App.tsx
  const lastEventIdRef = useRef<number>(0);
  useEffect(() => {
    if (!eventSignal || !settings.enabled || eventSignal.id === lastEventIdRef.current) return;
    lastEventIdRef.current = eventSignal.id;

    if (eventSignal.type === 'meal_logged') {
      triggerGag('eating', {
        message: buildContextualMessage('meal_logged', vitalsRef.current, {
          mealName: eventSignal.mealName,
        }),
      });
    } else if (eventSignal.type === 'protein_goal') {
      triggerGag('cool', {
        durationMs: 4600,
        message: buildContextualMessage('protein_goal', vitalsRef.current),
      });
    } else if (eventSignal.type === 'water_logged') {
      triggerGag('pet', {
        durationMs: 2200,
        message: buildContextualMessage('water_logged', vitalsRef.current),
      });
    } else if (eventSignal.type === 'weight_logged') {
      triggerGag('pet', {
        durationMs: 2400,
        message: buildContextualMessage('weight_logged', vitalsRef.current, {
          weightKg: eventSignal.weightKg,
        }),
      });
    } else if (eventSignal.type === 'hybrid_workout') {
      triggerGag(vitalsRef.current.hybridSessionKey === 'rest' ? 'cool' : 'pushups', {
        durationMs: 4200,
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

  // 60FPS Omnipotent Free-Roam & Autonomous Gag Loop
  useEffect(() => {
    if (!settings.enabled) return;
    let rafId = 0;

    const tick = () => {
      const now = Date.now();
      const el = foxElRef.current;

      if (!draggingRef.current) {
        const curGag = gagRef.current;

        // Autonomous omnipotent wandering anywhere on screen when idle
        if (
          curGag === 'idle' &&
          !modalOpenRef.current &&
          !habitatOpenRef.current &&
          !settingsRef.current.sleeping
        ) {
          if (now > nextAutoGagRef.current) {
            nextAutoGagRef.current = now + 42000 + Math.random() * 28000;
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
            triggerGag(pick, { silent: pick === 'teleport' || pick === 'roll' });
          } else if (now > nextAutoActionRef.current && !targetRef.current) {
            nextAutoActionRef.current = now + 10500 + Math.random() * 8500;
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

        // Smooth interpolation toward roam/dodge/roll target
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

  // Cleanup timers on unmount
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
        showBubble(buildContextualMessage('drag', vitalsRef.current), 2600);
      }
      const vx = e.clientX - st.prevX;
      st.prevX = e.clientX;
      setDragTilt(Math.max(-22, Math.min(22, vx * 1.9)));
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
      // Direct tap interaction!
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
      nextAutoActionRef.current = Date.now() + 9000;
    }
  };

  // Resolve active Pixar 3D sprite pose
  const hasAccessory = (id: MascotAccessoryId) =>
    vitals.unlockedAccessories.includes(id) && settings.activeAccessories.includes(id);

  let activePose: KuramaPose = 'idle';
  if (isDragging) {
    activePose = 'startled';
  } else if (gag === 'pet' || gag === 'tailchase') {
    activePose = 'happy';
  } else if (gag === 'eating') {
    activePose = 'eating';
  } else if (gag === 'sleep' || gag === 'roll') {
    activePose = 'sleep';
  } else if (gag === 'startled' || gag === 'barbell' || gag === 'dead') {
    activePose = 'startled';
  } else if (gag === 'cool' || (gag === 'idle' && hasAccessory('cool_idle'))) {
    activePose = 'cool';
  } else if (gag === 'pushups') {
    activePose = 'happy';
  }

  // CSS animation class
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
      {/* ==================== OMNIPOTENT FLOATING KURAMA LAYER ==================== */}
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
              className={`absolute ${bubblePos.below ? 'top-[calc(100%+4px)]' : 'bottom-[calc(100%+2px)]'} ${bubbleAlignClass} z-50 max-w-[218px] px-3 py-1.5 rounded-2xl bg-[#0a0a0e]/95 border text-left shadow-xl backdrop-blur-md transition-opacity`}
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
              className="absolute inset-1 rounded-full pointer-events-none transition-opacity duration-500"
              style={{
                background: `radial-gradient(circle, var(--accent-glow) 0%, transparent 72%)`,
                opacity: gag === 'pushups' || gag === 'cool' ? 0.9 : 0.45,
                filter: 'blur(6px)',
              }}
            />
          )}

          {/* Chakra Teleport Burst Ring */}
          {showTeleportRing && (
            <div
              className="absolute inset-0 rounded-full border-2 border-dashed pointer-events-none kurama-fx-chakra"
              style={{ borderColor: 'var(--accent)' }}
            />
          )}

          {/* Main Animated 3D Pixar Sprite Wrapper */}
          <div className={`relative w-full h-full ${animClass}`}>
            <div
              className="relative w-full h-full transition-transform duration-150"
              style={{ transform: spriteTransform }}
            >
              <img
                src={SPRITE_URLS[activePose]}
                alt={settings.name}
                draggable={false}
                className="w-full h-full object-contain pointer-events-none drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
              />

              {/* Unlockable Accessory: Ninja / Gym Headband (Lv. 2+) */}
              {(hasAccessory('headband') || gag === 'pushups') && activePose !== 'sleep' && (
                <svg
                  viewBox="0 0 100 100"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <path
                    d="M33,36 Q50,30 67,36 L66,42 Q50,36 34,42 Z"
                    fill="var(--accent)"
                    opacity="0.92"
                  />
                  <rect
                    x="43"
                    y="33.5"
                    width="14"
                    height="6"
                    rx="1.8"
                    fill="#e2e8f0"
                    stroke="#334155"
                    strokeWidth="0.9"
                  />
                </svg>
              )}

              {/* Unlockable Accessory: Streak Crown (Lv. 4+) */}
              {hasAccessory('crown') && activePose !== 'sleep' && (
                <svg
                  viewBox="0 0 100 100"
                  className="absolute -top-3 left-0 w-full h-full pointer-events-none"
                >
                  <path
                    d="M38,24 L41,13 L47,19 L50,11 L53,19 L59,13 L62,24 Z"
                    fill="#fbbf24"
                    stroke="#92400e"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                </svg>
              )}

              {/* Dramatic Fake-Death Comical Crimson X X Eyes Overlay */}
              {gag === 'dead' && (
                <svg
                  viewBox="0 0 100 100"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <g stroke="var(--accent)" strokeWidth="3.2" strokeLinecap="round">
                    <path d="M35,45 L44,53 M44,45 L35,53" />
                    <path d="M56,45 L65,53 M65,45 L56,53" />
                  </g>
                </svg>
              )}
            </div>

            {/* Giant Gym Barbell Gag Prop */}
            {gag === 'barbell' && (
              <svg
                viewBox="0 0 120 120"
                className="absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] pointer-events-none kurama-barbell-prop"
              >
                <line
                  x1="10"
                  y1="38"
                  x2="110"
                  y2="38"
                  stroke="#d4d4d8"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <rect
                  x="12"
                  y="18"
                  width="11"
                  height="40"
                  rx="3"
                  fill="#18181f"
                  stroke="var(--accent)"
                  strokeWidth="2"
                />
                <rect
                  x="25"
                  y="24"
                  width="7"
                  height="28"
                  rx="2"
                  fill="#272730"
                  stroke="#71717a"
                  strokeWidth="1.2"
                />
                <rect
                  x="97"
                  y="18"
                  width="11"
                  height="40"
                  rx="3"
                  fill="#18181f"
                  stroke="var(--accent)"
                  strokeWidth="2"
                />
                <rect
                  x="88"
                  y="24"
                  width="7"
                  height="28"
                  rx="2"
                  fill="#272730"
                  stroke="#71717a"
                  strokeWidth="1.2"
                />
              </svg>
            )}

            {/* Floating Visual FX: Zzz / Hearts / Dizzy Stars / Sweat */}
            {gag === 'sleep' && (
              <div
                className="absolute -top-2 right-1 font-mono font-bold text-xs pointer-events-none kurama-fx-float"
                style={{ color: 'var(--accent)' }}
              >
                Z z z
              </div>
            )}
            {gag === 'pet' && (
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

          {/* Subtle Level Micro-Badge (tap opens Habitat directly) */}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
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
                  style={{
                    boxShadow: '0 0 22px -6px var(--accent-glow)',
                  }}
                >
                  <img
                    src={SPRITE_URLS[hasAccessory('cool_idle') ? 'cool' : 'idle']}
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
              <button
                type="button"
                onClick={closeHabitat}
                className="w-8 h-8 rounded-lg border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-100"
                aria-label="Cerrar ficha de Kurama"
              >
                <X className="w-4 h-4" />
              </button>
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
                <span className="text-xs font-medium text-zinc-300">Animaciones y gags</span>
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
                  onUpdateSettings((prev) => ({
                    ...prev,
                    sleeping: !prev.sleeping,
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
