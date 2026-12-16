'use client';

import { useState } from 'react';
import { Activity, ChevronDown, ChevronRight } from 'lucide-react';
import useSWR from 'swr';
import { fetchConversationTrace, type ConversationTraceData } from '@/lib/api-client';
import { formatInTimezone } from '@/lib/dates';
import { getClientEnv } from '@/lib/env';

interface TracePanelProps {
  conversationId: string | null;
}

export function TracePanel({ conversationId }: TracePanelProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const timezone = getClientEnv().NEXT_PUBLIC_APP_TIMEZONE;

  const {
    data: trace,
    isLoading,
    error,
  } = useSWR<ConversationTraceData>(
    conversationId ? `/api/conversations/${conversationId}/trace` : null,
    fetchConversationTrace,
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (!conversationId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-[13px] text-ink-2">
        <Activity className="h-8 w-8 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
        <p className="mt-2">Start a conversation to inspect agent tool traces.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex-1 space-y-2 p-4" aria-label="Loading trace">
        {[1, 2, 3].map((row) => (
          <div key={row} className="h-12 animate-pulse rounded-md bg-sunken" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-[13px] text-danger" role="alert">
        Could not load trace logs for this conversation.
      </div>
    );
  }

  if (!trace || trace.logs.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-[13px] text-ink-2">
        <Activity className="h-8 w-8 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
        <p className="mt-2">No tool calls recorded in this conversation yet.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-label="Agent trace">
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-line-subtle bg-sunken p-3 text-center">
        <div>
          <div className="text-[18px] font-semibold text-ink tabular-nums">
            {trace.summary.totalCalls}
          </div>
          <div className="text-[12px] text-ink-3">Tool calls</div>
        </div>
        <div>
          <div className="text-[18px] font-semibold text-ink tabular-nums">
            {trace.summary.totalDurationMs} ms
          </div>
          <div className="text-[12px] text-ink-3">Tool time</div>
        </div>
        <div>
          <div className="text-[18px] font-semibold text-ink tabular-nums">
            {trace.summary.totalInputTokens + trace.summary.totalOutputTokens}
          </div>
          <div className="text-[12px] text-ink-3">
            Tokens ({trace.summary.totalInputTokens} in / {trace.summary.totalOutputTokens} out)
          </div>
        </div>
      </div>

      <ol className="space-y-3 border-l-2 border-line pl-4">
        {trace.logs.map((log) => {
          const isExpanded = expandedIds.has(log.id);
          const isSuccess = log.status === 'success';

          return (
            <li key={log.id} className="relative">
              <span
                className={[
                  'absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full',
                  isSuccess ? 'bg-success' : 'bg-danger',
                ].join(' ')}
                aria-hidden="true"
              />

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold text-ink-3 tabular-nums">
                    Step {log.stepIndex + 1}
                  </span>
                  <code className="rounded-xs bg-sunken px-1.5 py-0.5 font-mono text-[12px] text-ink">
                    {log.toolName}
                  </code>
                </div>
                <div className="flex items-center gap-2 text-[12px] text-ink-3 tabular-nums">
                  <span>{log.durationMs} ms</span>
                  <span>·</span>
                  <span>{formatInTimezone(new Date(log.createdAt), timezone)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleExpand(log.id)}
                className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-ink-2 hover:text-ink"
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>{isExpanded ? 'Hide details' : 'Show details'}</span>
              </button>

              {isExpanded && (
                <div className="mt-1.5 space-y-2 rounded-md bg-sunken p-2.5 font-mono text-[12px] leading-[17px] text-ink">
                  <div>
                    <div className="text-[11px] font-semibold text-ink-3">Arguments</div>
                    <pre className="mt-0.5 max-h-36 overflow-auto whitespace-pre-wrap break-words">
                      {JSON.stringify(log.arguments ?? {}, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-ink-3">Result</div>
                    <pre className="mt-0.5 max-h-44 overflow-auto whitespace-pre-wrap break-words">
                      {JSON.stringify(log.result, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
