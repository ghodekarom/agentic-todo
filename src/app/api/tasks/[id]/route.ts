import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/current-user';
import { ValidationError } from '@/lib/errors';
import { handleRoute } from '@/lib/http';
import { taskService } from '@/services/task.service';
import { taskIdParamSchema, updateTaskSchema } from '@/validation/task.schema';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export const GET = handleRoute(async (_ctx, _req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = taskIdParamSchema.parse(await context.params);

  const task = await taskService.getById(userId, id);
  return NextResponse.json({ task }, { status: 200 });
});

export const PATCH = handleRoute(async (_ctx, req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = taskIdParamSchema.parse(await context.params);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ValidationError('Request body must be valid JSON');
  }

  const input = updateTaskSchema.parse(body);
  const task = await taskService.update(userId, id, input);
  return NextResponse.json({ task }, { status: 200 });
});

export const DELETE = handleRoute(async (_ctx, _req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = taskIdParamSchema.parse(await context.params);

  await taskService.delete(userId, id);
  return new NextResponse(null, { status: 204 });
});
