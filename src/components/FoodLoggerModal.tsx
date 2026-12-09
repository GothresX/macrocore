import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Barcode,
  Camera,
  Check,
  FileScan,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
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
} from '../lib/gemini';
import { lookupBarcode, searchOpenFoodFactsByText } from '../lib/openFoodFacts';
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

interface SpeechRecognitionAlt {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlt;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultItem;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

function mergeTranscript(base: string, addition: string): string {
  const a = base.trim();
  const b = addition.trim();
  if (!a) return b;
  if (!b) return a;
  // Deduplicate boundary word echo that Android Chrome emits on continuous restarts
  const aWords = a.split(/\s+/);
  const bWords = b.split(/\s+/);
  const maxOverlap = Math.min(4, aWords.length, bWords.length);
  for (let k = maxOverlap; k >= 1; k--) {
    const tail = aWords.slice(-k).join(' ').toLowerCase();
    const head = bWords.slice(0, k).join(' ').toLowerCase();
    if (tail === head) {
      const rest = bWords.slice(k).join(' ');
      return rest ? `${a} ${rest}` : a;
    }
  }
  return `${a} ${b}`;
}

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

  // Tab 1: AI Photo / Voice
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const liveTranscriptRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const keepListeningRef = useRef(false);
  const committedTextRef = useRef('');
  const sessionFinalRef = useRef('');
  const sessionInterimRef = useRef('');
  const restartTimerRef = useRef<number | null>(null);
  const consecutiveNetErrsRef = useRef(0);
  const [mealPhoto, setMealPhoto] = useState<CompressedImage | null>(null);
  const [userNote, setUserNote] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [mealAnalysis, setMealAnalysis] = useState<AiMealAnalysis | null>(null);
  const [plateIngredients, setPlateIngredients] = useState<AiPlateIngredient[]>([]);
  const [saveDishToLib, setSaveDishToLib] = useState(false);

