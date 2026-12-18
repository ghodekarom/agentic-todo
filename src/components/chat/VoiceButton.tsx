'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export type VoiceLanguage = 'en-IN' | 'hi-IN';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

const subscribeNoop = () => () => undefined;

function mapSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied. Please allow mic permission in your browser.';
    case 'no-speech':
      return 'No speech detected. Please try speaking again.';
    case 'audio-capture':
      return 'No microphone was found on this device.';
    case 'network':
      return 'Speech recognition needs a network connection in this browser.';
    default:
      return 'Voice input stopped. Please try again.';
  }
}

export interface VoiceButtonProps {
  language: VoiceLanguage;
  autoSend: boolean;
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onAutoSend?: (text: string) => void;
  onError?: (message: string | null) => void;
  onListeningChange?: (listening: boolean) => void;
}

/**
 * Browser Web Speech API microphone button (FR-VOICE-001, FR-VOICE-002, FR-VOICE-004).
 */
export function VoiceButton({
  language,
  autoSend,
  disabled = false,
  onTranscript,
  onAutoSend,
  onError,
  onListeningChange,
}: VoiceButtonProps) {
  const supported = useSyncExternalStore(subscribeNoop, isSpeechRecognitionSupported, () => false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const latestCallbacksRef = useRef({
    autoSend,
    onTranscript,
    onAutoSend,
    onError,
    onListeningChange,
  });

  useEffect(() => {
    latestCallbacksRef.current = {
      autoSend,
      onTranscript,
      onAutoSend,
      onError,
      onListeningChange,
    };
  }, [autoSend, onTranscript, onAutoSend, onError, onListeningChange]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  if (!supported) {
    return (
      <Button
        variant="secondary"
        size="md"
        disabled
        aria-label="Voice input unavailable: browser does not support SpeechRecognition"
        title="Voice input is not supported in this browser. Try Chrome or Edge."
        className="px-2.5"
      >
        <MicOff className="h-4 w-4 text-ink-disabled" strokeWidth={1.5} aria-hidden="true" />
      </Button>
    );
  }

  const updateListening = (next: boolean) => {
    setListening(next);
    latestCallbacksRef.current.onListeningChange?.(next);
  };

  const handleToggle = () => {
    if (disabled) return;

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) return;

    latestCallbacksRef.current.onError?.(null);

    const recognition = new RecognitionCtor();
    recognition.lang = language;
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let combined = '';
      let hasFinal = false;

      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const alt = result?.[0];
        if (!result || !alt?.transcript) continue;
        combined += alt.transcript;
        if (result.isFinal) {
          hasFinal = true;
        }
      }

      const cleaned = combined.trim();
      if (!cleaned) return;

      latestCallbacksRef.current.onTranscript(cleaned);

      if (hasFinal && latestCallbacksRef.current.autoSend) {
        latestCallbacksRef.current.onAutoSend?.(cleaned);
        recognition.stop();
      }
    };

    recognition.onerror = (event) => {
      if (event.error !== 'aborted') {
        latestCallbacksRef.current.onError?.(mapSpeechError(event.error));
      }
      updateListening(false);
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      updateListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      updateListening(true);
    } catch {
      recognitionRef.current = null;
      updateListening(false);
      latestCallbacksRef.current.onError?.('Could not start voice input. Please try again.');
    }
  };

  return (
    <Button
      variant={listening ? 'danger' : 'secondary'}
      size="md"
      onClick={handleToggle}
      disabled={disabled}
      aria-pressed={listening}
      aria-label={listening ? 'Stop voice input' : 'Start voice input'}
      title={listening ? 'Stop listening' : `Speak (${language})`}
      className={listening ? 'px-2.5 animate-pulse' : 'px-2.5'}
    >
      {listening ? (
        <MicOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Mic className="h-4 w-4 text-agent" strokeWidth={1.75} aria-hidden="true" />
      )}
    </Button>
  );
}
