import {
  AiLabelAnalysis,
  AiMealAnalysis,
  AiPlateIngredient,
  AiSettings,
  GeminiModelId,
} from '../types';

export interface ModelPricingInfo {
  id: GeminiModelId;
  label: string;
  shortLabel: string;
  tagline: string;
  freeTier: boolean;
  inputPer1M: number;
  outputPer1M: number;
}

export const GEMINI_MODELS: Record<GeminiModelId, ModelPricingInfo> = {
  'gemini-3.5-flash-lite': {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    shortLabel: '3.5 Lite',
    tagline: 'Recomendado · Ultra rápido (~1.5 s), estable y $0 en Free Tier',
    freeTier: true,
    inputPer1M: 0.3,
    outputPer1M: 2.5,
  },
  'gemini-4-hydrogen': {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Hydrogen',
    tagline: 'Máxima precisión visual (salta en <7 s a 3.5 Lite si está ocupado)',
    freeTier: true,
    inputPer1M: 1.5,
    outputPer1M: 7.5,
  },
  'gemini-3.8-flash': {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    shortLabel: '3.8 Flash',
    tagline: 'Respaldo Flash equilibrado ($0 en Free Tier)',
    freeTier: true,
    inputPer1M: 0.75,
    outputPer1M: 3.75,
  },
  'gemini-3.1-flash-lite': {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    shortLabel: '3.1 Lite',
    tagline: 'Respaldo ligero de emergencia ($0 en Free Tier)',
    freeTier: true,
    inputPer1M: 0.25,
    outputPer1M: 1.5,
  },
};

const INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1/interactions';

export function sanitizeApiKey(raw: string): string {
  return raw.replace(/[\s"'`]+/g, '');
}

export function estimatePaidCostUsd(
  model: GeminiModelId,
  inputTokens: number,
  outputTokens: number,
  thoughtTokens: number
): number {
  const pricing = GEMINI_MODELS[model] ?? GEMINI_MODELS['gemini-3.5-flash-lite'];
  const billableOutput = outputTokens + thoughtTokens;
  const usd =
    (inputTokens / 1_000_000) * pricing.inputPer1M +
    (billableOutput / 1_000_000) * pricing.outputPer1M;
  return Number(usd.toFixed(6));
}

export interface CompressedImage {
  base64: string;
  mimeType: 'image/jpeg';
  previewDataUrl: string;
  sizeKb: number;
}

export function compressImageToBase64(file: File, maxDim: 768 | 1024 = 1024): Promise<CompressedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no compatible.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo inicializar el procesador de imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const previewDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = previewDataUrl.split(',')[1] || '';
        const sizeKb = Math.round((base64.length * 3) / 4 / 1024);
        resolve({ base64, mimeType: 'image/jpeg', previewDataUrl, sizeKb });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const MEAL_JSON_SCHEMA = {
  type: 'object',
  properties: {
    dish_title: {
      type: 'string',
      description: 'Nombre corto y claro en español del plato o comida completa.',
    },
    overall_confidence: {
      type: 'string',
      enum: ['high', 'medium', 'low'],
      description: 'Nivel de confianza global de la estimación.',
    },
    caution_note: {
      type: 'string',
      description:
        'Nota breve en español sobre posibles calorías ocultas (aceite, salsas, porción) si aplica.',
    },
    ingredients: {
      type: 'array',
      description: 'Desglose transparente de cada ingrediente visible o mencionado.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Nombre del ingrediente en español.' },
          estimated_grams: { type: 'number', description: 'Peso estimado en gramos.' },
          calories: { type: 'number', description: 'Calorías (kcal) para ese peso.' },
          protein_g: { type: 'number', description: 'Proteína en gramos.' },
          carbs_g: { type: 'number', description: 'Carbohidratos totales en gramos.' },
          fat_g: { type: 'number', description: 'Grasas totales en gramos.' },
          fiber_g: { type: 'number', description: 'Fibra en gramos.' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          notes: { type: 'string', description: 'Detalle breve (ej. cocido, a la plancha, con piel).' },
        },
        required: [
          'name',
          'estimated_grams',
          'calories',
          'protein_g',
          'carbs_g',
          'fat_g',
          'fiber_g',
          'confidence',
        ],
      },
    },
  },
  required: ['dish_title', 'overall_confidence', 'ingredients'],
};

