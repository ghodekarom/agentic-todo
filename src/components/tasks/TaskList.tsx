'use client';

import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { AlertCircle, CheckCircle2, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  buildTasksQueryString,
  completeTaskApi,
  createTaskApi,
  deleteTaskApi,
  fetchTasks,
  updateTaskApi,
} from '@/lib/api-client';
import type { CreateTaskInput, TaskDTO, UpdateTaskInput } from '@/validation/task.schema';
import { TaskFilters, type TaskFilterState } from './TaskFilters';
import { TaskForm } from './TaskForm';
import { TaskItem } from './TaskItem';

const DEFAULT_FILTERS: TaskFilterState = {
  status: 'all',
  priority: '',
  q: '',
  sortBy: 'createdAt',
  sortOrder: 'desc',
};

export function TaskList() {
  const [filters, setFilters] = useState<TaskFilterState>(DEFAULT_FILTERS);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [pendingDelete, setPendingDelete] = useState<TaskDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const swrKey = buildTasksQueryString({
    status: filters.status,
    priority: filters.priority || undefined,
    q: filters.q || undefined,
    sortBy: filters.sortBy,
    sortOrder: filters.sortOrder,
  });

  const { data: tasks, error, isLoading, mutate } = useSWR<TaskDTO[]>(swrKey, fetchTasks);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  const handleCreate = async (input: CreateTaskInput) => {
    await createTaskApi(input);
    await mutate();
    showToast('Task added');
  };

  const handleUpdate = async (id: string, input: UpdateTaskInput) => {
    await updateTaskApi(id, input);
    await mutate();
    showToast('Task updated');
  };

  const handleToggleComplete = async (task: TaskDTO) => {
    if (task.completed) {
      await updateTaskApi(task.id, { completed: false });
      await mutate();
      showToast('Task reopened');
    } else {
      await completeTaskApi(task.id);
      await mutate();
      showToast('Task completed');
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteTaskApi(pendingDelete.id);
      setPendingDelete(null);
      await mutate();
      showToast('Task deleted');
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters =
    filters.status !== 'all' || filters.priority !== '' || filters.q.trim() !== '';

  const totalCount = tasks?.length ?? 0;
  const completedCount = tasks ? tasks.filter((t) => t.completed).length : 0;
  const pendingCount = totalCount - completedCount;
  const overdueCount = tasks
    ? tasks.filter(
        (t) => !t.completed && t.dueDate !== null && new Date(t.dueDate).getTime() < nowMs,
      ).length
    : 0;
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-4">
      <TaskForm mode="create" onSubmit={handleCreate} />

      <TaskFilters filters={filters} onChange={setFilters} />

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/30 bg-danger-subtle px-4 py-3 text-[13px] text-danger"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>Could not load tasks. Check that the database is running and try again.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void mutate()}>
            Retry
          </Button>
        </div>
      )}

      {isLoading && (
        <div
          aria-label="Loading tasks"
          className="space-y-2 rounded-lg border border-line bg-surface p-3"
        >
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-3 py-2">
              <div className="h-5 w-5 animate-pulse rounded-full bg-sunken" />
              <div className="h-4 flex-1 animate-pulse rounded-sm bg-sunken" />
              <div className="h-4 w-20 animate-pulse rounded-sm bg-sunken" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && !error && tasks && tasks.length === 0 && (
        <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center shadow-[var(--elev-1)]">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-subtle text-primary">
            <ClipboardList className="h-7 w-7" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-[18px] font-semibold leading-6 text-ink">
            {hasActiveFilters ? 'No matching tasks' : 'No tasks yet'}
          </h3>
          <p className="mt-1 text-[14px] leading-[20px] text-ink-2">
            {hasActiveFilters
              ? 'Try clearing your search or status filter.'
              : 'Add your first task above or switch to Agent mode to chat.'}
          </p>
          {hasActiveFilters && (
            <div className="mt-4">
              <Button variant="secondary" onClick={() => setFilters(DEFAULT_FILTERS)}>
                Reset filters
              </Button>
            </div>
          )}
        </div>
      )}

      {!isLoading && !error && tasks && tasks.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--elev-1)]">
          <div className="border-b border-line-subtle bg-sunken/40 px-4 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-medium text-ink-2">
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span>
                  <strong className="font-semibold text-ink">{pendingCount}</strong> pending
                </span>
                {overdueCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-danger-subtle px-2 py-0.5 font-semibold text-danger">
                    {overdueCount} overdue
                  </span>
                )}
                <span>
                  <strong className="font-semibold text-ink">{completedCount}</strong> done
                </span>
              </div>
              <span className="tabular-nums text-ink-3">{completionPct}% complete</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-sunken">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>

          <ul aria-label="Task list" className="divide-y divide-line-subtle">
            {tasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                nowMs={nowMs}
                onToggleComplete={handleToggleComplete}
                onUpdate={handleUpdate}
                onRequestDelete={setPendingDelete}
              />
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete task"
        description={pendingDelete ? `Delete "${pendingDelete.title}"? This can't be undone.` : ''}
        confirmLabel="Delete task"
        cancelLabel="Cancel"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[600] flex items-center gap-2 rounded-xl border border-primary/30 bg-raised px-4 py-2.5 text-[13px] font-medium text-ink"
          style={{ boxShadow: 'var(--elev-3)' }}
        >
          <CheckCircle2 className="h-4 w-4 text-primary" strokeWidth={2} aria-hidden="true" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
