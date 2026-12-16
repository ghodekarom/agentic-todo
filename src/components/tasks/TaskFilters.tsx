'use client';

import { ArrowDownUp, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type {
  SortOrder,
  TaskPriority,
  TaskSortField,
  TaskStatusFilter,
} from '@/validation/task.schema';

export interface TaskFilterState {
  status: TaskStatusFilter;
  priority: TaskPriority | '';
  q: string;
  sortBy: TaskSortField;
  sortOrder: SortOrder;
}

interface TaskFiltersProps {
  filters: TaskFilterState;
  onChange: (next: TaskFilterState) => void;
}

const STATUS_OPTIONS: { value: TaskStatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'completed', label: 'Completed' },
];

export function TaskFilters({ filters, onChange }: TaskFiltersProps) {
  return (
    <section
      aria-label="Task filters"
      className="space-y-3 rounded-xl border border-line bg-surface p-3 shadow-[var(--elev-1)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter by status"
          className="inline-flex rounded-lg border border-line-subtle bg-sunken p-0.5"
        >
          {STATUS_OPTIONS.map((opt) => {
            const active = filters.status === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...filters, status: opt.value })}
                className={[
                  'rounded-md px-3 py-1.5 text-[13px] font-semibold leading-4 transition-all duration-140',
                  active ? 'bg-surface text-primary' : 'text-ink-2 hover:text-ink',
                ].join(' ')}
                style={active ? { boxShadow: 'var(--elev-1)' } : undefined}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="filter-priority" className="sr-only">
            Filter by priority
          </label>
          <select
            id="filter-priority"
            value={filters.priority}
            onChange={(e) =>
              onChange({
                ...filters,
                priority: e.target.value as TaskPriority | '',
              })
            }
            className="h-9 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink"
          >
            <option value="">All priorities</option>
            <option value="HIGH">High priority</option>
            <option value="MEDIUM">Medium priority</option>
            <option value="LOW">Low priority</option>
          </select>

          <label htmlFor="sort-by" className="sr-only">
            Sort tasks by
          </label>
          <select
            id="sort-by"
            value={filters.sortBy}
            onChange={(e) =>
              onChange({
                ...filters,
                sortBy: e.target.value as TaskSortField,
              })
            }
            className="h-9 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink"
          >
            <option value="createdAt">Sort: Created</option>
            <option value="dueDate">Sort: Due date</option>
            <option value="priority">Sort: Priority</option>
          </select>

          <Button
            variant="secondary"
            size="md"
            onClick={() =>
              onChange({
                ...filters,
                sortOrder: filters.sortOrder === 'asc' ? 'desc' : 'asc',
              })
            }
            aria-label={`Sort order: ${filters.sortOrder === 'asc' ? 'ascending' : 'descending'}`}
            title={filters.sortOrder === 'asc' ? 'Ascending' : 'Descending'}
          >
            <ArrowDownUp className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[12px] font-medium">
              {filters.sortOrder === 'asc' ? 'Asc' : 'Desc'}
            </span>
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <label htmlFor="task-search" className="sr-only">
          Search tasks
        </label>
        <input
          id="task-search"
          type="search"
          value={filters.q}
          onChange={(e) => onChange({ ...filters, q: e.target.value })}
          placeholder="Search tasks by title or notes..."
          className="h-9 w-full rounded-lg border border-line bg-sunken/40 pl-9 pr-9 text-[13px] text-ink placeholder:text-ink-3 transition-colors focus:border-primary focus:bg-surface"
        />
        {filters.q && (
          <button
            type="button"
            onClick={() => onChange({ ...filters, q: '' })}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-ink-3 hover:bg-hover hover:text-ink"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
