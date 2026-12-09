import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Camera, Dumbbell, Flame, Settings, Utensils } from 'lucide-react';
import {
  AiSettings,
  AiUsageLogEntry,
  AppState,
  CheckInRecord,
  FoodItem,
  LoggedFoodEntry,
  MacroTargets,
  MascotSettings,
  MealType,
  ProgressPhoto,
  TapeMeasurement,
  ThemeSettings,
  UserProfile,
  WeightEntry,
} from './types';
import {
  buildDemoState,
  createSergioInitialState,
  loadAppState,
  loadStateFromIdbMirror,
  parseBackupJson,
  saveAppState,
} from './lib/storage';
import {
  clearAllProgressPhotos,
  deleteProgressPhoto,
  getAllProgressPhotos,
  replaceAllProgressPhotos,
  saveProgressPhoto,
} from './lib/photoDb';
import { applyOledTheme } from './lib/themes';
import {
  analyzeAdaptiveTdee,
  calculateBodyComposition,
  isCheckInDue,
  toDateKey,
} from './lib/metabolism';
import { HYBRID_COACH_URL, readHybridTodayContext } from './lib/hybridSync';
import { GEMINI_MODELS } from './lib/gemini';
import { OnboardingFlow } from './components/OnboardingFlow';
import { LoggerInitialTab, TodayView } from './components/TodayView';
import { FoodLoggerModal } from './components/FoodLoggerModal';
import { ProgressHubView } from './components/ProgressHubView';
import { SettingsView } from './components/SettingsView';
import { KuramaEventSignal, KuramaMascot } from './components/KuramaMascot';
import { computeKuramaVitals } from './lib/kuramaBrain';

type MainTab = 'today' | 'progress' | 'settings';

