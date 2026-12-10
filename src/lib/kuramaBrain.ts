import {
  LoggedFoodEntry,
  MacroTargets,
  MascotAccessoryId,
  MascotSettings,
  UserProfile,
  WeightEntry,
} from '../types';
import { addDays, toDateKey } from './metabolism';
import { HybridTodayContext } from './hybridSync';

export type KuramaPose = 'idle' | 'happy' | 'sleep' | 'startled' | 'eating' | 'cool';

export type KuramaGag =
  | 'idle'
  | 'pet'
  | 'eating'
  | 'drinking'
  | 'sleep'
  | 'startled'
  | 'cool'
  | 'barbell'
  | 'pushups'
  | 'torii_peek'
  | 'firefly'
  | 'stretch'
  | 'fetch'
  | 'roll'
  | 'tailchase'
  | 'teleport'
  | 'dead';

export interface KuramaAccessoryMeta {
  id: MascotAccessoryId;
  label: string;
  unlockLevel: number;
  desc: string;
}

export const KURAMA_ACCESSORIES: KuramaAccessoryMeta[] = [
  {
    id: 'aura',
    label: 'Aura Chakra OLED',
    unlockLevel: 1,
    desc: 'Halo luminoso en el color de tu tema activo',
  },
  {
    id: 'headband',
    label: 'Banda Ninja / Gym',
    unlockLevel: 2,
    desc: 'Se desbloquea al llegar a Nivel 2 con tus registros',
  },
  {
    id: 'cool_idle',
    label: 'Gafas Cool fijas',
    unlockLevel: 3,
    desc: 'Kurama lleva sus gafas oscuras incluso en reposo',
  },
  {
    id: 'crown',
    label: 'Corona de Racha',
    unlockLevel: 4,
    desc: 'Distintivo dorado por constancia sostenida',
  },
];

export interface KuramaVitals {
  level: number;
  xpTotal: number;
  xpInLevel: number;
  xpForNext: number;
  caloriesConsumed: number;
  caloriesPct: number;
  proteinConsumed: number;
  proteinRemaining: number;
  proteinPct: number;
  waterMl: number;
  waterPct: number;
  streakDays: number;
  hybridDone: boolean;
  hybridTitle: string;
  hybridSessionKey: string;
  mood: 'radiant' | 'energized' | 'steady' | 'hungry' | 'sleepy';
  moodLabel: string;
  unlockedAccessories: MascotAccessoryId[];
}

export function computeLevelFromXp(xp: number): {
  level: number;
  xpInLevel: number;
  xpForNext: number;
} {
  // Progressive thresholds: Lv1->2: 100, Lv2->3: 140, Lv3->4: 180, then +200 per level
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  const thresholdFor = (lvl: number) =>
    lvl === 1 ? 100 : lvl === 2 ? 140 : lvl === 3 ? 180 : 200;

  while (remaining >= thresholdFor(level)) {
    remaining -= thresholdFor(level);
    level += 1;
  }
  return { level, xpInLevel: remaining, xpForNext: thresholdFor(level) };
}

