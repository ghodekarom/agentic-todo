'use client';

import { ListTodo, Sparkles } from 'lucide-react';

export type AppMode = 'classic' | 'agent';

interface ModeToggleProps {
  mode: AppMode;
  onChange: (mode: AppMode) => void;
}

export function ModeToggle({ mode, onChange }: ModeToggleProps) {
  return (
    <div
      role="tablist"
      aria-label="Application mode"
      className="inline-flex items-center rounded-lg border border-line-subtle bg-sunken p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'classic'}
        onClick={() => onChange('classic')}
        className={[
          'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold leading-4 transition-all duration-140',
          mode === 'classic' ? 'bg-surface text-primary' : 'text-ink-2 hover:text-ink',
        ].join(' ')}
        style={mode === 'classic' ? { boxShadow: 'var(--elev-1)' } : undefined}
      >
        <ListTodo className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        <span>Classic</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={mode === 'agent'}
        onClick={() => onChange('agent')}
        className={[
          'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold leading-4 transition-all duration-140',
          mode === 'agent'
            ? 'bg-surface text-agent border border-agent-border'
            : 'text-ink-2 hover:text-ink border border-transparent',
        ].join(' ')}
        style={mode === 'agent' ? { boxShadow: 'var(--elev-1)' } : undefined}
      >
        <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        <span>Agent</span>
      </button>
    </div>
  );
}