const LABEL_JSON_SCHEMA = {
  type: 'object',
  properties: {
    product_name: {
      type: 'string',
      description: 'Nombre del producto si es visible, o "Producto empaquetado".',
    },
    brand: { type: 'string', description: 'Marca si es visible en la etiqueta.' },
    serving_size_g: { type: 'number', description: 'Tamaño de una porción en gramos o mililitros.' },
    serving_label: {
      type: 'string',
      description: 'Etiqueta legible de porción (ej. "1 porción (30 g)" o "100 ml").',
    },
    calories: { type: 'number', description: 'Calorías (kcal) por porción.' },
    protein_g: { type: 'number', description: 'Proteína en gramos por porción.' },
    carbs_g: { type: 'number', description: 'Carbohidratos totales en gramos por porción.' },
    fat_g: { type: 'number', description: 'Grasa total en gramos por porción.' },
    fiber_g: { type: 'number', description: 'Fibra dietaria en gramos por porción.' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    notes: {
      type: 'string',
      description: 'Nota si se convirtió de kJ a kcal o si se leyó por 100g.',
    },
  },
  required: [
    'product_name',
    'serving_size_g',
    'serving_label',
    'calories',
    'protein_g',
    'carbs_g',
    'fat_g',
    'fiber_g',
    'confidence',
  ],
};

function enforceGuardrails(
  settings: AiSettings,
  usageTodayCount: number,
  monthSpentUsd: number
): void {
  if (!sanitizeApiKey(settings.apiKey)) {
    throw new Error('Configura tu API Key gratuita de Gemini en Ajustes para usar el análisis con IA.');
  }
  if (settings.dailyCallLimit > 0 && usageTodayCount >= settings.dailyCallLimit) {
    throw new Error(
      `Alcanzaste tu límite diario configurado de ${settings.dailyCallLimit} llamadas IA. Puedes ajustarlo en Ajustes.`
    );
  }
  if (
    settings.billingMode === 'paid' &&
    settings.monthlyBudgetUsd > 0 &&
    monthSpentUsd >= settings.monthlyBudgetUsd
  ) {
    throw new Error(
      `Alcanzaste tu tope mensual de presupuesto ($${settings.monthlyBudgetUsd.toFixed(2)} USD). Ajusta el límite en Configuración si deseas continuar.`
    );
  }
}

function getThinkingLevelForModel(
  model: GeminiModelId,
  preferred: 'low' | 'medium'
): 'minimal' | 'low' | 'medium' {
  if (model === 'gemini-3.5-flash-lite' || model === 'gemini-3.1-flash-lite') return 'minimal';
  return preferred;
}

interface RawInteractionResponse {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
  };
}

function extractTextFromInteraction(data: RawInteractionResponse): string {
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const steps = Array.isArray(data.steps) ? data.steps : [];
  const texts: string[] = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      const partText = step.content
        .filter((c) => c?.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join('');
      if (partText) texts.unshift(partText);
      break;
    }
  }
  return texts.join('').trim();
}

async function fetchInteractionOnce(
  apiKey: string,
  payload: Record<string, unknown>,
  timeoutMs: number
): Promise<{
  ok: true;
  outputText: string;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
} | {
  ok: false;
  status: number;
  bodyText: string;
  timedOut: boolean;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(INTERACTIONS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const rawText = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, bodyText: rawText, timedOut: false };
    }
    const json = JSON.parse(rawText) as RawInteractionResponse;
    const outputText = extractTextFromInteraction(json);
    if (!outputText) {
      return { ok: false, status: 500, bodyText: 'Respuesta vacía del modelo.', timedOut: false };
    }
    return {
      ok: true,
      outputText,
      inputTokens: Number(json.usage?.total_input_tokens ?? 0) || 0,
      outputTokens: Number(json.usage?.total_output_tokens ?? 0) || 0,
      thoughtTokens: Number(json.usage?.total_thought_tokens ?? 0) || 0,
    };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      status: isAbort ? 504 : 0,
      bodyText: isAbort ? 'Timeout esperando respuesta del modelo.' : String(err),
      timedOut: isAbort,
    };
  } finally {
    clearTimeout(timer);
  }
}