export function computeLoggingStreak(entries: LoggedFoodEntry[], weights: WeightEntry[], today: string): number {
  const activeDates = new Set<string>();
  for (const e of entries) activeDates.add(e.date);
  for (const w of weights) activeDates.add(w.date);

  let streak = 0;
  let cursor = today;
  if (!activeDates.has(cursor)) {
    cursor = addDays(today, -1);
  }
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function computeKuramaVitals(params: {
  mascot: MascotSettings;
  profile: UserProfile;
  targets: MacroTargets;
  entries: LoggedFoodEntry[];
  weights: WeightEntry[];
  waterByDate: Record<string, number>;
  hybridContext: HybridTodayContext;
  today?: string;
}): KuramaVitals {
  const today = params.today ?? toDateKey();
  const todayEntries = params.entries.filter((e) => e.date === today);
  const caloriesConsumed = Math.round(todayEntries.reduce((s, e) => s + e.calories, 0));
  const proteinConsumed = Math.round(todayEntries.reduce((s, e) => s + e.proteinG, 0));
  const proteinRemaining = Math.max(0, Math.round(params.targets.proteinG - proteinConsumed));
  const caloriesPct = Math.min(100, Math.round((caloriesConsumed / Math.max(1, params.targets.calories)) * 100));
  const proteinPct = Math.min(100, Math.round((proteinConsumed / Math.max(1, params.targets.proteinG)) * 100));

  const waterMl = params.waterByDate[today] ?? 0;
  const waterGoal = params.profile.waterGoalMl || 3400;
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, waterGoal)) * 100));

  const streakDays = computeLoggingStreak(params.entries, params.weights, today);
  const { level, xpInLevel, xpForNext } = computeLevelFromXp(params.mascot.xp);

  const unlockedAccessories = KURAMA_ACCESSORIES.filter((a) => level >= a.unlockLevel).map((a) => a.id);

  const hour = new Date().getHours();
  let mood: KuramaVitals['mood'] = 'steady';
  let moodLabel = 'Atento y en foco';

  if (params.mascot.sleeping) {
    mood = 'sleepy';
    moodLabel = 'Durmiendo en bolita';
  } else if (proteinPct >= 95 || (params.hybridContext.completedToday && proteinPct >= 65)) {
    mood = 'radiant';
    moodLabel = 'Modo Chakra al 100%';
  } else if (params.hybridContext.completedToday || caloriesPct >= 55) {
    mood = 'energized';
    moodLabel = params.hybridContext.completedToday ? 'Activado tras entreno' : 'Con buena energía';
  } else if (hour >= 13 && caloriesConsumed < 400) {
    mood = 'hungry';
    moodLabel = 'Esperando tu próxima comida';
  } else if (hour >= 23 || hour < 6) {
    mood = 'sleepy';
    moodLabel = 'Hora de descansar y recuperar';
  }

  return {
    level,
    xpTotal: params.mascot.xp,
    xpInLevel,
    xpForNext,
    caloriesConsumed,
    caloriesPct,
    proteinConsumed,
    proteinRemaining,
    proteinPct,
    waterMl,
    waterPct,
    streakDays,
    hybridDone: params.hybridContext.completedToday,
    hybridTitle: params.hybridContext.sessionTitle,
    hybridSessionKey: params.hybridContext.sessionKey,
    mood,
    moodLabel,
    unlockedAccessories,
  };
}

