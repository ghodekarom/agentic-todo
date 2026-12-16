import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '@/lib/errors';
import {
  conversationRepository,
  type ConversationRecord,
  type MessageRecord,
} from '@/repositories/conversation.repository';
import { conversationService } from '@/services/conversation.service';

const CONV_ID = '550e8400-e29b-41d4-a716-446655440020';

function makeConv(overrides: Partial<ConversationRecord> = {}): ConversationRecord {
  const now = new Date('2026-12-15T12:00:00.000Z');
  return {
    id: CONV_ID,
    userId: 'user-a',
    title: 'Initial title',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeMsg(overrides: Partial<MessageRecord> = {}): MessageRecord {
  return {
    id: 'msg-1',
    conversationId: CONV_ID,
    role: 'user',
    parts: [{ type: 'text', text: 'add task call mom' }],
    createdAt: new Date('2026-12-15T12:00:00.000Z'),
    ...overrides,
  };
}

describe('conversationService unit tests (FR-CONV-001 to 007)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates, lists, renames, and deletes conversations scoped by userId', async () => {
    const conv = makeConv({ title: null });
    vi.spyOn(conversationRepository, 'create').mockResolvedValue(conv);
    vi.spyOn(conversationRepository, 'findAll').mockResolvedValue([conv]);
    vi.spyOn(conversationRepository, 'updateTitle').mockResolvedValue(
      makeConv({ title: 'Renamed' }),
    );
    vi.spyOn(conversationRepository, 'delete')
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    const created = await conversationService.create('user-a');
    expect(created.id).toBe(CONV_ID);

    const list = await conversationService.list('user-a');
    expect(list).toHaveLength(1);

    const renamed = await conversationService.rename('user-a', CONV_ID, '  Renamed  ');
    expect(renamed.title).toBe('Renamed');

    await expect(conversationService.delete('user-a', CONV_ID)).resolves.toBeUndefined();
    await expect(conversationService.delete('user-b', CONV_ID)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('auto-sets conversation title from first user message text part', async () => {
    const appendSpy = vi
      .spyOn(conversationRepository, 'appendMessage')
      .mockResolvedValue(makeMsg());

    await conversationService.appendMessage('user-a', CONV_ID, 'user', [
      { type: 'text', text: '   add task call mom   ' },
    ]);

    expect(appendSpy).toHaveBeenCalledWith(
      'user-a',
      CONV_ID,
      'user',
      [{ type: 'text', text: '   add task call mom   ' }],
      'add task call mom',
    );
  });

  it('loads bounded recent UIMessages and throws NotFoundError for foreign/missing conversations', async () => {
    vi.spyOn(conversationRepository, 'findMessages')
      .mockResolvedValueOnce({
        conversation: makeConv(),
        messages: [makeMsg({ id: 'm1' }), makeMsg({ id: 'm2', role: 'assistant' })],
      })
      .mockResolvedValueOnce(null);

    const recent = await conversationService.getRecentUIMessages('user-a', CONV_ID, 30);
    expect(recent).toHaveLength(2);
    expect(recent[1]?.role).toBe('assistant');

    await expect(
      conversationService.getRecentUIMessages('user-b', CONV_ID, 30),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
