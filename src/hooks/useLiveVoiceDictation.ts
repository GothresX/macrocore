import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlt {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlt;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultItem;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export function mergeTranscript(base: string, addition: string): string {
  const a = base.trim();
  const b = addition.trim();
  if (!a) return b;
  if (!b) return a;
  // Deduplicate boundary word echo emitted by Android Chrome on continuous restarts
  const aWords = a.split(/\s+/);
  const bWords = b.split(/\s+/);
  const maxOverlap = Math.min(4, aWords.length, bWords.length);
  for (let k = maxOverlap; k >= 1; k--) {
    const tail = aWords.slice(-k).join(' ').toLowerCase();
    const head = bWords.slice(0, k).join(' ').toLowerCase();
    if (tail === head) {
      const rest = bWords.slice(k).join(' ');
      return rest ? `${a} ${rest}` : a;
    }
  }
  return `${a} ${b}`;
}

export function useLiveVoiceDictation(activeScope: boolean, onError?: (msg: string) => void) {
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const keepListeningRef = useRef(false);
  const committedTextRef = useRef('');
  const sessionFinalRef = useRef('');
  const sessionInterimRef = useRef('');
  const restartTimerRef = useRef<number | null>(null);
  const consecutiveNetErrsRef = useRef(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const [text, setTextState] = useState('');
  const [interim, setInterim] = useState('');
  const [isListening, setIsListening] = useState(false);

  const setText = useCallback((next: string) => {
    setTextState(next);
    committedTextRef.current = next;
  }, []);

  const stopAndFlush = useCallback((clearAll = false): string => {
    keepListeningRef.current = false;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const fullText = clearAll
      ? ''
      : mergeTranscript(
          mergeTranscript(committedTextRef.current, sessionFinalRef.current),
          sessionInterimRef.current
        );
    committedTextRef.current = fullText;
    sessionFinalRef.current = '';
    sessionInterimRef.current = '';
    consecutiveNetErrsRef.current = 0;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop race
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterim('');
    setTextState(fullText);
    return fullText;
  }, []);

  const startRecognitionInstance = useCallback(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      keepListeningRef.current = false;
      setIsListening(false);
      onErrorRef.current?.('Tu navegador no soporta dictado por voz. Escribe el detalle manualmente.');
      return;
    }

    const recognition: SpeechRecognitionInstance = new SpeechRec();
    recognition.lang = 'es-CO';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    sessionFinalRef.current = '';
    sessionInterimRef.current = '';
    recognitionRef.current = recognition;

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      consecutiveNetErrsRef.current = 0;
      let finalText = '';
      let interimText = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const chunk = (res?.[0]?.transcript || '').trim();
        if (!chunk) continue;
        if (res.isFinal) {
          finalText = mergeTranscript(finalText, chunk);
        } else {
          interimText = mergeTranscript(interimText, chunk);
        }
      }
      sessionFinalRef.current = finalText;
      sessionInterimRef.current = interimText;
      const mergedCommitted = mergeTranscript(committedTextRef.current, finalText);
      setTextState(mergedCommitted);
      setInterim(interimText);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const code = event?.error || '';
      if (code === 'no-speech' || code === 'aborted') {
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        keepListeningRef.current = false;
        setIsListening(false);
        onErrorRef.current?.('Permiso de micrófono bloqueado. Habilita el micrófono en tu navegador para dictar.');
        return;
      }
      if (code === 'audio-capture') {
        keepListeningRef.current = false;
        setIsListening(false);
        onErrorRef.current?.('No se detectó un micrófono activo en este dispositivo.');
        return;
      }
      if (code === 'network') {
        consecutiveNetErrsRef.current += 1;
        if (consecutiveNetErrsRef.current >= 3) {
          keepListeningRef.current = false;
          setIsListening(false);
          onErrorRef.current?.('Error de red en el dictado por voz. Verifica tu conexión e intenta de nuevo.');
        }
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      const flushedSession = mergeTranscript(sessionFinalRef.current, sessionInterimRef.current);
      if (flushedSession) {
        committedTextRef.current = mergeTranscript(committedTextRef.current, flushedSession);
        setTextState(committedTextRef.current);
      }
      sessionFinalRef.current = '';
      sessionInterimRef.current = '';
      setInterim('');

      if (keepListeningRef.current) {
        const delayMs = consecutiveNetErrsRef.current > 0 ? 450 : 120;
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (keepListeningRef.current) startRecognitionInstance();
        }, delayMs);
      } else {
        setIsListening(false);
      }
    };

    try {
      recognition.start();
    } catch {
      if (keepListeningRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (keepListeningRef.current) startRecognitionInstance();
        }, 260);
      }
    }
  }, []);

  const toggle = useCallback(() => {
    if (isListening) {
      stopAndFlush(false);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      onErrorRef.current?.('Tu navegador no soporta dictado por voz. Escribe el detalle manualmente.');
      return;
    }
    committedTextRef.current = text.trim();
    sessionFinalRef.current = '';
    sessionInterimRef.current = '';
    consecutiveNetErrsRef.current = 0;
    keepListeningRef.current = true;
    setIsListening(true);
    setInterim('');
    startRecognitionInstance();
  }, [isListening, startRecognitionInstance, stopAndFlush, text]);

  const clear = useCallback(() => {
    committedTextRef.current = '';
    sessionFinalRef.current = '';
    sessionInterimRef.current = '';
    setTextState('');
    setInterim('');
    if (keepListeningRef.current) {
      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore stop race
        }
        recognitionRef.current = null;
      }
      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = null;
        if (keepListeningRef.current) startRecognitionInstance();
      }, 150);
    }
  }, [startRecognitionInstance]);

  useEffect(() => {
    if (!activeScope && (keepListeningRef.current || recognitionRef.current)) {
      stopAndFlush(false);
    }
    return () => {
      if (keepListeningRef.current || recognitionRef.current) {
        stopAndFlush(false);
      }
    };
  }, [activeScope, stopAndFlush]);

  return {
    text,
    setText,
    interim,
    combinedText: mergeTranscript(text, interim),
    isListening,
    toggle,
    stopAndFlush,
    clear,
  };
}
