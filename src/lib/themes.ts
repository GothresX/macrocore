import { ThemeSettings } from '../types';

export interface ThemePreset {
  id: string;
  name: string;
  subtitle: string;
  hex: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: 'hybrid_red', name: 'Hybrid Red', subtitle: 'A juego con Hybrid Coach', hex: '#DC2626' },
  { id: 'cyan', name: 'Cian Clínico', subtitle: 'Precisión biométrica', hex: '#22D3EE' },
  { id: 'emerald', name: 'Esmeralda Metabólico', subtitle: 'Balance y vitalidad', hex: '#10B981' },
  { id: 'amber', name: 'Ámbar Energía', subtitle: 'Alto contraste cálido', hex: '#F59E0B' },
  { id: 'indigo', name: 'Índigo Lab', subtitle: 'Sobrio y profundo', hex: '#818CF8' },
  { id: 'titanium', name: 'Titanio Puro', subtitle: 'Monocromo minimalista', hex: '#E4E4E7' },
];

export const DEFAULT_THEME: ThemeSettings = {
  presetId: 'hybrid_red',
  accentHex: '#DC2626',
  monochromeMacros: false,
};

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 220, g: 38, b: 38 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function getRelativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function applyOledTheme(theme: ThemeSettings): void {
  const root = document.documentElement;
  const { r, g, b } = hexToRgb(theme.accentHex);
  const luminance = getRelativeLuminance(r, g, b);
  const accentFg = luminance > 0.34 ? '#000000' : '#FFFFFF';

  root.style.setProperty('--accent', theme.accentHex);
  root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
  root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, 0.14)`);
  root.style.setProperty('--accent-border', `rgba(${r}, ${g}, ${b}, 0.36)`);
  root.style.setProperty('--accent-glow', `rgba(${r}, ${g}, ${b}, 0.24)`);
  root.style.setProperty('--accent-fg', accentFg);

  if (theme.monochromeMacros) {
    root.style.setProperty('--macro-protein', theme.accentHex);
    root.style.setProperty('--macro-carbs', '#A1A1AA');
    root.style.setProperty('--macro-fat', '#52525B');
  } else {
    root.style.setProperty('--macro-protein', '#38BDF8');
    root.style.setProperty('--macro-carbs', '#FBBF24');
    root.style.setProperty('--macro-fat', '#FB7185');
  }
}
