import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  FileScan,
  ImagePlus,
  Loader2,
  Pin,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  AiLabelAnalysis,
  AiMealAnalysis,
  AiPlateIngredient,
  AiSettings,
  AiUsageLogEntry,
  FoodItem,
  GeminiModelId,
  LoggedFoodEntry,
  MealType,
} from '../types';
import {
  analyzeMealWithGemini,
  analyzeNutritionLabelWithGemini,
  compressImageToBase64,
  CompressedImage,
  refineMealWithGemini,
  refineNutritionLabelWithGemini,
} from '../lib/gemini';
import { searchOpenFoodFactsByText } from '../lib/openFoodFacts';
import { useLiveVoiceDictation } from '../hooks/useLiveVoiceDictation';
import { VoiceTextComposer } from './VoiceTextComposer';
import { LoggerInitialTab } from './TodayView';

interface FoodLoggerModalProps {
  isOpen: boolean;
  initialTab: LoggerInitialTab;
  initialMealType: MealType;
  selectedDate: string;
  aiSettings: AiSettings;
  usageTodayCount: number;
  monthSpentUsd: number;
  foodLibrary: FoodItem[];
  onClose: () => void;
  onAddEntries: (entries: Array<Omit<LoggedFoodEntry, 'id' | 'createdAt'>>) => void;
  onSaveToLibrary: (item: Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'>) => void;
  onTogglePinFood: (foodId: string) => void;
  onRecordAiUsage: (usage: Omit<AiUsageLogEntry, 'id' | 'timestamp' | 'date'>) => void;
  onOpenSettings: () => void;
}

const MEAL_OPTIONS: Array<{ id: MealType; label: string }> = [
  { id: 'breakfast', label: 'Desayuno' },
  { id: 'lunch', label: 'Almuerzo' },
  { id: 'dinner', label: 'Cena' },
  { id: 'snack', label: 'Snacks' },
];

const QUICK_EXTRAS: Array<{
  label: string;
  grams: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
}> = [
  { label: '+1 cda aceite oliva', grams: 10, kcal: 88, p: 0, c: 0, f: 10 },
  { label: '+1 cda mantequilla', grams: 12, kcal: 86, p: 0.1, c: 0, f: 9.7 },
  { label: '+1 huevo entero', grams: 55, kcal: 78, p: 6.5, c: 0.6, f: 5.3 },
];

export const FoodLoggerModal: React.FC<FoodLoggerModalProps> = ({
  isOpen,
  initialTab,
  initialMealType,
  selectedDate,
  aiSettings,
  usageTodayCount,
  monthSpentUsd,
  foodLibrary,
  onClose,
  onAddEntries,
  onSaveToLibrary,
  onTogglePinFood,
  onRecordAiUsage,
  onOpenSettings,
}) => {
  const [tab, setTab] = useState<LoggerInitialTab>(initialTab);
  const [mealType, setMealType] = useState<MealType>(initialMealType);

  // Tab 1: AI Photo / Voice + Post-Analysis AI Refinement
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [mealPhoto, setMealPhoto] = useState<CompressedImage | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [mealRefining, setMealRefining] = useState(false);
  const [mealRefinedBanner, setMealRefinedBanner] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [mealAnalysis, setMealAnalysis] = useState<AiMealAnalysis | null>(null);
  const [plateIngredients, setPlateIngredients] = useState<AiPlateIngredient[]>([]);
  const [saveDishToLib, setSaveDishToLib] = useState(false);

  // Tab 2: Label OCR + Post-Analysis AI Refinement
  const labelCameraRef = useRef<HTMLInputElement>(null);
  const labelGalleryRef = useRef<HTMLInputElement>(null);
  const [labelPhoto, setLabelPhoto] = useState<CompressedImage | null>(null);
  const [labelLoading, setLabelLoading] = useState(false);
  const [labelRefining, setLabelRefining] = useState(false);
  const [labelRefinedBanner, setLabelRefinedBanner] = useState(false);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [labelResult, setLabelResult] = useState<AiLabelAnalysis | null>(null);
  const [labelServings, setLabelServings] = useState(1);

  // Tab 3: Search / Library / Manual
  const [searchQuery, setSearchQuery] = useState('');
  const [onlineResults, setOnlineResults] = useState<Array<Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'>>>([]);
  const [onlineSearching, setOnlineSearching] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [mName, setMName] = useState('');
  const [mServing, setMServing] = useState('1 porción');
  const [mKcal, setMKcal] = useState('');
  const [mProtein, setMProtein] = useState('');
  const [mCarbs, setMCarbs] = useState('');
  const [mFat, setMFat] = useState('');
  const [mFiber, setMFiber] = useState('0');
  const [mSaveLib, setMSaveLib] = useState(true);
  const [mPin, setMPin] = useState(false);

  // 3 cleanly-scoped Gemini-style continuous live voice dictation hooks
  const initialMealVoice = useLiveVoiceDictation(
    isOpen && tab === 'ai_photo' && !mealAnalysis,
    (msg) => setAiError(msg)
  );
  const refineMealVoice = useLiveVoiceDictation(
    isOpen && tab === 'ai_photo' && Boolean(mealAnalysis),
    (msg) => setAiError(msg)
  );
  const refineLabelVoice = useLiveVoiceDictation(
    isOpen && tab === 'label_ocr' && Boolean(labelResult),
    (msg) => setLabelError(msg)
  );

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setMealType(initialMealType);
    } else {
      initialMealVoice.stopAndFlush(true);
      refineMealVoice.stopAndFlush(true);
      refineLabelVoice.stopAndFlush(true);
      setMealPhoto(null);
      setAiError(null);
      setMealAnalysis(null);
      setPlateIngredients([]);
      setMealRefinedBanner(false);
      setSaveDishToLib(false);
      setLabelPhoto(null);
      setLabelError(null);
      setLabelResult(null);
      setLabelRefinedBanner(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab, initialMealType]);

  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...foodLibrary].sort((a, b) => {
      if (a.favorite && !b.favorite) return -1;
      if (!a.favorite && b.favorite) return 1;
      return b.useCount - a.useCount;
    });
    if (!q) return sorted;
    return sorted.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.brand && f.brand.toLowerCase().includes(q))
    );
  }, [foodLibrary, searchQuery]);

  if (!isOpen) return null;

  // --- Tab 1 Handlers (AI Meal Photo / Voice + Refinement) ---
  const handleSelectMealPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiError(null);
    setMealRefinedBanner(false);
    try {
      const compressed = await compressImageToBase64(file, aiSettings.imageMaxDim);
      setMealPhoto(compressed);
      setMealAnalysis(null);
      setPlateIngredients([]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Error procesando la imagen.');
    }
    e.target.value = '';
  };

  const handleAnalyzeMeal = async (forceModel?: GeminiModelId) => {
    const activeNote = initialMealVoice.isListening
      ? initialMealVoice.stopAndFlush(false)
      : initialMealVoice.text;
    setAiError(null);
    setMealRefinedBanner(false);
    setAiLoading(true);
    try {
      const result = await analyzeMealWithGemini({
        settings: aiSettings,
        usageTodayCount,
        monthSpentUsd,
        imageBase64: mealPhoto?.base64,
        mimeType: mealPhoto?.mimeType,
        userNote: activeNote,
        forceModel,
      });
      setMealAnalysis(result);
      setPlateIngredients(result.ingredients);
      refineMealVoice.stopAndFlush(true);
      onRecordAiUsage({
        model: result.modelUsed,
        action: mealPhoto ? 'photo_meal' : 'text_meal',
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        thoughtTokens: result.thoughtTokens,
        estimatedPaidUsd: result.estimatedPaidUsd,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'No se pudo analizar la comida.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRefineMeal = async () => {
    if (!mealAnalysis) return;
    const correction = refineMealVoice.isListening
      ? refineMealVoice.stopAndFlush(false)
      : refineMealVoice.text;
    if (!correction.trim()) return;

    setAiError(null);
    setMealRefinedBanner(false);
    setMealRefining(true);
    try {
      const updated = await refineMealWithGemini({
        settings: aiSettings,
        usageTodayCount,
        monthSpentUsd,
        currentDishTitle: mealAnalysis.dishTitle,
        currentIngredients: plateIngredients,
        correctionText: correction,
        imageBase64: mealPhoto?.base64,
        mimeType: mealPhoto?.mimeType,
      });
      setMealAnalysis(updated);
      setPlateIngredients(updated.ingredients);
      refineMealVoice.stopAndFlush(true);
      setMealRefinedBanner(true);
      window.setTimeout(() => setMealRefinedBanner(false), 3200);
      onRecordAiUsage({
        model: updated.modelUsed,
        action: mealPhoto ? 'photo_meal' : 'text_meal',
        inputTokens: updated.inputTokens,
        outputTokens: updated.outputTokens,
        thoughtTokens: updated.thoughtTokens,
        estimatedPaidUsd: updated.estimatedPaidUsd,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'No se pudo aplicar la corrección.');
    } finally {
      setMealRefining(false);
    }
  };

  const updateIngredientGrams = (id: string, newGrams: number) => {
    const safeGrams = Math.max(1, Math.round(newGrams));
    setPlateIngredients((prev) =>
      prev.map((ing) => {
        if (ing.id !== id) return ing;
        const ratio = safeGrams / Math.max(1, ing.estimatedGrams);
        return {
          ...ing,
          estimatedGrams: safeGrams,
          calories: Math.round(ing.calories * ratio),
          proteinG: Number((ing.proteinG * ratio).toFixed(1)),
          carbsG: Number((ing.carbsG * ratio).toFixed(1)),
          fatG: Number((ing.fatG * ratio).toFixed(1)),
          fiberG: Number((ing.fiberG * ratio).toFixed(1)),
        };
      })
    );
  };

  const addQuickExtraIngredient = (extra: (typeof QUICK_EXTRAS)[number]) => {
    setPlateIngredients((prev) => [
      ...prev,
      {
        id: `extra-${Date.now()}-${Math.random()}`,
        name: extra.label.replace(/^\+/, ''),
        estimatedGrams: extra.grams,
        baseGrams: extra.grams,
        calories: extra.kcal,
        proteinG: extra.p,
        carbsG: extra.c,
        fatG: extra.f,
        fiberG: 0,
        confidence: 'high',
        notes: 'Agregado manualmente',
      },
    ]);
  };

  const plateTotals = plateIngredients.reduce(
    (acc, i) => ({
      grams: acc.grams + i.estimatedGrams,
      kcal: acc.kcal + i.calories,
      p: acc.p + i.proteinG,
      c: acc.c + i.carbsG,
      f: acc.f + i.fatG,
      fib: acc.fib + i.fiberG,
    }),
    { grams: 0, kcal: 0, p: 0, c: 0, f: 0, fib: 0 }
  );

  const handleConfirmPlate = () => {
    if (plateIngredients.length === 0) return;
    const entriesToAdd: Array<Omit<LoggedFoodEntry, 'id' | 'createdAt'>> = plateIngredients.map((ing) => ({
      date: selectedDate,
      mealType,
      name: ing.name,
      servings: 1,
      servingSizeG: ing.estimatedGrams,
      servingLabel: `${ing.estimatedGrams} g`,
      calories: Math.round(ing.calories),
      proteinG: Number(ing.proteinG.toFixed(1)),
      carbsG: Number(ing.carbsG.toFixed(1)),
      fatG: Number(ing.fatG.toFixed(1)),
      fiberG: Number(ing.fiberG.toFixed(1)),
      source: 'photo_ai',
      confidence: ing.confidence,
      notes: ing.notes,
    }));

    if (saveDishToLib && mealAnalysis) {
      onSaveToLibrary({
        name: mealAnalysis.dishTitle,
        servingSizeG: Math.round(plateTotals.grams),
        servingLabel: `1 plato (${Math.round(plateTotals.grams)} g)`,
        calories: Math.round(plateTotals.kcal),
        proteinG: Number(plateTotals.p.toFixed(1)),
        carbsG: Number(plateTotals.c.toFixed(1)),
        fatG: Number(plateTotals.f.toFixed(1)),
        fiberG: Number(plateTotals.fib.toFixed(1)),
        source: 'photo_ai',
        favorite: true,
      });
    }

    onAddEntries(entriesToAdd);
    initialMealVoice.stopAndFlush(true);
    refineMealVoice.stopAndFlush(true);
    setMealPhoto(null);
    setMealAnalysis(null);
    setPlateIngredients([]);
    onClose();
  };

  // --- Tab 2 Handlers (Nutrition Label OCR + Refinement) ---
  const handleSelectLabelPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLabelError(null);
    setLabelResult(null);
    setLabelRefinedBanner(false);
    refineLabelVoice.stopAndFlush(true);
    try {
      const compressed = await compressImageToBase64(file, aiSettings.imageMaxDim);
      setLabelPhoto(compressed);
      setLabelLoading(true);
      const res = await analyzeNutritionLabelWithGemini({
        settings: aiSettings,
        usageTodayCount,
        monthSpentUsd,
        imageBase64: compressed.base64,
        mimeType: compressed.mimeType,
      });
      setLabelResult(res);
      setLabelServings(1);
      onRecordAiUsage({
        model: res.modelUsed,
        action: 'nutrition_label',
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        thoughtTokens: res.thoughtTokens,
        estimatedPaidUsd: res.estimatedPaidUsd,
      });
    } catch (err) {
      setLabelError(err instanceof Error ? err.message : 'No se pudo leer la tabla nutricional.');
    } finally {
      setLabelLoading(false);
    }
    e.target.value = '';
  };

  const handleRefineLabel = async () => {
    if (!labelResult) return;
    const correction = refineLabelVoice.isListening
      ? refineLabelVoice.stopAndFlush(false)
      : refineLabelVoice.text;
    if (!correction.trim()) return;

    setLabelError(null);
    setLabelRefinedBanner(false);
    setLabelRefining(true);
    try {
      const updated = await refineNutritionLabelWithGemini({
        settings: aiSettings,
        usageTodayCount,
        monthSpentUsd,
        currentLabel: labelResult,
        correctionText: correction,
        imageBase64: labelPhoto?.base64,
        mimeType: labelPhoto?.mimeType,
      });
      setLabelResult(updated);
      refineLabelVoice.stopAndFlush(true);
      setLabelRefinedBanner(true);
      window.setTimeout(() => setLabelRefinedBanner(false), 3200);
      onRecordAiUsage({
        model: updated.modelUsed,
        action: 'nutrition_label',
        inputTokens: updated.inputTokens,
        outputTokens: updated.outputTokens,
        thoughtTokens: updated.thoughtTokens,
        estimatedPaidUsd: updated.estimatedPaidUsd,
      });
    } catch (err) {
      setLabelError(err instanceof Error ? err.message : 'No se pudo corregir la etiqueta.');
    } finally {
      setLabelRefining(false);
    }
  };

  const handleConfirmLabel = () => {
    if (!labelResult) return;
    onSaveToLibrary({
      name: labelResult.productName,
      brand: labelResult.brand,
      servingSizeG: labelResult.servingSizeG,
      servingLabel: labelResult.servingLabel,
      calories: labelResult.calories,
      proteinG: labelResult.proteinG,
      carbsG: labelResult.carbsG,
      fatG: labelResult.fatG,
      fiberG: labelResult.fiberG,
      source: 'label_ai',
      favorite: true,
    });
    onAddEntries([
      {
        date: selectedDate,
        mealType,
        name: labelResult.productName,
        brand: labelResult.brand,
        servings: labelServings,
        servingSizeG: labelResult.servingSizeG,
        servingLabel: labelResult.servingLabel,
        calories: Math.round(labelResult.calories * labelServings),
        proteinG: Number((labelResult.proteinG * labelServings).toFixed(1)),
        carbsG: Number((labelResult.carbsG * labelServings).toFixed(1)),
        fatG: Number((labelResult.fatG * labelServings).toFixed(1)),
        fiberG: Number((labelResult.fiberG * labelServings).toFixed(1)),
        source: 'label_ai',
        confidence: labelResult.confidence,
        notes: labelResult.notes,
      },
    ]);
    refineLabelVoice.stopAndFlush(true);
    setLabelPhoto(null);
    setLabelResult(null);
    onClose();
  };

  // --- Tab 3 Handlers (Library & Manual) ---
  const handleOnlineSearch = async () => {
    if (searchQuery.trim().length < 2) return;
    setOnlineSearching(true);
    const results = await searchOpenFoodFactsByText(searchQuery);
    setOnlineResults(results);
    setOnlineSearching(false);
  };

  const handleQuickAddFoodItem = (item: Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'>) => {
    onSaveToLibrary(item);
    onAddEntries([
      {
        date: selectedDate,
        mealType,
        name: item.name,
        brand: item.brand,
        servings: 1,
        servingSizeG: item.servingSizeG,
        servingLabel: item.servingLabel,
        calories: Math.round(item.calories),
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        fiberG: item.fiberG,
        source: item.source,
      },
    ]);
    onClose();
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = Math.max(0, Number(mProtein) || 0);
    const c = Math.max(0, Number(mCarbs) || 0);
    const f = Math.max(0, Number(mFat) || 0);
    const fib = Math.max(0, Number(mFiber) || 0);
    const computedKcal = Math.round(p * 4 + c * 4 + f * 9);
    const kcal = mKcal.trim() ? Math.max(0, Math.round(Number(mKcal))) : computedKcal;
    if (!mName.trim() || kcal <= 0) return;

    const item: Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'> = {
      name: mName.trim(),
      servingSizeG: 100,
      servingLabel: mServing.trim() || '1 porción',
      calories: kcal,
      proteinG: Number(p.toFixed(1)),
      carbsG: Number(c.toFixed(1)),
      fatG: Number(f.toFixed(1)),
      fiberG: Number(fib.toFixed(1)),
      source: 'manual',
      favorite: mSaveLib,
      pinned: mPin,
      defaultMealType: mealType,
    };

    if (mSaveLib || mPin) {
      onSaveToLibrary(item);
    }
    onAddEntries([
      {
        ...item,
        date: selectedDate,
        mealType,
        servings: 1,
      },
    ]);
    setMName('');
    setMKcal('');
    setMProtein('');
    setMCarbs('');
    setMFat('');
    setShowManualForm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col">
      <div className="max-w-lg w-full mx-auto flex-1 flex flex-col bg-black border-x border-zinc-900 overflow-hidden">
        {/* Top Modal Bar */}
        <div className="px-4 py-3.5 border-b border-zinc-900 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Registrar Comida</h2>
            <p className="text-[11px] text-zinc-500 font-mono">{selectedDate}</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={mealType}
              onChange={(e) => setMealType(e.target.value as MealType)}
              className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[var(--accent)]"
            >
              {MEAL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-100"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean 3-Layer Mode Tabs (Foto IA, Etiqueta, Buscar — sin código de barras) */}
        <div className="grid grid-cols-3 gap-1.5 p-2 border-b border-zinc-900 bg-[#050507]">
          {[
            { id: 'ai_photo', label: 'Foto / Voz IA', icon: Camera },
            { id: 'label_ocr', label: 'Etiqueta', icon: FileScan },
            { id: 'manual', label: 'Buscar', icon: Search },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as LoggerInitialTab)}
                className="py-2 rounded-xl flex flex-col items-center gap-1 text-[11px] font-medium transition-colors border"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-border)',
                        color: 'var(--accent)',
                      }
                    : {
                        backgroundColor: 'transparent',
                        borderColor: 'transparent',
                        color: '#71717A',
                      }
                }
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Missing API Key Banner for AI Tabs */}
          {(tab === 'ai_photo' || tab === 'label_ocr') && !aiSettings.apiKey.trim() && (
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-zinc-300">
                  <strong className="text-amber-300">Falta tu API Key gratuita de Gemini.</strong> Pégala en Ajustes para activar el análisis visual y por voz con Gemini IA.
                </div>
              </div>
              <button
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-400/20 text-amber-200 text-[11px] font-semibold"
              >
                Configurar
              </button>
            </div>
          )}

          {/* ==================== TAB 1: AI PHOTO / VOICE ==================== */}
          {tab === 'ai_photo' && (
            <div className="space-y-4">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleSelectMealPhoto}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleSelectMealPhoto}
              />

              {!mealPhoto ? (
                <div className="oled-card p-5 border-dashed border-zinc-800 text-center space-y-3">
                  <div
                    className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-border)',
                    }}
                  >
                    <Camera className="w-6 h-6" style={{ color: 'var(--accent)' }} />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-zinc-100">
                      Snap & Describe con Gemini IA
                    </div>
                    <p className="text-xs text-zinc-500 mt-1">
                      Toma una foto a tu plato o descríbelo abajo por texto/voz. Luego podrás corregir lo que entendió la IA hablando o escribiendo.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="py-2.5 rounded-xl accent-btn text-xs flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Tomar foto
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="py-2.5 rounded-xl oled-card-elevated text-xs text-zinc-200 flex items-center justify-center gap-1.5"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      Galería
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-950">
                  <img
                    src={mealPhoto.previewDataUrl}
                    alt="Vista previa comida"
                    className="w-full max-h-52 object-cover"
                  />
                  <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/80 text-[10px] font-mono text-zinc-300 border border-zinc-800">
                    Comprimida · {mealPhoto.sizeKb} KB
                  </div>
                  <button
                    onClick={() => {
                      setMealPhoto(null);
                      setMealAnalysis(null);
                      setPlateIngredients([]);
                      refineMealVoice.stopAndFlush(true);
                    }}
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/80 text-zinc-200 flex items-center justify-center border border-zinc-700"
                    aria-label="Quitar foto"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Pre-Analysis Context Input (hidden once mealAnalysis is active so correction box takes over cleanly) */}
              {!mealAnalysis && (
                <>
                  <VoiceTextComposer
                    label="Contexto opcional (o registra solo con texto/voz)"
                    placeholder='Ej. "180g pechuga a la plancha con 1 cda de aceite de oliva, 1 taza de arroz y medio aguacate"'
                    livePlaceholder='Habla natural: "Me comí 180 gramos de pechuga a la plancha, una taza de arroz blanco y medio aguacate"'
                    rows={3}
                    text={initialMealVoice.text}
                    interim={initialMealVoice.interim}
                    isListening={initialMealVoice.isListening}
                    onChangeText={initialMealVoice.setText}
                    onToggleVoice={() => {
                      setAiError(null);
                      initialMealVoice.toggle();
                    }}
                    onClear={initialMealVoice.clear}
                  />

                  <button
                    type="button"
                    disabled={aiLoading || (!mealPhoto && !initialMealVoice.combinedText.trim())}
                    onClick={() => void handleAnalyzeMeal()}
                    data-testid="analyze-meal-btn"
                    className="w-full py-3.5 rounded-xl accent-btn text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Analizando con {aiSettings.primaryModel}...
                      </>
                    ) : initialMealVoice.isListening ? (
                      <>
                        <Send className="w-4 h-4" />
                        Enviar dictado y analizar
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Analizar plato con IA
                      </>
                    )}
                  </button>
                </>
              )}

              {aiError && (
                <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/30 text-xs text-rose-300">
                  {aiError}
                </div>
              )}

              {/* Transparent MacroFactor-style Plate View + Post-Analysis Voice/Text AI Correction */}
              {mealAnalysis && (
                <div className="space-y-3 pt-1">
                  <div className="oled-card p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs uppercase tracking-wider text-zinc-500">
                          Tu Plato (Editable)
                        </div>
                        <h3 className="text-base font-semibold text-zinc-100 mt-0.5">
                          {mealAnalysis.dishTitle}
                        </h3>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
                        {mealAnalysis.modelUsed}
                      </span>
                    </div>

                    {mealRefinedBanner && (
                      <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        Plato actualizado con tu corrección.
                      </div>
                    )}

                    {mealAnalysis.cautionNote && (
                      <div className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-2">
                        {mealAnalysis.cautionNote}
                      </div>
                    )}

                    {/* Plate Totals */}
                    <div className="grid grid-cols-4 gap-2 bg-black border border-zinc-900 rounded-xl p-2.5 text-center">
                      <div>
                        <div className="text-[10px] text-zinc-500">Total</div>
                        <div className="text-sm font-mono font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
                          {Math.round(plateTotals.kcal)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-zinc-500">Prot</div>
                        <div className="text-sm font-mono font-semibold tabular-nums" style={{ color: 'var(--macro-protein)' }}>
                          {plateTotals.p.toFixed(1)}g
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-zinc-500">Carbs</div>
                        <div className="text-sm font-mono font-semibold tabular-nums" style={{ color: 'var(--macro-carbs)' }}>
                          {plateTotals.c.toFixed(1)}g
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-zinc-500">Grasa</div>
                        <div className="text-sm font-mono font-semibold tabular-nums" style={{ color: 'var(--macro-fat)' }}>
                          {plateTotals.f.toFixed(1)}g
                        </div>
                      </div>
                    </div>

                    {/* Editable Ingredients */}
                    <div className="space-y-2">
                      {plateIngredients.map((ing) => (
                        <div
                          key={ing.id}
                          className="bg-black border border-zinc-900 rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-zinc-100">{ing.name}</div>
                              <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
                                {ing.calories} kcal · P {ing.proteinG}g · C {ing.carbsG}g · G {ing.fatG}g
                              </div>
                            </div>
                            <button
                              onClick={() =>
                                setPlateIngredients((prev) => prev.filter((x) => x.id !== ing.id))
                              }
                              className="text-zinc-600 hover:text-rose-400 p-1"
                              aria-label="Eliminar ingrediente"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-zinc-500">
                              {ing.notes || `Confianza: ${ing.confidence}`}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => updateIngredientGrams(ing.id, ing.estimatedGrams - 20)}
                                className="w-6 h-6 rounded bg-zinc-900 text-zinc-300 text-xs font-mono"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                value={ing.estimatedGrams}
                                onChange={(e) =>
                                  updateIngredientGrams(ing.id, Number(e.target.value) || 1)
                                }
                                className="w-14 bg-zinc-950 border border-zinc-800 rounded px-1.5 py-0.5 text-xs font-mono tabular-nums text-center"
                              />
                              <span className="text-[10px] text-zinc-500">g</span>
                              <button
                                onClick={() => updateIngredientGrams(ing.id, ing.estimatedGrams + 20)}
                                className="w-6 h-6 rounded bg-zinc-900 text-zinc-300 text-xs font-mono"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Quick Hidden-Calorie Adders */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {QUICK_EXTRAS.map((ex) => (
                        <button
                          key={ex.label}
                          type="button"
                          onClick={() => addQuickExtraIngredient(ex)}
                          className="text-[10px] px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                        >
                          {ex.label}
                        </button>
                      ))}
                    </div>

                    {/* POST-ANALYSIS CONVERSATIONAL REFINEMENT BY TEXT OR LIVE VOICE */}
                    <div className="pt-3 border-t border-zinc-900 space-y-2">
                      <VoiceTextComposer
                        label="Corregir lo que entendió la IA (texto o voz)"
                        placeholder='Ej. "no es pollo, es lomo de cerdo 220g; quita el aguacate y suma 1 cda de aceite"'
                        livePlaceholder='Dicta tu corrección: "eran 250 gramos de carne, cambia el arroz por dos arepas y quita la salsa"'
                        rows={2}
                        compact
                        text={refineMealVoice.text}
                        interim={refineMealVoice.interim}
                        isListening={refineMealVoice.isListening}
                        onChangeText={refineMealVoice.setText}
                        onToggleVoice={() => {
                          setAiError(null);
                          refineMealVoice.toggle();
                        }}
                        onClear={refineMealVoice.clear}
                      />
                      <button
                        type="button"
                        disabled={mealRefining || !refineMealVoice.combinedText.trim()}
                        onClick={() => void handleRefineMeal()}
                        className="w-full py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent-border)',
                          color: 'var(--accent)',
                        }}
                      >
                        {mealRefining ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Ajustando plato con IA...
                          </>
                        ) : refineMealVoice.isListening ? (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            Enviar corrección por voz
                          </>
                        ) : (
                          <>
                            <Wand2 className="w-3.5 h-3.5" />
                            Aplicar corrección con IA
                          </>
                        )}
                      </button>
                    </div>

                    {/* Token & Cost Transparency */}
                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 pt-2 border-t border-zinc-900">
                      <span>
                        Tokens: {mealAnalysis.inputTokens + mealAnalysis.outputTokens + mealAnalysis.thoughtTokens}
                      </span>
                      <span>
                        {aiSettings.billingMode === 'free'
                          ? `Costo: $0.00 (Free · eq. $${mealAnalysis.estimatedPaidUsd.toFixed(4)})`
                          : `Costo est.: $${mealAnalysis.estimatedPaidUsd.toFixed(4)} USD`}
                      </span>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-zinc-400 px-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveDishToLib}
                      onChange={(e) => setSaveDishToLib(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    Guardar plato completo en "Mis Comidas" para futuro 1-toque
                  </label>

                  <div className="flex gap-2">
                    {mealAnalysis.modelUsed !== 'gemini-4-hydrogen' ? (
                      <button
                        type="button"
                        disabled={aiLoading || mealRefining}
                        onClick={() => void handleAnalyzeMeal('gemini-4-hydrogen')}
                        className="px-3 py-3 rounded-xl border border-zinc-800 text-xs text-zinc-300 hover:border-zinc-600 disabled:opacity-40"
                      >
                        {aiLoading ? '...' : 'Con Hydrogen'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMealAnalysis(null);
                          setPlateIngredients([]);
                        }}
                        className="px-4 py-3 rounded-xl border border-zinc-800 text-xs text-zinc-300"
                      >
                        Nuevo análisis
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleConfirmPlate}
                      className="flex-1 py-3 rounded-xl accent-btn text-sm flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      Registrar {Math.round(plateTotals.kcal)} kcal
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 2: NUTRITION LABEL OCR + VOICE/TEXT REFINEMENT ==================== */}
          {tab === 'label_ocr' && (
            <div className="space-y-4">
              <input
                ref={labelCameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleSelectLabelPhoto}
              />
              <input
                ref={labelGalleryRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleSelectLabelPhoto}
              />

              <div className="oled-card p-4 space-y-3">
                <div className="text-sm font-medium text-zinc-100">
                  Escáner de Tabla Nutricional (OCR IA)
                </div>
                <p className="text-xs text-zinc-500">
                  Toma una foto a cualquier etiqueta nutricional. Gemini extrae los valores exactos y luego puedes corregir cualquier dato por texto o voz.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={labelLoading}
                    onClick={() => labelCameraRef.current?.click()}
                    className="py-2.5 rounded-xl accent-btn text-xs flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Foto a tabla
                  </button>
                  <button
                    type="button"
                    disabled={labelLoading}
                    onClick={() => labelGalleryRef.current?.click()}
                    className="py-2.5 rounded-xl oled-card-elevated text-xs text-zinc-200 flex items-center justify-center gap-1.5"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    Desde galería
                  </button>
                </div>
              </div>

              {labelPhoto && (
                <img
                  src={labelPhoto.previewDataUrl}
                  alt="Etiqueta nutricional"
                  className="w-full max-h-44 object-contain rounded-xl border border-zinc-900 bg-zinc-950"
                />
              )}

              {labelLoading && (
                <div className="oled-card p-5 flex items-center justify-center gap-2.5 text-xs text-zinc-300">
                  <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
                  Leyendo tabla nutricional con {aiSettings.primaryModel}...
                </div>
              )}

              {labelError && (
                <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/30 text-xs text-rose-300">
                  {labelError}
                </div>
              )}

              {labelResult && (
                <div className="oled-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs uppercase tracking-wider text-zinc-500">
                      Datos extraídos (editables)
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
                      {labelResult.modelUsed}
                    </span>
                  </div>

                  {labelRefinedBanner && (
                    <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      Etiqueta actualizada con tu corrección.
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={labelResult.productName}
                      onChange={(e) =>
                        setLabelResult({ ...labelResult, productName: e.target.value })
                      }
                      className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-zinc-500">Porción</label>
                        <input
                          type="text"
                          value={labelResult.servingLabel}
                          onChange={(e) =>
                            setLabelResult({ ...labelResult, servingLabel: e.target.value })
                          }
                          className="w-full bg-black border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500">Porciones consumidas</label>
                        <input
                          type="number"
                          step="0.25"
                          min="0.1"
                          value={labelServings}
                          onChange={(e) => setLabelServings(Math.max(0.1, Number(e.target.value) || 1))}
                          className="w-full bg-black border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      <div>
                        <label className="text-[10px] text-zinc-500">Kcal</label>
                        <input
                          type="number"
                          value={labelResult.calories}
                          onChange={(e) =>
                            setLabelResult({ ...labelResult, calories: Number(e.target.value) || 0 })
                          }
                          className="w-full bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500">Prot (g)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={labelResult.proteinG}
                          onChange={(e) =>
                            setLabelResult({ ...labelResult, proteinG: Number(e.target.value) || 0 })
                          }
                          className="w-full bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500">Carb (g)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={labelResult.carbsG}
                          onChange={(e) =>
                            setLabelResult({ ...labelResult, carbsG: Number(e.target.value) || 0 })
                          }
                          className="w-full bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500">Grasa (g)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={labelResult.fatG}
                          onChange={(e) =>
                            setLabelResult({ ...labelResult, fatG: Number(e.target.value) || 0 })
                          }
                          className="w-full bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>
                    {labelResult.notes && (
                      <p className="text-[11px] text-zinc-500">{labelResult.notes}</p>
                    )}
                  </div>

                  {/* POST-OCR CONVERSATIONAL REFINEMENT BY TEXT OR LIVE VOICE */}
                  <div className="pt-3 border-t border-zinc-900 space-y-2">
                    <VoiceTextComposer
                      label="Corregir datos de la etiqueta (texto o voz)"
                      placeholder='Ej. "son 24g de proteína y 150 kcal por porción de 35g, y el producto es Yogur Griego"'
                      livePlaceholder='Dicta tu corrección: "cambia el nombre a Proteína Whey, la porción es de 30 gramos con 24 de proteína"'
                      rows={2}
                      compact
                      text={refineLabelVoice.text}
                      interim={refineLabelVoice.interim}
                      isListening={refineLabelVoice.isListening}
                      onChangeText={refineLabelVoice.setText}
                      onToggleVoice={() => {
                        setLabelError(null);
                        refineLabelVoice.toggle();
                      }}
                      onClear={refineLabelVoice.clear}
                    />
                    <button
                      type="button"
                      disabled={labelRefining || !refineLabelVoice.combinedText.trim()}
                      onClick={() => void handleRefineLabel()}
                      className="w-full py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-border)',
                        color: 'var(--accent)',
                      }}
                    >
                      {labelRefining ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Corrigiendo etiqueta con IA...
                        </>
                      ) : refineLabelVoice.isListening ? (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          Enviar corrección por voz
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-3.5 h-3.5" />
                          Aplicar corrección con IA
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmLabel}
                    className="w-full py-3 rounded-xl accent-btn text-sm flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Guardar en Mis Comidas y registrar ({Math.round(labelResult.calories * labelServings)} kcal)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 3: LIBRARY / SEARCH / MANUAL ==================== */}
          {tab === 'manual' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar en Mis Comidas u Open Food Facts..."
                    className="w-full bg-[#09090B] border border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowManualForm((v) => !v)}
                  className="px-3 py-2 rounded-xl border border-zinc-800 bg-zinc-950 text-xs font-medium text-zinc-200 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Manual
                </button>
              </div>

              {showManualForm && (
                <form onSubmit={handleManualSubmit} className="oled-card p-4 space-y-3">
                  <div className="text-xs font-semibold text-zinc-200">Registro Manual / Quick-Add</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Nombre del alimento"
                      value={mName}
                      onChange={(e) => setMName(e.target.value)}
                      className="col-span-2 bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Porción (ej. 100 g)"
                      value={mServing}
                      onChange={(e) => setMServing(e.target.value)}
                      className="bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Kcal (auto si vacío)"
                      value={mKcal}
                      onChange={(e) => setMKcal(e.target.value)}
                      className="bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Prot (g)"
                      value={mProtein}
                      onChange={(e) => setMProtein(e.target.value)}
                      className="bg-black border border-zinc-800 rounded-xl px-2 py-2 text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Carbs (g)"
                      value={mCarbs}
                      onChange={(e) => setMCarbs(e.target.value)}
                      className="bg-black border border-zinc-800 rounded-xl px-2 py-2 text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Grasa (g)"
                      value={mFat}
                      onChange={(e) => setMFat(e.target.value)}
                      className="bg-black border border-zinc-800 rounded-xl px-2 py-2 text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Fibra (g)"
                      value={mFiber}
                      onChange={(e) => setMFiber(e.target.value)}
                      className="bg-black border border-zinc-800 rounded-xl px-2 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                        <input
                          type="checkbox"
                          checked={mSaveLib}
                          onChange={(e) => setMSaveLib(e.target.checked)}
                        />
                        Guardar
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                        <input
                          type="checkbox"
                          checked={mPin}
                          onChange={(e) => setMPin(e.target.checked)}
                        />
                        Fijar (1 toque)
                      </label>
                    </div>
                    <button type="submit" className="px-4 py-2 rounded-xl accent-btn text-xs">
                      Agregar
                    </button>
                  </div>
                </form>
              )}

              {/* Local Library List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Mis Comidas y Base Local ({filteredLibrary.length})
                  </span>
                  {searchQuery.trim().length >= 2 && (
                    <button
                      type="button"
                      onClick={() => void handleOnlineSearch()}
                      className="text-[11px] underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      {onlineSearching ? 'Buscando...' : 'Buscar en Open Food Facts'}
                    </button>
                  )}
                </div>

                <div className="oled-card divide-y divide-zinc-900">
                  {filteredLibrary.slice(0, 20).map((f) => (
                    <div
                      key={f.id}
                      className="px-3.5 py-3 flex items-center justify-between gap-2 hover:bg-zinc-950 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => handleQuickAddFoodItem(f)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="text-xs font-medium text-zinc-100 truncate">{f.name}</div>
                        <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
                          {f.servingLabel} · P {f.proteinG}g · C {f.carbsG}g · G {f.fatG}g
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-semibold tabular-nums text-zinc-200">
                          {f.calories} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => onTogglePinFood(f.id)}
                          className="p-1.5 rounded-lg border border-zinc-900 hover:border-zinc-700"
                          title={f.pinned ? 'Quitar de Comidas Fijas' : 'Fijar para 1 toque'}
                        >
                          <Pin
                            className="w-3.5 h-3.5"
                            style={{ color: f.pinned ? 'var(--accent)' : '#52525B' }}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickAddFoodItem(f)}
                          className="p-1"
                          aria-label={`Agregar ${f.name}`}
                        >
                          <Plus className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {filteredLibrary.length === 0 && (
                    <div className="p-4 text-center text-xs text-zinc-500">
                      Sin coincidencias locales. Usa "Buscar en Open Food Facts" o "Manual".
                    </div>
                  )}
                </div>
              </div>

              {onlineResults.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Open Food Facts (100 g)
                  </span>
                  <div className="oled-card divide-y divide-zinc-900">
                    {onlineResults.map((r, i) => (
                      <button
                        key={`${r.name}-${i}`}
                        type="button"
                        onClick={() => handleQuickAddFoodItem(r)}
                        className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-zinc-950"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-100 truncate">{r.name}</div>
                          <div className="text-[10px] font-mono text-zinc-500">
                            {r.brand ? `${r.brand} · ` : ''}100 g · P {r.proteinG}g · C {r.carbsG}g · G {r.fatG}g
                          </div>
                        </div>
                        <span className="text-xs font-mono font-semibold text-zinc-200 shrink-0">
                          {r.calories} kcal
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
