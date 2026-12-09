import {
  ActivityLevel,
  CheckInRecord,
  LoggedFoodEntry,
  MacroTargets,
  UserProfile,
  WeightEntry,
} from '../types';

// Pure NEAT multipliers (without double-counting structured training sessions)
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.32,
  moderate: 1.44,
  active: 1.56,
  very_active: 1.7,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { title: string; desc: string }> = {
  sedentary: { title: 'Sedentario', desc: 'Trabajo de escritorio, < 5,000 pasos/día' },
  light: { title: 'Ligero', desc: 'Movimiento diario suave, 5,000–7,500 pasos' },
  moderate: { title: 'Moderado', desc: 'De pie o caminatas frecuentes, 7,500–10,000 pasos' },
  active: { title: 'Activo', desc: 'Trabajo físico o 10,000–14,000 pasos/día' },
  very_active: { title: 'Muy Activo', desc: 'Trabajo físico exigente o > 14,000 pasos/día' },
};

export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return toDateKey(dt);
}

export function daysBetween(startKey: string, endKey: string): number {
  const [y1, m1, d1] = startKey.split('-').map(Number);
  const [y2, m2, d2] = endKey.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export function formatFullDate(dateKey: string): string {
  const today = toDateKey();
  if (dateKey === today) return 'Hoy';
  if (dateKey === addDays(today, -1)) return 'Ayer';
  if (dateKey === addDays(today, 1)) return 'Mañana';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * Computes BMR using Katch-McArdle if body fat % is known (more accurate for lean/athletic users),
 * otherwise Mifflin-St Jeor (gold standard clinical equation).
 */
export function calculateBmr(profile: UserProfile): number {
  if (profile.bodyFatPct && profile.bodyFatPct > 3 && profile.bodyFatPct < 60) {
    const leanMassKg = profile.currentWeightKg * (1 - profile.bodyFatPct / 100);
    return Math.round(370 + 21.6 * leanMassKg);
  }
  const base = 10 * profile.currentWeightKg + 6.25 * profile.heightCm - 5 * profile.age;
  return Math.round(profile.sex === 'male' ? base + 5 : base - 161);
}

/**
 * Estimates initial Total Daily Energy Expenditure (TDEE) from BMR, daily NEAT activity, and training days.
 */
export function calculateInitialTdee(profile: UserProfile): number {
  const bmr = calculateBmr(profile);
  const neatFactor = ACTIVITY_MULTIPLIERS[profile.activityLevel];
  // Structured training sessions bonus (~28 kcal/day avg per weekly Heavy Duty / cardio session)
  const trainingBonus = Math.min(profile.trainingDaysPerWeek, 7) * 28;
  return Math.round(bmr * neatFactor + trainingBonus);
}

/**
 * Builds MacroTargets from a given TDEE (either initial estimate or adaptive MacroFactor TDEE).
 */
export function buildMacroTargets(
  profile: UserProfile,
  tdee: number,
  source: MacroTargets['source'],
  referenceWeightKg?: number
): MacroTargets {
  const weightKg = referenceWeightKg ?? profile.currentWeightKg;
  const bmr = calculateBmr({ ...profile, currentWeightKg: weightKg });

  // 1 kg of body tissue ~ 7700 kcal
  const weeklyKgChange = (weightKg * profile.weeklyRatePct) / 100;
  const dailyDelta = Math.round((weeklyKgChange * 7700) / 7);

  let targetCalories = tdee;
  if (profile.goalType === 'lose') {
    targetCalories = tdee - dailyDelta;
  } else if (profile.goalType === 'gain') {
    targetCalories = tdee + dailyDelta;
  }

  // Healthy clinical calorie floor
  const minFloor = profile.sex === 'male' ? 1450 : 1200;
  targetCalories = Math.max(minFloor, Math.round(targetCalories / 5) * 5);

  // Protein calculation (anchored to reference weight or lean mass if body fat is high)
  const proteinFactor =
    profile.proteinLevel === 'extra_high' ? 2.2 : profile.proteinLevel === 'high' ? 2.0 : 1.65;
  const effectiveWeightForProtein =
    profile.bodyFatPct && profile.bodyFatPct > 28
      ? weightKg * (1 - profile.bodyFatPct / 100) * 1.25
      : Math.min(weightKg, profile.targetWeightKg > 0 && profile.goalType === 'lose' ? (weightKg + profile.targetWeightKg) / 2 : weightKg);

  let proteinG = Math.round(effectiveWeightForProtein * proteinFactor);
  // Cap protein to 42% of total calories to keep diet sustainable
  proteinG = Math.min(proteinG, Math.round((targetCalories * 0.42) / 4));
  proteinG = Math.max(proteinG, 75);

  const remainingAfterProtein = Math.max(200, targetCalories - proteinG * 4);

  // Fat ratio based on diet style, with minimum 0.6g/kg for hormonal health
  const fatPctOfRemaining =
    profile.dietStyle === 'low_carb' ? 0.55 : profile.dietStyle === 'high_carb' ? 0.25 : 0.35;
  const minFatG = Math.max(40, Math.round(weightKg * 0.6));
  let fatG = Math.round((remainingAfterProtein * fatPctOfRemaining) / 9);
  fatG = Math.max(minFatG, fatG);

  // Ensure carbs stay >= 40g
  const maxFatG = Math.floor((remainingAfterProtein - 160) / 9);
  if (maxFatG > 35) {
    fatG = Math.min(fatG, maxFatG);
  }

  const carbsG = Math.max(25, Math.round((targetCalories - proteinG * 4 - fatG * 9) / 4));
  const fiberG = Math.max(22, Math.round((targetCalories / 1000) * 14));

  return {
    calories: targetCalories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    estimatedTdee: Math.round(tdee),
    bmr,
    updatedAt: new Date().toISOString(),
    source,
  };
}

export interface WeightTrendPoint {
  date: string;
  scaleWeightKg: number | null;
  trendWeightKg: number;
}

/**
 * Computes MacroFactor-style smoothed Weight Trend (Exponential Moving Average) across daily timeline.
 * Handles missing scale days smoothly without distorting the trend slope.
 */
export function computeWeightTrendSeries(weights: WeightEntry[]): WeightTrendPoint[] {
  if (weights.length === 0) return [];
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const map = new Map(sorted.map((w) => [w.date, w.weightKg]));

  const firstDate = sorted[0].date;
  const lastDate = sorted[sorted.length - 1].date;
  const totalDays = Math.max(0, daysBetween(firstDate, lastDate));

  const alpha = 0.14; // Smooth daily water fluctuations while tracking real weekly changes
  let currentTrend = sorted[0].weightKg;
  const series: WeightTrendPoint[] = [];

  for (let i = 0; i <= totalDays; i++) {
    const date = addDays(firstDate, i);
    const scale = map.get(date) ?? null;
    if (scale !== null) {
      currentTrend = i === 0 ? scale : currentTrend + alpha * (scale - currentTrend);
    }
    series.push({
      date,
      scaleWeightKg: scale,
      trendWeightKg: Number(currentTrend.toFixed(2)),
    });
  }

  return series;
}

export interface AdaptiveTdeeAnalysis {
  hasEnoughData: boolean;
  daysTracked: number;
  weightDaysLogged: number;
  foodDaysLogged: number;
  avgDailyCalories: number;
  currentTrendKg: number | null;
  previousWeekTrendKg: number | null;
  weeklyChangeKg: number;
  weeklyChangePct: number;
  observedTdee: number | null;
  recommendedTdee: number;
  confidence: 'low' | 'medium' | 'high';
  rationale: string;
}

/**
 * Adaptive TDEE Algorithm (inspired by MacroFactor's expenditure engine):
 * Relates smoothed weight trend delta to logged energy intake over a rolling 14–21 day window,
 * using damped blending with the prior TDEE so transient water retention never causes erratic jumps.
 */
export function analyzeAdaptiveTdee(
  profile: UserProfile,
  currentTargets: MacroTargets,
  weights: WeightEntry[],
  entries: LoggedFoodEntry[],
  asOfDate: string = toDateKey()
): AdaptiveTdeeAnalysis {
  const trendSeries = computeWeightTrendSeries(weights);
  const latestTrend = trendSeries.length > 0 ? trendSeries[trendSeries.length - 1] : null;

  // Aggregate daily calories
  const kcalByDate = new Map<string, number>();
  for (const e of entries) {
    kcalByDate.set(e.date, (kcalByDate.get(e.date) ?? 0) + e.calories);
  }

  // Rolling 21-day window ending asOfDate
  const windowDays = 21;
  const windowStart = addDays(asOfDate, -(windowDays - 1));

  const validFoodDays: number[] = [];
  for (let i = 0; i < windowDays; i++) {
    const d = addDays(windowStart, i);
    const kcal = kcalByDate.get(d);
    // Ignore obviously incomplete days (< 400 kcal)
    if (kcal && kcal >= 400) {
      validFoodDays.push(kcal);
    }
  }

  const windowWeights = weights.filter((w) => w.date >= windowStart && w.date <= asOfDate);
  const windowTrends = trendSeries.filter((p) => p.date >= windowStart && p.date <= asOfDate);

  const avgDailyCalories =
    validFoodDays.length > 0
      ? Math.round(validFoodDays.reduce((s, v) => s + v, 0) / validFoodDays.length)
      : currentTargets.calories;

  // 7-day trend delta
  const sevenDaysAgo = addDays(asOfDate, -7);
  const prevWeekPoint =
    trendSeries.find((p) => p.date === sevenDaysAgo) ??
    (windowTrends.length >= 2 ? windowTrends[0] : null);

  const currentTrendKg = latestTrend ? latestTrend.trendWeightKg : profile.currentWeightKg;
  const previousWeekTrendKg = prevWeekPoint ? prevWeekPoint.trendWeightKg : null;

  let weeklyChangeKg = 0;
  if (latestTrend && prevWeekPoint && latestTrend.date !== prevWeekPoint.date) {
    const span = Math.max(1, daysBetween(prevWeekPoint.date, latestTrend.date));
    weeklyChangeKg = Number((((latestTrend.trendWeightKg - prevWeekPoint.trendWeightKg) / span) * 7).toFixed(2));
  }
  const weeklyChangePct = currentTrendKg > 0 ? Number(((weeklyChangeKg / currentTrendKg) * 100).toFixed(2)) : 0;

  // Need at least 7 days of span between first and last weight in window, >= 4 weigh-ins, and >= 5 food days
  const weightSpanDays =
    windowTrends.length >= 2
      ? daysBetween(windowTrends[0].date, windowTrends[windowTrends.length - 1].date)
      : 0;

  const hasEnoughData = weightSpanDays >= 6 && windowWeights.length >= 4 && validFoodDays.length >= 5;

  if (!hasEnoughData) {
    return {
      hasEnoughData: false,
      daysTracked: weightSpanDays,
      weightDaysLogged: windowWeights.length,
      foodDaysLogged: validFoodDays.length,
      avgDailyCalories,
      currentTrendKg,
      previousWeekTrendKg,
      weeklyChangeKg,
      weeklyChangePct,
      observedTdee: null,
      recommendedTdee: currentTargets.estimatedTdee,
      confidence: 'low',
      rationale: `Registra al menos 4 pesajes y 5 días de comidas en un periodo de 7+ días para activar tu gasto metabólico adaptativo real (llevas ${windowWeights.length} pesajes y ${validFoodDays.length} días de comidas).`,
    };
  }

  const startTrend = windowTrends[0].trendWeightKg;
  const endTrend = windowTrends[windowTrends.length - 1].trendWeightKg;
  const deltaWeightKg = endTrend - startTrend;
  const dailyEnergyBalance = (deltaWeightKg * 7700) / Math.max(1, weightSpanDays);

  // Observed TDEE = Intake - EnergyBalance (if losing weight, deltaWeight < 0, so TDEE > Intake)
  const rawObservedTdee = Math.round(avgDailyCalories - dailyEnergyBalance);
  const clampedObservedTdee = Math.max(
    Math.round(currentTargets.bmr * 1.05),
    Math.min(Math.round(currentTargets.bmr * 2.4), rawObservedTdee)
  );

  // Damping blend factor based on how much data we have
  const confidence: 'low' | 'medium' | 'high' =
    validFoodDays.length >= 14 && windowWeights.length >= 10
      ? 'high'
      : validFoodDays.length >= 9 && windowWeights.length >= 6
        ? 'medium'
        : 'low';

  const blendWeight = confidence === 'high' ? 0.55 : confidence === 'medium' ? 0.35 : 0.22;
  let recommendedTdee = Math.round(
    currentTargets.estimatedTdee * (1 - blendWeight) + clampedObservedTdee * blendWeight
  );

  // Guardrail: max +-180 kcal TDEE shift per single check-in for smoothness
  const maxStep = 180;
  const diff = recommendedTdee - currentTargets.estimatedTdee;
  if (Math.abs(diff) > maxStep) {
    recommendedTdee = currentTargets.estimatedTdee + Math.sign(diff) * maxStep;
  }

  let rationale = '';
  const targetRate = profile.goalType === 'lose' ? -profile.weeklyRatePct : profile.goalType === 'gain' ? profile.weeklyRatePct : 0;
  if (Math.abs(recommendedTdee - currentTargets.estimatedTdee) < 25) {
    rationale = `Tu gasto energético real (~${recommendedTdee} kcal) coincide muy bien con el modelo actual. Tu tendencia semanal es de ${weeklyChangeKg > 0 ? '+' : ''}${weeklyChangeKg} kg/sem.`;
  } else if (recommendedTdee > currentTargets.estimatedTdee) {
    rationale = `Tu gasto metabólico real (${recommendedTdee} kcal) es mayor al estimado previo (${currentTargets.estimatedTdee} kcal) porque tu peso tendencia cambió ${weeklyChangeKg > 0 ? '+' : ''}${weeklyChangeKg} kg/sem comiendo ${avgDailyCalories} kcal/día. Podemos subir tu objetivo para mantener tu ritmo (${targetRate}%/sem) con menos fatiga.`;
  } else {
    rationale = `Detectamos adaptación metabólica o menor gasto real (${recommendedTdee} kcal vs. ${currentTargets.estimatedTdee} kcal previo) con una tendencia de ${weeklyChangeKg > 0 ? '+' : ''}${weeklyChangeKg} kg/sem. Ajustar tu objetivo te permitirá retomar tu ritmo planeado (${targetRate}%/sem).`;
  }

  return {
    hasEnoughData: true,
    daysTracked: weightSpanDays,
    weightDaysLogged: windowWeights.length,
    foodDaysLogged: validFoodDays.length,
    avgDailyCalories,
    currentTrendKg,
    previousWeekTrendKg,
    weeklyChangeKg,
    weeklyChangePct,
    observedTdee: clampedObservedTdee,
    recommendedTdee,
    confidence,
    rationale,
  };
}

export function isCheckInDue(
  profile: UserProfile | null,
  checkIns: CheckInRecord[],
  hasEnoughData: boolean
): boolean {
  if (!profile || !hasEnoughData) return false;
  const today = toDateKey();
  if (checkIns.length === 0) return true;
  const latest = [...checkIns].sort((a, b) => b.date.localeCompare(a.date))[0];
  return daysBetween(latest.date, today) >= 7;
}

export function projectWeeksToGoal(profile: UserProfile, currentWeightKg: number): number | null {
  if (profile.goalType === 'maintain' || profile.weeklyRatePct <= 0) return null;
  const diffKg = Math.abs(profile.targetWeightKg - currentWeightKg);
  if (diffKg < 0.2) return 0;
  const weeklyKg = (currentWeightKg * profile.weeklyRatePct) / 100;
  if (weeklyKg <= 0) return null;
  return Math.ceil(diffKg / weeklyKg);
}

export interface BodyCompositionEstimate {
  bodyFatPct: number;
  fatMassKg: number;
  leanMassKg: number;
  whtr: number | null; // Waist-to-Height Ratio (< 0.50 athletic/healthy)
  category: string;
  nextMilestonePct: number;
  fatKgToNextMilestone: number;
  formula: 'U.S. Navy' | 'Perfil';
}

/**
 * Estimates body fat % using the clinical U.S. Navy circumference formula
 * (waist + neck + height for men; waist + hip + neck + height for women).
 */
export function calculateBodyComposition(params: {
  sex: UserProfile['sex'];
  heightCm: number;
  weightKg: number;
  waistCm?: number;
  neckCm?: number;
  hipCm?: number;
  fallbackBodyFatPct?: number;
}): BodyCompositionEstimate | null {
  const { sex, heightCm, weightKg, waistCm, neckCm, hipCm, fallbackBodyFatPct } = params;
  let bodyFatPct: number | null = null;
  let formula: 'U.S. Navy' | 'Perfil' = 'Perfil';

  if (sex === 'male' && waistCm && neckCm && waistCm > neckCm + 2 && heightCm > 100) {
    const raw =
      495 /
        (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) -
      450;
    if (Number.isFinite(raw) && raw > 3 && raw < 60) {
      bodyFatPct = Number(raw.toFixed(1));
      formula = 'U.S. Navy';
    }
  } else if (
    sex === 'female' &&
    waistCm &&
    hipCm &&
    neckCm &&
    waistCm + hipCm > neckCm + 2 &&
    heightCm > 100
  ) {
    const raw =
      495 /
        (1.29579 -
          0.35004 * Math.log10(waistCm + hipCm - neckCm) +
          0.221 * Math.log10(heightCm)) -
      450;
    if (Number.isFinite(raw) && raw > 8 && raw < 65) {
      bodyFatPct = Number(raw.toFixed(1));
      formula = 'U.S. Navy';
    }
  }

  if (bodyFatPct === null && fallbackBodyFatPct && fallbackBodyFatPct > 3 && fallbackBodyFatPct < 60) {
    bodyFatPct = Number(fallbackBodyFatPct.toFixed(1));
    formula = 'Perfil';
  }

  if (bodyFatPct === null) return null;

  const fatMassKg = Number(((weightKg * bodyFatPct) / 100).toFixed(1));
  const leanMassKg = Number((weightKg - fatMassKg).toFixed(1));
  const whtr = waistCm && heightCm > 0 ? Number((waistCm / heightCm).toFixed(2)) : null;

  let category = 'Promedio';
  let nextMilestonePct = 15;
  if (sex === 'male') {
    if (bodyFatPct < 10) {
      category = 'Definición Extrema';
      nextMilestonePct = 10;
    } else if (bodyFatPct < 15) {
      category = 'Atlético';
      nextMilestonePct = 12;
    } else if (bodyFatPct < 20) {
      category = 'Fitness';
      nextMilestonePct = 15;
    } else if (bodyFatPct < 25) {
      category = 'Promedio';
      nextMilestonePct = 20;
    } else {
      category = 'Grasa Elevada';
      nextMilestonePct = 22;
    }
  } else {
    if (bodyFatPct < 20) {
      category = 'Atlético';
      nextMilestonePct = 18;
    } else if (bodyFatPct < 25) {
      category = 'Fitness';
      nextMilestonePct = 20;
    } else if (bodyFatPct < 32) {
      category = 'Promedio';
      nextMilestonePct = 25;
    } else {
      category = 'Grasa Elevada';
      nextMilestonePct = 30;
    }
  }

  // Approximate fat kg to drop to reach next milestone keeping lean mass constant
  const targetWeightAtMilestone = leanMassKg / (1 - nextMilestonePct / 100);
  const fatKgToNextMilestone = Math.max(0, Number((weightKg - targetWeightAtMilestone).toFixed(1)));

  return {
    bodyFatPct,
    fatMassKg,
    leanMassKg,
    whtr,
    category,
    nextMilestonePct,
    fatKgToNextMilestone,
    formula,
  };
}

