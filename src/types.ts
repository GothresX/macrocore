export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type GoalType = 'lose' | 'maintain' | 'gain';
export type ProteinLevel = 'moderate' | 'high' | 'extra_high';
export type DietStyle = 'balanced' | 'low_carb' | 'high_carb';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type GeminiModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen'
  | 'gemini-3.8-flash'
  | 'gemini-3.1-flash-lite';
export type FoodSource = 'barcode' | 'label_ai' | 'photo_ai' | 'manual' | 'favorite';
export type PhotoAngle = 'front' | 'side' | 'back';

export interface UserProfile {
  name: string;
  sex: Sex;
  age: number;
  heightCm: number;
  startWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  bodyFatPct?: number;
  activityLevel: ActivityLevel;
  trainingDaysPerWeek: number;
  goalType: GoalType;
  /** Positive weekly percentage rate of body weight change (e.g. 0.45 = 0.45%/week). 0 for maintain. */
  weeklyRatePct: number;
  proteinLevel: ProteinLevel;
  dietStyle: DietStyle;
  waterGoalMl: number;
  createdAt: string;
}

export interface MacroTargets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  estimatedTdee: number;
  bmr: number;
  updatedAt: string;
  source: 'initial' | 'checkin' | 'manual';
}

export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  servingSizeG: number;
  servingLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  source: FoodSource;
  favorite?: boolean;
  /** Pinned meals appear in the 1-tap quick-log strip on TodayView */
  pinned?: boolean;
  defaultMealType?: MealType;
  useCount: number;
  lastUsedAt: string;
}

export interface LoggedFoodEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  name: string;
  brand?: string;
  barcode?: string;
  servings: number;
  servingSizeG: number;
  servingLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  source: FoodSource;
  confidence?: 'high' | 'medium' | 'low';
  notes?: string;
  createdAt: string;
}

export interface WeightEntry {
  date: string; // YYYY-MM-DD
  weightKg: number;
  waistCm?: number;
  note?: string;
}

export interface TapeMeasurement {
  id: string;
  date: string; // YYYY-MM-DD
  waistCm?: number;
  neckCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  hipCm?: number;
  note?: string;
}

export interface ProgressPhoto {
  id: string;
  date: string; // YYYY-MM-DD
  angle: PhotoAngle;
  dataUrl: string;
  weightKg?: number;
  waistCm?: number;
  bodyFatPct?: number;
  note?: string;
  createdAt: string;
}

export interface CheckInRecord {
  id: string;
  date: string;
  previousTdee: number;
  newTdee: number;
  previousCalories: number;
  newCalories: number;
  trendWeightKg: number;
  weeklyChangeKg: number;
  accepted: boolean;
  rationale: string;
}

export interface AiUsageLogEntry {
  id: string;
  timestamp: string;
  date: string; // YYYY-MM-DD
  model: GeminiModelId;
  action: 'photo_meal' | 'text_meal' | 'nutrition_label' | 'connection_test';
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  estimatedPaidUsd: number;
}

export interface AiSettings {
  apiKey: string;
  primaryModel: GeminiModelId;
  fallbackModel: GeminiModelId;
  autoFallback: boolean;
  thinkingLevel: 'low' | 'medium';
  imageMaxDim: 768 | 1024;
  billingMode: 'free' | 'paid';
  dailyCallLimit: number;
  monthlyBudgetUsd: number;
}

export interface ThemeSettings {
  presetId: string;
  accentHex: string;
  monochromeMacros: boolean;
}

export type MascotAccessoryId = 'aura' | 'headband' | 'cool_idle' | 'crown';

export interface MascotSettings {
  enabled: boolean;
  name: string;
  haptics: boolean;
  soundEnabled: boolean;
  sleeping: boolean;
  xp: number;
  petsCount: number;
  activeAccessories: MascotAccessoryId[];
  lastHybridCelebrateDate?: string;
  lastProteinCelebrateDate?: string;
}

export interface AppState {
  version: 3;
  onboardingComplete: boolean;
  profile: UserProfile | null;
  targets: MacroTargets | null;
  entries: LoggedFoodEntry[];
  weights: WeightEntry[];
  tapeMeasurements: TapeMeasurement[];
  waterByDate: Record<string, number>;
  foodLibrary: FoodItem[];
  checkIns: CheckInRecord[];
  aiSettings: AiSettings;
  aiUsage: AiUsageLogEntry[];
  theme: ThemeSettings;
  mascot: MascotSettings;
}

export interface AiPlateIngredient {
  id: string;
  name: string;
  estimatedGrams: number;
  baseGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  confidence: 'high' | 'medium' | 'low';
  notes?: string;
}

export interface AiMealAnalysis {
  dishTitle: string;
  overallConfidence: 'high' | 'medium' | 'low';
  cautionNote?: string;
  ingredients: AiPlateIngredient[];
  modelUsed: GeminiModelId;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  estimatedPaidUsd: number;
}

export interface AiLabelAnalysis {
  productName: string;
  brand?: string;
  servingSizeG: number;
  servingLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  confidence: 'high' | 'medium' | 'low';
  notes?: string;
  modelUsed: GeminiModelId;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  estimatedPaidUsd: number;
}
