import { FoodItem } from '../types';

export interface BarcodeLookupResult {
  found: boolean;
  source: 'local' | 'openfoodfacts' | 'none';
  item?: Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'>;
  imageUrl?: string;
}

function toNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export async function lookupBarcode(
  barcode: string,
  localLibrary: FoodItem[]
): Promise<BarcodeLookupResult> {
  const cleaned = barcode.replace(/\D/g, '');
  if (!cleaned) return { found: false, source: 'none' };

  // 1. Check user's local personal food library first (instant, 0 network, includes custom label scans)
  const localMatch = localLibrary.find((f) => f.barcode === cleaned);
  if (localMatch) {
    return {
      found: true,
      source: 'local',
      item: {
        name: localMatch.name,
        brand: localMatch.brand,
        barcode: localMatch.barcode,
        servingSizeG: localMatch.servingSizeG,
        servingLabel: localMatch.servingLabel,
        calories: localMatch.calories,
        proteinG: localMatch.proteinG,
        carbsG: localMatch.carbsG,
        fatG: localMatch.fatG,
        fiberG: localMatch.fiberG,
        source: localMatch.source,
        favorite: localMatch.favorite,
      },
    };
  }

  // 2. Query Open Food Facts API v2 (free, no API key required)
  try {
    const fields = 'product_name,product_name_es,brands,serving_size,serving_quantity,nutriments,image_front_small_url';
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleaned)}.json?fields=${fields}`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) return { found: false, source: 'none' };
    const data = await res.json();
    if (data?.status !== 1 || !data?.product) {
      return { found: false, source: 'none' };
    }

    const p = data.product;
    const nutr = p.nutriments || {};
    const name = (p.product_name_es || p.product_name || 'Producto escaneado').trim();
    const brand = p.brands ? String(p.brands).split(',')[0].trim() : undefined;

    // Prefer per-100g normalized to serving if serving_quantity exists, or direct per-serving
    const servingQty = toNum(p.serving_quantity);
    const hasServingNutr = nutr['energy-kcal_serving'] !== undefined;
    const has100gNutr = nutr['energy-kcal_100g'] !== undefined;

    let servingSizeG = servingQty > 0 ? Math.round(servingQty) : 100;
    let servingLabel = p.serving_size ? String(p.serving_size).trim() : `${servingSizeG} g`;
    let calories = 0;
    let proteinG = 0;
    let carbsG = 0;
    let fatG = 0;
    let fiberG = 0;

    if (hasServingNutr) {
      calories = Math.round(toNum(nutr['energy-kcal_serving']));
      proteinG = Number(toNum(nutr.proteins_serving).toFixed(1));
      carbsG = Number(toNum(nutr.carbohydrates_serving).toFixed(1));
      fatG = Number(toNum(nutr.fat_serving).toFixed(1));
      fiberG = Number(toNum(nutr.fiber_serving).toFixed(1));
    } else if (has100gNutr) {
      const ratio = servingSizeG / 100;
      calories = Math.round(toNum(nutr['energy-kcal_100g']) * ratio);
      proteinG = Number((toNum(nutr.proteins_100g) * ratio).toFixed(1));
      carbsG = Number((toNum(nutr.carbohydrates_100g) * ratio).toFixed(1));
      fatG = Number((toNum(nutr.fat_100g) * ratio).toFixed(1));
      fiberG = Number((toNum(nutr.fiber_100g) * ratio).toFixed(1));
      if (!p.serving_size) servingLabel = '100 g';
    } else {
      return { found: false, source: 'none' };
    }

    return {
      found: true,
      source: 'openfoodfacts',
      imageUrl: p.image_front_small_url || undefined,
      item: {
        name,
        brand,
        barcode: cleaned,
        servingSizeG,
        servingLabel,
        calories,
        proteinG,
        carbsG,
        fatG,
        fiberG,
        source: 'barcode',
      },
    };
  } catch {
    return { found: false, source: 'none' };
  }
}

export async function searchOpenFoodFactsByText(
  query: string
): Promise<Array<Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'>>> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=10&fields=code,product_name,product_name_es,brands,serving_size,serving_quantity,nutriments`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const products = Array.isArray(data?.products) ? data.products : [];
    const results: Array<Omit<FoodItem, 'id' | 'useCount' | 'lastUsedAt'>> = [];

    for (const p of products) {
      const nutr = p.nutriments || {};
      const kcal100 = toNum(nutr['energy-kcal_100g']);
      if (kcal100 <= 0) continue;
      const name = String(p.product_name_es || p.product_name || '').trim();
      if (!name) continue;
      results.push({
        name,
        brand: p.brands ? String(p.brands).split(',')[0].trim() : undefined,
        barcode: p.code ? String(p.code) : undefined,
        servingSizeG: 100,
        servingLabel: '100 g',
        calories: Math.round(kcal100),
        proteinG: Number(toNum(nutr.proteins_100g).toFixed(1)),
        carbsG: Number(toNum(nutr.carbohydrates_100g).toFixed(1)),
        fatG: Number(toNum(nutr.fat_100g).toFixed(1)),
        fiberG: Number(toNum(nutr.fiber_100g).toFixed(1)),
        source: 'barcode',
      });
    }
    return results;
  } catch {
    return [];
  }
}
