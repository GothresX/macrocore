import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Database,
  Flame,
  KeyRound,
  Scale,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import {
  ActivityLevel,
  DietStyle,
  GoalType,
  MacroTargets,
  ProteinLevel,
  Sex,
  UserProfile,
} from '../types';
import {
  ACTIVITY_LABELS,
  buildMacroTargets,
  calculateBmr,
  calculateInitialTdee,
  projectWeeksToGoal,
} from '../lib/metabolism';

interface OnboardingFlowProps {
  initialProfile?: UserProfile | null;
  initialApiKey?: string;
  isEditing?: boolean;
  onCancelEdit?: () => void;
  onComplete: (profile: UserProfile, targets: MacroTargets, apiKey?: string) => void;
  onLoadDemo?: () => void;
  onImportBackup?: (jsonText: string) => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  initialProfile,
  initialApiKey = '',
  isEditing = false,
  onCancelEdit,
  onComplete,
  onLoadDemo,
  onImportBackup,
}) => {
  const [step, setStep] = useState<number>(1);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialProfile?.name ?? '');
  const [sex, setSex] = useState<Sex>(initialProfile?.sex ?? 'male');
  const [age, setAge] = useState<string>(String(initialProfile?.age ?? 28));
  const [heightCm, setHeightCm] = useState<string>(String(initialProfile?.heightCm ?? 175));
  const [weightKg, setWeightKg] = useState<string>(String(initialProfile?.currentWeightKg ?? 80));
  const [bodyFatPct, setBodyFatPct] = useState<string>(
    initialProfile?.bodyFatPct ? String(initialProfile.bodyFatPct) : ''
  );

  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    initialProfile?.activityLevel ?? 'light'
  );
  const [trainingDays, setTrainingDays] = useState<number>(initialProfile?.trainingDaysPerWeek ?? 3);

  const [goalType, setGoalType] = useState<GoalType>(initialProfile?.goalType ?? 'lose');
  const [targetWeightKg, setTargetWeightKg] = useState<string>(
    String(initialProfile?.targetWeightKg ?? 73)
  );
  const [weeklyRatePct, setWeeklyRatePct] = useState<number>(initialProfile?.weeklyRatePct ?? 0.5);
  const [proteinLevel, setProteinLevel] = useState<ProteinLevel>(
    initialProfile?.proteinLevel ?? 'high'
  );
  const [dietStyle, setDietStyle] = useState<DietStyle>(initialProfile?.dietStyle ?? 'balanced');
  const [apiKey, setApiKey] = useState<string>(initialApiKey);

  const draftProfile: UserProfile = useMemo(() => {
    const w = Math.max(35, Math.min(260, Number(weightKg) || 75));
    const tw = Math.max(35, Math.min(260, Number(targetWeightKg) || w));
    const bf = bodyFatPct.trim() ? Number(bodyFatPct) : undefined;
    return {
      name: name.trim() || 'Mi Plan',
      sex,
      age: Math.max(14, Math.min(95, Number(age) || 28)),
      heightCm: Math.max(120, Math.min(230, Number(heightCm) || 175)),
      startWeightKg: initialProfile?.startWeightKg ?? w,
      currentWeightKg: w,
      targetWeightKg: goalType === 'maintain' ? w : tw,
      bodyFatPct: bf && bf > 3 && bf < 60 ? bf : undefined,
      activityLevel,
      trainingDaysPerWeek: trainingDays,
      goalType,
      weeklyRatePct: goalType === 'maintain' ? 0 : weeklyRatePct,
      proteinLevel,
      dietStyle,
      waterGoalMl: Math.round((w * 35) / 100) * 100,
      createdAt: initialProfile?.createdAt ?? new Date().toISOString(),
    };
  }, [
    name,
    sex,
    age,
    heightCm,
    weightKg,
    targetWeightKg,
    bodyFatPct,
    activityLevel,
    trainingDays,
    goalType,
    weeklyRatePct,
    proteinLevel,
    dietStyle,
    initialProfile,
  ]);

  const previewTargets = useMemo(() => {
    const tdee = calculateInitialTdee(draftProfile);
    return buildMacroTargets(draftProfile, tdee, 'initial', draftProfile.currentWeightKg);
  }, [draftProfile]);

  const bmrFormula = draftProfile.bodyFatPct ? 'Katch-McArdle' : 'Mifflin-St Jeor';
  const weeksProjected = projectWeeksToGoal(draftProfile, draftProfile.currentWeightKg);
  const dailyDelta = previewTargets.calories - previewTargets.estimatedTdee;

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportBackup) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col">
      <div className="max-w-lg w-full mx-auto px-5 pt-6 pb-10 flex-1 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
              }}
            >
              <Flame className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-wider uppercase text-zinc-100">
                MacroCore
              </h1>
              <p className="text-[11px] text-zinc-500">
                {isEditing ? 'Recalibrar Plan Metabólico' : 'Configuración Metabólica Inicial'}
              </p>
            </div>
          </div>
          {isEditing && onCancelEdit ? (
            <button
              onClick={onCancelEdit}
              className="text-xs text-zinc-400 hover:text-zinc-200 px-3 py-1.5 rounded-lg border border-zinc-800"
            >
              Cancelar
            </button>
          ) : (
            <span className="text-xs font-mono text-zinc-500 tabular-nums">Paso {step}/4</span>
          )}
        </div>

        {/* Step progress bar */}
        <div className="grid grid-cols-4 gap-1.5 mb-7">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className="h-1 rounded-full transition-colors duration-200"
              style={{
                backgroundColor: s <= step ? 'var(--accent)' : '#1C1C22',
              }}
            />
          ))}
        </div>

        {/* Step 1: Biometrics */}
        {step === 1 && (
          <div className="space-y-5 flex-1">
            <div>
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400 mb-1">
                <Scale className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Biometría Base</span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight">Tus datos corporales</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Usamos estos datos únicamente de forma local en tu dispositivo para estimar tu gasto energético inicial. Luego el algoritmo se adaptará automáticamente a tu metabolismo real.
              </p>
            </div>

            <div className="oled-card p-4 space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">Sexo biológico (para ecuación TMB)</label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'male', label: 'Masculino' },
                      { id: 'female', label: 'Femenino' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSex(opt.id)}
                      className="py-2.5 rounded-xl text-sm font-medium border transition-colors"
                      style={
                        sex === opt.id
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'var(--accent)',
                              color: 'var(--accent)',
                            }
                          : {
                              backgroundColor: '#000000',
                              borderColor: '#1E1E24',
                              color: '#A1A1AA',
                            }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Edad</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    />
                    <span className="absolute right-3 top-2.5 text-xs text-zinc-500">años</span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Estatura</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    />
                    <span className="absolute right-3 top-2.5 text-xs text-zinc-500">cm</span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Peso actual</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    />
                    <span className="absolute right-3 top-2.5 text-xs text-zinc-500">kg</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    % Grasa corporal <span className="text-zinc-600">(opcional)</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      placeholder="Ej. 20"
                      value={bodyFatPct}
                      onChange={(e) => setBodyFatPct(e.target.value)}
                      className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    />
                    <span className="absolute right-3 top-2.5 text-xs text-zinc-500">%</span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Nombre / Alias <span className="text-zinc-600">(opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Personal"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-900 flex items-center justify-between text-xs">
                <span className="text-zinc-500">TMB preliminar ({bmrFormula})</span>
                <span className="font-mono font-semibold tabular-nums text-zinc-200">
                  {calculateBmr(draftProfile)} kcal/día
                </span>
              </div>
            </div>

            {!isEditing && (
              <div className="flex flex-wrap gap-2 pt-1">
                {onImportBackup && (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={handleFileImport}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs text-zinc-400 hover:text-zinc-200 border border-zinc-900 bg-[#070709]"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Importar respaldo JSON
                    </button>
                  </>
                )}
                {onLoadDemo && (
                  <button
                    type="button"
                    onClick={onLoadDemo}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs text-zinc-400 hover:text-zinc-200 border border-zinc-900 bg-[#070709]"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Explorar con datos demo
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Activity */}
        {step === 2 && (
          <div className="space-y-5 flex-1">
            <div>
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400 mb-1">
                <Activity className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Gasto Energético Diario</span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight">Actividad y entrenamiento</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Separa tu movimiento cotidiano (pasos/trabajo) de tus sesiones de ejercicio estructurado.
              </p>
            </div>

            <div className="space-y-2">
              {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((lvl) => {
                const selected = activityLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setActivityLevel(lvl)}
                    className="w-full text-left p-3.5 rounded-xl border transition-colors flex items-center justify-between"
                    style={
                      selected
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent)',
                          }
                        : {
                            backgroundColor: '#09090B',
                            borderColor: '#1E1E24',
                          }
                    }
                  >
                    <div>
                      <div className="text-sm font-medium text-zinc-100">
                        {ACTIVITY_LABELS[lvl].title}
                      </div>
                      <div className="text-xs text-zinc-400 mt-0.5">{ACTIVITY_LABELS[lvl].desc}</div>
                    </div>
                    {selected && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />}
                  </button>
                );
              })}
            </div>

            <div className="oled-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Entrenamiento por semana</span>
                <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                  {trainingDays} {trainingDays === 1 ? 'día' : 'días'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={7}
                step={1}
                value={trainingDays}
                onChange={(e) => setTrainingDays(Number(e.target.value))}
                className="w-full"
              />
              <div className="flex justify-between text-[11px] text-zinc-500 font-mono">
                <span>0 días</span>
                <span>3–4 días</span>
                <span>7 días</span>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Goal & Macros */}
        {step === 3 && (
          <div className="space-y-5 flex-1">
            <div>
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400 mb-1">
                <Target className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Estrategia Nutricional</span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight">Tu objetivo físico</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Un ritmo del 0.5% al 0.75% semanal maximiza la pérdida de grasa preservando músculo y energía.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'lose', label: 'Bajar peso' },
                  { id: 'maintain', label: 'Mantener' },
                  { id: 'gain', label: 'Subir masa' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setGoalType(g.id);
                    if (g.id === 'lose' && Number(targetWeightKg) >= Number(weightKg)) {
                      setTargetWeightKg(String(Math.max(45, Number(weightKg) - 6)));
                    } else if (g.id === 'gain' && Number(targetWeightKg) <= Number(weightKg)) {
                      setTargetWeightKg(String(Number(weightKg) + 5));
                    }
                  }}
                  className="py-2.5 rounded-xl text-xs font-semibold border transition-colors"
                  style={
                    goalType === g.id
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }
                      : { backgroundColor: '#09090B', borderColor: '#1E1E24', color: '#A1A1AA' }
                  }
                >
                  {g.label}
                </button>
              ))}
            </div>

            {goalType !== 'maintain' && (
              <div className="oled-card p-4 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <label className="block text-xs text-zinc-400">Peso objetivo</label>
                    <p className="text-[11px] text-zinc-500">
                      Diferencia: {Math.abs(draftProfile.targetWeightKg - draftProfile.currentWeightKg).toFixed(1)} kg
                    </p>
                  </div>
                  <div className="relative w-28">
                    <input
                      type="number"
                      step="0.5"
                      value={targetWeightKg}
                      onChange={(e) => setTargetWeightKg(e.target.value)}
                      className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    />
                    <span className="absolute right-3 top-2 text-xs text-zinc-500">kg</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-zinc-400">Ritmo semanal</span>
                    <span className="font-mono font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                      {weeklyRatePct}%/sem (~{((draftProfile.currentWeightKg * weeklyRatePct) / 100).toFixed(2)} kg/sem)
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { v: 0.25, lbl: 'Suave', sub: '0.25%' },
                      { v: 0.5, lbl: 'Óptimo', sub: '0.5%' },
                      { v: 0.75, lbl: 'Rápido', sub: '0.75%' },
                      { v: 1.0, lbl: 'Agresivo', sub: '1.0%' },
                    ].map((r) => (
                      <button
                        key={r.v}
                        type="button"
                        onClick={() => setWeeklyRatePct(r.v)}
                        className="py-2 rounded-lg border text-center transition-colors"
                        style={
                          weeklyRatePct === r.v
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                borderColor: 'var(--accent)',
                              }
                            : { backgroundColor: '#000000', borderColor: '#1E1E24' }
                        }
                      >
                        <div className="text-[11px] font-medium text-zinc-100">{r.lbl}</div>
                        <div className="text-[10px] font-mono text-zinc-400">{r.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="oled-card p-4 space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-2">Nivel de proteína</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'moderate', lbl: 'Moderada', sub: '1.65 g/kg' },
                      { id: 'high', lbl: 'Alta (Rec.)', sub: '2.0 g/kg' },
                      { id: 'extra_high', lbl: 'Máxima', sub: '2.2 g/kg' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setProteinLevel(p.id)}
                      className="py-2 px-2 rounded-lg border text-center"
                      style={
                        proteinLevel === p.id
                          ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                          : { backgroundColor: '#000000', borderColor: '#1E1E24' }
                      }
                    >
                      <div className="text-xs font-medium text-zinc-100">{p.lbl}</div>
                      <div className="text-[10px] font-mono text-zinc-400">{p.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-2">Distribución carbos / grasas</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'balanced', lbl: 'Balanceada' },
                      { id: 'low_carb', lbl: 'Baja en carbos' },
                      { id: 'high_carb', lbl: 'Alta en carbos' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDietStyle(d.id)}
                      className="py-2 px-2 rounded-lg border text-xs font-medium"
                      style={
                        dietStyle === d.id
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'var(--accent)',
                              color: 'var(--accent)',
                            }
                          : { backgroundColor: '#000000', borderColor: '#1E1E24', color: '#A1A1AA' }
                      }
                    >
                      {d.lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Plan Summary + Optional Gemini Key */}
        {step === 4 && (
          <div className="space-y-5 flex-1">
            <div>
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400 mb-1">
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Plan Metabólico Generado</span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight">Tu punto de partida</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Este es tu plan inicial. Cada semana el motor adaptativo evaluará tu peso tendencia y recalibrará tus calorías reales.
              </p>
            </div>

            <div className="oled-card p-5 space-y-4">
              <div className="flex items-end justify-between border-b border-zinc-900 pb-4">
                <div>
                  <div className="text-xs uppercase tracking-wider text-zinc-500">Objetivo Diario</div>
                  <div className="text-4xl font-bold font-mono tabular-nums tracking-tight mt-0.5" style={{ color: 'var(--accent)' }}>
                    {previewTargets.calories}
                    <span className="text-sm font-normal text-zinc-400 ml-1.5">kcal</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-zinc-500">TDEE inicial</div>
                  <div className="text-sm font-mono tabular-nums text-zinc-200">
                    {previewTargets.estimatedTdee} kcal
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                    {dailyDelta === 0 ? 'Mantenimiento' : `${dailyDelta > 0 ? '+' : ''}${dailyDelta} kcal/día`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-black border border-zinc-900 rounded-xl p-3">
                  <div className="text-[11px] text-zinc-400">Proteína</div>
                  <div className="text-lg font-mono font-semibold tabular-nums mt-0.5" style={{ color: 'var(--macro-protein)' }}>
                    {previewTargets.proteinG} g
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    {Math.round(((previewTargets.proteinG * 4) / previewTargets.calories) * 100)}% kcal
                  </div>
                </div>
                <div className="bg-black border border-zinc-900 rounded-xl p-3">
                  <div className="text-[11px] text-zinc-400">Carbos</div>
                  <div className="text-lg font-mono font-semibold tabular-nums mt-0.5" style={{ color: 'var(--macro-carbs)' }}>
                    {previewTargets.carbsG} g
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    {Math.round(((previewTargets.carbsG * 4) / previewTargets.calories) * 100)}% kcal
                  </div>
                </div>
                <div className="bg-black border border-zinc-900 rounded-xl p-3">
                  <div className="text-[11px] text-zinc-400">Grasas</div>
                  <div className="text-lg font-mono font-semibold tabular-nums mt-0.5" style={{ color: 'var(--macro-fat)' }}>
                    {previewTargets.fatG} g
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    {Math.round(((previewTargets.fatG * 9) / previewTargets.calories) * 100)}% kcal
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
                <span>Fibra sugerida: <strong className="text-zinc-200 font-mono">{previewTargets.fiberG} g</strong></span>
                <span>Agua: <strong className="text-zinc-200 font-mono">{(draftProfile.waterGoalMl / 1000).toFixed(1)} L</strong></span>
                {weeksProjected !== null && (
                  <span>Meta en: <strong className="text-zinc-200 font-mono">~{weeksProjected} sem</strong></span>
                )}
              </div>
            </div>

            {!isEditing && (
              <div className="oled-card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                    <KeyRound className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span>API Key gratuita de Gemini 4 Hydrogen</span>
                  </div>
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-900 text-zinc-400">
                    Opcional ahora
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Se guarda únicamente en este dispositivo. Puedes crearla gratis en{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-zinc-300"
                  >
                    aistudio.google.com/apikey
                  </a>{' '}
                  o pegarla después en Ajustes.
                </p>
                <input
                  type="password"
                  placeholder="AIzaSy... (opcional)"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-xs font-mono focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex items-center gap-3 pt-6 mt-auto">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="px-4 py-3.5 rounded-xl border border-zinc-800 text-zinc-300 text-sm font-medium flex items-center gap-1.5 hover:bg-zinc-950"
            >
              <ArrowLeft className="w-4 h-4" />
              Atrás
            </button>
          )}
          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="flex-1 py-3.5 rounded-xl accent-btn text-sm flex items-center justify-center gap-2"
            >
              Continuar
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onComplete(draftProfile, previewTargets, apiKey.trim() || undefined)}
              className="flex-1 py-3.5 rounded-xl accent-btn text-sm flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              {isEditing ? 'Guardar y Recalibrar Plan' : 'Activar Mi Plan'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
