import React, { useEffect, useRef } from 'react';
import { Mic, MicOff, Square } from 'lucide-react';

interface VoiceTextComposerProps {
  label: string;
  listeningLabel?: string;
  placeholder: string;
  livePlaceholder: string;
  rows?: number;
  text: string;
  interim: string;
  isListening: boolean;
  onChangeText: (val: string) => void;
  onToggleVoice: () => void;
  onClear: () => void;
  compact?: boolean;
}

export const VoiceTextComposer: React.FC<VoiceTextComposerProps> = ({
  label,
  listeningLabel = 'Dictado continuo en vivo (es-CO)',
  placeholder,
  livePlaceholder,
  rows = 2,
  text,
  interim,
  isListening,
  onChangeText,
  onToggleVoice,
  onClear,
  compact = false,
}) => {
  const liveBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isListening && liveBoxRef.current) {
      liveBoxRef.current.scrollTop = liveBoxRef.current.scrollHeight;
    }
  }, [isListening, text, interim]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs text-zinc-400">
          {isListening ? listeningLabel : label}
        </label>
        <div className="flex items-center gap-1.5">
          {(text.trim() || interim.trim()) && (
            <button
              type="button"
              onClick={onClear}
              className="text-[11px] px-2 py-1 rounded-lg border border-zinc-800 bg-[#09090B] text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              Limpiar
            </button>
          )}
          <button
            type="button"
            onClick={onToggleVoice}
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
          <div className="px-3 py-1.5 border-b border-zinc-900 bg-black/60 flex items-center justify-between gap-2">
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
              onClick={onToggleVoice}
              className="text-[10px] text-zinc-400 hover:text-zinc-200 flex items-center gap-1 shrink-0"
              aria-label="Detener micrófono"
            >
              <MicOff className="w-3 h-3" />
              Editar
            </button>
          </div>
          <div
            ref={liveBoxRef}
            className={`px-3.5 py-2.5 ${compact ? 'min-h-[64px]' : 'min-h-[82px]'} max-h-[156px] overflow-y-auto text-[13px] leading-relaxed`}
          >
            {!text && !interim ? (
              <span className="text-zinc-500">
                {livePlaceholder}
                <span className="voice-caret" aria-hidden="true" />
              </span>
            ) : (
              <>
                {text && <span className="text-zinc-100">{text}</span>}
                {text && interim && ' '}
                {interim && (
                  <span className="italic" style={{ color: 'var(--accent)' }}>
                    {interim}
                  </span>
                )}
                <span className="voice-caret" aria-hidden="true" />
              </>
            )}
          </div>
        </div>
      ) : (
        <textarea
          rows={rows}
          value={text}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-[#09090B] border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[var(--accent)] leading-relaxed"
        />
      )}
    </div>
  );
};
