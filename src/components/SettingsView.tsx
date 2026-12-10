import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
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
  MascotSettings,
  ProgressPhoto,
  ThemeSettings,
} from '../types';
import { GEMINI_MODELS, sanitizeApiKey, testGeminiConnection } from '../lib/gemini';
import { THEME_PRESETS } from '../lib/themes';
import { APP_VERSION, exportBackupJson, exportHistoryCsv } from '../lib/storage';
import { toDateKey } from '../lib/metabolism';
import { playKuramaSound, unlockKuramaAudio } from '../lib/kuramaAudio';

interface SettingsViewProps {
  state: AppState;
  photos: ProgressPhoto[];
  onUpdateTheme: (theme: ThemeSettings) => void;
  onUpdateAiSettings: (ai: AiSettings) => void;
  onUpdateMascot: (updater: (prev: MascotSettings) => MascotSettings) => void;
  onOpenKuramaHabitat: () => void;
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
  onUpdateMascot,
  onOpenKuramaHabitat,
  onRecordAiUsage,
  onEditPlan,
  onImportBackup,
  onLoadDemo,
  onResetAll,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showKey, setShowKey] = useState(false);
  const [showAdvancedAi, setShowAdvancedAi] = useState(false);
  const [includeKeyInBackup, setIncludeKeyInBackup] = useState(false);
  const [includePhotosInBackup, setIncludePhotosInBackup] = useState(true);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);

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
          ? `Clave válida ✅ (${state.aiSettings.primaryModel} ocupado; respaldo ${res.modelUsed} respondió en ${res.latencyMs} ms).`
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

  const handleCheckUpdate = async () => {
    setUpdatingApp(true);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
    } finally {
      window.location.reload();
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Ajustes</h1>
          <p className="text-xs text-zinc-500">100% local · Sincronizado con Hybrid Coach</p>
        </div>
        <span className="text-[11px] font-mono text-zinc-500 px-2 py-0.5 rounded-full bg-zinc-950 border border-zinc-900">
          {APP_VERSION}
        </span>
      </div>

      {/* ==================== 1. OLED THEME ENGINE ==================== */}
      <div className="oled-card p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold text-zinc-100">Tema OLED</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-zinc-500 uppercase">
              {state.theme.accentHex}
            </span>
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
              className="w-7 h-7 rounded-md bg-transparent border border-zinc-800 cursor-pointer"
              aria-label="Color personalizado"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {THEME_PRESETS.map((preset) => {
            const active = state.theme.accentHex.toLowerCase() === preset.hex.toLowerCase();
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
                className="p-2.5 rounded-xl border text-left flex items-center gap-2 transition-colors"
                style={
                  active
                    ? { backgroundColor: 'var(--accent-soft)', borderColor: preset.hex }
                    : { backgroundColor: '#000000', borderColor: '#1E1E24' }
                }
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0 border border-white/15"
                  style={{ backgroundColor: preset.hex }}
                />
                <span className="text-[11px] font-medium text-zinc-100 truncate">
                  {preset.name.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>

        <label className="flex items-center justify-between text-xs text-zinc-400 cursor-pointer px-0.5">
          <span>Barras de macros monocromas</span>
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

      {/* ==================== 1.5. KURAMA MASCOT CONTROLS ==================== */}
      <div className="oled-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-black border border-zinc-800 p-0.5 overflow-hidden shrink-0">
              <img
                src="./kurama-c/full.png"
                alt={state.mascot.name}
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Mascota · {state.mascot.name}
              </h2>
              <p className="text-[11px] text-zinc-500">
                Santuario Kitsune exclusivo en Hoy · conectado a Hybrid Coach
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateMascot((m) => ({ ...m, enabled: !m.enabled }))}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors"
            style={
              state.mascot.enabled
                ? {
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                    color: 'var(--accent)',
                  }
                : { backgroundColor: '#000000', borderColor: '#27272A', color: '#71717A' }
            }
          >
            {state.mascot.enabled ? 'Activa' : 'Oculta'}
          </button>
        </div>

        <div className="space-y-2">
          <div>
            <label className="text-[10px] text-zinc-500 block mb-1">Nombre</label>
            <input
              type="text"
              maxLength={18}
              value={state.mascot.name}
              onChange={(e) =>
                onUpdateMascot((m) => ({ ...m, name: e.target.value || 'Kurama' }))
              }
              className="w-full bg-black border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                unlockKuramaAudio();
                const nextOn = state.mascot.soundEnabled === false;
                onUpdateMascot((m) => ({ ...m, soundEnabled: nextOn }));
                if (nextOn) playKuramaSound('pet', true);
              }}
              className="w-full py-1.5 px-2.5 rounded-lg bg-black border border-zinc-800 text-xs text-zinc-300 flex items-center justify-between"
            >
              <span>Sonidos</span>
              <span
                className="font-mono text-[10px]"
                style={{ color: state.mascot.soundEnabled !== false ? 'var(--accent)' : '#71717A' }}
              >
                {state.mascot.soundEnabled !== false ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateMascot((m) => ({ ...m, haptics: !m.haptics }))}
              className="w-full py-1.5 px-2.5 rounded-lg bg-black border border-zinc-800 text-xs text-zinc-300 flex items-center justify-between"
            >
              <span>Vibración</span>
              <span
                className="font-mono text-[10px]"
                style={{ color: state.mascot.haptics ? 'var(--accent)' : '#71717A' }}
              >
                {state.mascot.haptics ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>

        {state.mascot.enabled && (
          <button
            type="button"
            onClick={onOpenKuramaHabitat}
            className="w-full py-2 rounded-xl bg-black border border-zinc-800 hover:border-[var(--accent)] text-xs text-zinc-200 font-medium transition-colors"
          >
            Abrir Santuario Kitsune y gags de {state.mascot.name}
          </button>
        )}
      </div>

      {/* ==================== 2. GEMINI AI (CLEAN + COLLAPSIBLE ADVANCED) ==================== */}
      <div className="oled-card p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold text-zinc-100">Motor IA Gemini</h2>
          </div>
          <span
            className="text-[10px] font-mono px-2 py-0.5 rounded-full border"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent)',
            }}
          >
            {usageStats.todayCount}/{state.aiSettings.dailyCallLimit} hoy ·{' '}
            {state.aiSettings.billingMode === 'free' ? '$0' : `$${usageStats.monthPaidEq.toFixed(2)}`}
          </span>
        </div>

        {/* API Key Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs text-zinc-400 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              API Key (se comparte con Hybrid Coach en este navegador)
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] flex items-center gap-1 hover:underline shrink-0"
              style={{ color: 'var(--accent)' }}
            >
              Crear
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={state.aiSettings.apiKey}
                onChange={(e) =>
                  onUpdateAiSettings({
                    ...state.aiSettings,
                    apiKey: sanitizeApiKey(e.target.value),
                  })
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

        {/* Clean Model Selector */}
        <div className="grid grid-cols-2 gap-2">
          {(['gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as GeminiModelId[]).map((id) => {
            const m = GEMINI_MODELS[id];
            const selected = state.aiSettings.primaryModel === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() =>
                  onUpdateAiSettings({
                    ...state.aiSettings,
                    primaryModel: id,
                    fallbackModel:
                      id === 'gemini-4-hydrogen' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen',
                  })
                }
                className="p-2.5 rounded-xl border text-left transition-colors"
                style={
                  selected
                    ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                    : { backgroundColor: '#000000', borderColor: '#1E1E24' }
                }
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-zinc-100">{m.shortLabel}</span>
                  {selected && <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  {id === 'gemini-3.5-flash-lite' ? 'Rápido ~1.5 s (Rec.)' : 'Salto rápido <7 s'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Collapsible Advanced AI & Budget Panel */}
        <button
          type="button"
          onClick={() => setShowAdvancedAi((v) => !v)}
          className="w-full pt-2 border-t border-zinc-900 flex items-center justify-between text-xs text-zinc-400 hover:text-zinc-200"
        >
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Opciones avanzadas y control de gasto
          </span>
          {showAdvancedAi ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvancedAi && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-black border border-zinc-900 rounded-xl p-2.5 space-y-1">
                <label className="text-[10px] text-zinc-500">Razonamiento</label>
                <select
                  value={state.aiSettings.thinkingLevel}
                  onChange={(e) =>
                    onUpdateAiSettings({
                      ...state.aiSettings,
                      thinkingLevel: e.target.value as 'low' | 'medium',
                    })
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-200"
                >
                  <option value="low">Low (Rápido)</option>
                  <option value="medium">Medium</option>
                </select>
              </div>
              <div className="bg-black border border-zinc-900 rounded-xl p-2.5 space-y-1">
                <label className="text-[10px] text-zinc-500">Compresión Foto</label>
                <select
                  value={state.aiSettings.imageMaxDim}
                  onChange={(e) =>
                    onUpdateAiSettings({
                      ...state.aiSettings,
                      imageMaxDim: Number(e.target.value) as 768 | 1024,
                    })
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-200"
                >
                  <option value={768}>768 px (Mín. tokens)</option>
                  <option value={1024}>1024 px (Balanceado)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer px-0.5">
              <span>Cadena automática de respaldo (3.5 / 3.8 / 3.1 / Hydrogen)</span>
              <input
                type="checkbox"
                checked={state.aiSettings.autoFallback}
                onChange={(e) =>
                  onUpdateAiSettings({ ...state.aiSettings, autoFallback: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>

            <div className="bg-black border border-zinc-900 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">
                  Mes: <strong className="font-mono text-zinc-200">{((usageStats.totalInput + usageStats.totalOutput) / 1000).toFixed(1)}k</strong> tokens ({usageStats.monthCount} req · eq. ${usageStats.monthPaidEq.toFixed(3)})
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
                  <option value="free">Free ($0)</option>
                  <option value="paid">Pago</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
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
                        dailyCallLimit: Math.max(1, Number(e.target.value) || 25),
                      })
                    }
                    className="w-full bg-[#09090B] border border-zinc-800 rounded-lg px-2 py-1 text-xs font-mono mt-0.5"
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
                    className="w-full bg-[#09090B] border border-zinc-800 rounded-lg px-2 py-1 text-xs font-mono mt-0.5"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ==================== 3. LOCAL BACKUP & PWA UPDATE ==================== */}
      <div className="oled-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <h2 className="text-sm font-semibold text-zinc-100">Respaldo y Actualización</h2>
        </div>

        <button
          type="button"
          disabled={updatingApp}
          onClick={() => void handleCheckUpdate()}
          className="w-full py-2.5 px-3 rounded-xl accent-btn text-xs flex items-center justify-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${updatingApp ? 'animate-spin' : ''}`} />
          {updatingApp ? 'Actualizando...' : `Buscar actualización de la app (${APP_VERSION})`}
        </button>

        <div className="space-y-1 pt-1">
          <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={includePhotosInBackup}
              onChange={(e) => setIncludePhotosInBackup(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Incluir fotos de progreso ({photos.length}) en el JSON
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={includeKeyInBackup}
              onChange={(e) => setIncludeKeyInBackup(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Incluir mi API Key de Gemini en el JSON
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
            className="py-2.5 px-3 rounded-xl oled-card-elevated text-xs text-zinc-100 flex items-center justify-center gap-1.5 hover:border-zinc-700"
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
          className="w-full py-2 px-3 rounded-xl bg-black border border-zinc-900 text-xs text-zinc-400 flex items-center justify-center gap-1.5 hover:text-zinc-200"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Exportar resumen a CSV
        </button>
      </div>

      {/* ==================== 4. PLAN & DATA MANAGEMENT ==================== */}
      <div className="oled-card p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <h2 className="text-sm font-semibold text-zinc-100">Plan y Perfil</h2>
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
          className="w-full py-2 px-3 rounded-xl bg-black border border-zinc-900 text-xs text-zinc-500 flex items-center justify-between hover:text-zinc-300"
        >
          <span>Cargar 21 días de datos demo</span>
          <Database className="w-3.5 h-3.5" />
        </button>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full py-2 px-3 rounded-xl bg-black border border-rose-950/50 text-xs text-rose-400 flex items-center justify-between hover:border-rose-500/40"
          >
            <span>Restaurar datos base (96.8 kg)</span>
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ) : (
          <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/40 space-y-2">
            <div className="text-xs text-rose-200">
              ¿Seguro? Borrará tus registros locales (conserva tu API Key y tema).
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
                Sí, restaurar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