  // Tab 2: Barcode
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [scannerActive, setScannerActive] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeNotFoundCode, setBarcodeNotFoundCode] = useState<string | null>(null);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [scannedFood, setScannedFood] = useState<Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'> | null>(null);
  const [scannedSource, setScannedSource] = useState<'local' | 'openfoodfacts' | null>(null);
  const [scannedServings, setScannedServings] = useState<number>(1);

  // Tab 3: Label OCR
  const labelCameraRef = useRef<HTMLInputElement>(null);
  const labelGalleryRef = useRef<HTMLInputElement>(null);
  const [labelPhoto, setLabelPhoto] = useState<CompressedImage | null>(null);
  const [labelBarcodeHint, setLabelBarcodeHint] = useState('');
  const [labelLoading, setLabelLoading] = useState(false);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [labelResult, setLabelResult] = useState<AiLabelAnalysis | null>(null);
  const [labelServings, setLabelServings] = useState(1);

  // Tab 4: Search / Library / Manual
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

  const stopVoiceAndFlush = (clearText = false): string => {
    keepListeningRef.current = false;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const fullText = clearText
      ? ''
      : mergeTranscript(
          mergeTranscript(committedTextRef.current, sessionFinalRef.current),
          sessionInterimRef.current
        );
    committedTextRef.current = fullText;
    sessionFinalRef.current = '';
    sessionInterimRef.current = '';
    consecutiveNetErrsRef.current = 0;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop race
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimTranscript('');
    setUserNote(fullText);
    return fullText;
  };

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setMealType(initialMealType);
    } else {
      // Reset transient capture/analysis/voice state cleanly when modal closes
      stopVoiceAndFlush(true);
      setMealPhoto(null);
      setUserNote('');
      setAiError(null);
      setMealAnalysis(null);
      setPlateIngredients([]);
      setSaveDishToLib(false);
      setBarcodeError(null);
      setBarcodeNotFoundCode(null);
      setScannedFood(null);
      setLabelPhoto(null);
      setLabelError(null);
      setLabelResult(null);
      setLabelBarcodeHint('');
    }
  }, [isOpen, initialTab, initialMealType]);

  // Stop voice dictation when leaving Foto IA tab or unmounting
  useEffect(() => {
    if (!isOpen || tab !== 'ai_photo') {
      if (keepListeningRef.current || recognitionRef.current) {
        stopVoiceAndFlush(false);
      }
    }
    return () => {
      if (keepListeningRef.current || recognitionRef.current) {
        stopVoiceAndFlush(false);
      }
    };
  }, [isOpen, tab]);

  // Keep live dictation transcript auto-scrolled to latest words
  useEffect(() => {
    if (isListening && liveTranscriptRef.current) {
      liveTranscriptRef.current.scrollTop = liveTranscriptRef.current.scrollHeight;
    }
  }, [isListening, userNote, interimTranscript]);

  // Clean up camera scanner on tab change or close
  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScannerActive(false);
  };

  useEffect(() => {
    if (!isOpen || tab !== 'barcode') {
      void stopScanner();
    }
    return () => {
      void stopScanner();
    };
  }, [isOpen, tab]);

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
        (f.brand && f.brand.toLowerCase().includes(q)) ||
        (f.barcode && f.barcode.includes(q))
    );
  }, [foodLibrary, searchQuery]);

  if (!isOpen) return null;

  // --- Tab 1 Handlers (AI Meal Photo / Voice) ---
  const handleSelectMealPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiError(null);
    try {
      const compressed = await compressImageToBase64(file, aiSettings.imageMaxDim);
      setMealPhoto(compressed);
      setMealAnalysis(null);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Error procesando la imagen.');
    }
    e.target.value = '';
  };

  const startRecognitionInstance = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      keepListeningRef.current = false;
      setIsListening(false);
      setAiError('Tu navegador no soporta dictado por voz. Escribe el detalle manualmente.');
      return;
    }

    const recognition: SpeechRecognitionInstance = new SpeechRec();
    recognition.lang = 'es-CO';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    sessionFinalRef.current = '';
    sessionInterimRef.current = '';
    recognitionRef.current = recognition;

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      consecutiveNetErrsRef.current = 0;
      let finalText = '';
      let interimText = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const chunk = (res?.[0]?.transcript || '').trim();
        if (!chunk) continue;
        if (res.isFinal) {
          finalText = mergeTranscript(finalText, chunk);
        } else {
          interimText = mergeTranscript(interimText, chunk);
        }
      }
      sessionFinalRef.current = finalText;
      sessionInterimRef.current = interimText;
      const mergedCommitted = mergeTranscript(committedTextRef.current, finalText);
      setUserNote(mergedCommitted);
      setInterimTranscript(interimText);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const code = event?.error || '';
      // Silence/pauses emit no-speech on Chrome/Android: ignore so onend restarts seamlessly
      if (code === 'no-speech' || code === 'aborted') {
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        keepListeningRef.current = false;
        setIsListening(false);
        setAiError('Permiso de micrófono bloqueado. Habilita el micrófono en tu navegador para dictar.');
        return;
      }
      if (code === 'audio-capture') {
        keepListeningRef.current = false;
        setIsListening(false);
        setAiError('No se detectó un micrófono activo en este dispositivo.');
        return;
      }
      if (code === 'network') {
        consecutiveNetErrsRef.current += 1;
        if (consecutiveNetErrsRef.current >= 3) {
          keepListeningRef.current = false;
          setIsListening(false);
          setAiError('Error de red en el dictado por voz. Verifica tu conexión e intenta de nuevo.');
        }
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      // Flush finalized + any trailing unfinalized words so Android Chrome pauses never drop words
      const flushedSession = mergeTranscript(sessionFinalRef.current, sessionInterimRef.current);
      if (flushedSession) {
        committedTextRef.current = mergeTranscript(committedTextRef.current, flushedSession);
        setUserNote(committedTextRef.current);
      }
      sessionFinalRef.current = '';
      sessionInterimRef.current = '';
      setInterimTranscript('');

      if (keepListeningRef.current) {
        const delayMs = consecutiveNetErrsRef.current > 0 ? 450 : 120;
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (keepListeningRef.current) {
            startRecognitionInstance();
          }
        }, delayMs);
      } else {
        setIsListening(false);
      }
    };

    try {
      recognition.start();
    } catch {
      // Retry once if previous session was still releasing audio focus
      if (keepListeningRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (keepListeningRef.current) startRecognitionInstance();
        }, 260);
      }
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      stopVoiceAndFlush(false);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setAiError('Tu navegador no soporta dictado por voz. Escribe el detalle manualmente.');
      return;
    }
    setAiError(null);
    committedTextRef.current = userNote.trim();
    sessionFinalRef.current = '';
    sessionInterimRef.current = '';
    consecutiveNetErrsRef.current = 0;
    keepListeningRef.current = true;
    setIsListening(true);
    setInterimTranscript('');
    startRecognitionInstance();
  };

  const clearVoiceNote = () => {
    committedTextRef.current = '';
    sessionFinalRef.current = '';
    sessionInterimRef.current = '';
    setUserNote('');
    setInterimTranscript('');
    // If actively dictating, recycle SpeechRecognition so prior event.results don't replay
    if (keepListeningRef.current) {
      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore stop race
        }
        recognitionRef.current = null;
      }
      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = null;
        if (keepListeningRef.current) startRecognitionInstance();
      }, 150);
    }
  };

  const combinedLiveNote = mergeTranscript(userNote, interimTranscript);

  const handleAnalyzeMeal = async (forceModel?: GeminiModelId, overrideNote?: string) => {
    const activeNote =
      overrideNote !== undefined
        ? overrideNote
        : isListening
          ? stopVoiceAndFlush(false)
          : userNote;
    setAiError(null);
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
    stopVoiceAndFlush(true);
    setMealPhoto(null);
    setUserNote('');
    setMealAnalysis(null);
    setPlateIngredients([]);
    onClose();
  };

  // --- Tab 2 Handlers (Barcode) ---
  const performBarcodeLookup = async (code: string) => {
    const clean = code.replace(/\D/g, '');
    if (!clean) return;
    setManualBarcode(clean);
    setBarcodeLoading(true);
    setBarcodeError(null);
    setBarcodeNotFoundCode(null);
    setScannedFood(null);
    setScannedServings(1);

    const res = await lookupBarcode(clean, foodLibrary);
    setBarcodeLoading(false);
    if (res.found && res.item) {
      setScannedFood(res.item);
      setScannedSource(res.source === 'local' ? 'local' : 'openfoodfacts');
    } else {
      setBarcodeNotFoundCode(clean);
    }
  };

  const startCameraBarcodeScanner = async () => {
    setBarcodeError(null);
    setBarcodeNotFoundCode(null);
    setScannedFood(null);
    try {
      setScannerActive(true);
      // Wait for container to mount
      await new Promise((r) => setTimeout(r, 80));
      const qr = new Html5Qrcode('macrocore-barcode-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 130 } },
        (decodedText) => {
          void stopScanner();
          void performBarcodeLookup(decodedText);
        },
        () => {
          // ignore per-frame miss
        }
      );
    } catch {
      setScannerActive(false);
      setBarcodeError(
        'No se pudo acceder a la cámara trasera. Asegúrate de conceder permiso de cámara (requiere HTTPS en móvil) o escribe el código manualmente.'
      );
    }
  };

  const handleConfirmBarcodeFood = () => {
    if (!scannedFood) return;
    onSaveToLibrary(scannedFood);
    onAddEntries([
      {
        date: selectedDate,
        mealType,
        name: scannedFood.name,
        brand: scannedFood.brand,
        barcode: scannedFood.barcode,
        servings: scannedServings,
        servingSizeG: scannedFood.servingSizeG,
        servingLabel: scannedFood.servingLabel,
        calories: Math.round(scannedFood.calories * scannedServings),
        proteinG: Number((scannedFood.proteinG * scannedServings).toFixed(1)),
        carbsG: Number((scannedFood.carbsG * scannedServings).toFixed(1)),
        fatG: Number((scannedFood.fatG * scannedServings).toFixed(1)),
        fiberG: Number((scannedFood.fiberG * scannedServings).toFixed(1)),
        source: scannedFood.source,
      },
    ]);
    onClose();
  };

  // --- Tab 3 Handlers (Nutrition Label OCR) ---
  const handleSelectLabelPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLabelError(null);
    setLabelResult(null);
    try {
      const compressed = await compressImageToBase64(file, aiSettings.imageMaxDim);
      setLabelPhoto(compressed);
      // Auto-analyze immediately on capture for minimum friction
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

  const handleConfirmLabel = () => {
    if (!labelResult) return;
    const barcode = labelBarcodeHint.replace(/\D/g, '') || undefined;
    onSaveToLibrary({
      name: labelResult.productName,
      brand: labelResult.brand,
      barcode,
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
        barcode,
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
    setLabelPhoto(null);
    setLabelResult(null);
    setLabelBarcodeHint('');
    onClose();
  };

  // --- Tab 4 Handlers (Library & Manual) ---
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
        barcode: item.barcode,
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

        {/* 4-Layer Mode Tabs */}
        <div className="grid grid-cols-4 gap-1 p-2 border-b border-zinc-900 bg-[#050507]">
          {[
            { id: 'ai_photo', label: 'Foto IA', icon: Camera },
            { id: 'barcode', label: 'Código', icon: Barcode },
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
                      Toma una foto a tu plato o descríbelo abajo por texto/voz. La IA lo desglosará en ingredientes editables.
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
                    className="w-full max-h-56 object-cover"
                  />
                  <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/80 text-[10px] font-mono text-zinc-300 border border-zinc-800">
                    Comprimida · {mealPhoto.sizeKb} KB
                  </div>
                  <button
                    onClick={() => {
                      setMealPhoto(null);
                      setMealAnalysis(null);
                      setPlateIngredients([]);
                    }}
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/80 text-zinc-200 flex items-center justify-center border border-zinc-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Context Note + Gemini-style Live Streaming Voice Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-zinc-400">
                    {isListening
                      ? 'Dictado continuo en vivo (es-CO)'
                      : 'Contexto opcional (o dicta por voz)'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    {(userNote.trim() || interimTranscript.trim()) && (
                      <button
                        type="button"
                        onClick={clearVoiceNote}
                        className="text-[11px] px-2 py-1 rounded-lg border border-zinc-800 bg-[#09090B] text-zinc-400 hover:text-zinc-200 transition-colors"
                      >
                        Limpiar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      data-testid="voice-dictate-btn"
                      className="text-[11px] font-medium flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors"
                      style={
                        isListening
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'var(--accent)',
                              color: 'var(--accent)',
                            }
                          : { backgroundColor: '#09090B', borderColor: '#27272A', color: '#E4E4E7' }
                      }
                    >
                      {isListening ? (
                        <>
                          <Square className="w-2.5 h-2.5 fill-current" />
                          Pausar
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                          Dictar voz
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {isListening ? (
                  <div
                    className="rounded-xl border bg-[#09090B] overflow-hidden transition-all"
                    style={{
                      borderColor: 'var(--accent)',
                      boxShadow: '0 0 0 1px var(--accent-soft), 0 0 18px -6px var(--accent-glow)',
                    }}
                  >
                    <div className="px-3 py-2 border-b border-zinc-900 bg-black/60 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="voice-wave" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </span>
                        <span className="text-[11px] font-medium truncate" style={{ color: 'var(--accent)' }}>
                          Escuchando… no se detiene hasta enviar
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={toggleVoiceInput}
                        className="text-[10px] text-zinc-400 hover:text-zinc-200 flex items-center gap-1 shrink-0"
                        aria-label="Detener micrófono"
                      >
                        <MicOff className="w-3 h-3" />
                        Editar
                      </button>
                    </div>
                    <div
                      ref={liveTranscriptRef}
                      data-testid="voice-live-transcript"
                      className="px-3.5 py-3 min-h-[84px] max-h-[168px] overflow-y-auto text-[13px] leading-relaxed"
                    >
                      {!userNote && !interimTranscript ? (
                        <span className="text-zinc-500">
                          Habla natural: &ldquo;Me comí 180 gramos de pechuga a la plancha, una taza de arroz blanco y medio aguacate&rdquo;
                          <span className="voice-caret" aria-hidden="true" />
                        </span>
                      ) : (
                        <>
                          {userNote && <span className="text-zinc-100">{userNote}</span>}
                          {userNote && interimTranscript && ' '}
                          {interimTranscript && (
                            <span className="italic" style={{ color: 'var(--accent)' }}>
                              {interimTranscript}
                            </span>
                          )}
                          <span className="voice-caret" aria-hidden="true" />
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    value={userNote}
                    onChange={(e) => {
                      setUserNote(e.target.value);
                      committedTextRef.current = e.target.value;
                    }}
                    placeholder='Ej. "180g pechuga a la plancha con 1 cda de aceite de oliva, 1 taza de arroz y medio aguacate"'
                    className="w-full bg-[#09090B] border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[var(--accent)] leading-relaxed"
                  />
                )}
              </div>

              {aiError && (
                <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/30 text-xs text-rose-300">
                  {aiError}
                </div>
              )}

              {(!mealAnalysis || isListening) && (
                <button
                  type="button"
                  disabled={aiLoading || (!mealPhoto && !combinedLiveNote.trim())}
                  onClick={() => void handleAnalyzeMeal()}
                  data-testid="analyze-meal-btn"
                  className="w-full py-3.5 rounded-xl accent-btn text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analizando con {aiSettings.primaryModel}...
                    </>
                  ) : isListening ? (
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
              )}

              {/* Transparent MacroFactor-style Plate View */}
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
                        disabled={aiLoading}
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
                        Reanalizar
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

          {/* ==================== TAB 2: BARCODE SCANNER ==================== */}
          {tab === 'barcode' && (
            <div className="space-y-4">
              <div className="oled-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium text-zinc-100">Escáner de Código de Barras</div>
                    <div className="text-[11px] text-zinc-500">
                      0 tokens IA · Busca en tu BD local y Open Food Facts
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={scannerActive ? () => void stopScanner() : () => void startCameraBarcodeScanner()}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold accent-btn"
                  >
                    {scannerActive ? 'Detener' : 'Abrir cámara'}
                  </button>
                </div>

                {scannerActive && (
                  <div
                    id="macrocore-barcode-reader"
                    className="w-full rounded-xl overflow-hidden border border-zinc-800 bg-black"
                  />
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void performBarcodeLookup(manualBarcode);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    value={manualBarcode}
                    onChange={(e) => setManualBarcode(e.target.value)}
                    placeholder="O escribe el código EAN/UPC (ej. 7702001053803)"
                    className="flex-1 bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={barcodeLoading}
                    className="px-3.5 py-2 rounded-xl border border-zinc-800 bg-zinc-950 text-xs font-medium text-zinc-200"
                  >
                    {barcodeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Buscar'}
                  </button>
                </form>

                {barcodeError && (
                  <div className="p-2.5 rounded-xl bg-rose-950/30 border border-rose-500/30 text-xs text-rose-300">
                    {barcodeError}
                  </div>
                )}
              </div>

              {barcodeNotFoundCode && (
                <div className="oled-card p-4 space-y-3 border-amber-500/30">
                  <div className="text-sm font-medium text-zinc-100">
                    Código <span className="font-mono text-amber-300">{barcodeNotFoundCode}</span> no está en Open Food Facts
                  </div>
                  <p className="text-xs text-zinc-400">
                    Es muy común con productos locales. Tómale una foto a su tabla nutricional y lo guardaremos automáticamente vinculado a este código de barras para siempre.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLabelBarcodeHint(barcodeNotFoundCode);
                      setTab('label_ocr');
                    }}
                    className="w-full py-3 rounded-xl accent-btn text-xs flex items-center justify-center gap-2"
                  >
                    <FileScan className="w-4 h-4" />
                    Tomar foto a Tabla Nutricional (vincular código)
                  </button>
                </div>
              )}

              {scannedFood && (
                <div className="oled-card p-4 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-900 text-zinc-400 border border-zinc-800">
                        {scannedSource === 'local' ? 'Tu base local (instantáneo)' : 'Open Food Facts (gratis)'}
                      </span>
                      <h3 className="text-base font-semibold text-zinc-100 mt-1.5">
                        {scannedFood.name}
                      </h3>
                      {scannedFood.brand && (
                        <div className="text-xs text-zinc-400">{scannedFood.brand}</div>
                      )}
                      <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                        Porción: {scannedFood.servingLabel}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 bg-black border border-zinc-900 rounded-xl p-2.5 text-center">
                    <div>
                      <div className="text-[10px] text-zinc-500">Kcal</div>
                      <div className="text-sm font-mono font-bold" style={{ color: 'var(--accent)' }}>
                        {Math.round(scannedFood.calories * scannedServings)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-500">Prot</div>
                      <div className="text-sm font-mono font-semibold" style={{ color: 'var(--macro-protein)' }}>
                        {(scannedFood.proteinG * scannedServings).toFixed(1)}g
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-500">Carbs</div>
                      <div className="text-sm font-mono font-semibold" style={{ color: 'var(--macro-carbs)' }}>
                        {(scannedFood.carbsG * scannedServings).toFixed(1)}g
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-500">Grasa</div>
                      <div className="text-sm font-mono font-semibold" style={{ color: 'var(--macro-fat)' }}>
                        {(scannedFood.fatG * scannedServings).toFixed(1)}g
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-400">Porciones</span>
                    <div className="flex items-center gap-1.5">
                      {[0.5, 1, 1.5, 2].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setScannedServings(s)}
                          className="px-2.5 py-1 rounded-lg text-xs font-mono border"
                          style={
                            scannedServings === s
                              ? {
                                  backgroundColor: 'var(--accent-soft)',
                                  borderColor: 'var(--accent)',
                                  color: 'var(--accent)',
                                }
                              : { backgroundColor: '#000', borderColor: '#23232B', color: '#A1A1AA' }
                          }
                        >
                          {s}×
                        </button>
                      ))}
                      <input
                        type="number"
                        step="0.25"
                        min="0.1"
                        value={scannedServings}
                        onChange={(e) => setScannedServings(Math.max(0.1, Number(e.target.value) || 1))}
                        className="w-14 bg-black border border-zinc-800 rounded-lg px-2 py-1 text-xs font-mono text-center"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmBarcodeFood}
                    className="w-full py-3 rounded-xl accent-btn text-sm flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Registrar y guardar en mi base
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 3: NUTRITION LABEL OCR ==================== */}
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
                  Ideal para productos locales que no aparecen por código de barras. Gemini extrae los valores exactos y los guarda en tu dispositivo.
                </p>

                <input
                  type="text"
                  inputMode="numeric"
                  value={labelBarcodeHint}
                  onChange={(e) => setLabelBarcodeHint(e.target.value)}
                  placeholder="Código de barras a vincular (opcional)"
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[var(--accent)]"
                />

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
                  <div className="text-xs uppercase tracking-wider text-zinc-500">
                    Datos extraídos (verificables)
                  </div>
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

                  <button
                    type="button"
                    onClick={handleConfirmLabel}
                    className="w-full py-3 rounded-xl accent-btn text-sm flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Guardar en BD local y registrar ({Math.round(labelResult.calories * labelServings)} kcal)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 4: LIBRARY / SEARCH / MANUAL ==================== */}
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
                        key={`${r.barcode || r.name}-${i}`}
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
