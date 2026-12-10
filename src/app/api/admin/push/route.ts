import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { requireAdminApi } from '@/lib/admin-guard';
import {
  getOrCreateVapidKeys,
  getPushDiagnostics,
  getPushSubscriptionsCount,
  removePushSubscription,
  savePushSubscription,
} from '@/lib/web-push';

const subscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(10),
    auth: z.string().min(6),
  }),
  deviceLabel: z.string().max(120).optional(),
});

export async function GET() {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const [vapid, subscribedCount, diag] = await Promise.all([
    getOrCreateVapidKeys(),
    getPushSubscriptionsCount(),
    getPushDiagnostics(),
  ]);

  return NextResponse.json({
    publicKey: vapid.publicKey,
    subscribedCount,
    devices: diag.devices,
    lastStatus: diag.lastStatus,
  });
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  const { session, errorResponse } = await requireAdminApi();
  if (errorResponse || !session) return errorResponse!;

  const body = await req.json().catch(() => null);
  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dữ liệu đăng ký Web Push không hợp lệ.' },
      { status: 400 }
    );
  }

  await savePushSubscription({
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    username: session.username,
    deviceLabel: parsed.data.deviceLabel,
    userAgent: req.headers.get('user-agent') || undefined,
  });

  const subscribedCount = await getPushSubscriptionsCount();
  return NextResponse.json({ ok: true, subscribedCount });
}

export async function DELETE(req: NextRequest) {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const body = await req.json().catch(() => ({}));
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
  if (!endpoint) {
    return NextResponse.json({ error: 'Thiếu endpoint cần hủy.' }, { status: 400 });
  }

  await removePushSubscription(endpoint);
  const subscribedCount = await getPushSubscriptionsCount();
  return NextResponse.json({ ok: true, subscribedCount });
}
