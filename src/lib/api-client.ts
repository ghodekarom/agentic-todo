import { getClientEnv } from '@/lib/env';
import type { ConversationDTO, ConversationDetailDTO } from '@/validation/conversation.schema';
import type {
  CreateTaskInput,
  ListTasksQuery,
  TaskDTO,
  UpdateTaskInput,
} from '@/validation/task.schema';

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Record<string, string[] | undefined>;
  };
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: Record<string, string[] | undefined>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string[] | undefined>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function buildUrl(path: string): string {
  const base = getClientEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
  return `${base}${path}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const data = (await response.json().catch(() => null)) as
    (T & Partial<ApiErrorPayload>) | ApiErrorPayload | null;

  if (!response.ok) {
    const err = data && 'error' in data && data.error ? data.error : null;
    throw new ApiClientError(
      response.status,
      err?.code ?? 'INTERNAL',
      err?.message ?? 'Something went wrong. Please try again.',
      err?.details,
    );
  }

  return data as T;
}

export function buildTasksQueryString(query: Partial<ListTasksQuery>): string {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.priority) params.set('priority', query.priority);
  if (query.dueBefore) params.set('dueBefore', query.dueBefore);
  if (query.dueAfter) params.set('dueAfter', query.dueAfter);
  if (query.q && query.q.trim() !== '') params.set('q', query.q.trim());
  if (query.sortBy) params.set('sortBy', query.sortBy);
  if (query.sortOrder) params.set('sortOrder', query.sortOrder);
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  const qs = params.toString();
  return qs ? `/api/tasks?${qs}` : '/api/tasks';
}

export async function fetchTasks(url: string): Promise<TaskDTO[]> {
  const data = await requestJson<{ tasks: TaskDTO[] }>(url);
  return data.tasks;
}

export async function createTaskApi(input: CreateTaskInput): Promise<TaskDTO> {
  const data = await requestJson<{ task: TaskDTO }>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.task;
}

export async function updateTaskApi(id: string, input: UpdateTaskInput): Promise<TaskDTO> {
  const data = await requestJson<{ task: TaskDTO }>(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.task;
}

export async function completeTaskApi(id: string): Promise<TaskDTO> {
  const data = await requestJson<{ task: TaskDTO }>(`/api/tasks/${id}/complete`, {
    method: 'POST',
  });
  return data.task;
}

export async function deleteTaskApi(id: string): Promise<void> {
  await requestJson<void>(`/api/tasks/${id}`, {
    method: 'DELETE',
  });
}

export async function fetchConversations(url: string): Promise<ConversationDTO[]> {
  const data = await requestJson<{ conversations: ConversationDTO[] }>(url);
  return data.conversations;
}

export async function fetchConversationDetail(url: string): Promise<ConversationDetailDTO> {
  const data = await requestJson<{ conversation: ConversationDetailDTO }>(url);
  return data.conversation;
}

export async function createConversationApi(title?: string): Promise<ConversationDTO> {
  const data = await requestJson<{ conversation: ConversationDTO }>('/api/conversations', {
    method: 'POST',
    body: JSON.stringify(title ? { title } : {}),
  });
  return data.conversation;
}

export async function renameConversationApi(id: string, title: string): Promise<ConversationDTO> {
  const data = await requestJson<{ conversation: ConversationDTO }>(`/api/conversations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
  return data.conversation;
}

export async function deleteConversationApi(id: string): Promise<void> {
  await requestJson<void>(`/api/conversations/${id}`, {
    method: 'DELETE',
  });
}

export async function confirmActionApi(id: string) {
  return requestJson<{
    confirmation: {
      confirmationId: string;
      status: 'CONFIRMED' | 'CANCELLED';
      actionType: string;
      taskId: string;
      title: string;
      summary: string;
    };
  }>(`/api/confirmations/${id}/confirm`, {
    method: 'POST',
  });
}

export async function cancelActionApi(id: string) {
  return requestJson<{
    confirmation: {
      confirmationId: string;
      status: 'CONFIRMED' | 'CANCELLED';
      actionType: string;
      taskId: string;
      title: string;
      summary: string;
    };
  }>(`/api/confirmations/${id}/cancel`, {
    method: 'POST',
  });
}

export interface TraceLogEntry {
  id: string;
  conversationId: string | null;
  messageId: string | null;
  stepIndex: number;
  toolName: string;
  arguments: unknown;
  result: unknown;
  status: string;
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  createdAt: string;
}

export interface ConversationTraceData {
  logs: TraceLogEntry[];
  summary: {
    totalCalls: number;
    totalDurationMs: number;
    totalInputTokens: number;
    totalOutputTokens: number;
  };
}

export async function fetchConversationTrace(url: string): Promise<ConversationTraceData> {
  const data = await requestJson<{ trace: ConversationTraceData }>(url);
  return data.trace;
}