export function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [activeTab, setActiveTab] = useState<MainTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey());
  const [editingPlan, setEditingPlan] = useState(false);

  const [loggerOpen, setLoggerOpen] = useState(false);
  const [loggerTab, setLoggerTab] = useState<LoggerInitialTab>('ai_photo');
  const [loggerMeal, setLoggerMeal] = useState<MealType>('lunch');
  const [hybridTick, setHybridTick] = useState(0);
  const [kuramaEvent, setKuramaEvent] = useState<KuramaEventSignal | null>(null);
  const [kuramaHabitatOpen, setKuramaHabitatOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const emitKuramaEvent = (
    type: KuramaEventSignal['type'],
    extra?: { mealName?: string; weightKg?: number }
  ) => {
    setKuramaEvent({ id: Date.now() + Math.random(), type, ...extra });
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  // Recover from IndexedDB mirror if localStorage was empty/cleared, and load photos
  useEffect(() => {
    void getAllProgressPhotos().then(setPhotos);
    if (!localStorage.getItem('macrocore_state_v2')) {
      void loadStateFromIdbMirror().then((recovered) => {
        if (recovered && (recovered.entries.length > 0 || recovered.aiSettings.apiKey)) {
          setState(recovered);
        }
      });
    }
  }, []);

  // Persist dual copy (localStorage + IndexedDB) on every change
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Apply OLED CSS accent theme immediately
  useEffect(() => {
    applyOledTheme(state.theme);
  }, [state.theme]);

  // Reset scroll to top on tab switch
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  const today = toDateKey();
  const currentMonth = today.slice(0, 7);

  const usageTodayCount = useMemo(
    () => state.aiUsage.filter((u) => u.date === today).length,
    [state.aiUsage, today]
  );

  const monthSpentUsd = useMemo(
    () =>
      state.aiUsage
        .filter((u) => u.date.startsWith(currentMonth))
        .reduce((s, u) => s + u.estimatedPaidUsd, 0),
    [state.aiUsage, currentMonth]
  );

  // Only show check-in banner/dot when adaptive TDEE genuinely has enough data
  const checkInDue = useMemo(() => {
    if (!state.profile || !state.targets) return false;
    const analysis = analyzeAdaptiveTdee(state.profile, state.targets, state.weights, state.entries, today);
    return isCheckInDue(state.profile, state.checkIns, analysis.hasEnoughData);
  }, [state.profile, state.targets, state.weights, state.entries, state.checkIns, today]);

  // Live-refresh Hybrid Coach sync when returning from Hybrid Coach or another tab
  useEffect(() => {
    const bump = () => setHybridTick((t) => t + 1);
    const onVis = () => {
      if (document.visibilityState === 'visible') bump();
    };
    window.addEventListener('focus', bump);
    window.addEventListener('storage', bump);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('focus', bump);
      window.removeEventListener('storage', bump);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const hybridContext = useMemo(
    () => readHybridTodayContext(selectedDate),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedDate, hybridTick]
  );

  const todayHybridContext = useMemo(
    () => readHybridTodayContext(today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today, hybridTick]
  );

  const kuramaVitals = useMemo(() => {
    if (!state.profile || !state.targets) return null;
    return computeKuramaVitals({
      mascot: state.mascot,
      profile: state.profile,
      targets: state.targets,
      entries: state.entries,
      weights: state.weights,
      waterByDate: state.waterByDate,
      hybridContext: todayHybridContext,
      today,
    });
  }, [state.mascot, state.profile, state.targets, state.entries, state.weights, state.waterByDate, todayHybridContext, today]);

  // Automatically celebrate Hybrid Coach workout completion once per day without opening Hybrid Coach
  useEffect(() => {
    if (!state.mascot.enabled || !todayHybridContext.completedToday) return;
    if (state.mascot.lastHybridCelebrateDate === today) return;
    setState((prev) => ({
      ...prev,
      mascot: {
        ...prev.mascot,
        xp: prev.mascot.xp + 35,
        lastHybridCelebrateDate: today,
      },
    }));
    emitKuramaEvent('hybrid_workout');
  }, [state.mascot.enabled, state.mascot.lastHybridCelebrateDate, todayHybridContext.completedToday, today]);

  const pinnedFoods = useMemo(
    () => state.foodLibrary.filter((f) => f.pinned),
    [state.foodLibrary]
  );

  const latestWeightKg = useMemo(() => {
    if (state.weights.length > 0) {
      return [...state.weights].sort((a, b) => b.date.localeCompare(a.date))[0].weightKg;
    }
    return state.profile?.currentWeightKg ?? 96.8;
  }, [state.weights, state.profile]);

  const todayWeight = useMemo(
    () => state.weights.find((w) => w.date === selectedDate),
    [state.weights, selectedDate]
  );

  const handleCompleteOnboarding = (
    profile: UserProfile,
    targets: MacroTargets,
    apiKey?: string
  ) => {
    setState((prev) => {
      const hasTodayWeight = prev.weights.some((w) => w.date === today);
      const nextWeights = hasTodayWeight
        ? prev.weights
        : [...prev.weights, { date: today, weightKg: profile.currentWeightKg }];
      return {
        ...prev,
        onboardingComplete: true,
        profile,
        targets,
        weights: nextWeights,
        aiSettings: apiKey ? { ...prev.aiSettings, apiKey } : prev.aiSettings,
      };
    });
    setEditingPlan(false);
    setActiveTab('today');
    showToast(`Plan activado: ${targets.calories} kcal/día`);
  };

  const handleImportBackup = (rawText: string) => {
    const parsed = parseBackupJson(rawText);
    if (!parsed.ok) {
      showToast(parsed.error);
      return;
    }
    setState(parsed.state);
    if (parsed.photos) {
      void replaceAllProgressPhotos(parsed.photos).then(() => setPhotos(parsed.photos!));
    }
    setEditingPlan(false);
    showToast(
      `Respaldo restaurado (${parsed.state.entries.length} comidas, ${parsed.state.weights.length} pesajes).`
    );
  };

  const handleLoadDemo = () => {
    setState((prev) => buildDemoState(prev.theme, prev.aiSettings));
    setEditingPlan(false);
    setSelectedDate(toDateKey());
    setActiveTab('today');
    showToast('21 días de datos demo cargados.');
  };

  const handleAddEntries = (newEntries: Array<Omit<LoggedFoodEntry, 'id' | 'createdAt'>>) => {
    const nowIso = new Date().toISOString();
    const created: LoggedFoodEntry[] = newEntries.map((e, i) => ({
      ...e,
      id: `entry-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
    }));
    setState((prev) => {
      const nextEntries = [...prev.entries, ...created];
      const todayProtein = nextEntries
        .filter((e) => e.date === today)
        .reduce((s, e) => s + e.proteinG, 0);
      const hitProteinNow =
        Boolean(prev.targets && todayProtein >= prev.targets.proteinG) &&
        prev.mascot.lastProteinCelebrateDate !== today;

      return {
        ...prev,
        entries: nextEntries,
        mascot: {
          ...prev.mascot,
          xp: prev.mascot.xp + 15 + (hitProteinNow ? 40 : 0),
          lastProteinCelebrateDate: hitProteinNow
            ? today
            : prev.mascot.lastProteinCelebrateDate,
        },
      };
    });

    const todayProteinAfter =
      state.entries.filter((e) => e.date === today).reduce((s, e) => s + e.proteinG, 0) +
      created.filter((e) => e.date === today).reduce((s, e) => s + e.proteinG, 0);
    const justHitProtein =
      Boolean(state.targets && todayProteinAfter >= state.targets.proteinG) &&
      state.mascot.lastProteinCelebrateDate !== today;
    emitKuramaEvent(justHitProtein ? 'protein_goal' : 'meal_logged', {
      mealName: created[0]?.name,
    });
    const totalKcal = Math.round(created.reduce((s, e) => s + e.calories, 0));
    showToast(`+${totalKcal} kcal registradas`);
  };

  const handleSaveToLibrary = (item: Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const existingIdx = prev.foodLibrary.findIndex(
        (f) =>
          (item.barcode && f.barcode === item.barcode) ||
          f.name.toLowerCase() === item.name.toLowerCase()
      );
      if (existingIdx >= 0) {
        const updated = [...prev.foodLibrary];
        updated[existingIdx] = {
          ...updated[existingIdx],
          ...item,
          pinned: item.pinned ?? updated[existingIdx].pinned,
          useCount: updated[existingIdx].useCount + 1,
          lastUsedAt: nowIso,
        };
        return { ...prev, foodLibrary: updated };
      }
      const created: FoodItem = {
        ...item,
        id: `food-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        useCount: 1,
        lastUsedAt: nowIso,
      };
      return { ...prev, foodLibrary: [created, ...prev.foodLibrary] };
    });
  };

  const handleQuickLogPinned = (item: FoodItem) => {
    handleAddEntries([
      {
        date: selectedDate,
        mealType: item.defaultMealType ?? 'breakfast',
        name: item.name,
        brand: item.brand,
        barcode: item.barcode,
        servings: 1,
        servingSizeG: item.servingSizeG,
        servingLabel: item.servingLabel,
        calories: item.calories,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        fiberG: item.fiberG,
        source: 'favorite',
      },
    ]);
  };

  const handleUpdatePinnedItem = (updated: FoodItem) => {
    setState((prev) => ({
      ...prev,
      foodLibrary: prev.foodLibrary.map((f) => (f.id === updated.id ? updated : f)),
    }));
    showToast(`Comida fija actualizada: ${updated.name}`);
  };

  const handleTogglePinFood = (foodId: string) => {
    setState((prev) => ({
      ...prev,
      foodLibrary: prev.foodLibrary.map((f) =>
        f.id === foodId
          ? { ...f, pinned: !f.pinned, defaultMealType: f.defaultMealType ?? 'breakfast' }
          : f
      ),
    }));
  };

  const handlePinLoggedEntry = (entry: LoggedFoodEntry) => {
    const unitRatio = 1 / Math.max(0.01, entry.servings);
    handleSaveToLibrary({
      name: entry.name,
      brand: entry.brand,
      barcode: entry.barcode,
      servingSizeG: entry.servingSizeG,
      servingLabel: entry.servingLabel,
      calories: Math.round(entry.calories * unitRatio),
      proteinG: Number((entry.proteinG * unitRatio).toFixed(1)),
      carbsG: Number((entry.carbsG * unitRatio).toFixed(1)),
      fatG: Number((entry.fatG * unitRatio).toFixed(1)),
      fiberG: Number((entry.fiberG * unitRatio).toFixed(1)),
      source: entry.source,
      favorite: true,
      pinned: true,
      defaultMealType: entry.mealType,
    });
    showToast(`Fijada para 1 toque: ${entry.name}`);
  };

  const handleRecordAiUsage = (usage: Omit<AiUsageLogEntry, 'id' | 'timestamp' | 'date'>) => {
    const entry: AiUsageLogEntry = {
      ...usage,
      id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      date: toDateKey(),
    };
    setState((prev) => ({ ...prev, aiUsage: [...prev.aiUsage, entry] }));
  };

  const handleDeleteEntry = (id: string) => {
    setState((prev) => ({ ...prev, entries: prev.entries.filter((e) => e.id !== id) }));
  };

  const handleUpdateEntryServings = (id: string, newServings: number) => {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => {
        if (e.id !== id) return e;
        const ratio = newServings / Math.max(0.01, e.servings);
        return {
          ...e,
          servings: newServings,
          calories: Math.round(e.calories * ratio),
          proteinG: Number((e.proteinG * ratio).toFixed(1)),
          carbsG: Number((e.carbsG * ratio).toFixed(1)),
          fatG: Number((e.fatG * ratio).toFixed(1)),
          fiberG: Number((e.fiberG * ratio).toFixed(1)),
        };
      }),
    }));
  };

  const handleDuplicateEntryToToday = (entry: LoggedFoodEntry) => {
    handleAddEntries([
      {
        date: today,
        mealType: entry.mealType,
        name: entry.name,
        brand: entry.brand,
        barcode: entry.barcode,
        servings: entry.servings,
        servingSizeG: entry.servingSizeG,
        servingLabel: entry.servingLabel,
        calories: entry.calories,
        proteinG: entry.proteinG,
        carbsG: entry.carbsG,
        fatG: entry.fatG,
        fiberG: entry.fiberG,
        source: entry.source,
      },
    ]);
  };

  const handleSaveEntryToLibrary = (entry: LoggedFoodEntry) => {
    const unitRatio = 1 / Math.max(0.01, entry.servings);
    handleSaveToLibrary({
      name: entry.name,
      brand: entry.brand,
      barcode: entry.barcode,
      servingSizeG: entry.servingSizeG,
      servingLabel: entry.servingLabel,
      calories: Math.round(entry.calories * unitRatio),
      proteinG: Number((entry.proteinG * unitRatio).toFixed(1)),
      carbsG: Number((entry.carbsG * unitRatio).toFixed(1)),
      fatG: Number((entry.fatG * unitRatio).toFixed(1)),
      fiberG: Number((entry.fiberG * unitRatio).toFixed(1)),
      source: entry.source,
      favorite: true,
    });
    showToast('Guardado en Mis Comidas');
  };

  const handleLogWeight = (entry: WeightEntry) => {
    setState((prev) => {
      const filtered = prev.weights.filter((w) => w.date !== entry.date);
      const nextWeights = [...filtered, entry].sort((a, b) => a.date.localeCompare(b.date));
      const latest = nextWeights[nextWeights.length - 1];
      return {
        ...prev,
        weights: nextWeights,
        profile: prev.profile ? { ...prev.profile, currentWeightKg: latest.weightKg } : null,
        mascot: { ...prev.mascot, xp: prev.mascot.xp + 10 },
      };
    });
    emitKuramaEvent('weight_logged', { weightKg: entry.weightKg });
    showToast(`Peso registrado: ${entry.weightKg.toFixed(1)} kg`);
  };

  const handleDeleteWeight = (date: string) => {
    setState((prev) => ({
      ...prev,
      weights: prev.weights.filter((w) => w.date !== date),
    }));
  };

  const handleAddTapeMeasurement = (m: Omit<TapeMeasurement, 'id'>) => {
    const created: TapeMeasurement = { ...m, id: `tape-${Date.now()}` };
    setState((prev) => {
      const nextTapes = [...prev.tapeMeasurements.filter((t) => t.date !== m.date), created].sort(
        (a, b) => a.date.localeCompare(b.date)
      );
      let updatedProfile = prev.profile;
      if (prev.profile && m.waistCm && m.neckCm) {
        const comp = calculateBodyComposition({
          sex: prev.profile.sex,
          heightCm: prev.profile.heightCm,
          weightKg: prev.profile.currentWeightKg,
          waistCm: m.waistCm,
          neckCm: m.neckCm,
          hipCm: m.hipCm,
        });
        if (comp) {
          updatedProfile = { ...prev.profile, bodyFatPct: comp.bodyFatPct };
        }
      }
      return {
        ...prev,
        tapeMeasurements: nextTapes,
        profile: updatedProfile,
      };
    });
    showToast('Medidas corporales guardadas');
  };

  const handleDeleteTapeMeasurement = (id: string) => {
    setState((prev) => ({
      ...prev,
      tapeMeasurements: prev.tapeMeasurements.filter((t) => t.id !== id),
    }));
  };

  const handleAddPhoto = async (photo: ProgressPhoto) => {
    await saveProgressPhoto(photo);
    const all = await getAllProgressPhotos();
    setPhotos(all);
    showToast('Foto de progreso guardada localmente');
  };

  const handleDeletePhoto = async (id: string) => {
    await deleteProgressPhoto(id);
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    showToast('Foto eliminada');
  };

  const handleAcceptCheckIn = (newTargets: MacroTargets, record: Omit<CheckInRecord, 'id'>) => {
    setState((prev) => ({
      ...prev,
      targets: newTargets,
      checkIns: [...prev.checkIns, { ...record, id: `ci-${Date.now()}` }],
    }));
    showToast(`Meta semanal actualizada: ${newTargets.calories} kcal`);
  };

  const handleAddWater = (deltaMl: number) => {
    setState((prev) => ({
      ...prev,
      waterByDate: {
        ...prev.waterByDate,
        [selectedDate]: Math.max(0, (prev.waterByDate[selectedDate] ?? 0) + deltaMl),
      },
      mascot: deltaMl > 0 ? { ...prev.mascot, xp: prev.mascot.xp + 5 } : prev.mascot,
    }));
    if (deltaMl > 0) {
      emitKuramaEvent('water_logged');
    }
  };

  const handleUpdateMascot = (updater: (prev: MascotSettings) => MascotSettings) => {
    setState((prev) => ({ ...prev, mascot: updater(prev.mascot) }));
  };

  const handleUpdateTheme = (theme: ThemeSettings) => {
    setState((prev) => ({ ...prev, theme }));
  };

  const handleUpdateAiSettings = (aiSettings: AiSettings) => {
    setState((prev) => ({ ...prev, aiSettings }));
  };

  const handleResetAll = () => {
    const fresh = createSergioInitialState();
    setState({ ...fresh, theme: state.theme, aiSettings: state.aiSettings });
    void clearAllProgressPhotos().then(() => setPhotos([]));
    setActiveTab('today');
    showToast('Restaurado a tu perfil base (96.8 kg).');
  };

  if (!state.onboardingComplete || !state.profile || !state.targets || editingPlan) {
    return (
      <>
        <OnboardingFlow
          initialProfile={state.profile}
          initialApiKey={state.aiSettings.apiKey}
          isEditing={editingPlan}
          onCancelEdit={() => setEditingPlan(false)}
          onComplete={handleCompleteOnboarding}
          onLoadDemo={handleLoadDemo}
          onImportBackup={handleImportBackup}
        />
        {toast && (
          <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 shadow-lg">
            {toast}
          </div>
        )}
      </>
    );
  }

  const activeModelShort =
    GEMINI_MODELS[state.aiSettings.primaryModel]?.shortLabel ?? '3.5 Lite';

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col">
      {/* Minimalist OLED Top Brand Strip + 1-tap Hybrid Coach Switcher */}
      <header className="sticky top-0 z-30 bg-black/90 backdrop-blur-md border-b border-zinc-950">
        <div className="max-w-lg mx-auto px-4 h-12 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span className="text-xs font-semibold tracking-widest uppercase text-zinc-100">
              MacroCore
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500">
            <span className="px-2 py-0.5 rounded-full bg-zinc-950 border border-zinc-900">
              {activeModelShort}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-zinc-950 border border-zinc-900 text-zinc-300">
              {latestWeightKg.toFixed(1)} kg
            </span>
            <a
              href={HYBRID_COACH_URL}
              className="px-2 py-0.5 rounded-full bg-zinc-950 border border-zinc-800 text-zinc-200 hover:border-[var(--accent)] flex items-center gap-1 transition-colors"
              title="Abrir Hybrid Coach (Entrenamientos)"
            >
              <Dumbbell className="w-3 h-3" style={{ color: 'var(--accent)' }} />
              <span>Gym</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-lg w-full mx-auto px-4 flex-1">
        {activeTab === 'today' && (
          <TodayView
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            profile={state.profile}
            targets={state.targets}
            entries={state.entries}
            pinnedFoods={pinnedFoods}
            todayWeight={todayWeight}
            latestWeightKg={latestWeightKg}
            waterMl={state.waterByDate[selectedDate] ?? 0}
            checkInDue={checkInDue}
            hybridContext={hybridContext}
            onOpenLogger={(tab, meal) => {
              setLoggerTab(tab);
              setLoggerMeal(meal);
              setLoggerOpen(true);
            }}
            onQuickLogPinned={handleQuickLogPinned}
            onUpdatePinnedItem={handleUpdatePinnedItem}
            onTogglePinFood={handleTogglePinFood}
            onPinLoggedEntry={handlePinLoggedEntry}
            onDeleteEntry={handleDeleteEntry}
            onDuplicateEntryToToday={handleDuplicateEntryToToday}
            onSaveEntryToLibrary={handleSaveEntryToLibrary}
            onUpdateEntryServings={handleUpdateEntryServings}
            onAddWater={handleAddWater}
            onQuickLogWeight={(w) => handleLogWeight({ date: selectedDate, weightKg: w })}
            onGoToCheckIn={() => setActiveTab('progress')}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressHubView
            profile={state.profile}
            targets={state.targets}
            weights={state.weights}
            entries={state.entries}
            checkIns={state.checkIns}
            tapeMeasurements={state.tapeMeasurements}
            photos={photos}
            onLogWeight={handleLogWeight}
            onDeleteWeight={handleDeleteWeight}
            onAcceptCheckIn={handleAcceptCheckIn}
            onAddTapeMeasurement={handleAddTapeMeasurement}
            onDeleteTapeMeasurement={handleDeleteTapeMeasurement}
            onAddPhoto={handleAddPhoto}
            onDeletePhoto={handleDeletePhoto}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            photos={photos}
            onUpdateTheme={handleUpdateTheme}
            onUpdateAiSettings={handleUpdateAiSettings}
            onUpdateMascot={handleUpdateMascot}
            onOpenKuramaHabitat={() => setKuramaHabitatOpen(true)}
            onRecordAiUsage={handleRecordAiUsage}
            onEditPlan={() => setEditingPlan(true)}
            onImportBackup={handleImportBackup}
            onLoadDemo={handleLoadDemo}
            onResetAll={handleResetAll}
          />
        )}
      </main>

      {/* Minimalist 4-Item OLED Bottom Navigation Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-black/95 backdrop-blur-md border-t border-zinc-900 bottom-nav-safe">
        <div className="max-w-lg mx-auto px-4 h-16 grid grid-cols-4 items-center">
          <button
            onClick={() => setActiveTab('today')}
            className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
            style={{ color: activeTab === 'today' ? 'var(--accent)' : '#71717A' }}
          >
            <Utensils className="w-5 h-5" />
            <span className="text-[10px] font-medium">Hoy</span>
          </button>

          <button
            onClick={() => setActiveTab('progress')}
            className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl relative focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
            style={{ color: activeTab === 'progress' ? 'var(--accent)' : '#71717A' }}
          >
            <Activity className="w-5 h-5" />
            <span className="text-[10px] font-medium">Progreso</span>
            {checkInDue && (
              <span
                className="w-2 h-2 rounded-full absolute top-1 right-6"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </button>

          <button
            onClick={() => {
              setLoggerTab('ai_photo');
              setLoggerOpen(true);
            }}
            className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
          >
            <span className="w-10 h-10 -mt-3 rounded-2xl accent-btn flex items-center justify-center shadow-lg">
              <Camera className="w-5 h-5" />
            </span>
            <span className="text-[10px] font-medium text-zinc-400">Registrar</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
            style={{ color: activeTab === 'settings' ? 'var(--accent)' : '#71717A' }}
          >
            <Settings className="w-5 h-5" />
            <span className="text-[10px] font-medium">Ajustes</span>
          </button>
        </div>
      </nav>

      {/* Unified Food Logger Modal */}
      <FoodLoggerModal
        isOpen={loggerOpen}
        initialTab={loggerTab}
        initialMealType={loggerMeal}
        selectedDate={selectedDate}
        aiSettings={state.aiSettings}
        usageTodayCount={usageTodayCount}
        monthSpentUsd={monthSpentUsd}
        foodLibrary={state.foodLibrary}
        onClose={() => setLoggerOpen(false)}
        onAddEntries={handleAddEntries}
        onSaveToLibrary={handleSaveToLibrary}
        onTogglePinFood={handleTogglePinFood}
        onRecordAiUsage={handleRecordAiUsage}
        onOpenSettings={() => setActiveTab('settings')}
      />

      {/* Omnipotent White Kurama 3D Pixar Virtual Pet */}
      {kuramaVitals && (
        <KuramaMascot
          settings={state.mascot}
          vitals={kuramaVitals}
          isModalOpen={loggerOpen}
          externalHabitatOpen={kuramaHabitatOpen}
          onCloseExternalHabitat={() => setKuramaHabitatOpen(false)}
          eventSignal={kuramaEvent}
          onUpdateSettings={handleUpdateMascot}
        />
      )}

      {/* Minimal OLED Toast */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-950/95 border border-zinc-800 text-xs text-zinc-100 shadow-xl whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