export function buildContextualMessage(
  trigger:
    | 'app_open'
    | 'meal_logged'
    | 'water_logged'
    | 'weight_logged'
    | 'hybrid_workout'
    | 'protein_goal'
    | 'pet'
    | 'startled'
    | 'drag'
    | 'dead'
    | 'barbell'
    | 'pushups'
    | 'cool'
    | 'sleep'
    | 'drinking'
    | 'torii_peek'
    | 'firefly'
    | 'stretch'
    | 'fetch'
    | 'lantern'
    | 'roll'
    | 'tailchase'
    | 'teleport',
  vitals: KuramaVitals,
  extra?: { mealName?: string; weightKg?: number }
): string {
  const shortHybrid = vitals.hybridTitle.split('(')[0].trim();

  switch (trigger) {
    case 'meal_logged':
      if (vitals.proteinRemaining <= 0) {
        return `Meta de proteína lista (${vitals.proteinConsumed} g hoy).`;
      }
      if (extra?.mealName) {
        return `Registrado · te faltan ${vitals.proteinRemaining} g de proteína.`;
      }
      return `Buen aporte · llevas ${vitals.caloriesConsumed} kcal y ${vitals.proteinConsumed} g P.`;

    case 'protein_goal':
      return `¡Meta de proteína cumplida! ${vitals.proteinConsumed} g hoy.`;

    case 'water_logged':
      return vitals.waterPct >= 100
        ? `Hidratación completada (${(vitals.waterMl / 1000).toFixed(1)} L hoy).`
        : `Buen trago · ${(vitals.waterMl / 1000).toFixed(1)} L de agua hoy.`;

    case 'weight_logged':
      return extra?.weightKg
        ? `${extra.weightKg.toFixed(1)} kg anotado · la tendencia EMA manda.`
        : 'Peso de hoy guardado · constancia primero.';

    case 'hybrid_workout':
      return vitals.hybridSessionKey === 'rest'
        ? 'Descanso activo listo en Hybrid Coach · cuida tus pasos y sueño.'
        : `¡Buen ${shortHybrid} en Hybrid Coach! Asegura proteína hoy.`;

    case 'app_open': {
      if (vitals.hybridDone && vitals.proteinRemaining > 25) {
        return `${shortHybrid} hecho hoy · te faltan ${vitals.proteinRemaining} g de proteína.`;
      }
      if (vitals.proteinRemaining <= 0) {
        return `Proteína al 100% hoy${vitals.streakDays > 1 ? ` · racha de ${vitals.streakDays} d` : ''}.`;
      }
      if (vitals.caloriesConsumed === 0) {
        return vitals.hybridSessionKey === 'rest'
          ? 'Hoy toca descanso activo · empieza con tu desayuno fijo.'
          : `Hoy toca ${shortHybrid} · arranquemos con tu desayuno.`;
      }
      if (vitals.waterPct < 45 && new Date().getHours() >= 14) {
        return `Llevas ${(vitals.waterMl / 1000).toFixed(1)} L de agua · toma un vaso ahora.`;
      }
      if (vitals.streakDays >= 3) {
        return `Racha de ${vitals.streakDays} días · faltan ${vitals.proteinRemaining} g P hoy.`;
      }
      return `Llevas ${vitals.caloriesPct}% kcal · te faltan ${vitals.proteinRemaining} g de proteína.`;
    }

    case 'pet':
      if (vitals.hybridDone) {
        return `${shortHybrid} completado hoy · buen ritmo.`;
      }
      if (vitals.proteinRemaining <= 0) {
        return `Nivel ${vitals.level} · proteína cumplida hoy.`;
      }
      return `Nivel ${vitals.level} · faltan ${vitals.proteinRemaining} g de proteína.`;

    case 'startled':
      return '¡Ey! Estaba recuperando energía.';

    case 'drag':
      return '¡Suéltame donde quieras!';

    case 'dead':
      return 'Demasiados toques… fuera de combate.';

    case 'barbell':
      return 'Ese peso estuvo serio…';

    case 'pushups':
      return vitals.hybridDone
        ? `Energía de ${shortHybrid} al máximo.`
        : `Calentando para ${shortHybrid}.`;

    case 'cool':
      return vitals.streakDays >= 2
        ? `${vitals.streakDays} días de racha · modo impecable.`
        : `Nivel ${vitals.level} · foco total en la meta.`;

    case 'sleep':
      return 'Siesta en el cojín… tócame para despertarme.';

    case 'drinking':
      return vitals.waterPct >= 100
        ? `Agua al 100% (${(vitals.waterMl / 1000).toFixed(1)} L hoy).`
        : `Refrescándome · llevas ${(vitals.waterMl / 1000).toFixed(1)} L hoy.`;

    case 'torii_peek':
      return 'Espiando tus macros desde el arco Torii.';

    case 'firefly':
      return 'Cazando chispas de chakra en el santuario.';

    case 'stretch':
      return vitals.hybridDone
        ? 'Estirando tras la sesión de Hybrid Coach.'
        : 'Estiramiento rápido · cuerpo listo para hoy.';

    case 'fetch':
      return '¡Atrapada! (+4 XP por jugar).';

    case 'lantern':
      return 'Linterna del santuario encendida.';

    case 'roll':
      return 'Rodando en bolita por el santuario.';

    case 'tailchase':
      return '9 colas en órbita.';

    case 'teleport':
      return 'Teletransporte ninja dentro del santuario.';
  }
}
