export type MeasurementGuideKey =
  | 'weight'
  | 'waistCm'
  | 'neckCm'
  | 'chestCm'
  | 'armCm'
  | 'thighCm'
  | 'hipCm'
  | 'photos';

export interface MeasurementGuide {
  title: string;
  microCue: string;
  guide: string;
}

/**
 * Concise, repeatable anthropometric cues (U.S. Navy BF% & MacroFactor standards)
 * so every weekly check-in compares apples to apples.
 */
export const MEASUREMENT_GUIDES: Record<MeasurementGuideKey, MeasurementGuide> = {
  weight: {
    title: 'Peso corporal',
    microCue: 'En ayunas · tras ir al baño',
    guide: 'Al despertar, en ayunas, tras ir al baño, sin ropa y siempre en la misma báscula sobre piso plano.',
  },
  waistCm: {
    title: 'Cintura (U.S. Navy)',
    microCue: 'Sobre ombligo · exhalado',
    guide: 'Cinta horizontal justo sobre el ombligo, abdomen relajado tras exhalar normal (sin hundir ni apretar piel).',
  },
  neckCm: {
    title: 'Cuello (U.S. Navy)',
    microCue: 'Bajo la nuez · relajado',
    guide: 'Justo debajo de la nuez de Adán, mirando al frente, hombros relajados y cinta pegada sin comprimir.',
  },
  chestCm: {
    title: 'Pecho',
    microCue: 'Altura pezones · exhalado',
    guide: 'Horizontal a la altura de los pezones, brazos relajados a los lados y midiendo al final de una exhalación normal.',
  },
  armCm: {
    title: 'Brazo',
    microCue: 'Pico bíceps · mismo lado',
    guide: 'Mismo brazo (ej. derecho) en el punto más ancho del bíceps; elige siempre contraído o relajado y mantén ese criterio.',
  },
  thighCm: {
    title: 'Muslo',
    microCue: 'Parte ancha · de pie',
    guide: 'De pie con peso repartido y músculo relajado, en la zona más ancha (~20 cm arriba de la rótula), misma pierna.',
  },
  hipCm: {
    title: 'Cadera',
    microCue: 'Pies juntos · parte ancha',
    guide: 'Pies juntos y glúteos relajados; cinta horizontal rodeando el punto más ancho de los glúteos sin apretar.',
  },
  photos: {
    title: 'Fotos de progreso',
    microCue: 'Misma luz, hora y distancia',
    guide: 'En ayunas por la mañana, misma luz, mismo fondo/distancia y postura relajada para comparar real.',
  },
};
