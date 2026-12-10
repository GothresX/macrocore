import {
  AiSettings,
  AppState,
  FoodItem,
  LoggedFoodEntry,
  MascotSettings,
  ProgressPhoto,
  TapeMeasurement,
  UserProfile,
  WeightEntry,
} from '../types';
import {
  addDays,
  buildMacroTargets,
  calculateInitialTdee,
  toDateKey,
} from './metabolism';
import { DEFAULT_THEME } from './themes';

const STORAGE_KEY = 'macrocore_state_v2';
const IDB_NAME = 'macrocore_state_db';
const IDB_STORE = 'state';

export const APP_VERSION = 'v1.5.0';

export const DEFAULT_MASCOT_SETTINGS: MascotSettings = {
  enabled: true,
  name: 'Kurama',
  haptics: true,
  soundEnabled: true,
  sleeping: false,
  xp: 45,
  petsCount: 0,
  activeAccessories: ['aura'],
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  apiKey: '',
  primaryModel: 'gemini-3.5-flash-lite',
  fallbackModel: 'gemini-4-hydrogen',
  autoFallback: true,
  thinkingLevel: 'low',
  imageMaxDim: 1024,
  billingMode: 'free',
  dailyCallLimit: 25,
  monthlyBudgetUsd: 5.0,
};

export const SERGIO_STARTER_FOODS: FoodItem[] = [
  {
    id: 'pinned-breakfast-shake',
    name: 'Batido de desayuno (editable)',
    servingSizeG: 350,
    servingLabel: '1 batido (ajusta tus ingredientes)',
    calories: 340,
    proteinG: 29,
    carbsG: 42,
    fatG: 6,
    fiberG: 5,
    source: 'favorite',
    favorite: true,
    pinned: true,
    defaultMealType: 'breakfast',
    useCount: 5,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'pinned-breakfast-eggs',
    name: 'Huevos del desayuno (3 huevos)',
    servingSizeG: 165,
    servingLabel: '3 huevos enteros',
    calories: 234,
    proteinG: 19.5,
    carbsG: 1.8,
    fatG: 15.9,
    fiberG: 0,
    source: 'favorite',
    favorite: true,
    pinned: true,
    defaultMealType: 'breakfast',
    useCount: 5,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'starter-chicken-breast',
    name: 'Pechuga de pollo a la plancha',
    servingSizeG: 150,
    servingLabel: '150 g cocida',
    calories: 248,
    proteinG: 46.5,
    carbsG: 0,
    fatG: 5.4,
    fiberG: 0,
    source: 'favorite',
    favorite: true,
    useCount: 0,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'starter-white-rice',
    name: 'Arroz blanco cocido',
    servingSizeG: 150,
    servingLabel: '150 g cocido',
    calories: 195,
    proteinG: 4.1,
    carbsG: 42.3,
    fatG: 0.5,
    fiberG: 0.6,
    source: 'favorite',
    favorite: true,
    useCount: 0,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'starter-arepa',
    name: 'Arepa de maíz blanca mediana',
    servingSizeG: 90,
    servingLabel: '1 unidad (90 g)',
    calories: 195,
    proteinG: 4.5,
    carbsG: 40,
    fatG: 1.8,
    fiberG: 3.2,
    source: 'favorite',
    favorite: true,
    useCount: 0,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'starter-avocado',
    name: 'Aguacate Hass',
    servingSizeG: 100,
    servingLabel: '100 g',
    calories: 160,
    proteinG: 2,
    carbsG: 8.5,
    fatG: 14.7,
    fiberG: 6.7,
    source: 'favorite',
    favorite: true,
    useCount: 0,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'starter-oats',
    name: 'Avena en hojuelas (cruda)',
    servingSizeG: 50,
    servingLabel: '50 g (1/2 taza)',
    calories: 190,
    proteinG: 6.7,
    carbsG: 33.1,
    fatG: 3.4,
    fiberG: 5.1,
    source: 'favorite',
    favorite: true,
    useCount: 0,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'starter-whey',
    name: 'Proteína Whey (1 scoop)',
    servingSizeG: 30,
    servingLabel: '1 scoop (30 g)',
    calories: 120,
    proteinG: 24,
    carbsG: 3,
    fatG: 1.5,
    fiberG: 0,
    source: 'favorite',
    favorite: true,
    useCount: 0,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'starter-olive-oil',
    name: 'Aceite de oliva extra virgen',
    servingSizeG: 10,
    servingLabel: '1 cucharada (10 g)',
    calories: 88,
    proteinG: 0,
    carbsG: 0,
    fatG: 10,
    fiberG: 0,
    source: 'favorite',
    favorite: true,
    useCount: 0,
    lastUsedAt: new Date().toISOString(),
  },
  {
    id: 'starter-greek-yogurt',
    name: 'Yogur griego natural sin azúcar',
    servingSizeG: 150,
    servingLabel: '150 g',
    calories: 110,
    proteinG: 15,
    carbsG: 6,
    fatG: 3,
    fiberG: 0,
    source: 'favorite',
    favorite: true,
    useCount: 0,
    lastUsedAt: new Date().toISOString(),
  },
];

