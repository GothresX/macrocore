import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Columns2,
  ImagePlus,
  Info,
  Loader2,
  Plus,
  Ruler,
  Scale,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  PhotoAngle,
  ProgressPhoto,
  TapeMeasurement,
  UserProfile,
  WeightEntry,
} from '../types';
import { calculateBodyComposition, computeWeightTrendSeries, toDateKey } from '../lib/metabolism';
import { compressProgressPhoto } from '../lib/photoDb';
import { MEASUREMENT_GUIDES, MeasurementGuideKey } from '../lib/measurementGuides';

interface BodyViewProps {
  profile: UserProfile;
  weights: WeightEntry[];
  tapeMeasurements: TapeMeasurement[];
  photos: ProgressPhoto[];
  activeSection: 'overview' | 'photos';
  onLogWeight: (entry: WeightEntry) => void;
  onAddTapeMeasurement: (m: Omit<TapeMeasurement, 'id'>) => void;
  onDeleteTapeMeasurement: (id: string) => void;
  onAddPhoto: (photo: ProgressPhoto) => Promise<void>;
  onDeletePhoto: (id: string) => Promise<void>;
}

const ANGLE_LABELS: Record<PhotoAngle, string> = {
  front: 'Frente',
  side: 'Perfil',
  back: 'Espalda',
};

const TAPE_FIELDS: Array<{
  key: keyof Pick<TapeMeasurement, 'waistCm' | 'neckCm' | 'chestCm' | 'armCm' | 'thighCm' | 'hipCm'>;
  label: string;
  lowerIsBetter: boolean;
}> = [
  { key: 'waistCm', label: 'Cintura', lowerIsBetter: true },
  { key: 'neckCm', label: 'Cuello', lowerIsBetter: false },
  { key: 'chestCm', label: 'Pecho', lowerIsBetter: false },
  { key: 'armCm', label: 'Brazo', lowerIsBetter: false },
  { key: 'thighCm', label: 'Muslo', lowerIsBetter: false },
  { key: 'hipCm', label: 'Cadera', lowerIsBetter: true },
];

