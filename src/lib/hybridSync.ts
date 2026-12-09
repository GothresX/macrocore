import { toDateKey } from './metabolism';

export const HYBRID_COACH_URL = 'https://gothresx.github.io/hybrid-coach/';
const HYBRID_STORAGE_KEY = 'hybrid_coach_state_v2';

export interface HybridTodayContext {
  connected: boolean;
  sessionKey: string;
  sessionTitle: string;
  completedToday: boolean;
  weekNum: number;
  isDeload: boolean;
  nutritionHint: string;
}

const DEFAULT_SCHEDULE: Record<number, string> = {
  0: 'rest',
  1: 'upper_b',
  2: 'cardio_easy',
  3: 'lower',
  4: 'home_hybrid',
  5: 'upper_a',
  6: 'cardio_long',
};

const SESSION_META: Record<string, { title: string; hint: string }> = {
  upper_a: { title: 'Upper A (Pecho y Espalda)', hint: 'Prioriza proteína y carbos alrededor del entreno' },
  upper_b: { title: 'Upper B (Dominadas y Hombros)', hint: 'Proteína alta + buena hidratación pre-gym' },
  lower: { title: 'Lower (Sentadilla y RDL)', hint: 'Día exigente: asegura carbos pre/post entreno' },
  cardio_easy: { title: 'Cardio Suave', hint: 'Hidratación + comida ligera antes de trotar' },
  cardio_long: { title: 'Cardio Largo / Fútbol', hint: 'Extra agua/electrolitos (~12k pasos hoy)' },
  home_hybrid: { title: 'Híbrido en Casa', hint: 'Mantén proteína repartida en el día' },
  rest: { title: 'Descanso Activo', hint: 'Recuperación · meta de 10–12k pasos y proteína alta' },
};

function parseIsoDayOfWeek(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0).getDay();
}

function getMondayMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  const dow = dt.getDay();
  const delta = dow === 0 ? -6 : 1 - dow;
  dt.setDate(dt.getDate() + delta);
  return dt.getTime();
}

/**
 * Reads Hybrid Coach state from shared same-origin localStorage (`gothresx.github.io`),
 * falling back cleanly to Sergio's known weekly schedule if Hybrid Coach hasn't been opened on this browser yet.
 */
export function readHybridTodayContext(dateKey: string = toDateKey()): HybridTodayContext {
  const dow = parseIsoDayOfWeek(dateKey);
  try {
    const raw = window.localStorage.getItem(HYBRID_STORAGE_KEY);
    if (raw) {
      const hc = JSON.parse(raw);
      const override = Array.isArray(hc.weekOverrides)
        ? hc.weekOverrides.find((o: { date?: string; sessionType?: string }) => o.date === dateKey)
        : null;
      const schedule = hc.settings?.schedule || DEFAULT_SCHEDULE;
      const sessionKey = String(override?.sessionType ?? schedule[dow] ?? DEFAULT_SCHEDULE[dow] ?? 'rest');

      const completedToday = Boolean(
        (Array.isArray(hc.strengthSessions) &&
          hc.strengthSessions.some((s: { isPractice?: boolean; date?: string }) => !s.isPractice && s.date === dateKey)) ||
          (Array.isArray(hc.cardioSessions) &&
            hc.cardioSessions.some((c: { date?: string }) => c.date === dateKey)) ||
          (Array.isArray(hc.homeSessions) &&
            hc.homeSessions.some((h: { date?: string }) => h.date === dateKey)) ||
          (Array.isArray(hc.restDaysChecked) && hc.restDaysChecked.includes(dateKey))
      );

      const startIso = String(hc.settings?.planStartDate || '2026-11-20');
      const weekNum = Math.max(
        1,
        Math.floor((getMondayMs(dateKey) - getMondayMs(startIso)) / (7 * 86400000)) + 1
      );
      const isDeload = weekNum > 0 && weekNum % 6 === 0;
      const meta = SESSION_META[sessionKey] || { title: sessionKey, hint: 'Mantén tu meta fija diaria' };

      return {
        connected: true,
        sessionKey,
        sessionTitle: meta.title,
        completedToday,
        weekNum,
        isDeload,
        nutritionHint: completedToday ? 'Sesión completada · Prioriza proteína y recuperación' : meta.hint,
      };
    }
  } catch {
    // Fallback to schedule below
  }

  const fallbackKey = DEFAULT_SCHEDULE[dow] ?? 'rest';
  const meta = SESSION_META[fallbackKey] || SESSION_META.rest;
  return {
    connected: false,
    sessionKey: fallbackKey,
    sessionTitle: meta.title,
    completedToday: false,
    weekNum: 1,
    isDeload: false,
    nutritionHint: meta.hint,
  };
}
