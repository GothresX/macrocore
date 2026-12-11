import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Droplets,
  Dumbbell,
  ExternalLink,
  FileScan,
  Pencil,
  Pin,
  Plus,
  Scale,
  Search,
  Sparkles,
  Star,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { FoodItem, LoggedFoodEntry, MacroTargets, MascotSettings, MealType, UserProfile, WeightEntry } from '../types';
import { addDays, formatFullDate, toDateKey } from '../lib/metabolism';
import { HYBRID_COACH_URL, HybridTodayContext } from '../lib/hybridSync';
import { KuramaVitals } from '../lib/kuramaBrain';
import { KuramaEventSignal, KuramaSanctuaryHero } from './KuramaSanctuaryHero';

export type LoggerInitialTab = 'ai_photo' | 'label_ocr' | 'manual';

interface TodayViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  profile: UserProfile;
  targets: MacroTargets;
  entries: LoggedFoodEntry[];
  pinnedFoods: FoodItem[];
  todayWeight?: WeightEntry;
  latestWeightKg: number;
  waterMl: number;
  checkInDue: boolean;
  hybridContext: HybridTodayContext;
  onOpenLogger: (tab: LoggerInitialTab, mealType: MealType) => void;
  onQuickLogPinned: (item: FoodItem) => void;
  onUpdatePinnedItem: (item: FoodItem) => void;
  onTogglePinFood: (foodId: string) => void;
  onPinLoggedEntry: (entry: LoggedFoodEntry) => void;
  onDeleteEntry: (id: string) => void;
  onDuplicateEntryToToday: (entry: LoggedFoodEntry) => void;
  onSaveEntryToLibrary: (entry: LoggedFoodEntry) => void;
  onUpdateEntryServings: (id: string, newServings: number) => void;
  onAddWater: (deltaMl: number) => void;
  onQuickLogWeight: (weightKg: number) => void;
  onGoToCheckIn: () => void;
  mascotSettings: MascotSettings;
  kuramaVitals: KuramaVitals | null;
  kuramaEvent: KuramaEventSignal | null;
  kuramaExpandOpen: boolean;
  onCloseKuramaExpand: () => void;
  onUpdateMascot: (updater: (prev: MascotSettings) => MascotSettings) => void;
}

const MEAL_META: Array<{ id: MealType; label: string }> = [
  { id: 'breakfast', label: 'Desayuno' },
  { id: 'lunch', label: 'Almuerzo' },
  { id: 'dinner', label: 'Cena' },
  { id: 'snack', label: 'Snacks' },
];

const SOURCE_BADGES: Record<LoggedFoodEntry['source'], string> = {
  photo_ai: 'IA Plato',
  label_ai: 'IA Etiqueta',
  barcode: 'Código',
  favorite: 'Fija',
  manual: 'Manual',
};

