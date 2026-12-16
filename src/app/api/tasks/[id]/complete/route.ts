import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/current-user';
import { handleRoute } from '@/lib/http';
import { taskService } from '@/services/task.service';
import { taskIdParamSchema } from '@/validation/task.schema';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export const POST = handleRoute(async (_ctx, _req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = taskIdParamSchema.parse(await context.params);

  const task = await taskService.complete(userId, id);
  return NextResponse.json({ task }, { status: 200 });
});
