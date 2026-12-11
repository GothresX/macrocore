import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Check,
  Flame,
  Info,
  Minus,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CheckInRecord,
  LoggedFoodEntry,
  MacroTargets,
  UserProfile,
  WeightEntry,
} from '../types';
import {
  addDays,
  analyzeAdaptiveTdee,
  buildMacroTargets,
  computeWeightTrendSeries,
  formatShortDate,
  projectWeeksToGoal,
  toDateKey,
} from '../lib/metabolism';
import { MEASUREMENT_GUIDES } from '../lib/measurementGuides';

interface ProgressViewProps {
  profile: UserProfile;
  targets: MacroTargets;
  weights: WeightEntry[];
  entries: LoggedFoodEntry[];
  checkIns: CheckInRecord[];
  onLogWeight: (entry: WeightEntry) => void;
  onDeleteWeight: (date: string) => void;
  onAcceptCheckIn: (newTargets: MacroTargets, record: Omit<CheckInRecord, 'id'>) => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  profile,
  targets,
  weights,
  entries,
  checkIns,
  onLogWeight,
  onDeleteWeight,
  onAcceptCheckIn,
}) => {
  const today = toDateKey();
  const [rangeDays, setRangeDays] = useState<14 | 30 | 90>(30);
  const [weightDate, setWeightDate] = useState(today);
  const [weightInput, setWeightInput] = useState(String(profile.currentWeightKg));
  const [waistInput, setWaistInput] = useState('');
  const [focusedField, setFocusedField] = useState<'weight' | 'waistCm'>('weight');
  const [checkInDoneMsg, setCheckInDoneMsg] = useState<string | null>(null);

  const trendSeries = useMemo(() => computeWeightTrendSeries(weights), [weights]);
  const analysis = useMemo(
    () => analyzeAdaptiveTdee(profile, targets, weights, entries, today),
    [profile, targets, weights, entries, today]
  );

  const proposedTargets = useMemo(() => {
    const refWeight = analysis.currentTrendKg ?? profile.currentWeightKg;
    return buildMacroTargets(profile, analysis.recommendedTdee, 'checkin', refWeight);
  }, [profile, analysis]);

  const visibleSeries = useMemo(() => {
    const cutoff = addDays(today, -(rangeDays - 1));
    const sliced = trendSeries.filter((p) => p.date >= cutoff);
    return sliced.length > 0 ? sliced : trendSeries.slice(-rangeDays);
  }, [trendSeries, rangeDays, today]);

  // 14-day calorie adherence bars
  const adherenceDays = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      map.set(e.date, (map.get(e.date) ?? 0) + e.calories);
    }
    const list: Array<{ date: string; kcal: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDays(today, -i);
      list.push({ date: d, kcal: Math.round(map.get(d) ?? 0) });
    }
    return list;
  }, [entries, today]);

  const latestScale = weights.length > 0 ? [...weights].sort((a, b) => b.date.localeCompare(a.date))[0] : null;
  const currentTrend = analysis.currentTrendKg ?? profile.currentWeightKg;
  const totalLost = Number((profile.startWeightKg - currentTrend).toFixed(2));
  const weeksLeft = projectWeeksToGoal(profile, currentTrend);

  // SVG chart scaling for Weight Trend
  const chart = useMemo(() => {
    const W = 340;
    const H = 160;
    const padX = 14;
    const padY = 18;
    if (visibleSeries.length === 0) return null;

    const values: number[] = [];
    visibleSeries.forEach((p) => {
      values.push(p.trendWeightKg);
      if (p.scaleWeightKg !== null) values.push(p.scaleWeightKg);
    });
    if (
      profile.targetWeightKg > 0 &&
      Math.abs(profile.targetWeightKg - currentTrend) <= 12
    ) {
      values.push(profile.targetWeightKg);
    }

    const minV = Math.min(...values) - 0.6;
    const maxV = Math.max(...values) + 0.6;
    const spanV = Math.max(1, maxV - minV);

    const xAt = (idx: number) =>
      visibleSeries.length === 1
        ? W / 2
        : padX + (idx / (visibleSeries.length - 1)) * (W - padX * 2);
    const yAt = (v: number) => H - padY - ((v - minV) / spanV) * (H - padY * 2);

    const linePath = visibleSeries
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(idx).toFixed(1)} ${yAt(p.trendWeightKg).toFixed(1)}`)
      .join(' ');

    const areaPath =
      linePath +
      ` L ${xAt(visibleSeries.length - 1).toFixed(1)} ${(H - padY).toFixed(1)} L ${xAt(0).toFixed(1)} ${(H - padY).toFixed(1)} Z`;

    const dots = visibleSeries
      .map((p, idx) =>
        p.scaleWeightKg !== null
          ? { cx: xAt(idx), cy: yAt(p.scaleWeightKg), val: p.scaleWeightKg, date: p.date }
          : null
      )
      .filter((d): d is { cx: number; cy: number; val: number; date: string } => d !== null);

    const goalY =
      profile.targetWeightKg >= minV && profile.targetWeightKg <= maxV
        ? yAt(profile.targetWeightKg)
        : null;

    return { W, H, minV, maxV, linePath, areaPath, dots, goalY };
  }, [visibleSeries, profile.targetWeightKg, currentTrend]);

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Number(weightInput);
    if (!Number.isFinite(w) || w < 25 || w > 300) return;
    const waist = waistInput.trim() ? Number(waistInput) : undefined;
    onLogWeight({
      date: weightDate,
      weightKg: Number(w.toFixed(1)),
      waistCm: waist && waist > 40 && waist < 200 ? Number(waist.toFixed(1)) : undefined,
    });
    setWaistInput('');
  };

  const handleApplyCheckIn = () => {
    onAcceptCheckIn(proposedTargets, {
      date: today,
      previousTdee: targets.estimatedTdee,
      newTdee: proposedTargets.estimatedTdee,
      previousCalories: targets.calories,
      newCalories: proposedTargets.calories,
      trendWeightKg: currentTrend,
      weeklyChangeKg: analysis.weeklyChangeKg,
      accepted: true,
      rationale: analysis.rationale,
    });
    setCheckInDoneMsg(
      `Check-In aplicado: nuevo objetivo ${proposedTargets.calories} kcal/día (TDEE ${proposedTargets.estimatedTdee} kcal).`
    );
  };

  const sortedWeights = useMemo(
    () => [...weights].sort((a, b) => b.date.localeCompare(a.date)),
    [weights]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold tracking-tight text-zinc-100">Tendencia y TDEE</h1>
          <p className="text-xs text-zinc-500">Peso suavizado (EMA) y gasto real</p>
        </div>
        <div className="flex bg-[#09090B] border border-zinc-900 rounded-xl p-0.5 text-[11px] font-mono">
          {([14, 30, 90] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRangeDays(r)}
              className="px-2 py-1 rounded-lg transition-colors"
              style={
                rangeDays === r
                  ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                  : { color: '#71717A' }
              }
            >
              {r}d
            </button>
          ))}
        </div>
      </div>

      {/* Key Biomarker Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="oled-card p-3">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">Peso Tendencia</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-0.5" style={{ color: 'var(--accent)' }}>
            {currentTrend.toFixed(1)}
            <span className="text-[11px] font-normal text-zinc-500 ml-0.5">kg</span>
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
            Báscula: {latestScale ? `${latestScale.weightKg.toFixed(1)} kg` : '—'}
          </div>
        </div>

        <div className="oled-card p-3">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">Ritmo 7 días</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-0.5 text-zinc-100 flex items-center gap-0.5">
            {analysis.weeklyChangeKg < 0 ? (
              <ArrowDownRight className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : analysis.weeklyChangeKg > 0 ? (
              <ArrowUpRight className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Minus className="w-4 h-4 text-zinc-500 shrink-0" />
            )}
            <span>{Math.abs(analysis.weeklyChangeKg).toFixed(2)}</span>
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
            {analysis.weeklyChangePct > 0 ? '+' : ''}
            {analysis.weeklyChangePct}% / sem
          </div>
        </div>

        <div className="oled-card p-3">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">TDEE Real</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-0.5 text-zinc-100">
            {analysis.hasEnoughData ? analysis.recommendedTdee : targets.estimatedTdee}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
            {analysis.hasEnoughData ? `Confianza ${analysis.confidence}` : 'Estimado inicial'}
          </div>
        </div>
      </div>

      {/* Weight Trend SVG Chart */}
      <div className="oled-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
            <Scale className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>Curva de Peso Tendencia</span>
          </div>
          <div className="flex items-center gap-3 text-[10px] text-zinc-500">
            <span className="flex items-center gap-1">
              <span className="w-2 h-0.5 inline-block" style={{ backgroundColor: 'var(--accent)' }} />
              Tendencia EMA
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 inline-block" />
              Báscula
            </span>
          </div>
        </div>

        {chart ? (
          <div>
            <svg viewBox={`0 0 ${chart.W} ${chart.H}`} className="w-full h-44 overflow-visible">
              <defs>
                <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Horizontal guide lines */}
              {[0.2, 0.5, 0.8].map((r) => (
                <line
                  key={r}
                  x1="14"
                  x2={chart.W - 14}
                  y1={18 + r * (chart.H - 36)}
                  y2={18 + r * (chart.H - 36)}
                  stroke="#18181F"
                  strokeWidth="1"
                />
              ))}

              {/* Goal target line */}
              {chart.goalY !== null && (
                <g>
                  <line
                    x1="14"
                    x2={chart.W - 14}
                    y1={chart.goalY}
                    y2={chart.goalY}
                    stroke="#52525B"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={chart.W - 16}
                    y={chart.goalY - 4}
                    textAnchor="end"
                    fill="#71717A"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    Meta {profile.targetWeightKg} kg
                  </text>
                </g>
              )}

              {/* Area & Trend line */}
              <path d={chart.areaPath} fill="url(#trendGrad)" />
              <path
                d={chart.linePath}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Scale weight dots */}
              {chart.dots.map((d) => (
                <circle
                  key={d.date}
                  cx={d.cx}
                  cy={d.cy}
                  r="2.6"
                  fill="#000000"
                  stroke="#D4D4D8"
                  strokeWidth="1.5"
                >
                  <title>{`${d.date}: ${d.val} kg`}</title>
                </circle>
              ))}
            </svg>
            <div className="flex justify-between text-[10px] font-mono text-zinc-500 px-2">
              <span>{formatShortDate(visibleSeries[0].date)}</span>
              <span>
                Cambio acumulado: {totalLost > 0 ? `-${totalLost}` : `+${Math.abs(totalLost)}`} kg
                {weeksLeft !== null ? ` · Meta ~${weeksLeft} sem` : ''}
              </span>
              <span>{formatShortDate(visibleSeries[visibleSeries.length - 1].date)}</span>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-zinc-500">
            Registra tu primer peso abajo para generar la curva de tendencia suavizada.
          </div>
        )}
      </div>

      {/* MacroFactor-Style Weekly Check-In Engine */}
      <div className="oled-card p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold text-zinc-100">Check-In Semanal (TDEE Adaptativo)</h2>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
            Ventana 21d
          </span>
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed">{analysis.rationale}</p>

        {analysis.hasEnoughData && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-black border border-zinc-900 rounded-xl p-3">
                <div className="text-[10px] text-zinc-500 uppercase">Plan Actual</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-zinc-300 mt-0.5">
                  {targets.calories} kcal
                </div>
                <div className="text-[10px] font-mono text-zinc-500">
                  TDEE: {targets.estimatedTdee} · P {targets.proteinG}g
                </div>
              </div>
              <div
                className="rounded-xl p-3 border"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                }}
              >
                <div className="text-[10px] uppercase" style={{ color: 'var(--accent)' }}>
                  Propuesta Adaptada
                </div>
                <div className="text-lg font-mono font-bold tabular-nums text-zinc-50 mt-0.5">
                  {proposedTargets.calories} kcal
                </div>
                <div className="text-[10px] font-mono text-zinc-300">
                  TDEE: {proposedTargets.estimatedTdee} · P {proposedTargets.proteinG}g
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 px-1">
              <span>Ingesta prom.: {analysis.avgDailyCalories} kcal/d</span>
              <span>
                Datos: {analysis.weightDaysLogged} pesos · {analysis.foodDaysLogged} días comida
              </span>
            </div>

            {checkInDoneMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{checkInDoneMsg}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleApplyCheckIn}
              className="w-full py-3 rounded-xl accent-btn text-xs flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Aplicar ajuste semanal ({proposedTargets.calories} kcal · P {proposedTargets.proteinG}g · C {proposedTargets.carbsG}g · G {proposedTargets.fatG}g)
            </button>
          </div>
        )}
      </div>

      {/* 14-Day Calorie Adherence Bars */}
      <div className="oled-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
            <Flame className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>Adherencia Calórica (14 días)</span>
          </div>
          <span className="text-[10px] font-mono text-zinc-500">Meta: {targets.calories} kcal</span>
        </div>

        <div className="h-28 flex items-end gap-1.5 pt-4 relative">
          {adherenceDays.map((d) => {
            const maxBar = Math.max(targets.calories * 1.25, 2200);
            const hPct = d.kcal > 0 ? Math.min(100, Math.round((d.kcal / maxBar) * 100)) : 4;
            const withinBand =
              d.kcal > 0 && Math.abs(d.kcal - targets.calories) <= targets.calories * 0.1;
            return (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                <div
                  title={`${d.date}: ${d.kcal} kcal`}
                  className="w-full rounded-t-md transition-all"
                  style={{
                    height: `${hPct}%`,
                    backgroundColor:
                      d.kcal === 0
                        ? '#18181F'
                        : withinBand
                          ? 'var(--accent)'
                          : 'rgba(var(--accent-rgb), 0.42)',
                  }}
                />
                <span className="text-[9px] font-mono text-zinc-600">{d.date.slice(8)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Log New Weight Entry */}
      <form onSubmit={handleLogSubmit} className="oled-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
          <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span>Registrar Pesaje / Cintura</span>
        </div>

        <div
          className="rounded-lg border px-2.5 py-2 flex items-start gap-2"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent-border)',
          }}
        >
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
          <div className="text-[11px] leading-snug text-zinc-200">
            <strong style={{ color: 'var(--accent)' }}>
              {MEASUREMENT_GUIDES[focusedField].title}:
            </strong>{' '}
            {MEASUREMENT_GUIDES[focusedField].guide}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] text-zinc-500">Fecha</label>
            <input
              type="date"
              value={weightDate}
              onChange={(e) => setWeightDate(e.target.value)}
              className="w-full bg-black border border-zinc-800 rounded-xl px-2 py-2 text-xs font-mono text-zinc-200"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label
                className="text-[10px]"
                style={{ color: focusedField === 'weight' ? 'var(--accent)' : '#71717A' }}
              >
                Peso (kg)
              </label>
              <button
                type="button"
                onClick={() => setFocusedField('weight')}
                className="text-zinc-500 hover:text-zinc-200"
                aria-label="Cómo pesarse"
              >
                <Info className="w-3 h-3" />
              </button>
            </div>
            <input
              type="number"
              step="0.1"
              required
              value={weightInput}
              onFocus={() => setFocusedField('weight')}
              onChange={(e) => setWeightInput(e.target.value)}
              className="w-full bg-black border border-zinc-800 rounded-xl px-2.5 py-2 text-xs font-mono text-zinc-100 focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label
                className="text-[10px]"
                style={{ color: focusedField === 'waistCm' ? 'var(--accent)' : '#71717A' }}
              >
                Cintura (cm)
              </label>
              <button
                type="button"
                onClick={() => setFocusedField('waistCm')}
                className="text-zinc-500 hover:text-zinc-200"
                aria-label="Cómo medir cintura"
              >
                <Info className="w-3 h-3" />
              </button>
            </div>
            <input
              type="number"
              step="0.5"
              placeholder="Ej. 100"
              value={waistInput}
              onFocus={() => setFocusedField('waistCm')}
              onChange={(e) => setWaistInput(e.target.value)}
              className="w-full bg-black border border-zinc-800 rounded-xl px-2.5 py-2 text-xs font-mono text-zinc-100 focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>
        <button type="submit" className="w-full py-2.5 rounded-xl accent-btn text-xs">
          Guardar pesaje
        </button>
      </form>

      {/* Recent Weigh-ins & Check-In History */}
      {sortedWeights.length > 0 && (
        <div className="oled-card overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-900 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-200">Historial de pesajes</span>
            <span className="text-[10px] font-mono text-zinc-500">{sortedWeights.length} registros</span>
          </div>
          <div className="divide-y divide-zinc-900 max-h-56 overflow-y-auto">
            {sortedWeights.slice(0, 15).map((w) => (
              <div key={w.date} className="px-4 py-2.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-zinc-400">{w.date}</span>
                  <span className="font-mono font-semibold text-zinc-100">{w.weightKg.toFixed(1)} kg</span>
                  {w.waistCm && <span className="font-mono text-zinc-500">· {w.waistCm} cm</span>}
                </div>
                <button
                  onClick={() => onDeleteWeight(w.date)}
                  className="text-zinc-600 hover:text-rose-400 p-1"
                  aria-label="Borrar pesaje"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {checkIns.length > 0 && (
        <div className="oled-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
            <Activity className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>Historial de Check-Ins</span>
          </div>
          <div className="space-y-2">
            {[...checkIns]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 6)
              .map((ci) => (
                <div key={ci.id} className="bg-black border border-zinc-900 rounded-xl p-2.5 text-xs">
                  <div className="flex justify-between font-mono text-zinc-300">
                    <span>{ci.date}</span>
                    <span>
                      {ci.previousCalories} → <strong style={{ color: 'var(--accent)' }}>{ci.newCalories} kcal</strong>
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                    TDEE: {ci.previousTdee} → {ci.newTdee} kcal · Tendencia: {ci.trendWeightKg} kg
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
