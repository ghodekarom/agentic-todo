'use client';

import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ApiClientError } from '@/lib/api-client';
import {
  TASK_PRIORITIES,
  type CreateTaskInput,
  type TaskDTO,
  type TaskPriority,
  type UpdateTaskInput,
} from '@/validation/task.schema';

interface TaskFormBaseProps {
  onCancel?: () => void;
}

interface CreateTaskFormProps extends TaskFormBaseProps {
  mode: 'create';
  initialTask?: undefined;
  onSubmit: (input: CreateTaskInput) => Promise<void>;
}

interface EditTaskFormProps extends TaskFormBaseProps {
  mode: 'edit';
  initialTask: TaskDTO;
  onSubmit: (input: UpdateTaskInput) => Promise<void>;
}

type TaskFormProps = CreateTaskFormProps | EditTaskFormProps;

function toLocalDateTimeInput(isoString: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function TaskForm({ mode, initialTask, onSubmit, onCancel }: TaskFormProps) {
  const [expanded, setExpanded] = useState(mode === 'edit');
  const [title, setTitle] = useState(initialTask?.title ?? '');
  const [description, setDescription] = useState(initialTask?.description ?? '');
  const [dueDateLocal, setDueDateLocal] = useState(
    toLocalDateTimeInput(initialTask?.dueDate ?? null),
  );
  const [priority, setPriority] = useState<TaskPriority>(initialTask?.priority ?? 'MEDIUM');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg('Please enter a task title.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const dueIso = dueDateLocal ? new Date(dueDateLocal).toISOString() : null;
      const trimmedDesc = description.trim();

      if (mode === 'create') {
        await onSubmit({
          title: trimmedTitle,
          description: trimmedDesc ? trimmedDesc : null,
          dueDate: dueIso,
          priority,
        });
        setTitle('');
        setDescription('');
        setDueDateLocal('');
        setPriority('MEDIUM');
        setExpanded(false);
      } else {
        await onSubmit({
          title: trimmedTitle,
          description: trimmedDesc ? trimmedDesc : null,
          dueDate: dueIso,
          priority,
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Could not save task. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-line bg-surface p-3.5 shadow-[var(--elev-1)] transition-all focus-within:border-primary/60 focus-within:shadow-[var(--elev-2)]"
      aria-label={mode === 'create' ? 'Add a new task' : 'Edit task'}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor={`task-title-${mode}`} className="sr-only">
            Task title
          </label>
          <input
            id={`task-title-${mode}`}
            type="text"
            value={title}
            maxLength={200}
            placeholder="What needs to get done?"
            onFocus={() => setExpanded(true)}
            onChange={(e) => setTitle(e.target.value)}
            disabled={submitting}
            className="h-10 w-full rounded-lg border border-line bg-sunken/40 px-3.5 text-[15px] leading-[22px] text-ink placeholder:text-ink-3 transition-colors focus:border-primary focus:bg-surface"
          />
        </div>

        <div className="flex items-center justify-end gap-2">
          {mode === 'edit' && onCancel && (
            <Button variant="secondary" size="md" onClick={onCancel} disabled={submitting}>
              Cancel
            </Button>
          )}
          <Button type="submit" variant="primary" size="md" loading={submitting}>
            {mode === 'create' ? (
              <span className="inline-flex items-center gap-1">
                <Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                Add task
              </span>
            ) : (
              'Save changes'
            )}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 space-y-3 border-t border-line-subtle pt-3">
          <div>
            <label
              htmlFor={`task-desc-${mode}`}
              className="mb-1 block text-[13px] font-semibold leading-4 text-ink-2"
            >
              Notes
            </label>
            <textarea
              id={`task-desc-${mode}`}
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={submitting}
              placeholder="Optional details..."
              className="w-full rounded-lg border border-line bg-sunken/40 px-3 py-2 text-[14px] leading-[20px] text-ink placeholder:text-ink-3 transition-colors focus:border-primary focus:bg-surface"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`task-due-${mode}`}
                className="mb-1 block text-[13px] font-semibold leading-4 text-ink-2"
              >
                Due date &amp; time
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id={`task-due-${mode}`}
                  type="datetime-local"
                  value={dueDateLocal}
                  onChange={(e) => setDueDateLocal(e.target.value)}
                  disabled={submitting}
                  className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-[13px] text-ink tabular-nums"
                />
                {dueDateLocal && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDueDateLocal('')}
                    aria-label="Clear due date"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor={`task-priority-${mode}`}
                className="mb-1 block text-[13px] font-semibold leading-4 text-ink-2"
              >
                Priority
              </label>
              <select
                id={`task-priority-${mode}`}
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                disabled={submitting}
                className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-[13px] text-ink"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p === 'HIGH' ? 'High' : p === 'MEDIUM' ? 'Medium' : 'Low'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {mode === 'create' && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setExpanded(false)}>
                Collapse options
              </Button>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="mt-2 text-[13px] font-medium text-danger">
          {errorMsg}
        </p>
      )}
    </form>
  );
}
