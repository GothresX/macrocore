import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AiSettings,
  AiUsageLogEntry,
  AppState,
  GeminiModelId,
  ProgressPhoto,
  ThemeSettings,
} from '../types';
import { GEMINI_MODELS, sanitizeApiKey, testGeminiConnection } from '../lib/gemini';
import { THEME_PRESETS } from '../lib/themes';
import { exportBackupJson, exportHistoryCsv } from '../lib/storage';
import { toDateKey } from '../lib/metabolism';

interface SettingsViewProps {
  state: AppState;
  photos: ProgressPhoto[];
  onUpdateTheme: (theme: ThemeSettings) => void;
  onUpdateAiSettings: (ai: AiSettings) => void;
  onRecordAiUsage: (usage: Omit<AiUsageLogEntry, 'id' | 'timestamp' | 'date'>) => void;
  onEditPlan: () => void;
  onImportBackup: (rawText: string) => void;
  onLoadDemo: () => void;
  onResetAll: () => void;
}

function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  photos,
  onUpdateTheme,
  onUpdateAiSettings,
  onRecordAiUsage,
  onEditPlan,
  onImportBackup,
  onLoadDemo,
  onResetAll,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showKey, setShowKey] = useState(false);
  const [includeKeyInBackup, setIncludeKeyInBackup] = useState(false);
  const [includePhotosInBackup, setIncludePhotosInBackup] = useState(true);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const today = toDateKey();
  const currentMonth = today.slice(0, 7);

  const usageStats = useMemo(() => {
    const todayCalls = state.aiUsage.filter((u) => u.date === today);
    const monthCalls = state.aiUsage.filter((u) => u.date.startsWith(currentMonth));
    const totalInput = monthCalls.reduce((s, u) => s + u.inputTokens, 0);
    const totalOutput = monthCalls.reduce((s, u) => s + u.outputTokens + u.thoughtTokens, 0);
    const monthPaidEq = monthCalls.reduce((s, u) => s + u.estimatedPaidUsd, 0);
    return {
      todayCount: todayCalls.length,
      monthCount: monthCalls.length,
      totalInput,
      totalOutput,
      monthPaidEq,
    };
  }, [state.aiUsage, today, currentMonth]);

  const handleTestConnection = async () => {
    setTestingKey(true);
    setTestResult(null);
    try {
      const res = await testGeminiConnection(state.aiSettings);
      onRecordAiUsage({
        model: res.modelUsed,
        action: 'connection_test',
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        thoughtTokens: res.thoughtTokens,
        estimatedPaidUsd: res.estimatedPaidUsd,
      });
      setTestResult({
        ok: true,
        msg: res.usedFallback
          ? `Clave válida ✅ (${state.aiSettings.primaryModel} con alta demanda; respaldo ${res.modelUsed} respondió en ${res.latencyMs} ms).`
          : `Conectado a ${res.modelUsed} en ${res.latencyMs} ms.`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Falló la conexión con Gemini.',
      });
    } finally {
      setTestingKey(false);
    }
  };

  const handleExportJson = () => {
    const json = exportBackupJson(state, includeKeyInBackup, includePhotosInBackup ? photos : []);
    triggerDownload(`macrocore-backup-${today}.json`, json, 'application/json');
  };

  const handleExportCsv = () => {
    const csv = exportHistoryCsv(state.entries, state.weights, state.tapeMeasurements);
    triggerDownload(`macrocore-historial-${today}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4 pb-safe pt-2">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Ajustes y Control</h1>
        <p className="text-xs text-zinc-500">
          100% local en tu dispositivo · Sin cuentas ni servidores externos
        </p>
      </div>

      {/* ==================== 1. OLED THEME ENGINE ==================== */}
      <div className="oled-card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold text-zinc-100">Temas OLED (Base Negro #000000)</h2>
          </div>
          <span className="text-[10px] font-mono text-zinc-400 uppercase">
            {state.theme.accentHex}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {THEME_PRESETS.map((preset) => {
            const active =
              state.theme.accentHex.toLowerCase() === preset.hex.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onUpdateTheme({
                    ...state.theme,
                    presetId: preset.id,
                    accentHex: preset.hex,
                  })
                }
                className="p-3 rounded-xl border text-left flex items-center gap-3 transition-colors"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: preset.hex,
                      }
                    : { backgroundColor: '#000000', borderColor: '#1E1E24' }
                }
              >
                <span
                  className="w-5 h-5 rounded-full shrink-0 border border-white/15"
                  style={{ backgroundColor: preset.hex }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-100 truncate">{preset.name}</div>
                  <div className="text-[10px] text-zinc-500 truncate">{preset.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Custom Color Picker */}
        <div className="bg-black border border-zinc-900 rounded-xl p-3 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-zinc-200">Color de acento personalizado</div>
            <div className="text-[10px] text-zinc-500">
              Elige cualquier tono sobre el fondo negro OLED puro
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={state.theme.accentHex}
              onChange={(e) =>
                onUpdateTheme({
                  ...state.theme,
                  presetId: 'custom',
                  accentHex: e.target.value.toUpperCase(),
                })
              }
              className="w-9 h-9 rounded-lg bg-transparent border border-zinc-800 cursor-pointer"
              aria-label="Selector de color de acento"
            />
          </div>
        </div>

        <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer px-1">
          <div>
            <div>Macros en escala monocroma</div>
            <div className="text-[10px] text-zinc-500">
              Usa tu color de acento y grises en las barras de P / C / G
            </div>
          </div>
          <input
            type="checkbox"
            checked={state.theme.monochromeMacros}
            onChange={(e) =>
              onUpdateTheme({ ...state.theme, monochromeMacros: e.target.checked })
            }
            className="w-4 h-4 accent-[var(--accent)]"
          />
        </label>
      </div>

      {/* ==================== 2. GEMINI AI & BUDGET CONTROL ==================== */}
      <div className="oled-card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold text-zinc-100">Motor IA Gemini y Presupuesto</h2>
          </div>
          <span
            className="text-[10px] font-mono px-2 py-0.5 rounded-full border"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent)',
            }}
          >
            {state.aiSettings.billingMode === 'free' ? 'Free Tier ($0)' : 'Paid Tier'}
          </span>
        </div>

        {/* API Key Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs text-zinc-400 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              API Key de Google AI Studio (guardada solo aquí)
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] flex items-center gap-1 hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              Crear gratis
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={state.aiSettings.apiKey}
                onChange={(e) =>
                  onUpdateAiSettings({ ...state.aiSettings, apiKey: sanitizeApiKey(e.target.value) })
                }
                placeholder="AQ... o AIzaSy..."
                className="w-full bg-black border border-zinc-800 rounded-xl pl-3 pr-9 py-2 text-xs font-mono focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-2 text-zinc-500 hover:text-zinc-300"
                aria-label="Mostrar u ocultar clave"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              disabled={testingKey || !state.aiSettings.apiKey.trim()}
              onClick={() => void handleTestConnection()}
              className="px-3 py-2 rounded-xl border border-zinc-800 bg-zinc-950 text-xs font-medium text-zinc-200 hover:border-[var(--accent)] disabled:opacity-40"
            >
              {testingKey ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Probar'}
            </button>
          </div>
          {testResult && (
            <div
              className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                testResult.ok
                  ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-950/30 border-rose-500/30 text-rose-300'
              }`}
            >
              {testResult.msg}
            </div>
          )}
        </div>

        {/* Model Selector */}
        <div className="space-y-2">
          <label className="text-xs text-zinc-400">Modelo principal</label>
          <div className="space-y-1.5">
            {(Object.keys(GEMINI_MODELS) as GeminiModelId[]).map((id) => {
              const m = GEMINI_MODELS[id];
              const selected = state.aiSettings.primaryModel === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateAiSettings({ ...state.aiSettings, primaryModel: id })}
                  className="w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2"
                  style={
                    selected
                      ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                      : { backgroundColor: '#000000', borderColor: '#1E1E24' }
                  }
                >
                  <div>
                    <div className="text-xs font-semibold text-zinc-100">
                      {m.label}{' '}
                      <span className="font-mono text-[10px] font-normal text-zinc-400">({m.id})</span>
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">{m.tagline}</div>
                    <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                      Tarifa pago: ${m.inputPer1M}/1M in · ${m.outputPer1M}/1M out
                    </div>
                  </div>
                  {selected && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Fallback & Quality Controls */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-black border border-zinc-900 rounded-xl p-3 space-y-1.5">
            <label className="text-[10px] uppercase tracking-wider text-zinc-500">
              Nivel de Razonamiento
            </label>
            <select
              value={state.aiSettings.thinkingLevel}
              onChange={(e) =>
                onUpdateAiSettings({
                  ...state.aiSettings,
                  thinkingLevel: e.target.value as 'low' | 'medium',
                })
              }
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-zinc-200"
            >
              <option value="low">Low (Ahorro máx.)</option>
              <option value="medium">Medium (Más detalle)</option>
            </select>
          </div>
          <div className="bg-black border border-zinc-900 rounded-xl p-3 space-y-1.5">
            <label className="text-[10px] uppercase tracking-wider text-zinc-500">
              Compresión de Foto
            </label>
            <select
              value={state.aiSettings.imageMaxDim}
              onChange={(e) =>
                onUpdateAiSettings({
                  ...state.aiSettings,
                  imageMaxDim: Number(e.target.value) as 768 | 1024,
                })
              }
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-zinc-200"
            >
              <option value={768}>768 px (Mínimo tokens)</option>
              <option value={1024}>1024 px (Balanceado)</option>
            </select>
          </div>
        </div>

        <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer px-1">
          <div>
            <div>Respaldo automático (Fallback a 3.5 Flash-Lite)</div>
            <div className="text-[10px] text-zinc-500">
              Si Hydrogen llega al límite de cuota (429), reintenta automáticamente con 3.5 Flash-Lite
            </div>
          </div>
          <input
            type="checkbox"
            checked={state.aiSettings.autoFallback}
            onChange={(e) =>
              onUpdateAiSettings({ ...state.aiSettings, autoFallback: e.target.checked })
            }
            className="w-4 h-4 accent-[var(--accent)]"
          />
        </label>

        {/* Budget & Consumption Monitor */}
        <div className="bg-black border border-zinc-900 rounded-xl p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              Monitor de Consumo y Tope de Gasto
            </span>
            <select
              value={state.aiSettings.billingMode}
              onChange={(e) =>
                onUpdateAiSettings({
                  ...state.aiSettings,
                  billingMode: e.target.value as 'free' | 'paid',
                })
              }
              className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-[11px] text-zinc-200"
            >
              <option value="free">Modo Gratuito ($0)</option>
              <option value="paid">Modo API de Pago</option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-[#09090B] border border-zinc-900 rounded-lg p-2">
              <div className="text-[10px] text-zinc-500">Hoy</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-zinc-100">
                {usageStats.todayCount}/{state.aiSettings.dailyCallLimit}
              </div>
              <div className="text-[9px] text-zinc-500">llamadas</div>
            </div>
            <div className="bg-[#09090B] border border-zinc-900 rounded-lg p-2">
              <div className="text-[10px] text-zinc-500">Mes ({currentMonth})</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-zinc-100">
                {((usageStats.totalInput + usageStats.totalOutput) / 1000).toFixed(1)}k
              </div>
              <div className="text-[9px] text-zinc-500">tokens ({usageStats.monthCount} req)</div>
            </div>
            <div className="bg-[#09090B] border border-zinc-900 rounded-lg p-2">
              <div className="text-[10px] text-zinc-500">
                {state.aiSettings.billingMode === 'free' ? 'Eq. Pago' : 'Gasto Mes'}
              </div>
              <div className="text-sm font-mono font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                ${usageStats.monthPaidEq.toFixed(3)}
              </div>
              <div className="text-[9px] text-zinc-500">
                {state.aiSettings.billingMode === 'free' ? 'Real: $0.00' : `Tope $${state.aiSettings.monthlyBudgetUsd}`}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label className="text-[10px] text-zinc-500">Freno diario (llamadas)</label>
              <input
                type="number"
                min={1}
                max={200}
                value={state.aiSettings.dailyCallLimit}
                onChange={(e) =>
                  onUpdateAiSettings({
                    ...state.aiSettings,
                    dailyCallLimit: Math.max(1, Number(e.target.value) || 20),
                  })
                }
                className="w-full bg-[#09090B] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono mt-0.5"
              />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500">Tope mensual pago (USD)</label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={100}
                value={state.aiSettings.monthlyBudgetUsd}
                onChange={(e) =>
                  onUpdateAiSettings({
                    ...state.aiSettings,
                    monthlyBudgetUsd: Math.max(0.5, Number(e.target.value) || 5),
                  })
                }
                className="w-full bg-[#09090B] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono mt-0.5"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ==================== 3. LOCAL BACKUP & PORTABILITY ==================== */}
      <div className="oled-card p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <h2 className="text-sm font-semibold text-zinc-100">Respaldo Local y Migración</h2>
        </div>
        <p className="text-xs text-zinc-500">
          Todos tus datos ({state.entries.length} comidas, {state.weights.length} pesajes,{' '}
          {state.tapeMeasurements.length} mediciones de cinta y {photos.length} fotos de progreso) viven exclusivamente en este dispositivo.
        </p>

        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={includePhotosInBackup}
              onChange={(e) => setIncludePhotosInBackup(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Incluir mis fotos de progreso ({photos.length}) en el archivo JSON
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={includeKeyInBackup}
              onChange={(e) => setIncludeKeyInBackup(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Incluir mi API Key de Gemini dentro del archivo JSON exportado
          </label>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="py-2.5 px-3 rounded-xl accent-btn text-xs flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="py-2.5 px-3 rounded-xl oled-card-elevated text-xs text-zinc-100 flex items-center justify-center gap-1.5 hover:border-zinc-700"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar JSON
          </button>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="w-full py-2.5 px-3 rounded-xl bg-black border border-zinc-900 text-xs text-zinc-300 flex items-center justify-center gap-1.5 hover:border-zinc-700"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Exportar resumen diario a CSV (Excel / Sheets)
        </button>
      </div>

      {/* ==================== 4. PLAN & DATA MANAGEMENT ==================== */}
      <div className="oled-card p-4 space-y-2.5">
        <div className="flex items-center gap-2 mb-1">
          <Sliders className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <h2 className="text-sm font-semibold text-zinc-100">Plan y Datos</h2>
        </div>

        <button
          type="button"
          onClick={onEditPlan}
          className="w-full py-2.5 px-3 rounded-xl bg-black border border-zinc-800 text-xs text-zinc-200 flex items-center justify-between hover:border-zinc-600"
        >
          <span>Editar perfil biométrico / recalibrar meta</span>
          <RefreshCw className="w-3.5 h-3.5 text-zinc-400" />
        </button>

        <button
          type="button"
          onClick={onLoadDemo}
          className="w-full py-2.5 px-3 rounded-xl bg-black border border-zinc-900 text-xs text-zinc-400 flex items-center justify-between hover:border-zinc-700 hover:text-zinc-200"
        >
          <span>Cargar 21 días de datos demo (para probar gráficas/check-in)</span>
          <Database className="w-3.5 h-3.5" />
        </button>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full py-2.5 px-3 rounded-xl bg-black border border-rose-950/60 text-xs text-rose-400 flex items-center justify-between hover:border-rose-500/40"
          >
            <span>Borrar todos los datos locales y empezar de cero</span>
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ) : (
          <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/40 space-y-2">
            <div className="text-xs text-rose-200">
              ¿Seguro? Esto borrará todo tu historial en este dispositivo (haz un respaldo JSON primero).
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="flex-1 py-2 rounded-lg border border-zinc-800 text-xs text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetAll();
                }}
                className="flex-1 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Sí, borrar todo
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
