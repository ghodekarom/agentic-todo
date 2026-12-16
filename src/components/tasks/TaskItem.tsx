'use client';

import { useState } from 'react';
import { Check, Clock, Flag, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatInTimezone } from '@/lib/dates';
import { getClientEnv } from '@/lib/env';
import type { TaskDTO, TaskPriority, UpdateTaskInput } from '@/validation/task.schema';
import { TaskForm } from './TaskForm';

interface TaskItemProps {
  task: TaskDTO;
  nowMs: number;
  onToggleComplete: (task: TaskDTO) => Promise<void>;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
  onRequestDelete: (task: TaskDTO) => void;
}

const PRIORITY_META: Record<TaskPriority, { label: string; badgeClass: string; filled: boolean }> =
  {
    HIGH: {
      label: 'High',
      badgeClass: 'bg-warning-subtle text-warning border border-warning/25',
      filled: true,
    },
    MEDIUM: {
      label: 'Medium',
      badgeClass: 'bg-primary-subtle text-primary border border-primary/20',
      filled: false,
    },
    LOW: {
      label: 'Low',
      badgeClass: 'bg-sunken text-ink-2 border border-line-subtle',
      filled: false,
    },
  };

export function TaskItem({
  task,
  nowMs,
  onToggleComplete,
  onUpdate,
  onRequestDelete,
}: TaskItemProps) {
  const [editing, setEditing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const timezone = getClientEnv().NEXT_PUBLIC_APP_TIMEZONE;

  const isOverdue =
    !task.completed && task.dueDate !== null && new Date(task.dueDate).getTime() < nowMs;

  const priorityMeta = PRIORITY_META[task.priority];

  if (editing) {
    return (
      <li className="py-2">
        <TaskForm
          mode="edit"
          initialTask={task}
          onCancel={() => setEditing(false)}
          onSubmit={async (input) => {
            await onUpdate(task.id, input);
            setEditing(false);
          }}
        />
      </li>
    );
  }

  const handleToggle = async () => {
    setToggling(true);
    try {
      await onToggleComplete(task);
    } finally {
      setToggling(false);
    }
  };

  return (
    <li
      className={[
        'group flex min-h-[52px] items-start gap-2.5 px-3.5 py-3 transition-colors duration-140 hover:bg-hover',
        isOverdue ? 'border-l-2 border-l-danger bg-danger-subtle/20' : '',
      ].join(' ')}
    >
      <button
        type="button"
        onClick={handleToggle}
        disabled={toggling}
        aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
        aria-pressed={task.completed}
        className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-2"
      >
        <span
          className={[
            'flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] transition-all duration-140',
            task.completed
              ? 'border-primary bg-primary text-ink-on-primary'
              : 'border-line-strong bg-surface text-transparent group-hover:text-ink-3',
          ].join(' ')}
        >
          <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
        </span>
      </button>

      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p
            className={[
              'line-clamp-2 text-[15px] font-medium leading-[22px]',
              task.completed ? 'text-ink-3 line-through' : 'text-ink',
            ].join(' ')}
          >
            {task.title}
          </p>

          <div className="flex flex-wrap items-center gap-2 text-[12px] leading-4">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${priorityMeta.badgeClass}`}
              title={`Priority: ${priorityMeta.label}`}
            >
              {task.priority !== 'LOW' && (
                <Flag
                  className="h-3 w-3"
                  strokeWidth={1.75}
                  fill={priorityMeta.filled ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
              )}
              <span>{priorityMeta.label}</span>
            </span>

            {task.dueDate && (
              <span
                className={[
                  'inline-flex items-center gap-1 tabular-nums',
                  isOverdue ? 'font-semibold text-danger' : 'text-ink-2',
                ].join(' ')}
              >
                {isOverdue && (
                  <Clock className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>
                  {isOverdue ? 'Overdue · ' : ''}
                  {formatInTimezone(new Date(task.dueDate), timezone)}
                </span>
              </span>
            )}
          </div>
        </div>

        {task.description && (
          <p className="mt-1 line-clamp-2 text-[13px] leading-[18px] text-ink-2">
            {task.description}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 transition-opacity duration-140 sm:opacity-65 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setEditing(true)}
          aria-label={`Edit "${task.title}"`}
          title="Edit task"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onRequestDelete(task)}
          aria-label={`Delete "${task.title}"`}
          title="Delete task"
          className="hover:text-danger"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
