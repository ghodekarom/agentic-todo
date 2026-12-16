'use client';

import { useState } from 'react';
import { CheckCircle2, ListTodo, MessageSquare } from 'lucide-react';
import { SWRConfig } from 'swr';
import { ChatPanel } from '@/components/chat/ChatPanel';
import { TaskList } from '@/components/tasks/TaskList';
import { ModeToggle, type AppMode } from '@/components/ui/ModeToggle';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { getClientEnv } from '@/lib/env';

type MobileAgentTab = 'chat' | 'tasks';

export function AppShell() {
  const env = getClientEnv();
  const [mode, setMode] = useState<AppMode>(env.NEXT_PUBLIC_DEFAULT_MODE);
  const [mobileTab, setMobileTab] = useState<MobileAgentTab>('chat');

  const isAgent = mode === 'agent';

  return (
    <SWRConfig value={{ provider: () => new Map() }}>
      <div className="min-h-screen bg-app text-ink">
        <header className="sticky top-0 z-[100] border-b border-line-subtle bg-surface/85 backdrop-blur-md">
          <div
            className={[
              'mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6',
              isAgent ? 'max-w-[1440px]' : 'max-w-[780px]',
            ].join(' ')}
          >
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-ink-on-primary shadow-[var(--elev-1)]">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <h1 className="text-[21px] font-bold leading-7 tracking-[-0.02em] text-ink">
                  {env.NEXT_PUBLIC_APP_NAME}
                </h1>
              </div>
              <span
                className={[
                  'hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium sm:inline-flex',
                  isAgent
                    ? 'border-agent-border bg-agent-subtle text-agent'
                    : 'border-line-subtle bg-sunken text-ink-2',
                ].join(' ')}
              >
                <span
                  className={['h-1.5 w-1.5 rounded-full', isAgent ? 'bg-agent' : 'bg-primary'].join(
                    ' ',
                  )}
                  aria-hidden="true"
                />
                {mode === 'classic' ? 'Classic mode' : 'Agent mode'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <ModeToggle mode={mode} onChange={setMode} />
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main
          className={[
            'mx-auto px-4 py-6 sm:px-6',
            isAgent ? 'max-w-[1440px]' : 'max-w-[780px]',
          ].join(' ')}
        >
          {!isAgent ? (
            <TaskList />
          ) : (
            <div className="space-y-4">
              {/* Mobile tabs (< lg) per FR-UI-008 */}
              <div
                role="tablist"
                aria-label="Agent workspace panels"
                className="flex rounded-lg border border-line bg-surface p-1 lg:hidden"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'chat'}
                  onClick={() => setMobileTab('chat')}
                  className={[
                    'flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-[13px] font-semibold transition-colors',
                    mobileTab === 'chat'
                      ? 'bg-agent-subtle text-agent'
                      : 'text-ink-2 hover:text-ink',
                  ].join(' ')}
                >
                  <MessageSquare className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>Chat</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'tasks'}
                  onClick={() => setMobileTab('tasks')}
                  className={[
                    'flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-[13px] font-semibold transition-colors',
                    mobileTab === 'tasks'
                      ? 'bg-primary-subtle text-primary'
                      : 'text-ink-2 hover:text-ink',
                  ].join(' ')}
                >
                  <ListTodo className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>Tasks</span>
                </button>
              </div>

              {/* Desktop split view (lg+) / Mobile tabbed panels */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_660px] lg:items-start">
                <div className={mobileTab === 'tasks' ? 'block' : 'hidden lg:block'}>
                  <TaskList />
                </div>
                <div className={mobileTab === 'chat' ? 'block' : 'hidden lg:block'}>
                  <ChatPanel />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </SWRConfig>
  );
}