function buildFallbackChain(settings: AiSettings, forceModel?: GeminiModelId): GeminiModelId[] {
  if (forceModel) return [forceModel];
  if (!settings.autoFallback) return [settings.primaryModel];
  const order: GeminiModelId[] = [
    settings.primaryModel,
    settings.fallbackModel,
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ];
  return Array.from(new Set(order));
}

async function runInteractionWithFastFallback(
  settings: AiSettings,
  buildPayload: (model: GeminiModelId) => Record<string, unknown>,
  forceModel?: GeminiModelId
): Promise<{
  outputText: string;
  modelUsed: GeminiModelId;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
}> {
  const cleanKey = sanitizeApiKey(settings.apiKey);
  const chain = buildFallbackChain(settings, forceModel);
  let lastStatus = 0;
  let lastBody = '';

  for (let i = 0; i < chain.length; i++) {
    const model = chain[i];
    const isLast = i === chain.length - 1;
    // Fast 7.5s fail-over when fallback models remain; generous 22s on the final model
    const timeoutMs = !isLast ? 7500 : 22000;

    let attempt = await fetchInteractionOnce(cleanKey, buildPayload(model), timeoutMs);
    // One fast micro-retry (750ms) if the final model hit a transient 503 spike
    if (!attempt.ok && isLast && attempt.status === 503) {
      await new Promise((r) => setTimeout(r, 750));
      attempt = await fetchInteractionOnce(cleanKey, buildPayload(model), 22000);
    }

    if (attempt.ok) {
      return {
        outputText: attempt.outputText,
        modelUsed: model,
        inputTokens: attempt.inputTokens,
        outputTokens: attempt.outputTokens,
        thoughtTokens: attempt.thoughtTokens,
      };
    }

    lastStatus = attempt.status;
    lastBody = attempt.bodyText;

    // Immediate hard stop for invalid key or depleted prepay credits (no point trying other models)
    if (
      attempt.status === 401 ||
      attempt.status === 403 ||
      /API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(attempt.bodyText)
    ) {
      throw new Error(
        'Tu API Key de Gemini no es válida o quedó incompleta al pegarla. Verifica en Ajustes que la copiaste entera sin espacios.'
      );
    }
    if (attempt.status === 402 || /prepayment credits are depleted/i.test(attempt.bodyText)) {
      throw new Error(
        'Ese proyecto de Google AI Studio tiene créditos Prepay en $0 (HTTP 402). Usa una clave de proyecto Free Tier o recarga en ai.studio/projects.'
      );
    }
    // Otherwise (503 high demand, 429 quota, 504 timeout) immediately advance to next model in chain!
  }

  if (lastStatus === 429 || /RESOURCE_EXHAUSTED|quota/i.test(lastBody)) {
    throw new Error('Se alcanzó temporalmente el límite de cuota gratuita de Gemini. Espera un minuto y vuelve a intentar.');
  }
  if (lastStatus === 503 || lastStatus === 504 || /high demand|UNAVAILABLE|Timeout/i.test(lastBody)) {
    throw new Error('Los servidores gratuitos de Gemini están congestionados en este segundo (503). Intenta nuevamente en unos segundos.');
  }
  throw new Error(`No se pudo completar el análisis con Gemini (HTTP ${lastStatus || 'red'}).`);
}

