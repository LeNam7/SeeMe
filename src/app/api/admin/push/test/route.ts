import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded } from '@/db/seed';
import { requireAdminApi } from '@/lib/admin-guard';
import { sendOwnerPushNotification } from '@/lib/web-push';

export async function POST(req: NextRequest) {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const body = await req.json().catch(() => ({}));
  const endpoint = typeof body?.endpoint === 'string' && body.endpoint.trim() ? body.endpoint.trim() : undefined;

  const result = await sendOwnerPushNotification(
    {
      title: 'SEEME · Thông báo đẩy đã hoạt động!',
      body: 'Từ giờ mỗi khi có khách đặt phòng mới hoặc chuyển khoản, điện thoại sẽ tự báo ngay cả khi tắt màn hình.',
      url: '/admin',
      tag: `seemee-test-${Date.now()}`,
    },
    endpoint
  );

  if (result.total === 0) {
    return NextResponse.json(
      { error: 'Chưa có thiết bị nào đăng ký nhận thông báo đẩy.' },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: result.sent > 0,
    ...result,
  });
}
