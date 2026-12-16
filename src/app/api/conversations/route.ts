import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/current-user';
import { ValidationError } from '@/lib/errors';
import { handleRoute } from '@/lib/http';
import { conversationService } from '@/services/conversation.service';
import { createConversationSchema } from '@/validation/conversation.schema';

export const GET = handleRoute(async () => {
  const userId = getCurrentUserId();
  const conversations = await conversationService.list(userId);
  return NextResponse.json({ conversations }, { status: 200 });
});

export const POST = handleRoute(async (_ctx, req: NextRequest) => {
  const userId = getCurrentUserId();

  let body: unknown = {};
  const rawText = await req.text();
  if (rawText.trim() !== '') {
    try {
      body = JSON.parse(rawText);
    } catch {
      throw new ValidationError('Request body must be valid JSON');
    }
  }

  const input = createConversationSchema.parse(body);
  const conversation = await conversationService.create(userId, input.title);
  return NextResponse.json({ conversation }, { status: 201 });
});
