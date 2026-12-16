'use client';

import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Loader2, Wrench, XCircle } from 'lucide-react';

export interface ToolCallCardProps {
  toolName: string;
  state: string;
  input: unknown;
  output?: unknown;
  errorText?: string;
}

interface ParsedEnvelope {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { code?: string; message?: string };
}

const TOOL_LABELS: Record<string, string> = {
  createTask: 'Create task',
  getAllTasks: 'Search tasks',
  getTaskById: 'Get task details',
  updateTask: 'Update task',
  deleteTask: 'Request task deletion',
  completeTask: 'Complete task',
  getPendingTasks: 'List pending tasks',
};

function parseEnvelope(output: unknown): ParsedEnvelope | null {
  if (!output || typeof output !== 'object') return null;
  const obj = output as Record<string, unknown>;
  if (typeof obj.ok !== 'boolean') return null;
  return {
    ok: obj.ok,
    data:
      obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : undefined,
    error:
      obj.error && typeof obj.error === 'object'
        ? (obj.error as { code?: string; message?: string })
        : undefined,
  };
}

function summarizeResult(
  toolName: string,
  state: string,
  output: unknown,
  errorText?: string,
): { status: 'running' | 'success' | 'error'; summary: string } {
  if (state === 'input-streaming' || state === 'input-available') {
    return { status: 'running', summary: 'Running...' };
  }

  if (state === 'approval-requested' || state === 'approval-responded') {
    return { status: 'running', summary: 'Awaiting confirmation...' };
  }

  if (state === 'output-error' || state === 'output-denied') {
    return { status: 'error', summary: errorText || 'Tool execution failed' };
  }

  const envelope = parseEnvelope(output);
  if (envelope) {
    if (!envelope.ok) {
      const code = envelope.error?.code ? `${envelope.error.code}: ` : '';
      return {
        status: 'error',
        summary: `${code}${envelope.error?.message ?? 'Action failed'}`,
      };
    }

    const data = envelope.data;
    if (data) {
      if (data.status === 'confirmation_required' && typeof data.title === 'string') {
        return {
          status: 'success',
          summary: `Confirmation required to delete "${data.title}"`,
        };
      }
      if (typeof data.title === 'string') {
        if (toolName === 'createTask')
          return { status: 'success', summary: `Created "${data.title}"` };
        if (toolName === 'updateTask')
          return { status: 'success', summary: `Updated "${data.title}"` };
        if (toolName === 'completeTask') {
          return { status: 'success', summary: `Completed "${data.title}"` };
        }
        return { status: 'success', summary: `Loaded "${data.title}"` };
      }
      if (typeof data.count === 'number') {
        return {
          status: 'success',
          summary: `Found ${data.count} ${data.count === 1 ? 'task' : 'tasks'}`,
        };
      }
    }

    return { status: 'success', summary: 'Completed' };
  }

  return { status: 'success', summary: 'Completed' };
}

export function ToolCallCard({ toolName, state, input, output, errorText }: ToolCallCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { status, summary } = summarizeResult(toolName, state, output, errorText);
  const label = TOOL_LABELS[toolName] ?? toolName;

  const badgeStyle =
    status === 'running'
      ? 'bg-agent-subtle text-agent border-agent-border'
      : status === 'success'
        ? 'bg-success-subtle text-success border-success/30'
        : 'bg-danger-subtle text-danger border-danger/30';

  const statusText = status === 'running' ? 'Working' : status === 'success' ? 'Done' : 'Failed';

  return (
    <div
      data-testid={`tool-call-card-${toolName}`}
      className="my-1.5 rounded-lg border border-line bg-surface p-2.5 text-[13px] leading-[18px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Wrench
            className="h-3.5 w-3.5 shrink-0 text-agent"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span className="font-semibold text-ink">{label}</span>
          <code className="rounded-xs bg-sunken px-1.5 py-0.5 font-mono text-[11.5px] text-ink-2">
            {toolName}
          </code>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-medium ${badgeStyle}`}
        >
          {status === 'running' && (
            <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} aria-hidden="true" />
          )}
          {status === 'success' && (
            <CheckCircle2 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          )}
          {status === 'error' && <XCircle className="h-3 w-3" strokeWidth={2} aria-hidden="true" />}
          <span>{statusText}</span>
        </span>
      </div>

      <p className="mt-1.5 text-[13px] text-ink-2">{summary}</p>

      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-ink-3 hover:text-ink"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        )}
        <span>{expanded ? 'Hide details' : 'Show details'}</span>
      </button>

      {expanded && (
        <div className="mt-2 space-y-2 rounded-md bg-sunken p-2.5 font-mono text-[12px] leading-[17px] text-ink">
          <div>
            <div className="text-[11px] font-semibold text-ink-3">Arguments</div>
            <pre className="mt-0.5 max-h-36 overflow-auto whitespace-pre-wrap break-words">
              {JSON.stringify(input ?? {}, null, 2)}
            </pre>
          </div>
          {output !== undefined && (
            <div>
              <div className="text-[11px] font-semibold text-ink-3">Result</div>
              <pre className="mt-0.5 max-h-44 overflow-auto whitespace-pre-wrap break-words">
                {JSON.stringify(output, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
