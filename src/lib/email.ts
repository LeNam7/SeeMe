import nodemailer from 'nodemailer';
import { desc, eq } from 'drizzle-orm';
import { db, ensureDbSchema, schema } from '@/db';
import { formatDateVi, formatVnd } from './dates';
import { getAllSiteSettings, type AllSiteSettings } from './settings';

export type EmailEventType = 'PAYMENT_CONFIRMED_CHECKIN_EMAIL';

export type EmailProviderType = 'resend' | 'smtp' | 'unconfigured';

export interface EmailConfigStatus {
  configured: boolean;
  provider: EmailProviderType;
  from: string;
  replyTo: string | null;
  smtpHost: string | null;
}

export interface CheckInEmailPayload {
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  guestsCount: number;
  expectedCheckInTime: string | null;
  roomPrepNotes: string | null;
  specialNotes: string | null;
  totalAmount: number;
  roomSubtotal: number;
  servicesSubtotal: number;
  transactionRef: string | null;
  paidAt: string | null;
  items: Array<{
    roomNameSnapshot: string;
    quantity: number;
    subtotal: number;
  }>;
  services: Array<{
    serviceNameSnapshot: string;
    quantity: number;
    unit: string;
    subtotal: number;
  }>;
  cancellationPolicyTier: string;
  cancellationPolicySummary: string;
  bookingUrl: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getEmailConfigStatus(brandName = 'SEEME Homestay', brandEmail?: string): EmailConfigStatus {
  const preferred = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const resendKey = process.env.RESEND_API_KEY?.trim() || '';
  const smtpHost = process.env.SMTP_HOST?.trim() || '';
  const smtpUser = process.env.SMTP_USER?.trim() || '';

  const fallbackFromAddress = smtpUser || brandEmail || 'noreply@seemee-homestay.vn';
  const from = process.env.EMAIL_FROM?.trim() || `${brandName} <${fallbackFromAddress}>`;
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || brandEmail || null;

  if (preferred === 'resend') {
    return {
      configured: Boolean(resendKey),
      provider: resendKey ? 'resend' : 'unconfigured',
      from,
      replyTo,
      smtpHost: null,
    };
  }

  if (preferred === 'smtp') {
    return {
      configured: Boolean(smtpHost),
      provider: smtpHost ? 'smtp' : 'unconfigured',
      from,
      replyTo,
      smtpHost: smtpHost || null,
    };
  }

  if (resendKey) {
    return {
      configured: true,
      provider: 'resend',
      from,
      replyTo,
      smtpHost: null,
    };
  }

  if (smtpHost) {
    return {
      configured: true,
      provider: 'smtp',
      from,
      replyTo,
      smtpHost,
    };
  }

  return {
    configured: false,
    provider: 'unconfigured',
    from,
    replyTo,
    smtpHost: null,
  };
}

export function buildCheckInConfirmationEmail(
  data: CheckInEmailPayload,
  settings: AllSiteSettings
): { subject: string; html: string; text: string } {
  const brand = settings.brand;
  const policy = settings.policy;
  const checkInDateVi = formatDateVi(data.checkInDate);
  const checkOutDateVi = formatDateVi(data.checkOutDate);
  const totalVnd = formatVnd(data.totalAmount);
  const zaloHref = `https://zalo.me/${brand.zaloPhone.replace(/\D/g, '')}`;

  const subject = `[${brand.name}] Xác nhận thanh toán & Thông tin nhận phòng – Mã đơn ${data.bookingCode}`;

  const roomRowsHtml = data.items
    .map(
      (it) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #ece4d7;color:#221f1c;font-size:14px;">
          ${escapeHtml(it.roomNameSnapshot)} &times; ${it.quantity} phòng
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #ece4d7;color:#221f1c;font-size:14px;font-weight:600;text-align:right;white-space:nowrap;">
          ${escapeHtml(formatVnd(it.subtotal))}
        </td>
      </tr>`
    )
    .join('');

  const serviceRowsHtml = data.services
    .map(
      (sv) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #ece4d7;color:#5c5750;font-size:13px;">
          ${escapeHtml(sv.serviceNameSnapshot)} &times; ${sv.quantity} ${escapeHtml(sv.unit)}
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #ece4d7;color:#5c5750;font-size:13px;text-align:right;white-space:nowrap;">
          ${escapeHtml(formatVnd(sv.subtotal))}
        </td>
      </tr>`
    )
    .join('');

  const notesItems: string[] = [];
  if (data.expectedCheckInTime) {
    notesItems.push(`Giờ nhận phòng dự kiến: <strong>${escapeHtml(data.expectedCheckInTime)}</strong>`);
  }
  if (data.roomPrepNotes) {
    notesItems.push(`Yêu cầu chuẩn bị phòng: ${escapeHtml(data.roomPrepNotes)}`);
  }
  if (data.specialNotes) {
    notesItems.push(`Ghi chú thêm: ${escapeHtml(data.specialNotes)}`);
  }

  const notesHtml =
    notesItems.length > 0
      ? `
      <div style="margin-top:20px;padding:14px 16px;background-color:#faf7f1;border:1px solid #e5dccb;border-radius:10px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#5c5750;margin-bottom:6px;">
          Ghi chú lưu trú đã tiếp nhận
        </div>
        <div style="font-size:13px;line-height:1.6;color:#3c342e;">
          ${notesItems.join('<br/>')}
        </div>
      </div>`
      : '';

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f1e7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#221f1c;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f6f1e7;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e5dccb;">
          <!-- Header -->
          <tr>
            <td style="background-color:#221f1c;padding:26px 28px;color:#f6f1e7;">
              <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#d6c7b2;">
                ${escapeHtml(brand.name)} &middot; Lô Lô Chải, Lũng Cú
              </div>
              <h1 style="margin:8px 0 0 0;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">
                Xác nhận thanh toán &amp; Nhận phòng
              </h1>
              <div style="margin-top:12px;display:inline-block;padding:5px 12px;border-radius:999px;background-color:#065f46;color:#ecfdf5;font-size:12px;font-weight:600;">
                &#10003; Đã thanh toán &middot; Giữ phòng cố định
              </div>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#221f1c;">
                Chào <strong>${escapeHtml(data.customerName)}</strong>,
              </p>
              <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#3c342e;">
                Cảm ơn bạn đã chọn <strong>${escapeHtml(brand.name)}</strong>. Chúng tôi đã xác nhận thanh toán thành công cho đặt phòng của bạn. Vui lòng lưu lại mã đơn dưới đây để xuất trình khi đến nhận phòng.
              </p>

              <!-- Booking Code Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf7f1;border:1.5px dashed #8d3f28;border-radius:12px;margin-bottom:22px;">
                <tr>
                  <td style="padding:18px 20px;text-align:center;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.16em;color:#5c5750;">
                      Mã đơn nhận phòng
                    </div>
                    <div style="margin-top:6px;font-size:28px;font-weight:800;letter-spacing:0.06em;color:#8d3f28;">
                      ${escapeHtml(data.bookingCode)}
                    </div>
                    ${
                      data.transactionRef
                        ? `<div style="margin-top:6px;font-size:12px;color:#5c5750;">Mã tham chiếu giao dịch: <strong>${escapeHtml(data.transactionRef)}</strong></div>`
                        : ''
                    }
                  </td>
                </tr>
              </table>

              <!-- Stay Schedule Grid -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:separate;border-spacing:0;background-color:#faf7f1;border:1px solid #e5dccb;border-radius:10px;margin-bottom:22px;">
                <tr>
                  <td width="50%" style="padding:14px 16px;border-right:1px solid #e5dccb;vertical-align:top;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#5c5750;">Nhận phòng (Check-in)</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:700;color:#221f1c;">${escapeHtml(checkInDateVi)}</div>
                    <div style="margin-top:2px;font-size:12px;color:#5c5750;">Từ ${escapeHtml(policy.checkInTime)}${data.expectedCheckInTime ? ` (Dự kiến: ${escapeHtml(data.expectedCheckInTime)})` : ''}</div>
                  </td>
                  <td width="50%" style="padding:14px 16px;vertical-align:top;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#5c5750;">Trả phòng (Check-out)</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:700;color:#221f1c;">${escapeHtml(checkOutDateVi)}</div>
                    <div style="margin-top:2px;font-size:12px;color:#5c5750;">Trước ${escapeHtml(policy.checkOutTime)}</div>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding:10px 16px;border-top:1px solid #e5dccb;font-size:13px;color:#3c342e;">
                    Thời lượng: <strong>${data.nights} đêm</strong> &middot; Số khách: <strong>${data.guestsCount} khách</strong> &middot; SĐT liên hệ: <strong>${escapeHtml(data.customerPhone)}</strong>
                  </td>
                </tr>
              </table>

              <!-- Line Items -->
              <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#5c5750;margin-bottom:6px;">
                Chi tiết phòng &amp; thanh toán
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${roomRowsHtml}
                ${serviceRowsHtml}
                <tr>
                  <td style="padding:14px 0 4px 0;font-size:15px;font-weight:700;color:#221f1c;">
                    Tổng tiền đã thanh toán (100%)
                  </td>
                  <td style="padding:14px 0 4px 0;font-size:18px;font-weight:800;color:#8d3f28;text-align:right;white-space:nowrap;">
                    ${escapeHtml(totalVnd)}
                  </td>
                </tr>
              </table>

              ${notesHtml}

              <!-- Check-in Instructions -->
              <div style="margin-top:24px;padding:18px;background-color:#f6f1e7;border-radius:10px;border:1px solid #e5dccb;">
                <div style="font-size:13px;font-weight:700;color:#221f1c;margin-bottom:10px;">
                  Hướng dẫn nhận phòng tại ${escapeHtml(brand.name)}
                </div>
                <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;color:#3c342e;">
                  <li><strong>Địa chỉ:</strong> ${escapeHtml(brand.address)} (<a href="${escapeHtml(brand.googleMapsUrl)}" style="color:#8d3f28;font-weight:600;">Xem chỉ đường Google Maps</a>).</li>
                  <li><strong>Giấy tờ cần mang:</strong> Vui lòng mang theo <strong>CCCD/CMND hoặc Hộ chiếu</strong> của tất cả khách lưu trú để homestay hỗ trợ đăng ký tạm trú tại khu vực Lũng Cú.</li>
                  <li><strong>Thủ tục nhận phòng:</strong> Cung cấp mã đơn <strong>${escapeHtml(data.bookingCode)}</strong> hoặc số điện thoại đặt phòng cho quản gia khi đến nơi.</li>
                  <li><strong>Hỗ trợ đến sớm / muộn:</strong> Nếu dự kiến đến sau 20:00 hoặc cần hỗ trợ đặt bữa tối (lẩu gà đen, BBQ), vui lòng nhắn Zalo hoặc gọi trước để nhà chuẩn bị chu đáo.</li>
                </ul>
              </div>

              <!-- CTA Button -->
              <div style="margin-top:24px;text-align:center;">
                <a href="${escapeHtml(data.bookingUrl)}" style="display:inline-block;padding:12px 24px;background-color:#8d3f28;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">
                  Xem phiếu xác nhận trực tuyến
                </a>
              </div>

              <!-- Policy Note -->
              <div style="margin-top:22px;padding-top:16px;border-top:1px solid #ece4d7;font-size:12px;line-height:1.6;color:#5c5750;">
                <strong style="color:#221f1c;">Chính sách hoàn/hủy áp dụng:</strong> ${escapeHtml(data.cancellationPolicyTier)}. ${escapeHtml(data.cancellationPolicySummary)}
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#faf7f1;padding:18px 28px;border-top:1px solid #e5dccb;font-size:12px;line-height:1.6;color:#5c5750;text-align:center;">
              <strong style="color:#221f1c;">${escapeHtml(brand.name)}</strong><br/>
              ${escapeHtml(brand.address)}<br/>
              Hotline: <a href="tel:${escapeHtml(brand.hotlineRaw)}" style="color:#8d3f28;text-decoration:none;font-weight:600;">${escapeHtml(brand.hotline)}</a>
              &middot;
              Zalo: <a href="${escapeHtml(zaloHref)}" style="color:#8d3f28;text-decoration:none;font-weight:600;">${escapeHtml(brand.zaloPhone)}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const roomsText = data.items
    .map((it) => `- ${it.roomNameSnapshot} x ${it.quantity} phòng: ${formatVnd(it.subtotal)}`)
    .join('\n');
  const servicesText =
    data.services.length > 0
      ? `\nDịch vụ đi kèm:\n${data.services
          .map((sv) => `- ${sv.serviceNameSnapshot} x ${sv.quantity} ${sv.unit}: ${formatVnd(sv.subtotal)}`)
          .join('\n')}`
      : '';

  const text = [
    `${brand.name} — XÁC NHẬN THANH TOÁN & THÔNG TIN NHẬN PHÒNG`,
    `==========================================================`,
    `Chào ${data.customerName},`,
    `Chúng tôi đã xác nhận thanh toán thành công cho đặt phòng của bạn. Phòng đã được giữ cố định.`,
    ``,
    `MÃ ĐƠN NHẬN PHÒNG: ${data.bookingCode}`,
    data.transactionRef ? `Mã tham chiếu giao dịch: ${data.transactionRef}` : null,
    `Nhận phòng (Check-in): ${checkInDateVi} (từ ${policy.checkInTime}${data.expectedCheckInTime ? ` · Dự kiến: ${data.expectedCheckInTime}` : ''})`,
    `Trả phòng (Check-out): ${checkOutDateVi} (trước ${policy.checkOutTime})`,
    `Thời lượng: ${data.nights} đêm · Số khách: ${data.guestsCount} khách`,
    ``,
    `Chi tiết phòng:`,
    roomsText,
    servicesText,
    `Tổng tiền đã thanh toán (100%): ${totalVnd}`,
    ``,
    `HƯỚNG DẪN NHẬN PHÒNG:`,
    `- Địa chỉ: ${brand.address}`,
    `- Google Maps: ${brand.googleMapsUrl}`,
    `- Vui lòng mang theo CCCD/CMND hoặc Hộ chiếu của tất cả khách lưu trú khi nhận phòng.`,
    `- Xuất trình mã đơn ${data.bookingCode} hoặc SĐT ${data.customerPhone} cho quản gia.`,
    `- Xem chi tiết đơn trực tuyến: ${data.bookingUrl}`,
    ``,
    `Hỗ trợ nhanh: Hotline ${brand.hotline} | Zalo ${zaloHref}`,
    `Hẹn đón bạn tại Lô Lô Chải!`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  return { subject, html, text };
}

async function deliverEmailViaResend(params: {
  from: string;
  to: string;
  replyTo: string | null;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; messageId: string | null; errorMessage: string | null }> {
  const apiKey = process.env.RESEND_API_KEY?.trim() || '';
  const body: Record<string, unknown> = {
    from: params.from,
    to: [params.to],
    subject: params.subject,
    html: params.html,
    text: params.text,
  };
  if (params.replyTo) {
    body.reply_to = params.replyTo;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    message?: string;
    name?: string;
  };

  if (!res.ok) {
    return {
      ok: false,
      messageId: null,
      errorMessage: `Resend HTTP ${res.status}: ${data.message || JSON.stringify(data)}`,
    };
  }

  return {
    ok: true,
    messageId: data.id || null,
    errorMessage: null,
  };
}

async function deliverEmailViaSmtp(params: {
  from: string;
  to: string;
  replyTo: string | null;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; messageId: string | null; errorMessage: string | null }> {
  const host = process.env.SMTP_HOST?.trim() || '';
  const port = Number(process.env.SMTP_PORT || 587);
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure = secureEnv === 'true' || secureEnv === '1' || port === 465;
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user ? { auth: { user, pass } } : {}),
  });

  const info = await transporter.sendMail({
    from: params.from,
    to: params.to,
    replyTo: params.replyTo || undefined,
    subject: params.subject,
    html: params.html,
    text: params.text,
  });

  return {
    ok: true,
    messageId: info.messageId || null,
    errorMessage: null,
  };
}

export async function sendCheckInConfirmationEmail(
  bookingId: number,
  options?: { overrideEmail?: string }
) {
  await ensureDbSchema();

  const [booking] = await db
    .select()
    .from(schema.bookings)
    .where(eq(schema.bookings.id, bookingId));

  if (!booking) {
    return { ok: false as const, status: 'NOT_FOUND' as const, log: null };
  }

  const recipientEmail = (options?.overrideEmail ?? booking.customerEmail ?? '').trim();
  if (!recipientEmail) {
    return { ok: false as const, status: 'SKIPPED_NO_EMAIL' as const, log: null };
  }

  const settings = await getAllSiteSettings();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const config = getEmailConfigStatus(settings.brand.name, settings.brand.email);

  const items = await db
    .select()
    .from(schema.bookingItems)
    .where(eq(schema.bookingItems.bookingId, booking.id));
  const services = await db
    .select()
    .from(schema.bookingServices)
    .where(eq(schema.bookingServices.bookingId, booking.id));
  const [payment] = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.bookingId, booking.id))
    .orderBy(desc(schema.payments.id));

  const emailData: CheckInEmailPayload = {
    bookingCode: booking.bookingCode,
    customerName: booking.customerName,
    customerPhone: booking.customerPhone,
    customerEmail: recipientEmail,
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    nights: booking.nights,
    guestsCount: booking.guestsCount,
    expectedCheckInTime: booking.expectedCheckInTime,
    roomPrepNotes: booking.roomPrepNotes,
    specialNotes: booking.specialNotes,
    totalAmount: booking.totalAmount,
    roomSubtotal: booking.roomSubtotal,
    servicesSubtotal: booking.servicesSubtotal,
    transactionRef: payment?.transactionRef || null,
    paidAt: payment?.paidAt?.toISOString() || booking.confirmedAt?.toISOString() || null,
    items: items.map((it) => ({
      roomNameSnapshot: it.roomNameSnapshot,
      quantity: it.quantity,
      subtotal: it.subtotal,
    })),
    services: services.map((sv) => ({
      serviceNameSnapshot: sv.serviceNameSnapshot,
      quantity: sv.quantity,
      unit: sv.unit,
      subtotal: sv.subtotal,
    })),
    cancellationPolicyTier: booking.cancellationPolicySnapshot?.applicableTierLabel || '',
    cancellationPolicySummary: booking.cancellationPolicySnapshot?.summaryText || '',
    bookingUrl: `${siteUrl}/booking/${booking.bookingCode}`,
  };

  const rendered = buildCheckInConfirmationEmail(emailData, settings);

  const payloadObj = {
    bookingCode: booking.bookingCode,
    customerName: booking.customerName,
    customerEmail: recipientEmail,
    subject: rendered.subject,
    provider: config.provider,
    from: config.from,
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    totalAmount: booking.totalAmount,
    bookingUrl: emailData.bookingUrl,
  };

  const [createdLog] = await db
    .insert(schema.notificationLogs)
    .values({
      bookingId: booking.id,
      channel: 'EMAIL',
      eventType: 'PAYMENT_CONFIRMED_CHECKIN_EMAIL' satisfies EmailEventType,
      recipient: recipientEmail,
      payload: payloadObj,
      status: config.configured ? 'UNSENT' : 'PENDING_CONFIG',
      errorMessage: config.configured
        ? null
        : 'Chưa cấu hình SMTP (SMTP_HOST/SMTP_USER/SMTP_PASS) hoặc RESEND_API_KEY trong .env. Nhật ký đã lưu để gửi lại sau khi cấu hình.',
    })
    .returning();

  if (!config.configured) {
    return { ok: false as const, status: 'PENDING_CONFIG' as const, log: createdLog };
  }

  try {
    const result =
      config.provider === 'resend'
        ? await deliverEmailViaResend({
            from: config.from,
            to: recipientEmail,
            replyTo: config.replyTo,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
          })
        : await deliverEmailViaSmtp({
            from: config.from,
            to: recipientEmail,
            replyTo: config.replyTo,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
          });

    const [updated] = await db
      .update(schema.notificationLogs)
      .set({
        status: result.ok ? 'SENT' : 'FAILED',
        providerMessageId: result.messageId,
        errorMessage: result.errorMessage,
        updatedAt: new Date(),
      })
      .where(eq(schema.notificationLogs.id, createdLog.id))
      .returning();

    return {
      ok: result.ok,
      status: result.ok ? ('SENT' as const) : ('FAILED' as const),
      log: updated,
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Email delivery failed';
    const [updated] = await db
      .update(schema.notificationLogs)
      .set({
        status: 'FAILED',
        errorMessage,
        updatedAt: new Date(),
      })
      .where(eq(schema.notificationLogs.id, createdLog.id))
      .returning();

    return { ok: false as const, status: 'FAILED' as const, log: updated };
  }
}

export async function retryEmailNotification(logId: number) {
  await ensureDbSchema();
  const [log] = await db
    .select()
    .from(schema.notificationLogs)
    .where(eq(schema.notificationLogs.id, logId));
  if (!log) return null;
  if (!log.bookingId) return log;

  const config = getEmailConfigStatus();
  if (!config.configured) {
    const [updated] = await db
      .update(schema.notificationLogs)
      .set({
        retryCount: log.retryCount + 1,
        status: 'PENDING_CONFIG',
        errorMessage:
          'Vẫn chưa cấu hình SMTP (SMTP_HOST/SMTP_USER/SMTP_PASS) hoặc RESEND_API_KEY trong môi trường máy chủ (.env).',
        updatedAt: new Date(),
      })
      .where(eq(schema.notificationLogs.id, logId))
      .returning();
    return updated;
  }

  const res = await sendCheckInConfirmationEmail(log.bookingId, {
    overrideEmail: log.recipient,
  });
  return res.log;
}
