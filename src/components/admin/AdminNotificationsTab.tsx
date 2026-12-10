'use client';

import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  CheckCircle2,
  ClipboardPlus,
  MessageCircle,
  Phone,
  Smartphone,
  Send,
  Volume2,
  VolumeX,
  Eye,
} from 'lucide-react';
import { formatDateVi, formatVnd } from '@/lib/dates';
import type { AdminNotificationLog } from './AdminTypes';

export type NotificationFilterId = 'ALL' | 'UNREAD' | 'BOOKING' | 'PAYMENT';

export interface ParsedOwnerNotification {
  id: number;
  bookingId: number | null;
  bookingCode: string;
  eventType: string;
  isPayment: boolean;
  customerName: string;
  customerPhone: string;
  roomsSummary: string;
  checkInDate: string;
  checkOutDate: string;
  totalAmount: number;
  isRead: boolean;
  createdAt: string;
}

export function parseOwnerNotification(log: AdminNotificationLog): ParsedOwnerNotification {
  const p = (log.payload || {}) as Record<string, unknown>;
  return {
    id: log.id,
    bookingId: log.bookingId,
    bookingCode: String(p.bookingCode || ''),
    eventType: log.eventType,
    isPayment: log.eventType === 'PAYMENT_CONFIRMED_OWNER',
    customerName: String(p.customerName || 'Khách đặt phòng'),
    customerPhone: String(p.customerPhone || ''),
    roomsSummary: String(p.roomsSummary || ''),
    checkInDate: String(p.checkInDate || ''),
    checkOutDate: String(p.checkOutDate || ''),
    totalAmount: Number(p.totalAmount || 0),
    isRead: Boolean(log.isRead),
    createdAt: log.createdAt,
  };
}

export function formatRelativeTimeVi(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;
  return new Date(ts).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export function playBookingNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 880, start: 0, duration: 0.14 },
      { freq: 1174.66, start: 0.11, duration: 0.28 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.16, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.duration + 0.02);
    }
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Ignore autoplay restriction errors before user interaction
  }
}

export interface WebPushUiState {
  supported: boolean;
  isIosNonStandalone: boolean;
  subscribed: boolean;
  subscribedCount: number;
  devices: Array<{ id: number; deviceLabel: string; gatewayHost: string; updatedAt: string }>;
  lastStatus: {
    at: string;
    title: string;
    total: number;
    sent: number;
    failed: number;
    removed: number;
    lastError: string | null;
  } | null;
  busy: boolean;
  testing: boolean;
  feedback: string | null;
  error: string | null;
}

