import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/current-user';
import { handleRoute } from '@/lib/http';
import { confirmationService } from '@/services/confirmation.service';
import { confirmationIdParamSchema } from '@/validation/confirmation.schema';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export const POST = handleRoute(async (_ctx, _req: NextRequest, context: RouteParams) => {
  const userId = getCurrentUserId();
  const { id } = confirmationIdParamSchema.parse(await context.params);

  const resolution = await confirmationService.confirm(userId, id);
  return NextResponse.json({ confirmation: resolution }, { status: 200 });
});
