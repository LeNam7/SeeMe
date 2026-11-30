import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { ensureSeeded } from '@/db/seed';
import { requireAdminApi } from '@/lib/admin-guard';
import { BookingError, performAdminBookingAction } from '@/lib/booking-engine';
import { sendCheckInConfirmationEmail } from '@/lib/email';

const actionSchema = z.object({
  action: z.enum([
    'APPROVE',
    'REJECT',
    'CANCEL',
    'RECONCILE_PAID',
    'SAVE_NOTE',
    'FORCE_EXPIRE',
    'SEND_CHECKIN_EMAIL',
  ]),
  reason: z.string().trim().max(500).optional(),
  bankRef: z.string().trim().max(120).optional(),
  transactionRef: z.string().trim().max(120).optional(),
  adminNotes: z.string().trim().max(1000).optional(),
  email: z.string().trim().email('Địa chỉ email không hợp lệ.').optional().or(z.literal('')),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { session, errorResponse } = await requireAdminApi();
    if (errorResponse || !session) return errorResponse!;

    const { id } = await context.params;
    const bookingId = Number(id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return NextResponse.json({ error: 'ID đơn không hợp lệ.' }, { status: 400 });
    }

    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dữ liệu thao tác không hợp lệ.' },
        { status: 400 }
      );
    }

    if (parsed.data.action === 'SEND_CHECKIN_EMAIL') {
      const [booking] = await db
        .select()
        .from(schema.bookings)
        .where(eq(schema.bookings.id, bookingId));
      if (!booking) {
        return NextResponse.json({ error: 'Không tìm thấy đơn đặt phòng.' }, { status: 404 });
      }
      if (booking.status !== 'CONFIRMED' && booking.paymentStatus !== 'PAID') {
        return NextResponse.json(
          { error: 'Chỉ gửi email xác nhận nhận phòng sau khi đơn đã thanh toán.' },
          { status: 400 }
        );
      }

      const targetEmail = (parsed.data.email || booking.customerEmail || '').trim();
      if (!targetEmail) {
        return NextResponse.json(
          { error: 'Đơn chưa có email của khách. Vui lòng nhập địa chỉ email để gửi.' },
          { status: 400 }
        );
      }

      let latestBooking = booking;
      if (parsed.data.email && parsed.data.email !== booking.customerEmail) {
        const [updatedBooking] = await db
          .update(schema.bookings)
          .set({ customerEmail: targetEmail, updatedAt: new Date() })
          .where(eq(schema.bookings.id, bookingId))
          .returning();
        if (updatedBooking) latestBooking = updatedBooking;
        await db
          .update(schema.customers)
          .set({ email: targetEmail, updatedAt: new Date() })
          .where(eq(schema.customers.id, booking.customerId));
      }

      const emailResult = await sendCheckInConfirmationEmail(bookingId, {
        overrideEmail: targetEmail,
      });

      return NextResponse.json({
        ok: true,
        booking: latestBooking,
        emailResult: {
          ok: emailResult.ok,
          status: emailResult.status,
          log: emailResult.log,
        },
      });
    }

    const updated = await performAdminBookingAction({
      bookingId,
      action: parsed.data.action,
      adminUsername: session.username,
      reason: parsed.data.reason,
      bankRef: parsed.data.bankRef || parsed.data.transactionRef,
      adminNotes: parsed.data.adminNotes,
    });

    return NextResponse.json({ ok: true, booking: updated });
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi cập nhật đơn.' },
      { status: 500 }
    );
  }
}
