import { NextRequest, NextResponse } from 'next/server';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { db, schema } from '@/db';
import { ensureSeeded } from '@/db/seed';
import { requireAdminApi } from '@/lib/admin-guard';
import { retryEmailNotification } from '@/lib/email';
import { retryZaloNotification } from '@/lib/zalo';

const OWNER_NOTIFICATION_EVENTS = ['BOOKING_CREATED_OWNER', 'PAYMENT_CONFIRMED_OWNER'];

async function getUnreadOwnerCount(): Promise<number> {
  const [{ value }] = await db
    .select({ value: count() })
    .from(schema.notificationLogs)
    .where(
      and(
        inArray(schema.notificationLogs.eventType, OWNER_NOTIFICATION_EVENTS),
        eq(schema.notificationLogs.isRead, false)
      )
    );
  return Number(value || 0);
}

export async function GET() {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const [notifications, logs, unreadCount] = await Promise.all([
    db
      .select()
      .from(schema.notificationLogs)
      .where(inArray(schema.notificationLogs.eventType, OWNER_NOTIFICATION_EVENTS))
      .orderBy(desc(schema.notificationLogs.createdAt))
      .limit(80),
    db
      .select()
      .from(schema.notificationLogs)
      .orderBy(desc(schema.notificationLogs.createdAt))
      .limit(80),
    getUnreadOwnerCount(),
  ]);

  return NextResponse.json({ notifications, unreadCount, logs });
}

export async function PATCH(req: NextRequest) {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const body = await req.json().catch(() => ({}));
  const now = new Date();

  if (body.markAll) {
    await db
      .update(schema.notificationLogs)
      .set({ isRead: true, readAt: now, updatedAt: now })
      .where(
        and(
          inArray(schema.notificationLogs.eventType, OWNER_NOTIFICATION_EVENTS),
          eq(schema.notificationLogs.isRead, false)
        )
      );
  } else {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'Thiếu ID thông báo hợp lệ.' }, { status: 400 });
    }
    const isRead = body.isRead !== false;
    await db
      .update(schema.notificationLogs)
      .set({ isRead, readAt: isRead ? now : null, updatedAt: now })
      .where(eq(schema.notificationLogs.id, id));
  }

  const unreadCount = await getUnreadOwnerCount();
  return NextResponse.json({ ok: true, unreadCount });
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const logId = Number(body.logId);
  if (!Number.isInteger(logId) || logId <= 0) {
    return NextResponse.json({ error: 'Thiếu ID bản ghi thông báo.' }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(schema.notificationLogs)
    .where(eq(schema.notificationLogs.id, logId));
  if (!existing) {
    return NextResponse.json({ error: 'Không tìm thấy bản ghi thông báo.' }, { status: 404 });
  }

  const log =
    existing.channel === 'EMAIL'
      ? await retryEmailNotification(logId)
      : await retryZaloNotification(logId);
  return NextResponse.json({ log });
}
