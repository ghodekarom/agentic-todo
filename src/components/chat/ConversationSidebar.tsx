'use client';

import { useState, type FormEvent } from 'react';
import { Check, MessageSquare, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { ConversationDTO } from '@/validation/conversation.schema';

interface ConversationSidebarProps {
  conversations: ConversationDTO[];
  activeId: string | null;
  loading?: boolean;
  onSelect: (id: string) => void;
  onCreate: () => Promise<void>;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function ConversationSidebar({
  conversations,
  activeId,
  loading = false,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: ConversationSidebarProps) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [pendingDelete, setPendingDelete] = useState<ConversationDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleCreate = async () => {
    setCreating(true);
    try {
      await onCreate();
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (conv: ConversationDTO) => {
    setEditingId(conv.id);
    setEditTitle(conv.title ?? '');
  };

  const handleRenameSubmit = async (e: FormEvent, id: string) => {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    await onRename(id, trimmed);
    setEditingId(null);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDelete(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <aside
      aria-label="Conversations"
      className="flex flex-col rounded-2xl border border-line bg-surface p-3 shadow-[var(--elev-1)] lg:h-[calc(100vh-120px)] lg:min-h-[540px]"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-line-subtle">
        <h2 className="text-[14px] font-semibold leading-5 text-ink">Chats</h2>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void handleCreate()}
          loading={creating}
          aria-label="New conversation"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>New</span>
        </Button>
      </div>

      <div className="mt-2 flex-1 space-y-1 overflow-y-auto">
        {loading && conversations.length === 0 && (
          <div className="space-y-1.5 py-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-8 animate-pulse rounded-md bg-sunken" />
            ))}
          </div>
        )}

        {!loading && conversations.length === 0 && (
          <p className="px-2 py-4 text-center text-[13px] text-ink-3">
            No conversations yet. Start chatting or click New.
          </p>
        )}

        {conversations.map((conv) => {
          const isActive = conv.id === activeId;
          const label = conv.title ?? 'New conversation';

          if (editingId === conv.id) {
            return (
              <form
                key={conv.id}
                onSubmit={(e) => void handleRenameSubmit(e, conv.id)}
                className="flex items-center gap-1 rounded-md bg-sunken p-1"
              >
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={200}
                  aria-label="Conversation title"
                  autoFocus
                  className="h-7 min-w-0 flex-1 rounded-sm border border-line-strong bg-surface px-2 text-[13px] text-ink"
                />
                <button
                  type="submit"
                  aria-label="Save title"
                  className="rounded-sm p-1 text-success hover:bg-hover"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  aria-label="Cancel rename"
                  className="rounded-sm p-1 text-ink-3 hover:bg-hover hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
              </form>
            );
          }

          return (
            <div
              key={conv.id}
              className={[
                'group flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] leading-4 transition-colors',
                isActive
                  ? 'bg-agent-subtle text-agent font-semibold'
                  : 'text-ink-2 hover:bg-hover hover:text-ink',
              ].join(' ')}
            >
              <button
                type="button"
                onClick={() => onSelect(conv.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <MessageSquare
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </button>

              <div className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100">
                <button
                  type="button"
                  onClick={() => startEdit(conv)}
                  aria-label={`Rename "${label}"`}
                  title="Rename"
                  className="rounded-sm p-1 text-ink-3 hover:bg-surface hover:text-ink"
                >
                  <Pencil className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDelete(conv)}
                  aria-label={`Delete "${label}"`}
                  title="Delete"
                  className="rounded-sm p-1 text-ink-3 hover:bg-surface hover:text-danger"
                >
                  <Trash2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete conversation"
        description={
          pendingDelete
            ? `Delete "${pendingDelete.title ?? 'New conversation'}"? This removes its message history.`
            : ''
        }
        confirmLabel="Delete conversation"
        cancelLabel="Cancel"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />
    </aside>
  );
}
