'use client';

import type { FormEvent } from 'react';
import { Send, Square } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface MessageInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string) => void;
  onStop: () => void;
  isStreaming: boolean;
}

export function MessageInput({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
}: MessageInputProps) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || isStreaming) return;
    onSubmit(trimmed);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-2 border-t border-line-subtle bg-surface p-3"
    >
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
  );
}