/**
 * Sergio Gómez's calibrated baseline (~2,936 kcal TDEE -> ~2,490 kcal fixed daily target).
 */
export function createSergioInitialState(): AppState {
  const profile: UserProfile = {
    name: 'Sergio Gómez',
    sex: 'male',
    age: 25,
    heightCm: 180,
    startWeightKg: 97.0,
    currentWeightKg: 96.8,
    targetWeightKg: 87.0,
    bodyFatPct: 23.9,
    activityLevel: 'moderate', // ~10,000 steps/day (12k on walk days)
    trainingDaysPerWeek: 4, // 3 Heavy Duty gym sessions + 1 home hybrid circuit
    goalType: 'lose',
    weeklyRatePct: 0.42, // ~0.41 kg/week (center of 0.3–0.5 kg/week target)
    proteinLevel: 'high',
    dietStyle: 'balanced',
    waterGoalMl: 3400,
    createdAt: '2026-11-17T08:00:00.000Z',
  };

  const initialTdee = calculateInitialTdee(profile);
  const targets = buildMacroTargets(profile, initialTdee, 'initial', profile.currentWeightKg);

  const weights: WeightEntry[] = [
    { date: '2026-11-17', weightKg: 97.0, note: 'Migrado de Hybrid Coach' },
    { date: '2026-11-23', weightKg: 97.7, waistCm: 101, note: 'Migrado de Hybrid Coach' },
    { date: '2026-12-09', weightKg: 96.8, note: 'Peso actual actualizado' },
  ];

  const tapeMeasurements: TapeMeasurement[] = [
    {
      id: 'seed_tape_2026_11_25',
      date: '2026-11-25',
      waistCm: 101,
      neckCm: 43,
      chestCm: 110,
      armCm: 36,
      thighCm: 62,
      hipCm: 105,
      note: 'Medición base migrada de Hybrid Coach',
    },
  ];

  return {
    version: 3,
    onboardingComplete: true,
    profile,
    targets,
    entries: [],
    weights,
    tapeMeasurements,
    waterByDate: {},
    foodLibrary: SERGIO_STARTER_FOODS,
    checkIns: [],
    aiSettings: { ...DEFAULT_AI_SETTINGS },
    aiUsage: [],
    theme: { ...DEFAULT_THEME },
    mascot: { ...DEFAULT_MASCOT_SETTINGS },
  };
}

function openStateDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function normalizeAndMigrateState(parsed: Partial<AppState> & { version?: number }): AppState {
  const seed = createSergioInitialState();
  const prevVersion = Number(parsed.version ?? 1);

  const aiSettings: AiSettings = {
    ...DEFAULT_AI_SETTINGS,
    ...(parsed.aiSettings || {}),
  };

  let profile = parsed.profile ? { ...seed.profile!, ...parsed.profile } : seed.profile;
  let targets = parsed.targets ? { ...parsed.targets } : seed.targets;

  // Migrate v2 -> v3: calibrate initial TDEE (2690 -> 2490) if untouched initial plan, and default to fast 3.5 Flash-Lite
  if (prevVersion < 3) {
    if (aiSettings.primaryModel === 'gemini-4-hydrogen') {
      aiSettings.primaryModel = 'gemini-3.5-flash-lite';
      aiSettings.fallbackModel = 'gemini-4-hydrogen';
    }
    if (profile && targets && targets.source === 'initial' && targets.calories === 2690) {
      profile = { ...profile, weeklyRatePct: 0.42 };
      const newTdee = calculateInitialTdee(profile);
      targets = buildMacroTargets(profile, newTdee, 'initial', profile.currentWeightKg);
    }
  }

  return {
    ...seed,
    ...parsed,
    version: 3,
    profile,
    targets,
    aiSettings,
    theme: { ...DEFAULT_THEME, ...(parsed.theme || {}) },
    mascot: {
      ...DEFAULT_MASCOT_SETTINGS,
      ...(parsed.mascot || {}),
      activeAccessories: Array.isArray(parsed.mascot?.activeAccessories)
        ? parsed.mascot.activeAccessories
        : DEFAULT_MASCOT_SETTINGS.activeAccessories,
    },
    foodLibrary:
      Array.isArray(parsed.foodLibrary) && parsed.foodLibrary.length > 0
        ? parsed.foodLibrary
        : SERGIO_STARTER_FOODS,
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    weights: Array.isArray(parsed.weights) ? parsed.weights : seed.weights,
    tapeMeasurements: Array.isArray(parsed.tapeMeasurements)
      ? parsed.tapeMeasurements
      : seed.tapeMeasurements,
    waterByDate: parsed.waterByDate || {},
    checkIns: Array.isArray(parsed.checkIns) ? parsed.checkIns : [],
    aiUsage: Array.isArray(parsed.aiUsage) ? parsed.aiUsage : [],
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSergioInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState> & { version?: number };
    return normalizeAndMigrateState(parsed);
  } catch {
    return createSergioInitialState();
  }
}