export function AdminNotificationsTab({
  notifications,
  unreadCount,
  soundEnabled,
  browserPermission,
  webPush,
  onToggleSound,
  onTestSound,
  onRequestBrowserPermission,
  onEnableWebPush,
  onDisableWebPush,
  onTestWebPush,
  onTestWebPushDelayed,
  onOpenBookingFromNotif,
  onMarkRead,
  onMarkAllRead,
}: {
  notifications: AdminNotificationLog[];
  unreadCount: number;
  soundEnabled: boolean;
  browserPermission: NotificationPermission | 'unsupported';
  webPush: WebPushUiState;
  onToggleSound: () => void;
  onTestSound: () => void;
  onRequestBrowserPermission: () => void;
  onEnableWebPush: () => void;
  onDisableWebPush: () => void;
  onTestWebPush: () => void;
  onTestWebPushDelayed: () => void;
  onOpenBookingFromNotif: (notif: AdminNotificationLog) => void;
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
}) {
  const [filter, setFilter] = useState<NotificationFilterId>('ALL');

  const parsedList = useMemo(
    () => notifications.map((n) => ({ raw: n, parsed: parseOwnerNotification(n) })),
    [notifications]
  );

  const filtered = useMemo(() => {
    if (filter === 'UNREAD') return parsedList.filter((x) => !x.parsed.isRead);
    if (filter === 'BOOKING') return parsedList.filter((x) => !x.parsed.isPayment);
    if (filter === 'PAYMENT') return parsedList.filter((x) => x.parsed.isPayment);
    return parsedList;
  }, [parsedList, filter]);

  return (
    <div className="space-y-5">
      {/* Alert Controls Card */}
      <div className="bg-white rounded-xl border border-black/10 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg text-[#221f1c] flex items-center gap-2">
              <BellRing className="w-5 h-5 text-[#8d3f28]" />
              Cảnh báo đặt phòng tự động
            </h2>
            <p className="text-xs text-[#5c5750] mt-0.5">
              Trang quản trị tự kiểm tra đơn mới mỗi 12 giây và phát chuông báo ngay khi có khách đặt hoặc chuyển khoản.
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="btn btn--secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 shrink-0"
            >
              <CheckCheck className="w-4 h-4 text-emerald-700" />
              Đánh dấu đã đọc tất cả ({unreadCount})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-black/10 text-xs">
          <div className="p-3 rounded-xl bg-[#faf7f1] border border-black/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#8d3f28] shrink-0" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#5c5750] shrink-0" />
              )}
              <div className="min-w-0">
                <strong className="block text-[#221f1c]">Âm thanh chuông báo đơn mới</strong>
                <span className="text-[11px] text-[#5c5750]">
                  {soundEnabled ? 'Đang bật — kêu Ting khi có đơn mới' : 'Đang tắt'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onTestSound}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-black/15 font-medium text-[#221f1c] hover:border-[#8d3f28]"
              >
                Nghe thử
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                className={`px-2.5 py-1.5 rounded-lg font-semibold border transition ${
                  soundEnabled
                    ? 'bg-[#221f1c] text-[#f6f1e7] border-[#221f1c]'
                    : 'bg-white text-[#5c5750] border-black/15'
                }`}
              >
                {soundEnabled ? 'Đang bật' : 'Đã tắt'}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#faf7f1] border border-black/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {browserPermission === 'granted' ? (
                <Bell className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <BellOff className="w-4 h-4 text-[#5c5750] shrink-0" />
              )}
              <div className="min-w-0">
                <strong className="block text-[#221f1c]">Thông báo nổi trên trình duyệt</strong>
                <span className="text-[11px] text-[#5c5750]">
                  {browserPermission === 'granted'
                    ? 'Đã bật — báo cả khi đang mở tab khác'
                    : browserPermission === 'denied'
                      ? 'Trình duyệt đang chặn — bật lại trong biểu tượng ổ khóa trên thanh URL'
                      : browserPermission === 'unsupported'
                        ? 'Thiết bị không hỗ trợ Web Notification'
                        : 'Bấm để nhận thông báo nổi ngay trên máy tính / điện thoại'}
                </span>
              </div>
            </div>
            {browserPermission === 'default' && (
              <button
                type="button"
                onClick={onRequestBrowserPermission}
                className="btn btn--primary text-xs py-1.5 px-3 shrink-0"
              >
                Bật ngay
              </button>
            )}
            {browserPermission === 'granted' && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px] shrink-0">
                Đã kích hoạt
              </span>
            )}
          </div>
        </div>

        {/* Background Web Push (PWA Lock-Screen Notifications for iPhone & Android) */}
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#faf7f1] border border-[#8d3f28]/25 space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Smartphone
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  webPush.subscribed ? 'text-emerald-700' : 'text-[#8d3f28]'
                }`}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-[#221f1c] text-[13px]">
                    Thông báo đẩy chạy nền trên điện thoại (PWA Web Push)
                  </strong>
                  {webPush.subscribed ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[10px]">
                      Đang bật trên máy này
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[10px]">
                      Chưa bật trên máy này
                    </span>
                  )}
                  {webPush.subscribedCount > 0 && (
                    <span className="text-[11px] text-[#5c5750]">
                      ({webPush.subscribedCount} thiết bị đã kết nối)
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#5c5750] mt-0.5 leading-relaxed">
                  Nhận thông báo ngay cả khi <strong>khóa màn hình hoặc đóng trình duyệt</strong> mỗi khi có khách đặt phòng mới hoặc chuyển khoản.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!webPush.subscribed ? (
                <button
                  type="button"
                  disabled={webPush.busy || !webPush.supported || webPush.isIosNonStandalone}
                  onClick={onEnableWebPush}
                  className="btn btn--primary text-xs py-2 px-3.5 disabled:opacity-50"
                  data-enable-web-push
                >
                  {webPush.busy ? 'Đang kết nối...' : 'Bật thông báo đẩy nền'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={webPush.testing}
                    onClick={onTestWebPush}
                    className="btn btn--primary text-xs py-1.5 px-3 inline-flex items-center gap-1.5 disabled:opacity-50"
                    data-test-web-push
                  >
                    <Send className="w-3.5 h-3.5" />
                    {webPush.testing ? 'Đang gửi...' : 'Gửi thử ngay'}
                  </button>
                  <button
                    type="button"
                    disabled={webPush.testing}
                    onClick={onTestWebPushDelayed}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#8d3f28]/40 font-semibold text-[#8d3f28] hover:bg-[#8d3f28]/5 disabled:opacity-50"
                  >
                    Gửi sau 6s (test khóa màn hình)
                  </button>
                  <button
                    type="button"
                    disabled={webPush.busy}
                    onClick={onDisableWebPush}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-black/15 font-medium text-[#5c5750] hover:text-red-700 hover:border-red-300"
                  >
                    Tắt trên máy này
                  </button>
                </>
              )}
            </div>
          </div>

          {webPush.isIosNonStandalone && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px] leading-relaxed">
              <strong>Hướng dẫn riêng cho iPhone (iOS 16.4+):</strong> Safari chỉ bật thông báo đẩy sau khi cài trang quản trị thành ứng dụng trên màn hình chính.
              <ol className="list-decimal pl-4 mt-1 space-y-0.5">
                <li>
                  Bấm biểu tượng <strong>Chia sẻ (□↑)</strong> ở thanh dưới cùng Safari.
                </li>
                <li>
                  Chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong> → bấm <strong>Thêm</strong>.
                </li>
                <li>
                  Mở ứng dụng <strong>SEEME Admin</strong> vừa tạo từ màn hình chính → vào lại mục này và bấm <strong>Bật thông báo đẩy nền</strong>.
                </li>
              </ol>
            </div>
          )}

          {!webPush.isIosNonStandalone && !webPush.supported && (
            <div className="p-2.5 rounded-lg bg-black/5 text-[#47423c] text-[11px]">
              Trình duyệt này chưa hỗ trợ Web Push nền hoặc trang chưa chạy qua HTTPS (hãy mở bằng link <strong>https://seemehomestay.vn/admin</strong> trên điện thoại).
            </div>
          )}

          {webPush.feedback && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-medium">
              {webPush.feedback}
            </div>
          )}

          {webPush.error && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[11px] font-medium">
              {webPush.error}
            </div>
          )}

          {(webPush.devices.length > 0 || webPush.lastStatus) && (
            <div className="p-2.5 rounded-lg bg-white border border-black/10 text-[11px] text-[#47423c] space-y-1">
              {webPush.devices.length > 0 && (
                <div>
                  <strong className="text-[#221f1c]">Thiết bị đã đăng ký:</strong>{' '}
                  {webPush.devices
                    .map((d) => `${d.deviceLabel} (${d.gatewayHost})`)
                    .join(' · ')}
                </div>
              )}
              {webPush.lastStatus && (
                <div>
                  <strong className="text-[#221f1c]">Lần bắn Push gần nhất:</strong>{' '}
                  {webPush.lastStatus.sent}/{webPush.lastStatus.total} thành công
                  {webPush.lastStatus.failed > 0 ? ` · ${webPush.lastStatus.failed} lỗi` : ''}
                  {webPush.lastStatus.removed > 0 ? ` · ${webPush.lastStatus.removed} hết hạn` : ''}
                  {' '}({formatRelativeTimeVi(webPush.lastStatus.at)})
                  {webPush.lastStatus.lastError && (
                    <span className="block text-red-700 mt-0.5 font-mono text-[10px]">
                      Chi tiết lỗi: {webPush.lastStatus.lastError}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="text-[11px] text-[#5c5750] pt-1 border-t border-black/10 flex flex-wrap gap-x-4 gap-y-1">
            <span>
              <strong>Android (Chrome):</strong> Mở <code className="text-[#221f1c]">seemehomestay.vn/admin</code> → bấm <strong>Bật thông báo đẩy nền</strong> (có thể chọn <em>Cài đặt ứng dụng</em> ở menu ⋮).
            </span>
            <span>
              <strong>iPhone (Safari):</strong> Bấm <strong>Chia sẻ → Thêm vào MH chính</strong> trước, rồi mở app <strong>SEEME Admin</strong> để bật.
            </span>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'ALL', label: `Tất cả (${parsedList.length})` },
            { id: 'UNREAD', label: `Chưa đọc (${unreadCount})` },
            {
              id: 'BOOKING',
              label: `Đơn đặt mới (${parsedList.filter((x) => !x.parsed.isPayment).length})`,
            },
            {
              id: 'PAYMENT',
              label: `Đã thanh toán (${parsedList.filter((x) => x.parsed.isPayment).length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              filter === tab.id ? 'admin-tab-active' : 'admin-tab-idle'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notification Feed */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-black/10 p-10 text-center text-sm text-[#5c5750]">
          Chưa có thông báo nào trong mục này.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ raw, parsed }) => {
            const zaloDigits = parsed.customerPhone.replace(/\D/g, '');
            return (
              <div
                key={raw.id}
                className={`bg-white rounded-xl border p-4 sm:p-5 transition ${
                  parsed.isRead
                    ? 'border-black/10'
                    : 'border-[#8d3f28]/45 bg-[#fffcf7] shadow-sm'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        parsed.isPayment
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {parsed.isPayment ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <ClipboardPlus className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!parsed.isRead && (
                          <span
                            className="w-2 h-2 rounded-full bg-[#8d3f28] shrink-0"
                            title="Chưa đọc"
                          />
                        )}
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                            parsed.isPayment
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              : 'bg-amber-50 text-amber-900 border-amber-200'
                          }`}
                        >
                          {parsed.isPayment ? 'Khách đã thanh toán VietQR' : 'Đơn đặt phòng mới'}
                        </span>
                        <strong className="text-sm text-[#221f1c] tabular-nums">
                          {parsed.bookingCode}
                        </strong>
                        <span className="text-[11px] text-[#5c5750]">
                          · {formatRelativeTimeVi(parsed.createdAt)} (
                          {new Date(parsed.createdAt).toLocaleString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            day: '2-digit',
                            month: '2-digit',
                          })}
                          )
                        </span>
                      </div>

                      <p className="text-sm text-[#221f1c]">
                        <strong>{parsed.customerName}</strong>
                        {parsed.customerPhone ? ` · ${parsed.customerPhone}` : ''}
                      </p>

                      <p className="text-xs text-[#5c5750]">
                        {parsed.roomsSummary ? `${parsed.roomsSummary} · ` : ''}
                        {parsed.checkInDate && parsed.checkOutDate
                          ? `${formatDateVi(parsed.checkInDate)} → ${formatDateVi(parsed.checkOutDate)}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end justify-between gap-2.5 shrink-0">
                    <strong className="font-display text-lg text-[#8d3f28] tabular-nums">
                      {formatVnd(parsed.totalAmount)}
                    </strong>

                    <div className="flex flex-wrap items-center gap-2">
                      {!parsed.isRead && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(raw.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#faf7f1] border border-black/15 text-xs font-medium text-[#221f1c] hover:border-[#8d3f28]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Đã đọc
                        </button>
                      )}
                      {zaloDigits && (
                        <a
                          href={`https://zalo.me/${zaloDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-black/15 text-xs font-semibold text-[#221f1c] hover:border-[#8d3f28]"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-[#8d3f28]" />
                          Zalo
                        </a>
                      )}
                      {zaloDigits && (
                        <a
                          href={`tel:${zaloDigits}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-black/15 text-xs font-semibold text-[#221f1c] hover:border-[#8d3f28]"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#8d3f28]" />
                          Gọi
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenBookingFromNotif(raw)}
                        className="btn btn--primary text-xs py-1.5 px-3"
                      >
                        Xem đơn
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
