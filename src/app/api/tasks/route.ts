import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/current-user';
import { ValidationError } from '@/lib/errors';
import { handleRoute } from '@/lib/http';
import { taskService } from '@/services/task.service';
import { createTaskSchema, listTasksQuerySchema } from '@/validation/task.schema';

export const GET = handleRoute(async (_ctx, req: NextRequest) => {
  const userId = getCurrentUserId();
  const rawParams = Object.fromEntries(req.nextUrl.searchParams.entries());
  const query = listTasksQuerySchema.parse(rawParams);

  const tasks = await taskService.list(userId, query);
  return NextResponse.json({ tasks }, { status: 200 });
});

export const POST = handleRoute(async (_ctx, req: NextRequest) => {
  const userId = getCurrentUserId();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ValidationError('Request body must be valid JSON');
  }

  const input = createTaskSchema.parse(body);
  const task = await taskService.create(userId, input);
  return NextResponse.json({ task }, { status: 201 });
});