/**
 * Fallback recovery from IndexedDB mirror if browser evicted localStorage.
 */
export async function loadStateFromIdbMirror(): Promise<AppState | null> {
  const db = await openStateDb();
  if (!db) return null;
  try {
    const stored = await new Promise<Partial<AppState> | undefined>((resolve) => {
      const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get('root');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    });
    if (stored && typeof stored === 'object') {
      return normalizeAndMigrateState(stored);
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
  void openStateDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(state, 'root');
    } catch {
      // ignore
    }
  });
}

export function exportBackupJson(
  state: AppState,
  includeApiKey: boolean,
  photos: ProgressPhoto[] = []
): string {
  const payload: AppState = {
    ...state,
    aiSettings: {
      ...state.aiSettings,
      apiKey: includeApiKey ? state.aiSettings.apiKey : '',
    },
  };
  return JSON.stringify(
    {
      app: 'MacroCore',
      exportedAt: new Date().toISOString(),
      schemaVersion: 3,
      data: payload,
      photos,
    },
    null,
    2
  );
}

export function parseBackupJson(
  rawText: string
): { ok: true; state: AppState; photos?: ProgressPhoto[] } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText);
    const data = parsed?.data ?? parsed;
    if (!data || typeof data !== 'object') {
      return { ok: false, error: 'El archivo no tiene una estructura válida de MacroCore.' };
    }
    if (!Array.isArray(data.entries) || !Array.isArray(data.weights)) {
      return { ok: false, error: 'Faltan registros de comidas o pesajes en el respaldo.' };
    }
    const merged = normalizeAndMigrateState(data);
    const photos = Array.isArray(parsed?.photos) ? (parsed.photos as ProgressPhoto[]) : undefined;
    return { ok: true, state: merged, photos };
  } catch {
    return { ok: false, error: 'No se pudo leer el archivo JSON. Verifica que no esté dañado.' };
  }
}