export const BodyView: React.FC<BodyViewProps> = ({
  profile,
  weights,
  tapeMeasurements,
  photos,
  activeSection,
  onLogWeight,
  onAddTapeMeasurement,
  onDeleteTapeMeasurement,
  onAddPhoto,
  onDeletePhoto,
}) => {
  const today = toDateKey();
  const subTab = activeSection;

  // Tape form state
  const sortedTapes = useMemo(
    () => [...tapeMeasurements].sort((a, b) => b.date.localeCompare(a.date)),
    [tapeMeasurements]
  );
  const latestTape = sortedTapes[0];
  const baselineTape = sortedTapes[sortedTapes.length - 1];

  const [showTapeForm, setShowTapeForm] = useState(false);
  const [activeGuide, setActiveGuide] = useState<MeasurementGuideKey>('waistCm');
  const [tDate, setTDate] = useState(today);
  const [tWaist, setTWaist] = useState(String(latestTape?.waistCm ?? 101));
  const [tNeck, setTNeck] = useState(String(latestTape?.neckCm ?? 43));
  const [tChest, setTChest] = useState(String(latestTape?.chestCm ?? 110));
  const [tArm, setTArm] = useState(String(latestTape?.armCm ?? 36));
  const [tThigh, setTThigh] = useState(String(latestTape?.thighCm ?? 62));
  const [tHip, setTHip] = useState(String(latestTape?.hipCm ?? 105));
  const [tWeight, setTWeight] = useState(String(profile.currentWeightKg));

  // Photo capture & comparator state
  const photoCamRef = useRef<HTMLInputElement>(null);
  const photoGalRef = useRef<HTMLInputElement>(null);
  const [photoAngle, setPhotoAngle] = useState<PhotoAngle>('front');
  const [photoDate, setPhotoDate] = useState(today);
  const [photoNote, setPhotoNote] = useState('');
  const [photoSaving, setPhotoSaving] = useState(false);
  const [filterAngle, setFilterAngle] = useState<'all' | PhotoAngle>('all');
  const [compareMode, setCompareMode] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');
  const [lightboxPhoto, setLightboxPhoto] = useState<ProgressPhoto | null>(null);

  const trendSeries = useMemo(() => computeWeightTrendSeries(weights), [weights]);
  const latestWeight = useMemo(() => {
    if (weights.length > 0) {
      return [...weights].sort((a, b) => b.date.localeCompare(a.date))[0].weightKg;
    }
    return profile.currentWeightKg;
  }, [weights, profile.currentWeightKg]);

  const trendWeight =
    trendSeries.length > 0 ? trendSeries[trendSeries.length - 1].trendWeightKg : latestWeight;

  // Most recent waist & neck across tapes and weights
  const latestWaist = useMemo(() => {
    if (latestTape?.waistCm) return latestTape.waistCm;
    const withWaist = [...weights]
      .filter((w) => w.waistCm)
      .sort((a, b) => b.date.localeCompare(a.date));
    return withWaist[0]?.waistCm;
  }, [latestTape, weights]);

  const comp = useMemo(
    () =>
      calculateBodyComposition({
        sex: profile.sex,
        heightCm: profile.heightCm,
        weightKg: latestWeight,
        waistCm: latestWaist,
        neckCm: latestTape?.neckCm,
        hipCm: latestTape?.hipCm,
        fallbackBodyFatPct: profile.bodyFatPct,
      }),
    [profile, latestWeight, latestWaist, latestTape]
  );

  const filteredPhotos = useMemo(() => {
    if (filterAngle === 'all') return photos;
    return photos.filter((p) => p.angle === filterAngle);
  }, [photos, filterAngle]);

  const compareLeft = photos.find((p) => p.id === compareLeftId) ?? filteredPhotos[filteredPhotos.length - 1];
  const compareRight = photos.find((p) => p.id === compareRightId) ?? filteredPhotos[0];

  const handleSaveTape = (e: React.FormEvent) => {
    e.preventDefault();
    const parseOpt = (v: string) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 15 && n < 220 ? Number(n.toFixed(1)) : undefined;
    };
    const waist = parseOpt(tWaist);
    onAddTapeMeasurement({
      date: tDate,
      waistCm: waist,
      neckCm: parseOpt(tNeck),
      chestCm: parseOpt(tChest),
      armCm: parseOpt(tArm),
      thighCm: parseOpt(tThigh),
      hipCm: parseOpt(tHip),
    });
    const wNum = Number(tWeight);
    if (Number.isFinite(wNum) && wNum > 30 && wNum < 260) {
      onLogWeight({ date: tDate, weightKg: Number(wNum.toFixed(1)), waistCm: waist });
    }
    setShowTapeForm(false);
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoSaving(true);
    try {
      const dataUrl = await compressProgressPhoto(file);
      const newPhoto: ProgressPhoto = {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: photoDate,
        angle: photoAngle,
        dataUrl,
        weightKg: latestWeight,
        waistCm: latestWaist,
        bodyFatPct: comp?.bodyFatPct,
        note: photoNote.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      await onAddPhoto(newPhoto);
      setPhotoNote('');
    } finally {
      setPhotoSaving(false);
      e.target.value = '';
    }
  };

  // Visual gauge position for male/female body fat (8% to 35% range)
  const bfMarkerPct = comp
    ? Math.max(2, Math.min(98, ((comp.bodyFatPct - 8) / (35 - 8)) * 100))
    : 50;

  return (
    <div className="space-y-4">

      {/* ==================== SUBTAB 1: BODY FAT + TAPE MEASUREMENTS ==================== */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          {/* Body Fat & Lean Mass Scientific Card */}
          <div className="oled-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h2 className="text-sm font-semibold text-zinc-100">Composición Corporal Estimada</h2>
              </div>
              {comp && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
                  {comp.formula}
                </span>
              )}
            </div>

            {comp ? (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-black border border-zinc-900 rounded-xl p-3">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">% Grasa</div>
                    <div
                      className="text-2xl font-bold font-mono tabular-nums mt-0.5"
                      style={{ color: 'var(--accent)' }}
                    >
                      {comp.bodyFatPct}%
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">{comp.category}</div>
                  </div>
                  <div className="bg-black border border-zinc-900 rounded-xl p-3">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Masa Magra</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-zinc-100 mt-0.5">
                      {comp.leanMassKg}
                      <span className="text-[11px] font-normal text-zinc-500 ml-0.5">kg</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">Músculo / agua</div>
                  </div>
                  <div className="bg-black border border-zinc-900 rounded-xl p-3">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Masa Grasa</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-zinc-100 mt-0.5">
                      {comp.fatMassKg}
                      <span className="text-[11px] font-normal text-zinc-500 ml-0.5">kg</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">
                      Meta {comp.nextMilestonePct}%: −{comp.fatKgToNextMilestone} kg
                    </div>
                  </div>
                </div>

                {/* Visual Body Fat Zone Spectrum */}
                <div className="space-y-1.5">
                  <div className="relative h-2.5 rounded-full overflow-hidden flex bg-zinc-900">
                    <div className="h-full bg-emerald-500/70" style={{ width: '26%' }} title="Atlético (<15%)" />
                    <div className="h-full bg-cyan-500/70" style={{ width: '18%' }} title="Fitness (15–19%)" />
                    <div className="h-full bg-amber-500/70" style={{ width: '19%' }} title="Promedio (20–24%)" />
                    <div className="h-full bg-rose-500/70" style={{ width: '37%' }} title="Elevado (25%+)" />
                    <div
                      className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_8px_#fff]"
                      style={{ left: `calc(${bfMarkerPct}% - 2px)` }}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] font-mono text-zinc-500">
                    <span>8% Atlético</span>
                    <span>15% Fitness</span>
                    <span>20% Prom.</span>
                    <span>25%+ Alto</span>
                  </div>
                </div>

                {/* Waist-to-Height Ratio + Weight vs Goal */}
                <div className="pt-2 border-t border-zinc-900 flex items-center justify-between text-xs">
                  <div className="text-zinc-400">
                    Cintura / Estatura:{' '}
                    <strong className="font-mono text-zinc-100">
                      {comp.whtr !== null ? comp.whtr.toFixed(2) : '—'}
                    </strong>
                    <span className="text-[10px] text-zinc-500 ml-1">(óptimo &lt; 0.50)</span>
                  </div>
                  <div className="font-mono text-zinc-300">
                    {latestWeight.toFixed(1)} →{' '}
                    <span style={{ color: 'var(--accent)' }}>{profile.targetWeightKg} kg</span>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-zinc-500">
                Registra tu cintura y cuello abajo para calcular automáticamente tu % de grasa corporal (U.S. Navy).
              </p>
            )}
          </div>

          {/* Tape Measurements Card */}
          <div className="oled-card p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ruler className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">Medidas con Cinta Métrica</h2>
                  <p className="text-[10px] text-zinc-500">
                    {latestTape ? `Última toma: ${latestTape.date}` : 'Sin mediciones aún'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTapeForm((v) => !v)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold accent-btn flex items-center gap-1"
              >
                {showTapeForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {showTapeForm ? 'Cerrar' : 'Medir'}
              </button>
            </div>

            {showTapeForm && (
              <form
                onSubmit={handleSaveTape}
                className="bg-black border border-zinc-800 rounded-xl p-3.5 space-y-3"
              >
                {/* Compact Dynamic Scientific Measurement Guide */}
                <div
                  className="rounded-lg border px-2.5 py-2 flex items-start gap-2"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                  }}
                >
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                  <div className="text-[11px] leading-snug text-zinc-200">
                    <strong style={{ color: 'var(--accent)' }}>
                      {MEASUREMENT_GUIDES[activeGuide].title}:
                    </strong>{' '}
                    {MEASUREMENT_GUIDES[activeGuide].guide}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-zinc-500">Fecha</label>
                    <input
                      type="date"
                      value={tDate}
                      onChange={(e) => setTDate(e.target.value)}
                      className="w-full bg-[#09090B] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        className="text-[10px]"
                        style={{ color: activeGuide === 'weight' ? 'var(--accent)' : '#A1A1AA' }}
                      >
                        Peso corporal (kg)
                      </label>
                      <button
                        type="button"
                        onClick={() => setActiveGuide('weight')}
                        className="text-zinc-500 hover:text-zinc-200"
                        aria-label="Cómo pesarse"
                      >
                        <Info className="w-3 h-3" />
                      </button>
                    </div>
                    <input
                      type="number"
                      step="0.1"
                      value={tWeight}
                      onFocus={() => setActiveGuide('weight')}
                      onChange={(e) => setTWeight(e.target.value)}
                      className="w-full bg-[#09090B] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-[var(--accent)]"
                    />
                    <div className="text-[9.5px] text-zinc-500 mt-0.5 truncate">
                      {MEASUREMENT_GUIDES.weight.microCue}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'waistCm', lbl: 'Cintura (cm)', val: tWaist, set: setTWaist },
                      { key: 'neckCm', lbl: 'Cuello (cm)', val: tNeck, set: setTNeck },
                      { key: 'chestCm', lbl: 'Pecho (cm)', val: tChest, set: setTChest },
                      { key: 'armCm', lbl: 'Brazo (cm)', val: tArm, set: setTArm },
                      { key: 'thighCm', lbl: 'Muslo (cm)', val: tThigh, set: setTThigh },
                      { key: 'hipCm', lbl: 'Cadera (cm)', val: tHip, set: setTHip },
                    ] as const
                  ).map((f) => {
                    const isFocused = activeGuide === f.key;
                    return (
                      <div key={f.key}>
                        <div className="flex items-center justify-between">
                          <label
                            className="text-[10px]"
                            style={{ color: isFocused ? 'var(--accent)' : '#A1A1AA' }}
                          >
                            {f.lbl}
                          </label>
                          <button
                            type="button"
                            onClick={() => setActiveGuide(f.key)}
                            className="text-zinc-500 hover:text-zinc-200"
                            aria-label={`Cómo medir ${f.lbl}`}
                          >
                            <Info className="w-3 h-3" />
                          </button>
                        </div>
                        <input
                          type="number"
                          step="0.5"
                          value={f.val}
                          onFocus={() => setActiveGuide(f.key)}
                          onChange={(e) => f.set(e.target.value)}
                          className="w-full bg-[#09090B] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-[var(--accent)]"
                        />
                        <div className="text-[9.5px] text-zinc-500 mt-0.5 truncate">
                          {MEASUREMENT_GUIDES[f.key].microCue}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl accent-btn text-xs flex items-center justify-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  Guardar medidas y actualizar % grasa
                </button>
              </form>
            )}

            {/* Current Measurements Grid */}
            <div className="grid grid-cols-2 gap-2">
              {TAPE_FIELDS.map((field) => {
                const cur = latestTape?.[field.key];
                const base = baselineTape?.[field.key];
                const delta =
                  cur !== undefined && base !== undefined && sortedTapes.length > 1
                    ? Number((cur - base).toFixed(1))
                    : null;
                const isPositiveProgress =
                  delta !== null &&
                  ((field.lowerIsBetter && delta < 0) || (!field.lowerIsBetter && delta >= 0));
                return (
                  <div
                    key={field.key}
                    className="bg-black border border-zinc-900 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="text-xs text-zinc-300 block">{field.label}</span>
                      <span className="text-[9.5px] text-zinc-500 block truncate">
                        {MEASUREMENT_GUIDES[field.key].microCue}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-mono font-semibold tabular-nums text-zinc-100">
                        {cur !== undefined ? `${cur} cm` : '—'}
                      </span>
                      {delta !== null && delta !== 0 && (
                        <div
                          className={`text-[10px] font-mono ${
                            isPositiveProgress ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta} cm
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Historical Tape Entries */}
            {sortedTapes.length > 0 && (
              <div className="pt-2 border-t border-zinc-900 space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Historial de tomas ({sortedTapes.length})
                </div>
                {sortedTapes.slice(0, 6).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between text-[11px] font-mono text-zinc-400 bg-black/60 border border-zinc-900/80 rounded-lg px-2.5 py-2"
                  >
                    <span>
                      {t.date} · Cint {t.waistCm ?? '—'} · Pecho {t.chestCm ?? '—'} · Brazo {t.armCm ?? '—'}
                    </span>
                    <button
                      onClick={() => onDeleteTapeMeasurement(t.id)}
                      className="text-zinc-600 hover:text-rose-400 p-0.5"
                      aria-label="Eliminar medición"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Weight Summary */}
          <div className="oled-card px-4 py-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-zinc-400">
              <Scale className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>Peso actual vs. Tendencia EMA</span>
            </div>
            <div className="font-mono tabular-nums text-zinc-100">
              {latestWeight.toFixed(1)} kg{' '}
              <span className="text-zinc-500">(EMA {trendWeight.toFixed(1)} kg)</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUBTAB 2: PRIVATE PROGRESS PHOTOS ==================== */}
      {subTab === 'photos' && (
        <div className="space-y-4">
          <input
            ref={photoCamRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handlePhotoSelected(e)}
          />
          <input
            ref={photoGalRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handlePhotoSelected(e)}
          />

          {/* Add Photo Card */}
          <div className="oled-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">Registro de Fotos de Progreso</h2>
                <p className="text-[11px] text-zinc-500">
                  100% privadas en tu dispositivo (IndexedDB). Nunca salen a internet.
                </p>
              </div>
              {photos.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setCompareMode((v) => !v)}
                  className="px-2.5 py-1.5 rounded-xl border text-xs flex items-center gap-1"
                  style={
                    compareMode
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }
                      : { backgroundColor: '#000', borderColor: '#27272A', color: '#D4D4D8' }
                  }
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  Comparar
                </button>
              )}
            </div>

            <div className="bg-black border border-zinc-900 rounded-xl px-3 py-2 flex items-start gap-2 text-[11px] text-zinc-400">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              <span>{MEASUREMENT_GUIDES.photos.guide}</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(['front', 'side', 'back'] as PhotoAngle[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setPhotoAngle(a)}
                  className="py-1.5 rounded-lg text-xs font-medium border"
                  style={
                    photoAngle === a
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }
                      : { backgroundColor: '#000', borderColor: '#1E1E24', color: '#A1A1AA' }
                  }
                >
                  {ANGLE_LABELS[a]}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={photoDate}
                onChange={(e) => setPhotoDate(e.target.value)}
                className="bg-black border border-zinc-800 rounded-xl px-2.5 py-2 text-xs font-mono text-zinc-200"
              />
              <input
                type="text"
                placeholder="Nota (ej. en ayunas)"
                value={photoNote}
                onChange={(e) => setPhotoNote(e.target.value)}
                className="bg-black border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-zinc-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={photoSaving}
                onClick={() => photoCamRef.current?.click()}
                className="py-2.5 rounded-xl accent-btn text-xs flex items-center justify-center gap-1.5"
              >
                {photoSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                Tomar foto
              </button>
              <button
                type="button"
                disabled={photoSaving}
                onClick={() => photoGalRef.current?.click()}
                className="py-2.5 rounded-xl oled-card-elevated text-xs text-zinc-200 flex items-center justify-center gap-1.5"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Desde galería
              </button>
            </div>
          </div>

          {/* Before / After Comparator */}
          {compareMode && filteredPhotos.length >= 2 && compareLeft && compareRight && (
            <div className="oled-card p-4 space-y-3">
              <div className="text-xs font-semibold text-zinc-200">Comparador Antes / Después</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={compareLeft.id}
                  onChange={(e) => setCompareLeftId(e.target.value)}
                  className="bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] font-mono text-zinc-200"
                >
                  {filteredPhotos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.date} · {ANGLE_LABELS[p.angle]}
                    </option>
                  ))}
                </select>
                <select
                  value={compareRight.id}
                  onChange={(e) => setCompareRightId(e.target.value)}
                  className="bg-black border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] font-mono text-zinc-200"
                >
                  {filteredPhotos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.date} · {ANGLE_LABELS[p.angle]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[compareLeft, compareRight].map((p, idx) => (
                  <div key={`${p.id}-${idx}`} className="bg-black border border-zinc-900 rounded-xl overflow-hidden">
                    <img src={p.dataUrl} alt={p.date} className="w-full h-56 object-cover" />
                    <div className="p-2 text-[10px] font-mono text-zinc-400 space-y-0.5">
                      <div className="text-zinc-200 font-semibold">{p.date}</div>
                      <div>
                        {p.weightKg ? `${p.weightKg} kg` : '—'}
                        {p.bodyFatPct ? ` · ${p.bodyFatPct}%` : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Angle Filter */}
          <div className="flex gap-1.5">
            {(['all', 'front', 'side', 'back'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setFilterAngle(a)}
                className="px-3 py-1 rounded-full text-[11px] border"
                style={
                  filterAngle === a
                    ? {
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent)',
                      }
                    : { backgroundColor: '#09090B', borderColor: '#1E1E24', color: '#71717A' }
                }
              >
                {a === 'all' ? 'Todas' : ANGLE_LABELS[a]}
              </button>
            ))}
          </div>

          {/* Photo Grid */}
          {filteredPhotos.length === 0 ? (
            <div className="oled-card p-8 text-center text-xs text-zinc-500">
              Aún no hay fotos de progreso guardadas. Toma una foto cada 2 semanas en condiciones de luz similares (en ayunas) para ver el cambio real.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {filteredPhotos.map((p) => (
                <div
                  key={p.id}
                  className="oled-card overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(p)}
                    className="relative w-full h-44 bg-zinc-950 overflow-hidden"
                  >
                    <img src={p.dataUrl} alt={p.date} className="w-full h-full object-cover" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/80 text-[10px] text-zinc-200 border border-zinc-800">
                      {ANGLE_LABELS[p.angle]}
                    </span>
                  </button>
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-zinc-200">{p.date}</div>
                      <div className="text-[10px] font-mono text-zinc-500 truncate">
                        {p.weightKg ? `${p.weightKg} kg` : ''}
                        {p.waistCm ? ` · ${p.waistCm} cm` : ''}
                        {p.bodyFatPct ? ` · ${p.bodyFatPct}%` : ''}
                      </div>
                    </div>
                    <button
                      onClick={() => void onDeletePhoto(p.id)}
                      className="text-zinc-600 hover:text-rose-400 p-1 shrink-0"
                      aria-label="Eliminar foto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="max-w-lg w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span className="font-mono">
                {lightboxPhoto.date} · {ANGLE_LABELS[lightboxPhoto.angle]}
              </span>
              <button
                onClick={() => setLightboxPhoto(null)}
                className="w-8 h-8 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxPhoto.dataUrl}
              alt={lightboxPhoto.date}
              className="w-full max-h-[72vh] object-contain rounded-2xl border border-zinc-900"
            />
            <div className="text-xs font-mono text-zinc-400 text-center">
              {lightboxPhoto.weightKg ? `${lightboxPhoto.weightKg} kg` : ''}
              {lightboxPhoto.waistCm ? ` · Cintura ${lightboxPhoto.waistCm} cm` : ''}
              {lightboxPhoto.bodyFatPct ? ` · Grasa ${lightboxPhoto.bodyFatPct}%` : ''}
              {lightboxPhoto.note ? ` · "${lightboxPhoto.note}"` : ''}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