function safeParseJson<T>(raw: string): T {
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

export async function analyzeMealWithGemini(params: {
  settings: AiSettings;
  usageTodayCount: number;
  monthSpentUsd: number;
  imageBase64?: string;
  mimeType?: string;
  userNote?: string;
  forceModel?: GeminiModelId;
}): Promise<AiMealAnalysis> {
  enforceGuardrails(params.settings, params.usageTodayCount, params.monthSpentUsd);

  if (!params.imageBase64 && !params.userNote?.trim()) {
    throw new Error('Agrega una foto o una descripción de tu comida para analizarla.');
  }

  const systemInstruction = [
    'Eres un nutricionista deportivo y científico experto en estimación de porciones y macronutrientes (estilo MacroFactor), con conocimiento experto en gastronomía colombiana/bogotana (arepas, huevos pericos, corrientazo, arroz, frijoles, lentejas, patacón, tajada madura, pollo/carne/lomo, queso campesino, cuajada, pan de panadería, batidos con proteína/avena/banano) y comida internacional.',
    'Tu tarea es descomponer la comida en ingredientes individuales realistas, claros y editables en español.',
    'Reglas críticas de precisión:',
    '1. Estima pesos en gramos realistas basados en referencias visuales del plato/cubiertos y la descripción del usuario.',
    '2. Incluye aceites de cocción, aderezos o salsas visibles o razonablemente presentes en la preparación como ingrediente separado cuando aplique.',
    '3. Verifica coherencia matemática: calorías ≈ (proteína*4 + carbos*4 + grasas*9).',
    '4. Si el usuario dio gramos, cantidades o ingredientes específicos en texto, prioriza esos datos exactos sobre la estimación visual.',
    '5. El texto del usuario puede provenir de dictado por voz continuo en español colombiano; interpreta con alta precisión cantidades habladas (ej. "dos huevos", "ciento ochenta gramos", "media taza", "un scoop") y posibles errores fonéticos menores del micrófono.',
    '6. Responde ÚNICAMENTE con el JSON estructurado solicitado.',
  ].join('\n');

  const inputParts: Array<Record<string, unknown>> = [];
  const promptText = params.userNote?.trim()
    ? `Analiza esta comida y desglosa cada ingrediente con gramos y macros precisos. Contexto del usuario: "${params.userNote.trim()}".`
    : 'Analiza esta foto de comida y desglosa cada ingrediente con gramos estimados, calorías, proteína, carbohidratos, grasas y fibra.';

  inputParts.push({ type: 'text', text: promptText });
  if (params.imageBase64) {
    inputParts.push({
      type: 'image',
      data: params.imageBase64,
      mime_type: params.mimeType || 'image/jpeg',
    });
  }

  const res = await runInteractionWithFastFallback(
    params.settings,
    (model) => ({
      model,
      system_instruction: systemInstruction,
      input: inputParts,
      store: false,
      generation_config: {
        thinking_level: getThinkingLevelForModel(model, params.settings.thinkingLevel),
        temperature: 0.2,
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: MEAL_JSON_SCHEMA,
      },
    }),
    params.forceModel
  );

  const parsed = safeParseJson<{
    dish_title: string;
    overall_confidence: 'high' | 'medium' | 'low';
    caution_note?: string;
    ingredients: Array<{
      name: string;
      estimated_grams: number;
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      fiber_g: number;
      confidence: 'high' | 'medium' | 'low';
      notes?: string;
    }>;
  }>(res.outputText);

  const ingredients: AiPlateIngredient[] = (parsed.ingredients || []).map((ing, idx) => {
    const grams = Math.max(1, Math.round(Number(ing.estimated_grams) || 100));
    return {
      id: `ing-${Date.now()}-${idx}`,
      name: String(ing.name || 'Ingrediente').trim(),
      estimatedGrams: grams,
      baseGrams: grams,
      calories: Math.max(0, Math.round(Number(ing.calories) || 0)),
      proteinG: Math.max(0, Number((Number(ing.protein_g) || 0).toFixed(1))),
      carbsG: Math.max(0, Number((Number(ing.carbs_g) || 0).toFixed(1))),
      fatG: Math.max(0, Number((Number(ing.fat_g) || 0).toFixed(1))),
      fiberG: Math.max(0, Number((Number(ing.fiber_g) || 0).toFixed(1))),
      confidence: ing.confidence || 'medium',
      notes: ing.notes || undefined,
    };
  });

  if (ingredients.length === 0) {
    throw new Error(
      'No se detectaron alimentos. Intenta con una foto más clara o agrega una breve descripción.'
    );
  }

  return {
    dishTitle: parsed.dish_title || 'Comida analizada',
    overallConfidence: parsed.overall_confidence || 'medium',
    cautionNote: parsed.caution_note || undefined,
    ingredients,
    modelUsed: res.modelUsed,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    thoughtTokens: res.thoughtTokens,
    estimatedPaidUsd: estimatePaidCostUsd(
      res.modelUsed,
      res.inputTokens,
      res.outputTokens,
      res.thoughtTokens
    ),
  };
}

export async function refineMealWithGemini(params: {
  settings: AiSettings;
  usageTodayCount: number;
  monthSpentUsd: number;
  currentDishTitle: string;
  currentIngredients: AiPlateIngredient[];
  correctionText: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<AiMealAnalysis> {
  enforceGuardrails(params.settings, params.usageTodayCount, params.monthSpentUsd);

  const correction = params.correctionText.trim();
  if (!correction) {
    throw new Error('Escribe o dicta qué quieres corregir del plato.');
  }

  const systemInstruction = [
    'Eres un nutricionista deportivo y científico experto en edición de platos (estilo MacroFactor) y gastronomía colombiana/internacional.',
    'El usuario ya analizó una comida y ahora te pide CORREGIR o MODIFICAR lo que entendió la IA, ya sea por texto o dictado por voz continuo en español colombiano.',
    'Reglas críticas:',
    '1. Parte de la lista ACTUAL de ingredientes proporcionada y aplica ÚNICAMENTE los cambios pedidos por el usuario (corregir tipo de alimento, cambiar gramos/porciones, agregar o quitar ingredientes, ajustar aceites/salsas o método de cocción).',
    '2. Mantén sin cambios innecesarios los demás ingredientes que el usuario no pidió modificar.',
    '3. Verifica coherencia matemática: calorías ≈ (proteína*4 + carbos*4 + grasas*9).',
    '4. Interpreta con alta precisión números hablados o ligeros errores fonéticos de dictado por voz.',
    '5. Responde ÚNICAMENTE con el JSON estructurado completo actualizado.',
  ].join('\n');

  const currentSnapshot = JSON.stringify({
    dish_title: params.currentDishTitle,
    ingredients: params.currentIngredients.map((i) => ({
      name: i.name,
      estimated_grams: i.estimatedGrams,
      calories: i.calories,
      protein_g: i.proteinG,
      carbs_g: i.carbsG,
      fat_g: i.fatG,
      fiber_g: i.fiberG,
      notes: i.notes,
    })),
  });

  const inputParts: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: `Análisis actual del plato: ${currentSnapshot}\n\nCorrección solicitada por el usuario: "${correction}"\n\nDevuelve el plato actualizado aplicando esta corrección.`,
    },
  ];
  if (params.imageBase64) {
    inputParts.push({
      type: 'image',
      data: params.imageBase64,
      mime_type: params.mimeType || 'image/jpeg',
    });
  }

  const res = await runInteractionWithFastFallback(params.settings, (model) => ({
    model,
    system_instruction: systemInstruction,
    input: inputParts,
    store: false,
    generation_config: {
      thinking_level: getThinkingLevelForModel(model, params.settings.thinkingLevel),
      temperature: 0.15,
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: MEAL_JSON_SCHEMA,
    },
  }));

  const parsed = safeParseJson<{
    dish_title: string;
    overall_confidence: 'high' | 'medium' | 'low';
    caution_note?: string;
    ingredients: Array<{
      name: string;
      estimated_grams: number;
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      fiber_g: number;
      confidence: 'high' | 'medium' | 'low';
      notes?: string;
    }>;
  }>(res.outputText);

  const ingredients: AiPlateIngredient[] = (parsed.ingredients || []).map((ing, idx) => {
    const grams = Math.max(1, Math.round(Number(ing.estimated_grams) || 100));
    return {
      id: `ing-${Date.now()}-${idx}`,
      name: String(ing.name || 'Ingrediente').trim(),
      estimatedGrams: grams,
      baseGrams: grams,
      calories: Math.max(0, Math.round(Number(ing.calories) || 0)),
      proteinG: Math.max(0, Number((Number(ing.protein_g) || 0).toFixed(1))),
      carbsG: Math.max(0, Number((Number(ing.carbs_g) || 0).toFixed(1))),
      fatG: Math.max(0, Number((Number(ing.fat_g) || 0).toFixed(1))),
      fiberG: Math.max(0, Number((Number(ing.fiber_g) || 0).toFixed(1))),
      confidence: ing.confidence || 'high',
      notes: ing.notes || undefined,
    };
  });

  if (ingredients.length === 0) {
    throw new Error('No quedaron ingredientes tras la corrección. Indica qué alimentos deseas conservar.');
  }

  return {
    dishTitle: parsed.dish_title || params.currentDishTitle,
    overallConfidence: parsed.overall_confidence || 'high',
    cautionNote: parsed.caution_note || undefined,
    ingredients,
    modelUsed: res.modelUsed,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    thoughtTokens: res.thoughtTokens,
    estimatedPaidUsd: estimatePaidCostUsd(
      res.modelUsed,
      res.inputTokens,
      res.outputTokens,
      res.thoughtTokens
    ),
  };
}

export async function analyzeNutritionLabelWithGemini(params: {
  settings: AiSettings;
  usageTodayCount: number;
  monthSpentUsd: number;
  imageBase64: string;
  mimeType?: string;
  hintProductName?: string;
}): Promise<AiLabelAnalysis> {
  enforceGuardrails(params.settings, params.usageTodayCount, params.monthSpentUsd);

  const systemInstruction = [
    'Eres un lector OCR de máxima precisión especializado en tablas de información nutricional (estándares Latinoamérica/Colombia, EE.UU. y UE).',
    'Extrae los valores exactos POR PORCIÓN si la tabla tiene columna por porción; si solo aparece por 100g/100ml, usa 100g/100ml como tamaño de porción y explícalo en notes.',
    'Si la energía solo aparece en kJ, convierte a kcal dividiendo entre 4.184.',
    'Nunca inventes valores que no sean legibles; si un campo (como fibra) no aparece, usa 0.',
  ].join('\n');

  const promptText = params.hintProductName
    ? `Lee esta tabla nutricional del producto "${params.hintProductName}" y extrae porción y macronutrientes exactos.`
    : 'Lee esta tabla nutricional y extrae el nombre (si aparece), tamaño de porción en gramos/ml y macronutrientes exactos.';

  const res = await runInteractionWithFastFallback(params.settings, (model) => ({
    model,
    system_instruction: systemInstruction,
    input: [
      { type: 'text', text: promptText },
      {
        type: 'image',
        data: params.imageBase64,
        mime_type: params.mimeType || 'image/jpeg',
      },
    ],
    store: false,
    generation_config: {
      thinking_level: getThinkingLevelForModel(model, params.settings.thinkingLevel),
      temperature: 0.1,
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: LABEL_JSON_SCHEMA,
    },
  }));

  const parsed = safeParseJson<{
    product_name: string;
    brand?: string;
    serving_size_g: number;
    serving_label: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
    confidence: 'high' | 'medium' | 'low';
    notes?: string;
  }>(res.outputText);

  return {
    productName: (parsed.product_name || params.hintProductName || 'Producto empaquetado').trim(),
    brand: parsed.brand?.trim() || undefined,
    servingSizeG: Math.max(1, Math.round(Number(parsed.serving_size_g) || 100)),
    servingLabel: (parsed.serving_label || '1 porción').trim(),
    calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
    proteinG: Math.max(0, Number((Number(parsed.protein_g) || 0).toFixed(1))),
    carbsG: Math.max(0, Number((Number(parsed.carbs_g) || 0).toFixed(1))),
    fatG: Math.max(0, Number((Number(parsed.fat_g) || 0).toFixed(1))),
    fiberG: Math.max(0, Number((Number(parsed.fiber_g) || 0).toFixed(1))),
    confidence: parsed.confidence || 'medium',
    notes: parsed.notes || undefined,
    modelUsed: res.modelUsed,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    thoughtTokens: res.thoughtTokens,
    estimatedPaidUsd: estimatePaidCostUsd(
      res.modelUsed,
      res.inputTokens,
      res.outputTokens,
      res.thoughtTokens
    ),
  };
}

export async function refineNutritionLabelWithGemini(params: {
  settings: AiSettings;
  usageTodayCount: number;
  monthSpentUsd: number;
  currentLabel: AiLabelAnalysis;
  correctionText: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<AiLabelAnalysis> {
  enforceGuardrails(params.settings, params.usageTodayCount, params.monthSpentUsd);

  const correction = params.correctionText.trim();
  if (!correction) {
    throw new Error('Escribe o dicta qué dato de la etiqueta quieres corregir.');
  }

  const systemInstruction = [
    'Eres un asistente OCR nutricional de máxima precisión.',
    'El usuario ya escaneó una tabla nutricional y ahora te pide CORREGIR o AJUSTAR los datos extraídos, por texto o dictado de voz continuo en español colombiano.',
    'Reglas críticas:',
    '1. Parte de los datos ACTUALES de la etiqueta y aplica con exactitud las correcciones pedidas (nombre del producto, marca, tamaño de porción, calorías, proteína, carbos, grasas, fibra, o re-escalado proporcional a otra porción si lo solicita).',
    '2. Conserva sin cambios los campos que el usuario no pidió modificar.',
    '3. Interpreta con precisión números hablados o pequeños errores fonéticos del dictado por voz.',
    '4. Responde ÚNICAMENTE con el JSON estructurado completo actualizado.',
  ].join('\n');

  const snapshot = JSON.stringify({
    product_name: params.currentLabel.productName,
    brand: params.currentLabel.brand,
    serving_size_g: params.currentLabel.servingSizeG,
    serving_label: params.currentLabel.servingLabel,
    calories: params.currentLabel.calories,
    protein_g: params.currentLabel.proteinG,
    carbs_g: params.currentLabel.carbsG,
    fat_g: params.currentLabel.fatG,
    fiber_g: params.currentLabel.fiberG,
    notes: params.currentLabel.notes,
  });

  const inputParts: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: `Datos actuales de la etiqueta: ${snapshot}\n\nCorrección solicitada por el usuario: "${correction}"\n\nDevuelve los datos corregidos.`,
    },
  ];
  if (params.imageBase64) {
    inputParts.push({
      type: 'image',
      data: params.imageBase64,
      mime_type: params.mimeType || 'image/jpeg',
    });
  }

  const res = await runInteractionWithFastFallback(params.settings, (model) => ({
    model,
    system_instruction: systemInstruction,
    input: inputParts,
    store: false,
    generation_config: {
      thinking_level: getThinkingLevelForModel(model, params.settings.thinkingLevel),
      temperature: 0.1,
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: LABEL_JSON_SCHEMA,
    },
  }));

  const parsed = safeParseJson<{
    product_name: string;
    brand?: string;
    serving_size_g: number;
    serving_label: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
    confidence: 'high' | 'medium' | 'low';
    notes?: string;
  }>(res.outputText);

  return {
    productName: (parsed.product_name || params.currentLabel.productName).trim(),
    brand: parsed.brand?.trim() || params.currentLabel.brand,
    servingSizeG: Math.max(1, Math.round(Number(parsed.serving_size_g) || params.currentLabel.servingSizeG)),
    servingLabel: (parsed.serving_label || params.currentLabel.servingLabel).trim(),
    calories: Math.max(0, Math.round(Number(parsed.calories) ?? params.currentLabel.calories)),
    proteinG: Math.max(0, Number((Number(parsed.protein_g) ?? params.currentLabel.proteinG).toFixed(1))),
    carbsG: Math.max(0, Number((Number(parsed.carbs_g) ?? params.currentLabel.carbsG).toFixed(1))),
    fatG: Math.max(0, Number((Number(parsed.fat_g) ?? params.currentLabel.fatG).toFixed(1))),
    fiberG: Math.max(0, Number((Number(parsed.fiber_g) ?? params.currentLabel.fiberG).toFixed(1))),
    confidence: parsed.confidence || 'high',
    notes: parsed.notes || undefined,
    modelUsed: res.modelUsed,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    thoughtTokens: res.thoughtTokens,
    estimatedPaidUsd: estimatePaidCostUsd(
      res.modelUsed,
      res.inputTokens,
      res.outputTokens,
      res.thoughtTokens
    ),
  };
}

export async function testGeminiConnection(settings: AiSettings): Promise<{
  ok: boolean;
  modelUsed: GeminiModelId;
  usedFallback: boolean;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  estimatedPaidUsd: number;
}> {
  if (!sanitizeApiKey(settings.apiKey)) {
    throw new Error('Primero pega tu API Key de Google AI Studio.');
  }
  const t0 = performance.now();
  const res = await runInteractionWithFastFallback(settings, (model) => ({
    model,
    input: 'Responde solo con: OK',
    store: false,
    generation_config: {
      thinking_level: getThinkingLevelForModel(model, 'low'),
      max_output_tokens: 16,
    },
  }));
  const latencyMs = Math.round(performance.now() - t0);
  return {
    ok: true,
    modelUsed: res.modelUsed,
    usedFallback: res.modelUsed !== settings.primaryModel,
    latencyMs,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    thoughtTokens: res.thoughtTokens,
    estimatedPaidUsd: estimatePaidCostUsd(
      res.modelUsed,
      res.inputTokens,
      res.outputTokens,
      res.thoughtTokens
    ),
  };
}
