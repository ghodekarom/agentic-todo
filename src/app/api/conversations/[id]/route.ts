import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/current-user';
import { ValidationError } from '@/lib/errors';
import { handleRoute } from '@/lib/http';
import { conversationService } from '@/services/conversation.service';
import {
  conversationIdParamSchema,
  renameConversationSchema,
} from '@/validation/conversation.schema';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export const GET = handleRoute(async (_ctx, _req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = conversationIdParamSchema.parse(await context.params);

  const conversation = await conversationService.getWithMessages(userId, id);
  return NextResponse.json({ conversation }, { status: 200 });
});

export const PATCH = handleRoute(async (_ctx, req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = conversationIdParamSchema.parse(await context.params);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ValidationError('Request body must be valid JSON');
  }

  const input = renameConversationSchema.parse(body);
  const conversation = await conversationService.rename(userId, id, input.title);
  return NextResponse.json({ conversation }, { status: 200 });
});

export const DELETE = handleRoute(async (_ctx, _req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = conversationIdParamSchema.parse(await context.params);

  await conversationService.delete(userId, id);
  return new NextResponse(null, { status: 204 });
});
