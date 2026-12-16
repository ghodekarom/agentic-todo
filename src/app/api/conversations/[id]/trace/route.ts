import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/current-user';
import { handleRoute } from '@/lib/http';
import { toolCallLogService } from '@/services/tool-call-log.service';
import { conversationIdParamSchema } from '@/validation/conversation.schema';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export const GET = handleRoute(async (_ctx, _req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = conversationIdParamSchema.parse(await context.params);

  const trace = await toolCallLogService.getTraceForConversation(userId, id);
  return NextResponse.json({ trace }, { status: 200 });
});
