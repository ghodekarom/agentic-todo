'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { Send, Square } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { getClientEnv } from '@/lib/env';
import { isSpeechRecognitionSupported, VoiceButton, type VoiceLanguage } from './VoiceButton';

interface MessageInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  voiceLanguage?: VoiceLanguage;
  onVoiceLanguageChange?: (lang: VoiceLanguage) => void;
  autoSend?: boolean;
  onAutoSendChange?: (next: boolean) => void;
}

const subscribeNoop = () => () => undefined;

export function MessageInput({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  voiceLanguage: controlledLang,
  onVoiceLanguageChange,
  autoSend: controlledAutoSend,
  onAutoSendChange,
}: MessageInputProps) {
  const clientEnv = getClientEnv();
  const voiceEnabled = clientEnv.NEXT_PUBLIC_ENABLE_VOICE;
  const [internalLang, setInternalLang] = useState<VoiceLanguage>(
    clientEnv.NEXT_PUBLIC_VOICE_DEFAULT_LANG,
  );
  const [internalAutoSend, setInternalAutoSend] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const speechSupported = useSyncExternalStore(
    subscribeNoop,
    isSpeechRecognitionSupported,
    () => false,
  );

  const language = controlledLang ?? internalLang;
  const autoSend = controlledAutoSend ?? internalAutoSend;

  const setLanguage = (next: VoiceLanguage) => {
    setInternalLang(next);
    onVoiceLanguageChange?.(next);
  };

  const setAutoSend = (next: boolean) => {
    setInternalAutoSend(next);
    onAutoSendChange?.(next);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || isStreaming) return;
    setVoiceError(null);
    onSubmit(trimmed);
  };

  const handleAutoSendTranscript = (transcript: string) => {
    const trimmed = transcript.trim();
    if (!trimmed || isStreaming) return;
    setVoiceError(null);
    onSubmit(trimmed);
  };

  return (
    <div className="border-t border-line-subtle bg-surface">
      <form onSubmit={handleSubmit} className="flex items-center gap-2 p-3 pb-2">
        <label htmlFor="agent-chat-input" className="sr-only">
          Message the agent
        </label>
        <input
          id="agent-chat-input"
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ask Todo in English or Hinglish..."
          disabled={isStreaming}
          className="h-10 flex-1 rounded-xl border border-line bg-sunken/50 px-3.5 text-[14px] text-ink placeholder:text-ink-3 transition-colors focus:border-agent focus:bg-surface disabled:bg-sunken"
        />

        {voiceEnabled && (
          <VoiceButton
            language={language}
            autoSend={autoSend}
            disabled={isStreaming}
            onTranscript={onChange}
            onAutoSend={handleAutoSendTranscript}
            onError={setVoiceError}
            onListeningChange={setListening}
          />
        )}

        {isStreaming ? (
          <Button variant="danger" size="md" onClick={onStop}>
            <Square className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Stop</span>
          </Button>
        ) : (
          <Button type="submit" variant="agent" size="md" disabled={!value.trim()}>
            <Send className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Send</span>
          </Button>
        )}
      </form>

      {voiceEnabled && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 text-[11.5px] text-ink-3">
          {!speechSupported ? (
            <span className="text-ink-3">
              Voice input unavailable in this browser (use Chrome or Edge).
            </span>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5">
                  <span>Voice:</span>
                  <select
                    aria-label="Voice recognition language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as VoiceLanguage)}
                    disabled={listening || isStreaming}
                    className="h-6 rounded-md border border-line bg-sunken/70 px-1.5 text-[11.5px] font-medium text-ink"
                  >
                    <option value="en-IN">en-IN (English)</option>
                    <option value="hi-IN">hi-IN (Hindi)</option>
                  </select>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={autoSend}
                    onChange={(e) => setAutoSend(e.target.checked)}
                    disabled={isStreaming}
                    className="h-3.5 w-3.5 rounded accent-[var(--agent)]"
                  />
                  <span>Auto-send</span>
                </label>
              </div>

              {listening && (
                <span role="status" className="font-medium text-agent">
                  Listening ({language})...
                </span>
              )}
              {!listening && voiceError && (
                <span role="alert" className="font-medium text-danger">
                  {voiceError}
                </span>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