export function exportHistoryCsv(
  entries: LoggedFoodEntry[],
  weights: WeightEntry[],
  tapes: TapeMeasurement[]
): string {
  const weightMap = new Map(weights.map((w) => [w.date, w]));
  const tapeMap = new Map(tapes.map((t) => [t.date, t]));
  const byDate = new Map<string, { kcal: number; p: number; c: number; f: number; fib: number }>();

  for (const e of entries) {
    const cur = byDate.get(e.date) ?? { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
    cur.kcal += e.calories;
    cur.p += e.proteinG;
    cur.c += e.carbsG;
    cur.f += e.fatG;
    cur.fib += e.fiberG;
    byDate.set(e.date, cur);
  }

  const allDates = Array.from(
    new Set([...byDate.keys(), ...weightMap.keys(), ...tapeMap.keys()])
  ).sort();
  const header =
    'fecha,peso_kg,cintura_cm,cuello_cm,pecho_cm,brazo_cm,muslo_cm,cadera_cm,calorias_kcal,proteina_g,carbohidratos_g,grasas_g,fibra_g';
  const rows = allDates.map((d) => {
    const m = byDate.get(d);
    const w = weightMap.get(d);
    const t = tapeMap.get(d);
    const waist = t?.waistCm ?? w?.waistCm;
    return [
      d,
      w !== undefined ? w.weightKg.toFixed(1) : '',
      waist !== undefined ? waist.toFixed(1) : '',
      t?.neckCm !== undefined ? t.neckCm.toFixed(1) : '',
      t?.chestCm !== undefined ? t.chestCm.toFixed(1) : '',
      t?.armCm !== undefined ? t.armCm.toFixed(1) : '',
      t?.thighCm !== undefined ? t.thighCm.toFixed(1) : '',
      t?.hipCm !== undefined ? t.hipCm.toFixed(1) : '',
      m ? Math.round(m.kcal) : '',
      m ? m.p.toFixed(1) : '',
      m ? m.c.toFixed(1) : '',
      m ? m.f.toFixed(1) : '',
      m ? m.fib.toFixed(1) : '',
    ].join(',');
  });

  return [header, ...rows].join('\n');
}

export function buildDemoState(existingTheme = DEFAULT_THEME, existingAi = DEFAULT_AI_SETTINGS): AppState {
  const base = createSergioInitialState();
  const today = toDateKey();
  const startDate = addDays(today, -20);
  const targets = base.targets!;

  const weights: WeightEntry[] = [];
  const entries: LoggedFoodEntry[] = [];
  const waterByDate: Record<string, number> = {};
  const noise = [0.2, -0.1, 0.3, 0.0, -0.2, 0.4, 0.1, -0.3, 0.1, 0.2, -0.1, 0.3, -0.2, 0.0, 0.2, -0.3, 0.1, 0.0, -0.2, 0.1, 0.0];

  for (let i = 0; i <= 20; i++) {
    const date = addDays(startDate, i);
    const trueWeight = 98.0 - i * 0.06;
    const scaleWeight = i === 20 ? 96.8 : Number((trueWeight + noise[i]).toFixed(1));
    if (i % 5 !== 3 || i === 20) {
      weights.push({ date, weightKg: scaleWeight, waistCm: i === 20 ? 100 : i === 0 ? 101 : undefined });
    }
    waterByDate[date] = i === 20 ? 1750 : 2800 + (i % 3) * 250;

    if (i === 20) {
      entries.push(
        {
          id: `demo-${i}-1`,
          date,
          mealType: 'breakfast',
          name: 'Batido de desayuno (editable)',
          servings: 1,
          servingSizeG: 350,
          servingLabel: '1 batido',
          calories: 340,
          proteinG: 29,
          carbsG: 42,
          fatG: 6,
          fiberG: 5,
          source: 'favorite',
          createdAt: `${date}T07:30:00.000Z`,
        },
        {
          id: `demo-${i}-2`,
          date,
          mealType: 'breakfast',
          name: 'Huevos del desayuno (3 huevos)',
          servings: 1,
          servingSizeG: 165,
          servingLabel: '3 huevos enteros',
          calories: 234,
          proteinG: 19.5,
          carbsG: 1.8,
          fatG: 15.9,
          fiberG: 0,
          source: 'favorite',
          createdAt: `${date}T07:35:00.000Z`,
        }
      );
    } else {
      const kcalVar = ((i * 73) % 190) - 95;
      const dayKcal = targets.calories + kcalVar;
      entries.push(
        {
          id: `demo-${i}-1`,
          date,
          mealType: 'breakfast',
          name: 'Batido de desayuno + 3 huevos',
          servings: 1,
          servingSizeG: 515,
          servingLabel: 'Desayuno fijo',
          calories: 574,
          proteinG: 48.5,
          carbsG: 43.8,
          fatG: 21.9,
          fiberG: 5,
          source: 'favorite',
          createdAt: `${date}T08:00:00.000Z`,
        },
        {
          id: `demo-${i}-2`,
          date,
          mealType: 'lunch',
          name: 'Almuerzo (pollo a la plancha, arroz y aguacate)',
          servings: 1,
          servingSizeG: 500,
          servingLabel: '1 plato',
          calories: Math.round((dayKcal - 574) * 0.56),
          proteinG: Math.round((targets.proteinG - 48.5) * 0.55),
          carbsG: Math.round((targets.carbsG - 43.8) * 0.6),
          fatG: Math.round((targets.fatG - 21.9) * 0.5),
          fiberG: 14,
          source: 'photo_ai',
          createdAt: `${date}T13:00:00.000Z`,
        },
        {
          id: `demo-${i}-3`,
          date,
          mealType: 'dinner',
          name: 'Cena proteica (carne magra + vegetales)',
          servings: 1,
          servingSizeG: 420,
          servingLabel: '1 plato',
          calories: Math.round((dayKcal - 574) * 0.44),
          proteinG: Math.round((targets.proteinG - 48.5) * 0.45),
          carbsG: Math.round((targets.carbsG - 43.8) * 0.4),
          fatG: Math.round((targets.fatG - 21.9) * 0.5),
          fiberG: 10,
          source: 'barcode',
          createdAt: `${date}T20:00:00.000Z`,
        }
      );
    }
  }

  return {
    ...base,
    entries,
    weights,
    waterByDate,
    aiSettings: existingAi,
    theme: existingTheme,
  };
}
