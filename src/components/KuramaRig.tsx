import React from 'react';
import { MascotAccessoryId } from '../types';
import { KuramaGag } from '../lib/kuramaBrain';

export const KURAMA_RIG_LAYERS = {
  full: './kurama-c/full.png',
  tailsLeft: './kurama-c/tails_left.png',
  tailTop: './kurama-c/tail_top.png',
  tailsRight: './kurama-c/tails_right.png',
  body: './kurama-c/body.png',
  head: './kurama-c/head.png',
  earLeft: './kurama-c/ear_left.png',
  earRight: './kurama-c/ear_right.png',
};

interface KuramaRigProps {
  name: string;
  gag: KuramaGag;
  isWalking: boolean;
  facingLeft: boolean;
  activeAccessories: MascotAccessoryId[];
  unlockedAccessories: MascotAccessoryId[];
  radiantMood: boolean;
  showTeleportFx: boolean;
}

export const KuramaRig: React.FC<KuramaRigProps> = ({
  name,
  gag,
  isWalking,
  facingLeft,
  activeAccessories,
  unlockedAccessories,
  radiantMood,
  showTeleportFx,
}) => {
  const hasAcc = (id: MascotAccessoryId) =>
    unlockedAccessories.includes(id) && activeAccessories.includes(id);

  type FaceMode = 'normal' | 'happy' | 'sleep' | 'startled' | 'dizzy' | 'dead' | 'yawn';
  let faceMode: FaceMode = 'normal';
  if (gag === 'startled') faceMode = 'startled';
  else if (
    gag === 'pet' ||
    gag === 'eating' ||
    gag === 'drinking' ||
    gag === 'tailchase' ||
    gag === 'pushups' ||
    gag === 'fetch' ||
    gag === 'firefly'
  ) {
    faceMode = 'happy';
  } else if (gag === 'sleep' || gag === 'roll') {
    faceMode = 'sleep';
  } else if (gag === 'barbell') {
    faceMode = 'dizzy';
  } else if (gag === 'dead') {
    faceMode = 'dead';
  } else if (gag === 'stretch') {
    faceMode = 'yawn';
  }

  const showShades = gag === 'cool' || (gag === 'idle' && hasAcc('cool_idle'));
  const showHeadband = (hasAcc('headband') || gag === 'pushups') && gag !== 'sleep';
  const showCrown = hasAcc('crown') && gag !== 'sleep';
  const fastTails =
    isWalking ||
    gag === 'pet' ||
    gag === 'eating' ||
    gag === 'drinking' ||
    gag === 'pushups' ||
    gag === 'tailchase' ||
    gag === 'startled' ||
    gag === 'firefly' ||
    gag === 'fetch';

  let animClass = 'kurama-anim-idle';
  if (gag === 'pet') animClass = 'kurama-anim-pet';
  else if (gag === 'eating') animClass = 'kurama-anim-eating';
  else if (gag === 'drinking') animClass = 'kurama-anim-drink';
  else if (gag === 'sleep') animClass = 'kurama-anim-sleep';
  else if (gag === 'startled') animClass = 'kurama-anim-startled';
  else if (gag === 'pushups') animClass = 'kurama-anim-pushups';
  else if (gag === 'barbell') animClass = 'kurama-anim-barbell';
  else if (gag === 'tailchase') animClass = 'kurama-anim-tailchase';
  else if (gag === 'roll') animClass = 'kurama-anim-roll';
  else if (gag === 'teleport') animClass = 'kurama-anim-teleport';
  else if (gag === 'firefly' || gag === 'fetch') animClass = 'kurama-anim-leap';
  else if (gag === 'stretch') animClass = 'kurama-anim-stretch';
  else if (gag === 'torii_peek') animClass = 'kurama-anim-peek';
  else if (isWalking) animClass = 'kurama-anim-walk';

  const headAnimClass =
    gag === 'pet' || gag === 'fetch'
      ? 'k-head-pet'
      : gag === 'eating' || gag === 'drinking'
        ? 'k-head-munch'
        : gag === 'sleep' || gag === 'dead' || gag === 'stretch'
          ? ''
          : 'k-head-idle';

  const flipTransform =
    gag === 'dead'
      ? 'rotate(-92deg) translateY(8px)'
      : facingLeft
        ? 'scaleX(-1)'
        : undefined;

  return (
    <div className="relative w-full h-full select-none pointer-events-none">
      {/* Subtle OLED Chakra Aura Behind Kurama */}
      {(hasAcc('aura') || gag === 'pushups' || gag === 'cool' || radiantMood) && (
        <div
          className="absolute inset-0 rounded-full transition-opacity duration-500"
          style={{
            background: 'radial-gradient(circle, var(--accent-glow) 0%, transparent 72%)',
            opacity: gag === 'pushups' || gag === 'cool' || gag === 'fetch' ? 0.92 : 0.44,
            filter: 'blur(7px)',
          }}
        />
      )}

      {/* Ninja Smoke & Chakra Vortex Ring on Teleport */}
      {showTeleportFx && (
        <>
          <div
            className="absolute inset-0 rounded-full border-2 border-dashed kurama-fx-chakra"
            style={{ borderColor: 'var(--accent)' }}
          />
          <div className="absolute inset-1 rounded-full bg-white/30 blur-md kurama-fx-chakra" />
        </>
      )}

      {/* Main Animated Rig */}
      <div className={`relative w-full h-full ${animClass}`}>
        <div
          className="relative w-full h-full transition-transform duration-150 drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)]"
          style={{ transform: flipTransform }}
        >
          {/* Layer 1-3: Articulated 9 Kitsune Tails */}
          <img
            src={KURAMA_RIG_LAYERS.tailsLeft}
            alt=""
            draggable={false}
            className={`absolute inset-0 w-full h-full object-contain ${
              gag === 'sleep' ? '' : fastTails ? 'k-tail-l-fast' : 'k-tail-l'
            }`}
            style={
              gag === 'sleep'
                ? { transform: 'rotate(11deg) scale(0.95)', transformOrigin: '40% 66%' }
                : undefined
            }
          />
          <img
            src={KURAMA_RIG_LAYERS.tailsRight}
            alt=""
            draggable={false}
            className={`absolute inset-0 w-full h-full object-contain ${
              gag === 'sleep' ? '' : fastTails ? 'k-tail-r-fast' : 'k-tail-r'
            }`}
            style={
              gag === 'sleep'
                ? { transform: 'rotate(-11deg) scale(0.95)', transformOrigin: '60% 66%' }
                : undefined
            }
          />
          <img
            src={KURAMA_RIG_LAYERS.tailTop}
            alt=""
            draggable={false}
            className={`absolute inset-0 w-full h-full object-contain ${
              gag === 'sleep' ? '' : fastTails ? 'k-tail-t-fast' : 'k-tail-t'
            }`}
          />

          {/* Layer 4: Fluffy Seated Body & Paws */}
          <img
            src={KURAMA_RIG_LAYERS.body}
            alt=""
            draggable={false}
            className="absolute inset-0 w-full h-full object-contain"
          />

          {/* Layer 5: Articulated Head + Independent Twitching Ears + Anime Facial Expressions */}
          <div
            className={`absolute inset-0 w-full h-full ${headAnimClass}`}
            style={
              gag === 'sleep'
                ? { transform: 'translateY(4px) rotate(6deg)', transformOrigin: '50% 60%' }
                : undefined
            }
          >
            <img
              src={KURAMA_RIG_LAYERS.earLeft}
              alt=""
              draggable={false}
              className={`absolute inset-0 w-full h-full object-contain ${
                gag === 'sleep' ? '' : 'k-ear-l'
              }`}
              style={
                gag === 'sleep'
                  ? { transform: 'rotate(-14deg)', transformOrigin: '35% 32%' }
                  : gag === 'startled' || gag === 'torii_peek'
                    ? { transform: 'rotate(7deg)', transformOrigin: '35% 32%' }
                    : undefined
              }
            />
            <img
              src={KURAMA_RIG_LAYERS.earRight}
              alt=""
              draggable={false}
              className={`absolute inset-0 w-full h-full object-contain ${
                gag === 'sleep' ? '' : 'k-ear-r'
              }`}
              style={
                gag === 'sleep'
                  ? { transform: 'rotate(14deg)', transformOrigin: '65% 32%' }
                  : gag === 'startled' || gag === 'torii_peek'
                    ? { transform: 'rotate(-7deg)', transformOrigin: '65% 32%' }
                    : undefined
              }
            />

            <img
              src={KURAMA_RIG_LAYERS.head}
              alt={name}
              draggable={false}
              className="absolute inset-0 w-full h-full object-contain"
            />

            {/* Precision Anime Expressions & Props SVG (0..100 mapped directly to Concept C) */}
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full">
              {/* Natural Smooth Blinking */}
              {faceMode === 'normal' && !showShades && (
                <g className="k-blink-lid">
                  <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.6" fill="#fcfdfe" />
                  <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.6" fill="#fcfdfe" />
                  <path d="M32.4,48.2 Q39.2,52.2 45.8,47.8" fill="none" stroke="#3a2d35" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M54.2,47.8 Q60.8,52.2 67.6,48.2" fill="none" stroke="#3a2d35" strokeWidth="2.2" strokeLinecap="round" />
                </g>
              )}

              {/* Happy Anime ^ ^ Eyes + Rosy Anime Blush /// */}
              {faceMode === 'happy' && (
                <g>
                  <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <path d="M32.8,48.8 Q39.2,41.6 45.6,48.8" fill="none" stroke="#3a2d35" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M54.4,48.8 Q60.8,41.6 67.2,48.8" fill="none" stroke="#3a2d35" strokeWidth="2.5" strokeLinecap="round" />
                  <ellipse cx="33.2" cy="53.6" rx="4.2" ry="2.2" fill="#fb7185" opacity="0.4" />
                  <ellipse cx="66.8" cy="53.6" rx="4.2" ry="2.2" fill="#fb7185" opacity="0.4" />
                  <g stroke="#f43f5e" strokeWidth="0.9" strokeLinecap="round" opacity="0.72">
                    <path d="M31.6,54.6 L32.6,52.6 M33.5,54.6 L34.5,52.6 M65.5,54.6 L66.5,52.6 M67.4,54.6 L68.4,52.6" />
                  </g>
                  {(gag === 'eating' || gag === 'drinking') && (
                    <>
                      <ellipse cx="50" cy="57.2" rx="7.2" ry="2.6" fill="#fcfdfe" />
                      <path d="M45.5,55.5 Q50,62.4 54.5,55.5 Z" fill="#f4728a" stroke="#3a2d35" strokeWidth="1.5" strokeLinejoin="round" />
                    </>
                  )}
                </g>
              )}

              {/* Cute Stretch & Big Yawn Expression */}
              {faceMode === 'yawn' && (
                <g>
                  <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <path d="M33,47.8 Q39.2,44.4 45.4,47.8" fill="none" stroke="#3a2d35" strokeWidth="2.3" strokeLinecap="round" />
                  <path d="M54.6,47.8 Q60.8,44.4 67,47.8" fill="none" stroke="#3a2d35" strokeWidth="2.3" strokeLinecap="round" />
                  <ellipse cx="50" cy="57.4" rx="7.6" ry="2.7" fill="#fcfdfe" />
                  <ellipse cx="50" cy="58.4" rx="3.8" ry="4.4" fill="#f4728a" stroke="#3a2d35" strokeWidth="1.5" />
                </g>
              )}

              {/* Sleeping Anime Eyelashes + Animated Sleep Bubble */}
              {faceMode === 'sleep' && (
                <g>
                  <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <path d="M32.8,47.4 Q39.2,52.2 45.6,47.4" fill="none" stroke="#3a2d35" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M54.4,47.4 Q60.8,52.2 67.2,47.4" fill="none" stroke="#3a2d35" strokeWidth="2.2" strokeLinecap="round" />
                  <ellipse cx="33.5" cy="53.4" rx="3.8" ry="1.9" fill="#fb7185" opacity="0.28" />
                  <ellipse cx="66.5" cy="53.4" rx="3.8" ry="1.9" fill="#fb7185" opacity="0.28" />
                  {gag === 'sleep' && (
                    <g className="k-sleep-bubble">
                      <circle cx="54.5" cy="55.2" r="3.6" fill="rgba(186,230,253,0.45)" stroke="rgba(255,255,255,0.8)" strokeWidth="0.9" />
                      <circle cx="53.5" cy="54" r="0.9" fill="#ffffff" />
                    </g>
                  )}
                </g>
              )}

              {/* Startled O_O Eyes + Shocked Mouth */}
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

              {/* Barbell Squish > < Eyes + Sweat Drop */}
              {faceMode === 'dizzy' && (
                <g>
                  <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <g fill="none" stroke="#3a2d35" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M34.2,44.2 L43.4,47.4 L34.2,50.6" />
                    <path d="M65.8,44.2 L56.6,47.4 L65.8,50.6" />
                  </g>
                  <path d="M66,35 C66,35 69.5,39.5 69.5,41.2 A3.5,3.5 0 0,1 62.5,41.2 C62.5,39.5 66,35 66,35 Z" fill="#38bdf8" stroke="#0369a1" strokeWidth="0.9" />
                </g>
              )}

              {/* Dramatic Faint Crimson X X Eyes + Playful Tongue */}
              {faceMode === 'dead' && (
                <g>
                  <ellipse cx="39.2" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <ellipse cx="60.8" cy="47.4" rx="7.6" ry="5.7" fill="#fcfdfe" />
                  <g stroke="var(--accent)" strokeWidth="2.7" strokeLinecap="round">
                    <path d="M34.8,43.4 L43.6,51.4 M43.6,43.4 L34.8,51.4" />
                    <path d="M56.4,43.4 L65.2,51.4 M65.2,43.4 L56.4,51.4" />
                  </g>
                  <path d="M52,57.2 Q56.5,63.2 51.8,63.6 Q48.2,63.2 49.6,57.6 Z" fill="#fb7185" stroke="#3a2d35" strokeWidth="1.2" />
                </g>
              )}

              {/* Cool Glossy Anime Sunglasses */}
              {showShades && (
                <g className="k-shades-drop">
                  <path d="M29,42.5 L48,42.5 L46.5,52.8 Q37.5,54.2 31,51.5 Z" fill="#09090d" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />
                  <path d="M52,42.5 L71,42.5 L69,51.5 Q62.5,54.2 53.5,52.8 Z" fill="#09090d" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />
                  <line x1="47.5" y1="45" x2="52.5" y2="45" stroke="var(--accent)" strokeWidth="2.1" />
                  <path d="M33,44.5 L39,51 M36.5,44.5 L41.5,50" stroke="#ffffff" strokeWidth="1.5" opacity="0.58" strokeLinecap="round" />
                  <path d="M56,44.5 L62,51 M59.5,44.5 L64.5,50" stroke="#ffffff" strokeWidth="1.5" opacity="0.58" strokeLinecap="round" />
                </g>
              )}

              {/* Ninja / Gym Headband */}
              {showHeadband && (
                <g>
                  <path d="M35.5,33.5 Q50,27.5 64.5,33.5 L63.5,39.2 Q50,33.5 36.5,39.2 Z" fill="var(--accent)" stroke="#1e1e26" strokeWidth="0.9" />
                  <rect x="43" y="30.5" width="14" height="6.2" rx="1.8" fill="#e2e8f0" stroke="#334155" strokeWidth="1" />
                  <path d="M46.5,33.6 Q50,31.6 53.5,33.6" fill="none" stroke="#1e293b" strokeWidth="1.2" strokeLinecap="round" />
                </g>
              )}

              {/* Streak Crown */}
              {showCrown && (
                <path d="M40,25 L42.5,15 L47.5,20.5 L50,13 L52.5,20.5 L57.5,15 L60,25 Z" fill="#fbbf24" stroke="#92400e" strokeWidth="1.3" strokeLinejoin="round" />
              )}
            </svg>
          </div>

          {/* Eating Prop (Roasted Drumstick) */}
          {gag === 'eating' && (
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full k-drumstick">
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

        {/* Giant Metallic Anime Barbell Prop */}
        {gag === 'barbell' && (
          <>
            <svg viewBox="0 0 120 120" className="absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] kurama-barbell-prop">
              <line x1="10" y1="38" x2="110" y2="38" stroke="#e4e4e7" strokeWidth="5" strokeLinecap="round" />
              <rect x="12" y="18" width="11" height="40" rx="3" fill="#18181f" stroke="var(--accent)" strokeWidth="2" />
              <rect x="25" y="24" width="7" height="28" rx="2" fill="#272730" stroke="#71717a" strokeWidth="1.2" />
              <rect x="97" y="18" width="11" height="40" rx="3" fill="#18181f" stroke="var(--accent)" strokeWidth="2" />
              <rect x="88" y="24" width="7" height="28" rx="2" fill="#272730" stroke="#71717a" strokeWidth="1.2" />
            </svg>
            <div className="absolute bottom-0 -left-3 w-5 h-5 rounded-full bg-zinc-300/35 blur-[3px] kurama-dust-l" />
            <div className="absolute bottom-0 -right-3 w-5 h-5 rounded-full bg-zinc-300/35 blur-[3px] kurama-dust-r" />
          </>
        )}

        {/* Floating Visual FX */}
        {gag === 'sleep' && (
          <div className="absolute -top-2 right-1 font-mono font-bold text-xs kurama-fx-float" style={{ color: 'var(--accent)' }}>
            Z z z
          </div>
        )}
        {(gag === 'pet' || gag === 'tailchase' || gag === 'fetch') && (
          <div className="absolute -top-3 inset-x-0 flex justify-center gap-4 text-sm kurama-fx-float" style={{ color: 'var(--accent)' }}>
            <span>♥</span>
            <span>✦</span>
          </div>
        )}
        {(gag === 'pushups' || gag === 'drinking') && (
          <div className="absolute -top-2 right-0 text-xs text-sky-400 kurama-fx-float">💧</div>
        )}
        {(gag === 'barbell' || gag === 'dead') && (
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-12 h-6 kurama-fx-orbit">
            <span className="absolute left-0 top-0 text-xs text-amber-400">★</span>
            <span className="absolute right-0 bottom-0 text-[11px] text-amber-300">✦</span>
          </div>
        )}
      </div>
    </div>
  );
};