export const TodayView: React.FC<TodayViewProps> = ({
  selectedDate,
  onSelectDate,
  profile,
  targets,
  entries,
  pinnedFoods,
  todayWeight,
  latestWeightKg,
  waterMl,
  checkInDue,
  hybridContext,
  onOpenLogger,
  onQuickLogPinned,
  onUpdatePinnedItem,
  onTogglePinFood,
  onPinLoggedEntry,
  onDeleteEntry,
  onDuplicateEntryToToday,
  onSaveEntryToLibrary,
  onUpdateEntryServings,
  onAddWater,
  onQuickLogWeight,
  onGoToCheckIn,
  mascotSettings,
  kuramaVitals,
  kuramaEvent,
  kuramaExpandOpen,
  onCloseKuramaExpand,
  onUpdateMascot,
}) => {
  const todayKey = toDateKey();
  const [quickWeight, setQuickWeight] = useState<string>(String(todayWeight?.weightKg ?? latestWeightKg));
  const [weightSavedFlash, setWeightSavedFlash] = useState(false);
  const [savedLibIds, setSavedLibIds] = useState<Record<string, boolean>>({});
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingPinned, setEditingPinned] = useState<FoodItem | null>(null);

  // Sync quick-weight input cleanly whenever selectedDate or latestWeight changes
  useEffect(() => {
    setQuickWeight(String(todayWeight?.weightKg ?? latestWeightKg));
  }, [selectedDate, todayWeight?.weightKg, latestWeightKg]);

  const dayEntries = useMemo(
    () => entries.filter((e) => e.date === selectedDate),
    [entries, selectedDate]
  );

  const totals = useMemo(() => {
    return dayEntries.reduce(
      (acc, e) => ({
        calories: acc.calories + e.calories,
        proteinG: acc.proteinG + e.proteinG,
        carbsG: acc.carbsG + e.carbsG,
        fatG: acc.fatG + e.fatG,
        fiberG: acc.fiberG + e.fiberG,
      }),
      { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
    );
  }, [dayEntries]);

  const kcalConsumed = Math.round(totals.calories);
  const kcalRemaining = targets.calories - kcalConsumed;
  const kcalPct = Math.min(100, Math.round((kcalConsumed / Math.max(1, targets.calories)) * 100));

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference * (1 - Math.min(1, kcalConsumed / Math.max(1, targets.calories)));

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(quickWeight);
    if (!Number.isFinite(val) || val < 25 || val > 300) return;
    onQuickLogWeight(Number(val.toFixed(1)));
    setWeightSavedFlash(true);
    setTimeout(() => setWeightSavedFlash(false), 1500);
  };

  const getDefaultMealForNow = (): MealType => {
    const h = new Date().getHours();
    if (h < 11) return 'breakfast';
    if (h < 16) return 'lunch';
    if (h < 22) return 'dinner';
    return 'snack';
  };

  const handleSavePinnedEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPinned || !editingPinned.name.trim()) return;
    onUpdatePinnedItem(editingPinned);
    setEditingPinned(null);
  };

  return (
    <div className="space-y-3.5 pb-safe">
      {/* Top Date Navigator */}
      <div className="flex items-center justify-between pt-2">
        <button
          onClick={() => onSelectDate(addDays(selectedDate, -1))}
          className="w-9 h-9 rounded-xl oled-card flex items-center justify-center text-zinc-400 hover:text-zinc-100"
          aria-label="Día anterior"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          onClick={() => onSelectDate(todayKey)}
          className="flex flex-col items-center px-3 py-1 rounded-xl hover:bg-zinc-950 transition-colors"
        >
          <span className="text-sm font-semibold capitalize text-zinc-100">
            {formatFullDate(selectedDate)}
          </span>
          <span className="text-[11px] font-mono text-zinc-500 tabular-nums">{selectedDate}</span>
        </button>

        <button
          onClick={() => onSelectDate(addDays(selectedDate, 1))}
          className="w-9 h-9 rounded-xl oled-card flex items-center justify-center text-zinc-400 hover:text-zinc-100"
          aria-label="Día siguiente"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Minimalist Hybrid Coach Context Strip (Same-Origin Sync) */}
      <a
        href={HYBRID_COACH_URL}
        className="oled-card px-3.5 py-2.5 flex items-center justify-between gap-2.5 hover:border-zinc-700 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Dumbbell className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <div className="min-w-0">
            <div className="text-xs font-medium text-zinc-200 truncate flex items-center gap-1.5">
              <span>{hybridContext.sessionTitle}</span>
              {hybridContext.completedToday && (
                <span className="text-[10px] text-emerald-400 font-mono">✓ Hecho</span>
              )}
              {hybridContext.isDeload && (
                <span className="text-[10px] text-amber-400 font-mono">Descarga</span>
              )}
            </div>
            <div className="text-[10px] text-zinc-500 truncate">{hybridContext.nutritionHint}</div>
          </div>
        </div>
        <ExternalLink className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
      </a>

      {/* Weekly Check-In Banner (ONLY shown when real adaptive data is ready) */}
      {checkInDue && (
        <button
          onClick={onGoToCheckIn}
          className="w-full text-left p-3.5 rounded-2xl border flex items-center justify-between transition-transform active:scale-[0.99]"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent-border)',
          }}
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-black/60 flex items-center justify-center">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            </div>
            <div>
              <div className="text-xs font-semibold text-zinc-100">Check-In Semanal listo</div>
              <div className="text-[11px] text-zinc-300">
                Tu TDEE real fue recalculado con tus últimos datos.
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
        </button>
      )}

      {/* Primary Energy & Macro Telemetry Card — Unified with Kurama Kitsune Sanctuary when enabled */}
      {mascotSettings.enabled && kuramaVitals ? (
        <KuramaSanctuaryHero
          settings={mascotSettings}
          vitals={kuramaVitals}
          targets={targets}
          kcalConsumed={kcalConsumed}
          kcalRemaining={kcalRemaining}
          totals={totals}
          waterMl={waterMl}
          waterGoalMl={profile.waterGoalMl}
          onAddWater={onAddWater}
          onOpenCamera={() => onOpenLogger('ai_photo', getDefaultMealForNow())}
          externalExpandOpen={kuramaExpandOpen}
          onCloseExternalExpand={onCloseKuramaExpand}
          eventSignal={kuramaEvent}
          onUpdateSettings={onUpdateMascot}
        />
      ) : (
      <div className="oled-card p-5 space-y-5">
        <div className="flex items-center gap-5">
          {/* Calorie Ring + Direct Camera Shortcut */}
          <div className="flex flex-col items-center shrink-0">
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 132 132">
                <circle cx="66" cy="66" r={radius} fill="none" stroke="#18181F" strokeWidth="9" />
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  style={{ transition: 'stroke-dashoffset 0.35s ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold font-mono tabular-nums tracking-tight text-zinc-50">
                  {Math.abs(kcalRemaining)}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-zinc-400">
                  {kcalRemaining >= 0 ? 'Restantes' : 'Sobre meta'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenLogger('ai_photo', getDefaultMealForNow())}
              className="mt-2 px-3.5 py-1.5 rounded-full accent-btn text-xs flex items-center gap-1.5 shadow-md"
              aria-label="Abrir cámara para registrar comida"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Registrar</span>
            </button>
          </div>

          <div className="flex-1 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-black border border-zinc-900 rounded-xl px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Consumido</div>
                <div className="text-base font-mono font-semibold tabular-nums text-zinc-100">
                  {kcalConsumed}
                  <span className="text-[10px] text-zinc-500 font-normal ml-1">kcal</span>
                </div>
              </div>
              <div className="bg-black border border-zinc-900 rounded-xl px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Meta fija</div>
                <div className="text-base font-mono font-semibold tabular-nums text-zinc-100">
                  {targets.calories}
                  <span className="text-[10px] text-zinc-500 font-normal ml-1">kcal</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-400 px-0.5">
              <span>Progreso diario</span>
              <span className="font-mono tabular-nums text-zinc-200">{kcalPct}%</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-500 px-0.5">
              <span>TDEE estimado</span>
              <span className="font-mono tabular-nums text-zinc-300">{targets.estimatedTdee} kcal</span>
            </div>
          </div>
        </div>

        {/* Macros Grid */}
        <div className="grid grid-cols-3 gap-3 pt-1">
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
              <div key={m.label} className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] text-zinc-400">{m.label}</span>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-200">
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

        {/* Fiber + Hydration mini bar */}
        <div className="pt-3 border-t border-zinc-900 flex items-center justify-between gap-2 text-xs">
          <div className="text-zinc-400">
            Fibra:{' '}
            <span className="font-mono tabular-nums text-zinc-200">
              {totals.fiberG.toFixed(1)}/{targets.fiberG} g
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Droplets className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span className="font-mono tabular-nums text-zinc-200">
              {(waterMl / 1000).toFixed(2)}/{(profile.waterGoalMl / 1000).toFixed(1)} L
            </span>
            <button
              onClick={() => onAddWater(250)}
              className="ml-1 px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-200 hover:border-zinc-600"
            >
              +250ml
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Minimalist Quick Secondary Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => onOpenLogger('label_ocr', getDefaultMealForNow())}
          className="py-2.5 px-3 rounded-xl oled-card hover:border-zinc-700 flex items-center justify-center gap-2 text-xs text-zinc-200"
        >
          <FileScan className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>Leer Etiqueta</span>
        </button>
        <button
          onClick={() => onOpenLogger('manual', getDefaultMealForNow())}
          className="py-2.5 px-3 rounded-xl oled-card hover:border-zinc-700 flex items-center justify-center gap-2 text-xs text-zinc-200"
        >
          <Search className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>Buscar / Manual</span>
        </button>
      </div>

      {/* Discreet Quick Weigh-In Card — ONLY appears if weight for selectedDate hasn't been logged yet */}
      {!todayWeight && (
        <div className="oled-card px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-zinc-400 shrink-0" />
            <div>
              <div className="text-xs font-medium text-zinc-200">Pesaje pendiente</div>
              <div className="text-[10px] text-zinc-500">En ayunas, tras ir al baño · misma báscula</div>
            </div>
          </div>
          <form onSubmit={handleSaveWeight} className="flex items-center gap-1.5">
            <input
              type="number"
              step="0.1"
              value={quickWeight}
              onChange={(e) => setQuickWeight(e.target.value)}
              aria-label="Peso en kilogramos"
              className="w-16 bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums text-right focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-[var(--accent)]"
            >
              {weightSavedFlash ? (
                <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              ) : (
                'kg'
              )}
            </button>
          </form>
        </div>
      )}

      {/* 1-Tap Pinned Meals Strip ("Comidas Fijas") */}
      {pinnedFoods.length > 0 && (
        <div className="oled-card p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <Pin className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>Comidas Fijas (1 toque)</span>
            </div>
            <span className="text-[10px] text-zinc-500">Toca para sumar</span>
          </div>

          <div className="space-y-1.5">
            {pinnedFoods.map((item) => (
              <div
                key={item.id}
                className="bg-black border border-zinc-900 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => onQuickLogPinned(item)}
                  className="flex-1 text-left min-w-0 group"
                >
                  <div className="flex items-center gap-1.5">
                    <Plus
                      className="w-3.5 h-3.5 shrink-0 transition-transform group-active:scale-125"
                      style={{ color: 'var(--accent)' }}
                    />
                    <span className="text-xs font-medium text-zinc-100 truncate">{item.name}</span>
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500 pl-5 tabular-nums">
                    {item.calories} kcal · P {item.proteinG}g · C {item.carbsG}g · G {item.fatG}g
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setEditingPinned({ ...item })}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900"
                  aria-label="Editar comida fija"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inline Pinned Meal Editor */}
      {editingPinned && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePinnedEdit}
            className="max-w-md w-full oled-card p-4 space-y-3 border-zinc-800"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">Editar Comida Fija</h3>
              <button
                type="button"
                onClick={() => setEditingPinned(null)}
                className="text-zinc-400 hover:text-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div>
                <label className="text-[10px] text-zinc-500">Nombre</label>
                <input
                  type="text"
                  required
                  value={editingPinned.name}
                  onChange={(e) => setEditingPinned({ ...editingPinned, name: e.target.value })}
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-zinc-500">Porción / descripción</label>
                  <input
                    type="text"
                    value={editingPinned.servingLabel}
                    onChange={(e) =>
                      setEditingPinned({ ...editingPinned, servingLabel: e.target.value })
                    }
                    className="w-full bg-black border border-zinc-800 rounded-xl px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500">Comida asignada</label>
                  <select
                    value={editingPinned.defaultMealType ?? 'breakfast'}
                    onChange={(e) =>
                      setEditingPinned({
                        ...editingPinned,
                        defaultMealType: e.target.value as MealType,
                      })
                    }
                    className="w-full bg-black border border-zinc-800 rounded-xl px-2.5 py-2 text-xs"
                  >
                    {MEAL_META.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="text-[10px] text-zinc-500">Kcal</label>
                  <input
                    type="number"
                    value={editingPinned.calories}
                    onChange={(e) =>
                      setEditingPinned({ ...editingPinned, calories: Number(e.target.value) || 0 })
                    }
                    className="w-full bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500">Prot (g)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={editingPinned.proteinG}
                    onChange={(e) =>
                      setEditingPinned({ ...editingPinned, proteinG: Number(e.target.value) || 0 })
                    }
                    className="w-full bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500">Carb (g)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={editingPinned.carbsG}
                    onChange={(e) =>
                      setEditingPinned({ ...editingPinned, carbsG: Number(e.target.value) || 0 })
                    }
                    className="w-full bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500">Grasa (g)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={editingPinned.fatG}
                    onChange={(e) =>
                      setEditingPinned({ ...editingPinned, fatG: Number(e.target.value) || 0 })
                    }
                    className="w-full bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onTogglePinFood(editingPinned.id);
                  setEditingPinned(null);
                }}
                className="px-3 py-2 rounded-xl border border-zinc-800 text-xs text-rose-400"
              >
                Quitar fija
              </button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl accent-btn text-xs">
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Meal Sections */}
      <div className="space-y-3">
        {MEAL_META.map((meal) => {
          const items = dayEntries.filter((e) => e.mealType === meal.id);
          const mealKcal = Math.round(items.reduce((s, e) => s + e.calories, 0));
          const mealP = Math.round(items.reduce((s, e) => s + e.proteinG, 0));
          const mealC = Math.round(items.reduce((s, e) => s + e.carbsG, 0));
          const mealF = Math.round(items.reduce((s, e) => s + e.fatG, 0));

          return (
            <div key={meal.id} className="oled-card overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between border-b border-zinc-900/80">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">{meal.label}</h3>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                    {mealKcal} kcal · P {mealP}g · C {mealC}g · G {mealF}g
                  </div>
                </div>
                <button
                  onClick={() => onOpenLogger('ai_photo', meal.id)}
                  className="w-8 h-8 rounded-lg bg-black border border-zinc-800 flex items-center justify-center text-zinc-300 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                  aria-label={`Agregar a ${meal.label}`}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {items.length === 0 ? (
                <div className="px-4 py-2.5 text-[11px] text-zinc-600 flex items-center gap-2">
                  <Utensils className="w-3 h-3" />
                  <span>Sin registros</span>
                </div>
              ) : (
                <div className="divide-y divide-zinc-900/80">
                  {items.map((item) => {
                    const isEditing = editingEntryId === item.id;
                    return (
                      <div key={item.id} className="px-4 py-3 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div
                            className="min-w-0 flex-1 cursor-pointer"
                            onClick={() => setEditingEntryId(isEditing ? null : item.id)}
                          >
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm text-zinc-100 font-medium truncate">
                                {item.name}
                              </span>
                              <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800">
                                {SOURCE_BADGES[item.source]}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
                              {item.servings !== 1 ? `${item.servings}× ` : ''}
                              {item.servingLabel} · P {item.proteinG}g · C {item.carbsG}g · G {item.fatG}g
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-sm font-mono font-semibold tabular-nums text-zinc-100">
                              {Math.round(item.calories)}
                            </div>
                            <div className="text-[10px] text-zinc-500">kcal</div>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="pt-2 border-t border-zinc-900 flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1">
                              {[0.5, 1, 1.5, 2].map((mult) => (
                                <button
                                  key={mult}
                                  onClick={() => onUpdateEntryServings(item.id, mult)}
                                  className="px-2 py-1 rounded-md text-[11px] font-mono border"
                                  style={
                                    Math.abs(item.servings - mult) < 0.01
                                      ? {
                                          backgroundColor: 'var(--accent-soft)',
                                          borderColor: 'var(--accent)',
                                          color: 'var(--accent)',
                                        }
                                      : {
                                          backgroundColor: '#000',
                                          borderColor: '#23232B',
                                          color: '#A1A1AA',
                                        }
                                  }
                                >
                                  {mult}×
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => onPinLoggedEntry(item)}
                                className="px-2 py-1 rounded-md bg-black border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-1 hover:border-[var(--accent)]"
                              >
                                <Pin className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                                Fijar
                              </button>
                              <button
                                onClick={() => {
                                  onSaveEntryToLibrary(item);
                                  setSavedLibIds((prev) => ({ ...prev, [item.id]: true }));
                                }}
                                className="px-2 py-1 rounded-md bg-black border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-1 hover:border-zinc-600"
                              >
                                <Star
                                  className="w-3 h-3"
                                  style={
                                    savedLibIds[item.id]
                                      ? { color: 'var(--accent)', fill: 'var(--accent)' }
                                      : undefined
                                  }
                                />
                                {savedLibIds[item.id] ? 'Guardado' : 'Favorito'}
                              </button>
                              {selectedDate !== todayKey && (
                                <button
                                  onClick={() => onDuplicateEntryToToday(item)}
                                  className="px-2 py-1 rounded-md bg-black border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-1"
                                >
                                  <Copy className="w-3 h-3" />
                                  A hoy
                                </button>
                              )}
                              <button
                                onClick={() => onDeleteEntry(item.id)}
                                className="px-2 py-1 rounded-md bg-black border border-zinc-800 text-[11px] text-rose-400 flex items-center gap-1 hover:border-rose-500/40"
                              >
                                <Trash2 className="w-3 h-3" />
                                Borrar
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
