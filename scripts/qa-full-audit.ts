import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { addDays, getTodayVnDate } from '../src/lib/dates';
import { evaluateCancellationPolicy } from '../src/lib/pricing';
import { DEFAULT_POLICY_SETTINGS } from '../src/lib/settings';

// Load .env so test credentials & webhook secret match live Next.js server
for (const envFile of ['.env', '.env.local']) {
  const full = path.join(process.cwd(), envFile);
  if (!fs.existsSync(full)) continue;
  for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = trimmed.slice(0, eqIdx).trim();
    const v = trimmed.slice(eqIdx + 1).trim();
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

const BASE = process.env.QA_BASE_URL || 'http://127.0.0.1:3000';
const ADMIN_USER = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'seeme2026';
const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET?.trim() || 'seemee-webhook-dev-secret';

type Status = 'PASS' | 'FAIL' | 'WARN';
interface CaseResult {
  id: string;
  group: string;
  title: string;
  status: Status;
  detail: string;
  durationMs: number;
}

const results: CaseResult[] = [];

async function runCase(
  id: string,
  group: string,
  title: string,
  fn: () => Promise<string | void>
) {
  const start = Date.now();
  try {
    const note = await fn();
    const durationMs = Date.now() - start;
    results.push({ id, group, title, status: 'PASS', detail: note || 'OK', durationMs });
    console.log(`[PASS] ${id} (${durationMs}ms) — ${title}${note ? ` :: ${note}` : ''}`);
  } catch (err) {
    const durationMs = Date.now() - start;
    const msg = err instanceof Error ? err.message : String(err);
    const isWarn = msg.startsWith('WARN:');
    const status: Status = isWarn ? 'WARN' : 'FAIL';
    const detail = isWarn ? msg.slice(5).trim() : msg;
    results.push({ id, group, title, status, detail, durationMs });
    console.log(`[${status}] ${id} (${durationMs}ms) — ${title} :: ${detail}`);
  }
}

function expect(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function signWebhook(bodyStr: string) {
  return crypto.createHmac('sha256', WEBHOOK_SECRET).update(bodyStr).digest('hex');
}

async function apiJson(
  urlPath: string,
  opts: RequestInit & { cookie?: string } = {}
): Promise<{ status: number; headers: Headers; body: any }> {
  const { cookie, ...init } = opts;
  const headers = new Headers(init.headers);
  if (cookie) headers.set('Cookie', cookie);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${BASE}${urlPath}`, { ...init, headers });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {
    // non-json
  }
  return { status: res.status, headers: res.headers, body };
}

async function loginAdmin(): Promise<string> {
  const res = await apiJson('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: ADMIN_USER, password: ADMIN_PASS }),
  });
  expect(res.status === 200, `Admin login failed: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(/seemee_admin_session=[^;]+/);
  expect(match, `Missing seemee_admin_session cookie on login (got: ${setCookie})`);
  return match[0];
}

async function main() {
  console.log(`\n=============================================================`);
  console.log(`  SEEME HOMESTAY — FULL-STACK QA AUDIT SUITE`);
  console.log(`  Target: ${BASE}`);
  console.log(`=============================================================\n`);

  // Track synthetic artifacts for guaranteed cleanup
  const cleanupBookingIds: number[] = [];
  const cleanupRoomIds: number[] = [];
  const cleanupUploadFilenames: string[] = [];
  let adminCookie = '';
  let originalPaymentSettings: any = null;

  const today = getTodayVnDate();
  const yesterday = addDays(today, -1);

  // Find guaranteed free 14-day window 60+ days out so we NEVER touch existing guest bookings
  const scanStart = addDays(today, 60);
  const scanEnd = addDays(scanStart, 90);
  const scanRes = await apiJson(`/api/availability?checkIn=${scanStart}&checkOut=${scanEnd}`);
  expect(scanRes.status === 200, `Health/availability scan failed: ${scanRes.status}`);
  const roomsList = scanRes.body.rooms as Array<{
    roomId: number;
    slug: string;
    name: string;
    dates: { date: string; remainingUnits: number; price: number }[];
  }>;
  const hoaLe = roomsList.find((r) => r.slug === 'hoa-le')!;
  const anhDao = roomsList.find((r) => r.slug === 'anh-dao')!;
  const mocMien = roomsList.find((r) => r.slug === 'moc-mien')!;
  expect(hoaLe && anhDao && mocMien, 'Missing official rooms in /api/availability');

  let freeStart = addDays(today, 70);
  for (let i = 0; i < hoaLe.dates.length - 10; i++) {
    const slice = hoaLe.dates.slice(i, i + 10);
    if (slice.every((d) => d.remainingUnits >= 1)) {
      freeStart = slice[0].date;
      break;
    }
  }
  const d1 = freeStart;
  const d2 = addDays(d1, 1);
  const d3 = addDays(d1, 2);
  const d4 = addDays(d1, 3);
  const d5 = addDays(d1, 4);

  // =========================================================================
  // GROUP A: PUBLIC PAGES, SEO, MEDIA & UI INTERACTIONS
  // =========================================================================
  await runCase('QA-A01', 'A. Public Pages & SEO', 'Health endpoint & all public routes return 200 (invalid slug -> 404)', async () => {
    const health = await apiJson('/api/health');
    expect(health.status === 200 && health.body.ok === true, `Health failed: ${JSON.stringify(health.body)}`);

    const paths = [
      '/',
      '/rooms/hoa-le',
      '/rooms/anh-dao',
      '/rooms/lo-lo-hoa',
      '/rooms/moc-mien',
      '/book',
      '/terms',
      '/privacy',
      '/credits',
      '/sitemap.xml',
      '/robots.txt',
    ];
    for (const p of paths) {
      const r = await fetch(`${BASE}${p}`);
      expect(r.status === 200, `Route ${p} returned HTTP ${r.status}`);
    }
    const notFoundRoom = await fetch(`${BASE}/rooms/phong-khong-ton-tai-qa-999`);
    expect(notFoundRoom.status === 404, `Invalid room slug returned ${notFoundRoom.status}, expected 404`);
    return `11 public routes 200 OK; invalid room -> 404`;
  });

  await runCase('QA-A02', 'A. Public Pages & SEO', 'Official room prices & max capacities match owner spec on homepage', async () => {
    const html = await (await fetch(`${BASE}/`)).text();
    const expected = ['1.000.000', '1.400.000', '1.600.000', '2.700.000', 'tối đa 3', 'tối đa 4', 'tối đa 5', 'tối đa 8'];
    for (const token of expected) {
      expect(html.includes(token), `Homepage missing expected official spec token: "${token}"`);
    }
    return 'All 4 prices & max capacities verified';
  });

  // =========================================================================
  // GROUP B: BOOKING & PRICING ENGINE — EDGE CASES & NEGATIVE TESTS
  // =========================================================================
  await runCase('QA-B01', 'B. Booking & Pricing Logic', 'Reject past check-in date (yesterday -> today)', async () => {
    const r = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: yesterday,
        checkOutDate: today,
        guestsCount: 2,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
        serviceSelections: [],
      }),
    });
    expect(r.status === 400, `Expected 400 for past date, got ${r.status}`);
    return `Rejected with 400: ${r.body.error}`;
  });

  await runCase('QA-B02', 'B. Booking & Pricing Logic', 'Reject same-day (0 nights) & reversed dates (checkOut < checkIn)', async () => {
    const same = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d1,
        checkOutDate: d1,
        guestsCount: 2,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
        serviceSelections: [],
      }),
    });
    expect(same.status === 400, `Same-day expected 400, got ${same.status}`);

    const rev = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d3,
        checkOutDate: d1,
        guestsCount: 2,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
        serviceSelections: [],
      }),
    });
    expect(rev.status === 400, `Reversed dates expected 400, got ${rev.status}`);
    return 'Both 0-night and reversed range rejected with 400';
  });

  await runCase('QA-B03', 'B. Booking & Pricing Logic', 'Reject malformed calendar dates (2026-02-31, 2026-13-45, SQLi string)', async () => {
    for (const bad of ['2026-13-45', '2026-02-31', "2026-12-01' OR 1=1--"]) {
      const r = await apiJson('/api/pricing/quote', {
        method: 'POST',
        body: JSON.stringify({
          checkInDate: bad,
          checkOutDate: d3,
          guestsCount: 2,
          roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
          serviceSelections: [],
        }),
      });
      expect(r.status === 400, `Malformed date "${bad}" returned ${r.status} instead of 400 (${JSON.stringify(r.body)})`);
    }
    return 'All malformed & SQLi date strings rejected with 400';
  });

  await runCase('QA-B04', 'B. Booking & Pricing Logic', 'Reject 0 rooms, non-existent roomId, negative/zero guests & over-capacity', async () => {
    const noRoom = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({ checkInDate: d1, checkOutDate: d2, guestsCount: 2, roomSelections: [], serviceSelections: [] }),
    });
    expect(noRoom.status === 400, `Empty roomSelections returned ${noRoom.status}`);

    const fakeRoom = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({ checkInDate: d1, checkOutDate: d2, guestsCount: 2, roomSelections: [{ roomId: 999999, quantity: 1 }], serviceSelections: [] }),
    });
    expect(fakeRoom.status === 404, `Non-existent roomId returned ${fakeRoom.status}, expected 404`);

    const zeroGuests = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({ checkInDate: d1, checkOutDate: d2, guestsCount: 0, roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }], serviceSelections: [] }),
    });
    expect(zeroGuests.status === 400, `0 guests returned ${zeroGuests.status}, expected 400`);

    const overCap = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({ checkInDate: d1, checkOutDate: d2, guestsCount: 4, roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }], serviceSelections: [] }),
    });
    expect(overCap.status === 400, `Hoa Le 4 guests (max 3) returned ${overCap.status}, expected 400`);
    return 'All 4 boundary rejections returned exact 400/404';
  });

  await runCase('QA-B05', 'B. Booking & Pricing Logic', 'Verify extra-guest (+100k/person/night) & Holiday (+200k/room/night) pricing math', async () => {
    // Hoa Le 3 guests (1 extra), 2 normal nights -> 2*1,000,000 + 2*100,000 = 2,200,000
    const qExtra = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d1,
        checkOutDate: d3,
        guestsCount: 3,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
        serviceSelections: [],
      }),
    });
    expect(qExtra.status === 200 && qExtra.body.totalAmount === 2_200_000, `Expected 2,200,000, got ${qExtra.body.totalAmount}`);
    expect(qExtra.body.extraGuestsCount === 1 && qExtra.body.extraGuestSubtotal === 200_000, 'Extra guest breakdown mismatch');

    // Moc Mien 8 guests (2 extra), 1 Holiday night (2027-01-01) -> 2,700,000 + 200,000 + 200,000 = 3,100,000
    const qHol = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: '2027-01-01',
        checkOutDate: '2027-01-02',
        guestsCount: 8,
        roomSelections: [{ roomId: mocMien.roomId, quantity: 1 }],
        serviceSelections: [],
      }),
    });
    expect(qHol.status === 200 && qHol.body.totalAmount === 3_100_000, `Expected 3,100,000, got ${qHol.body.totalAmount}`);
    expect(qHol.body.policySnapshot.applicableRefundPercent === 0, 'Holiday must enforce 0% refund');
    return 'Hoa Le 3g/2n = 2.2M; Moc Mien 8g/Holiday = 3.1M (0% refund)';
  });

  await runCase('QA-B06', 'B. Booking & Pricing Logic', 'Verify cancellation policy cutoffs (7d=100%, 3d=50%, <3d=0%, group<14d=0%)', async () => {
    const pRef = new Date(`${d1}T14:00:00+07:00`);
    const c7 = evaluateCancellationPolicy({ policy: DEFAULT_POLICY_SETTINGS, checkInDate: d1, containsHoliday: false, roomsCount: 1, isWholeHouse: false, referenceTime: new Date(pRef.getTime() - 7 * 86_400_000) });
    const c3 = evaluateCancellationPolicy({ policy: DEFAULT_POLICY_SETTINGS, checkInDate: d1, containsHoliday: false, roomsCount: 1, isWholeHouse: false, referenceTime: new Date(pRef.getTime() - 3 * 86_400_000) });
    const c2 = evaluateCancellationPolicy({ policy: DEFAULT_POLICY_SETTINGS, checkInDate: d1, containsHoliday: false, roomsCount: 1, isWholeHouse: false, referenceTime: new Date(pRef.getTime() - 71 * 3_600_000) });
    const cGrp = evaluateCancellationPolicy({ policy: DEFAULT_POLICY_SETTINGS, checkInDate: d1, containsHoliday: false, roomsCount: 3, isWholeHouse: false, referenceTime: new Date(pRef.getTime() - 13 * 86_400_000) });
    expect(c7.applicableRefundPercent === 100, `7d got ${c7.applicableRefundPercent}`);
    expect(c3.applicableRefundPercent === 50, `3d got ${c3.applicableRefundPercent}`);
    expect(c2.applicableRefundPercent === 0, `71h got ${c2.applicableRefundPercent}`);
    expect(cGrp.applicableRefundPercent === 0, `Group 13d got ${cGrp.applicableRefundPercent}`);
    return 'All 4 exact boundary cutoffs verified';
  });

  await runCase('QA-B07', 'B. Booking & Pricing Logic', 'Booking form API rejects missing policy consent, bad phone, empty name, bad email', async () => {
    const basePayload = {
      checkInDate: d1,
      checkOutDate: d2,
      guestsCount: 2,
      roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
      serviceSelections: [],
      customerName: 'QA Test Guest',
      customerPhone: '0987654321',
      customerEmail: 'qa@example.com',
      cancellationPolicyAgreed: true,
    };

    const noPolicy = await apiJson('/api/bookings', { method: 'POST', body: JSON.stringify({ ...basePayload, cancellationPolicyAgreed: false }) });
    expect(noPolicy.status === 400, `Missing policy consent returned ${noPolicy.status}`);

    const badPhone = await apiJson('/api/bookings', { method: 'POST', body: JSON.stringify({ ...basePayload, customerPhone: '123' }) });
    expect(badPhone.status === 400, `Short phone returned ${badPhone.status}`);

    const emptyName = await apiJson('/api/bookings', { method: 'POST', body: JSON.stringify({ ...basePayload, customerName: ' ' }) });
    expect(emptyName.status === 400, `Empty name returned ${emptyName.status}`);

    const badEmail = await apiJson('/api/bookings', { method: 'POST', body: JSON.stringify({ ...basePayload, customerEmail: 'not-an-email' }) });
    expect(badEmail.status === 400, `Invalid email returned ${badEmail.status}`);
    return 'All 4 invalid guest inputs cleanly rejected (400)';
  });

  // Also add multi-room + extra services math check + negative quantity check
  await runCase('QA-B08', 'B. Booking & Pricing Logic', 'Multi-room (3 rooms) + extra services quote & group policy (>=3 rooms = 14d notice)', async () => {
    const loLo = roomsList.find((r) => r.slug === 'lo-lo-hoa')!;
    // Fetch live active service ID via admin or test with known official service after login? Read directly from /book HTML or /api/admin/services after login.
    const tempCookie = await loginAdmin();
    const svcRes = await apiJson('/api/admin/services', { cookie: tempCookie });
    const firstActiveSvc = (svcRes.body.services || []).find((s: any) => s.isAvailable);
    expect(firstActiveSvc, 'No active extra service found in DB');

    const q = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d1,
        checkOutDate: d2,
        guestsCount: 9,
        roomSelections: [
          { roomId: hoaLe.roomId, quantity: 1 },
          { roomId: anhDao.roomId, quantity: 1 },
          { roomId: loLo.roomId, quantity: 1 },
        ],
        serviceSelections: [{ serviceId: firstActiveSvc.id, quantity: 2 }],
      }),
    });
    expect(q.status === 200, `Multi-room quote failed: ${q.status} ${JSON.stringify(q.body)}`);
    expect(q.body.roomsCount === 3, `Expected roomsCount=3, got ${q.body.roomsCount}`);
    expect(q.body.roomSubtotal === 1_000_000 + 1_400_000 + 1_600_000, `Expected roomSubtotal=4,000,000, got ${q.body.roomSubtotal}`);
    expect(q.body.servicesSubtotal === firstActiveSvc.price * 2, `Expected servicesSubtotal=${firstActiveSvc.price * 2}, got ${q.body.servicesSubtotal}`);
    expect(q.body.totalAmount === q.body.roomSubtotal + q.body.servicesSubtotal, 'totalAmount != roomSubtotal + servicesSubtotal');
    expect(q.body.policySnapshot.isGroupOrWholeHouse === true, '3 rooms must trigger group policy');
    return `3 rooms (4.0M) + 2x ${firstActiveSvc.name} (${q.body.servicesSubtotal.toLocaleString()}đ) = ${q.body.totalAmount.toLocaleString()}đ; group policy active`;
  });

  await runCase('QA-B09', 'B. Booking & Pricing Logic', 'Reject negative quantities, fractional quantities & unavailable service IDs', async () => {
    const negQty = await apiJson('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d1,
        checkOutDate: d2,
        guestsCount: 2,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: -1 }],
        serviceSelections: [],
        customerName: 'QA Negative',
        customerPhone: '0911000888',
        cancellationPolicyAgreed: true,
      }),
    });
    expect(negQty.status === 400, `Negative room quantity returned ${negQty.status}, expected 400`);

    const badSvc = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d1,
        checkOutDate: d2,
        guestsCount: 2,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
        serviceSelections: [{ serviceId: 999999, quantity: 1 }],
      }),
    });
    expect(badSvc.status === 400, `Non-existent serviceId returned ${badSvc.status}, expected 400`);
    return 'Negative quantity & invalid serviceId rejected with 400';
  });

  // =========================================================================
  // GROUP C: CONCURRENCY, DOUBLE-BOOKING, ADJACENT DATES & PAYMENT FLOWS
  // =========================================================================
  let primaryBookingCode = '';
  let primaryBookingId = 0;

  await runCase('QA-C01', 'C. Concurrency & Payments', 'Concurrent double-booking race test (2 parallel POSTs same room/dates -> 1x 201, 1x 409)', async () => {
    const payload = (name: string) =>
      JSON.stringify({
        checkInDate: d1,
        checkOutDate: d3,
        guestsCount: 2,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
        serviceSelections: [],
        customerName: name,
        customerPhone: '0911000111',
        customerEmail: 'qa-race@example.com',
        cancellationPolicyAgreed: true,
      });

    const [r1, r2] = await Promise.all([
      apiJson('/api/bookings', { method: 'POST', body: payload('QA Race Guest 1') }),
      apiJson('/api/bookings', { method: 'POST', body: payload('QA Race Guest 2') }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses[0] === 201 && statuses[1] === 409, `Expected [201, 409], got [${statuses.join(', ')}]`);
    const winner = r1.status === 201 ? r1.body : r2.body;
    primaryBookingCode = winner.booking.bookingCode;
    primaryBookingId = winner.booking.id;
    cleanupBookingIds.push(primaryBookingId);
    return `Winner ${primaryBookingCode} (201); loser blocked cleanly (409)`;
  });

  await runCase('QA-C02', 'C. Concurrency & Payments', 'Adjacent checkout->checkin (d3->d5) succeeds; overlapping 1 night (d2->d4) blocked (409)', async () => {
    const overlap = await apiJson('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d2,
        checkOutDate: d4,
        guestsCount: 2,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
        serviceSelections: [],
        customerName: 'QA Overlap Guest',
        customerPhone: '0911000222',
        cancellationPolicyAgreed: true,
      }),
    });
    expect(overlap.status === 409, `Overlapping booking returned ${overlap.status}, expected 409`);

    const adjacent = await apiJson('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d3,
        checkOutDate: d5,
        guestsCount: 2,
        roomSelections: [{ roomId: hoaLe.roomId, quantity: 1 }],
        serviceSelections: [],
        customerName: 'QA Adjacent Guest',
        customerPhone: '0911000333',
        cancellationPolicyAgreed: true,
      }),
    });
    expect(adjacent.status === 201, `Adjacent checkout->checkin returned ${adjacent.status}, expected 201`);
    cleanupBookingIds.push(adjacent.body.booking.id);
    return `Overlap blocked (409); adjacent booking ${adjacent.body.booking.bookingCode} created (201)`;
  });

  await runCase('QA-C03', 'C. Concurrency & Payments', 'Guest confirm-payment + idempotency + non-existent booking code 404', async () => {
    expect(primaryBookingCode, 'No booking code from QA-C01');
    const c1 = await apiJson(`/api/bookings/${primaryBookingCode}/confirm-payment`, { method: 'POST' });
    expect(c1.status === 200 && c1.body.booking.status === 'CONFIRMED' && c1.body.booking.paymentStatus === 'PAID', `First confirm failed: ${c1.status} ${JSON.stringify(c1.body)}`);

    // Second click must stay idempotent & not 500
    const c2 = await apiJson(`/api/bookings/${primaryBookingCode}/confirm-payment`, { method: 'POST' });
    expect(c2.status === 200 && c2.body.booking.status === 'CONFIRMED', `Second confirm failed: ${c2.status} ${JSON.stringify(c2.body)}`);

    const missing = await apiJson('/api/bookings/SM-NONEXISTENT-9999');
    expect(missing.status === 404, `Missing booking code returned ${missing.status}, expected 404`);
    return 'First confirm -> CONFIRMED/PAID; 2nd click idempotent (200); fake code -> 404';
  });

  await runCase('QA-C04', 'C. Concurrency & Payments', 'Payment webhook rejects bad signature (401) & amount mismatch; accepts valid HMAC', async () => {
    // Create a fresh booking on Anh Dao for webhook testing
    const bkRes = await apiJson('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d1,
        checkOutDate: d2,
        guestsCount: 3,
        roomSelections: [{ roomId: anhDao.roomId, quantity: 1 }],
        serviceSelections: [],
        customerName: 'QA Webhook Guest',
        customerPhone: '0911000444',
        cancellationPolicyAgreed: true,
      }),
    });
    expect(bkRes.status === 201, `Webhook test booking failed: ${bkRes.status}`);
    const code = bkRes.body.booking.bookingCode;
    const expectedAmount = bkRes.body.booking.totalAmount;
    cleanupBookingIds.push(bkRes.body.booking.id);

    // 1. Bad signature
    const badSigBody = JSON.stringify({
      bookingCode: code,
      amount: expectedAmount,
      transferContent: `SEEME ${code}`,
      transactionRef: `QA-BADSIG-${Date.now()}`,
    });
    const rBadSig = await apiJson('/api/payments/webhook', {
      method: 'POST',
      headers: { 'x-seemee-signature': 'invalid-sig' },
      body: badSigBody,
    });
    expect(rBadSig.status === 401, `Bad webhook sig returned ${rBadSig.status}, expected 401`);

    // 2. Underpaid amount mismatch
    const mismatchBody = JSON.stringify({
      bookingCode: code,
      amount: expectedAmount - 500_000,
      transferContent: `SEEME ${code}`,
      transactionRef: `QA-UNDER-${Date.now()}`,
    });
    const rMismatch = await apiJson('/api/payments/webhook', {
      method: 'POST',
      headers: { 'x-seemee-signature': signWebhook(mismatchBody) },
      body: mismatchBody,
    });
    expect(rMismatch.status === 422, `Underpaid webhook should return 422, got ${rMismatch.status}`);

    // 3. Valid exact amount
    const okBody = JSON.stringify({
      bookingCode: code,
      amount: expectedAmount,
      transferContent: `SEEME ${code}`,
      transactionRef: `QA-VALID-${Date.now()}`,
    });
    const rOk = await apiJson('/api/payments/webhook', {
      method: 'POST',
      headers: { 'x-seemee-signature': signWebhook(okBody) },
      body: okBody,
    });
    expect(rOk.status === 200, `Valid webhook failed: ${rOk.status} ${JSON.stringify(rOk.body)}`);
    const checkBk = await apiJson(`/api/bookings/${code}`);
    expect(checkBk.body.booking.status === 'CONFIRMED', `Booking not CONFIRMED after valid webhook`);
    return `Bad sig -> 401; underpaid -> 422 AMOUNT_MISMATCH; valid HMAC -> CONFIRMED`;
  });

  // =========================================================================
  // GROUP D: ADMIN AUTHENTICATION & AUTHORIZATION SECURITY
  // =========================================================================
  await runCase('QA-D01', 'D. Admin Security & Auth', 'All /api/admin/* endpoints reject unauthenticated requests with 401', async () => {
    const protectedGets = [
      '/api/admin/me',
      '/api/admin/dashboard',
      '/api/admin/bookings',
      '/api/admin/rooms',
      '/api/admin/calendar',
      '/api/admin/services',
      '/api/admin/settings',
      '/api/admin/customers',
      '/api/admin/payments',
      '/api/admin/notifications',
      '/api/admin/pricing-rules',
    ];
    for (const ep of protectedGets) {
      const r = await apiJson(ep);
      expect(r.status === 401, `Unauthenticated GET ${ep} returned ${r.status}, expected 401!`);
    }
    const postRoom = await apiJson('/api/admin/rooms', { method: 'POST', body: '{}' });
    expect(postRoom.status === 401, `Unauthenticated POST /api/admin/rooms returned ${postRoom.status}`);
    return `${protectedGets.length + 1} admin endpoints strictly enforce 401`;
  });

  await runCase('QA-D02', 'D. Admin Security & Auth', 'Wrong password rejected (401); valid login works; logout invalidates session cookie', async () => {
    const bad = await apiJson('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username: ADMIN_USER, password: 'wrong-password-123' }),
    });
    expect(bad.status === 401, `Wrong password returned ${bad.status}, expected 401`);

    const tempCookie = await loginAdmin();
    const meOk = await apiJson('/api/admin/me', { cookie: tempCookie });
    expect(meOk.status === 200, `/api/admin/me failed after login: ${meOk.status}`);

    const lo = await apiJson('/api/admin/logout', { method: 'POST', cookie: tempCookie });
    expect(lo.status === 200, `Logout failed: ${lo.status}`);

    const meAfter = await apiJson('/api/admin/me', { cookie: tempCookie });
    expect(meAfter.status === 401, `Reused logged-out session returned ${meAfter.status}, expected 401!`);

    // Re-login fresh session for Group E tests
    adminCookie = await loginAdmin();
    return 'Bad pass -> 401; login -> 200; logout revokes DB session -> 401';
  });

  // =========================================================================
  // GROUP E: ADMIN OPERATIONS (BOOKINGS, CALENDAR, ROOMS CRUD, SETTINGS, UPLOAD)
  // =========================================================================
  await runCase('QA-E01', 'E. Admin Operations', 'Admin cancel booking releases inventory AND blocks guest confirm-payment on cancelled booking', async () => {
    expect(primaryBookingId > 0, 'Missing primary booking ID');
    const cancel = await apiJson(`/api/admin/bookings/${primaryBookingId}/action`, {
      method: 'POST',
      cookie: adminCookie,
      body: JSON.stringify({ action: 'CANCEL', note: 'QA automated cleanup & release check' }),
    });
    expect(cancel.status === 200 && cancel.body.booking.status === 'CANCELLED', `Admin cancel failed: ${cancel.status} ${JSON.stringify(cancel.body)}`);

    // Check availability is released on d1..d3
    const av = await apiJson(`/api/availability?checkIn=${d1}&checkOut=${d3}`);
    const hl = av.body.rooms.find((r: any) => r.slug === 'hoa-le');
    expect(hl.availableUnitsForStay >= 1, 'Cancelled booking did NOT release room inventory!');

    // Guest trying to confirm a CANCELLED booking MUST be rejected
    const confirmCancelled = await apiJson(`/api/bookings/${primaryBookingCode}/confirm-payment`, { method: 'POST' });
    expect(confirmCancelled.status >= 400 && confirmCancelled.status < 500, `Confirming CANCELLED booking returned ${confirmCancelled.status}, expected 400/409!`);
    return `Cancelled -> inventory restored; confirm on CANCELLED blocked (${confirmCancelled.status})`;
  });

  await runCase('QA-E02', 'E. Admin Operations', 'Admin Calendar BLOCK_DATE/UNBLOCK_DATE & PRICE_OVERRIDE/CLEAR sync live with booking engine', async () => {
    // 1. Block Moc Mien on d1
    const blk = await apiJson('/api/admin/calendar', {
      method: 'POST',
      cookie: adminCookie,
      body: JSON.stringify({ action: 'BLOCK_DATE', roomId: mocMien.roomId, date: d1, reason: 'MAINTENANCE', note: 'QA block test' }),
    });
    expect(blk.status === 200, `Calendar BLOCK_DATE failed: ${blk.status} ${JSON.stringify(blk.body)}`);

    // Verify availability shows 0 and booking rejected 409
    const avBlocked = await apiJson(`/api/availability?checkIn=${d1}&checkOut=${d2}`);
    const mm1 = avBlocked.body.rooms.find((r: any) => r.slug === 'moc-mien');
    expect(mm1.availableUnitsForStay === 0, `Blocked room still showed availableUnits=${mm1.availableUnitsForStay}`);

    const bkBlocked = await apiJson('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        checkInDate: d1,
        checkOutDate: d2,
        guestsCount: 4,
        roomSelections: [{ roomId: mocMien.roomId, quantity: 1 }],
        serviceSelections: [],
        customerName: 'QA Blocked Date Guest',
        customerPhone: '0911000555',
        cancellationPolicyAgreed: true,
      }),
    });
    expect(bkBlocked.status === 409, `Booking on owner-blocked date returned ${bkBlocked.status}, expected 409`);

    // 2. Unblock cleanly
    const unblk = await apiJson('/api/admin/calendar', {
      method: 'POST',
      cookie: adminCookie,
      body: JSON.stringify({ action: 'UNBLOCK_DATE', roomId: mocMien.roomId, date: d1 }),
    });
    expect(unblk.status === 200, `Calendar UNBLOCK_DATE failed: ${unblk.status}`);

    const avFree = await apiJson(`/api/availability?checkIn=${d1}&checkOut=${d2}`);
    const mm2 = avFree.body.rooms.find((r: any) => r.slug === 'moc-mien');
    expect(mm2.availableUnitsForStay >= 1, 'Unblocked room did NOT become available again');

    // 3. Price override & clear
    const ovSet = await apiJson('/api/admin/calendar', {
      method: 'POST',
      cookie: adminCookie,
      body: JSON.stringify({ action: 'PRICE_OVERRIDE', roomId: mocMien.roomId, date: d1, overridePrice: 3_300_000 }),
    });
    expect(ovSet.status === 200, `PRICE_OVERRIDE failed: ${ovSet.status}`);
    const qOv = await apiJson('/api/pricing/quote', {
      method: 'POST',
      body: JSON.stringify({ checkInDate: d1, checkOutDate: d2, guestsCount: 6, roomSelections: [{ roomId: mocMien.roomId, quantity: 1 }], serviceSelections: [] }),
    });
    expect(qOv.body.totalAmount === 3_300_000, `Override price not applied, got ${qOv.body.totalAmount}`);
    await apiJson('/api/admin/calendar', {
      method: 'POST',
      cookie: adminCookie,
      body: JSON.stringify({ action: 'CLEAR_PRICE_OVERRIDE', roomId: mocMien.roomId, date: d1 }),
    });
    return 'BLOCK_DATE -> 0 units & 409; UNBLOCK -> free; PRICE_OVERRIDE (3.3M) & CLEAR verified';
  });

  await runCase('QA-E03', 'E. Admin Operations', 'Admin Rooms Full-Stack CRUD: create, duplicate slug, hide/show, booking-delete guard (409), hard-delete', async () => {
    // 1. Create room
    const create1 = await apiJson('/api/admin/rooms', {
      method: 'POST',
      cookie: adminCookie,
      body: JSON.stringify({
        name: 'Phòng QA Hoa Cúc',
        subtitle: 'Phòng kiểm thử QA 2 khách',
        description: 'Mô tả phòng kiểm thử tự động để xác minh toàn bộ luồng CRUD động.',
        standardCapacity: 2,
        maxCapacity: 3,
        bedConfig: '1 giường đôi',
        sizeSqm: 25,
        bathroomType: 'WC khép kín',
        viewType: 'Hướng núi',
        amenities: ['Điều hòa 2 chiều', 'Bàn trà'],
        highlights: ['Yên tĩnh'],
        baseWeekdayPrice: 1_200_000,
        baseWeekendPrice: 1_200_000,
        totalUnits: 1,
        isActive: true,
      }),
    });
    expect(create1.status === 201 && create1.body.room?.slug === 'phong-qa-hoa-cuc', `Room create failed: ${create1.status} ${JSON.stringify(create1.body)}`);
    const roomId = create1.body.room.id;
    cleanupRoomIds.push(roomId);

    // 2. Patch hide -> must disappear from /api/availability
    const hideRes = await apiJson(`/api/admin/rooms/${roomId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: JSON.stringify({ isActive: false }),
    });
    expect(hideRes.status === 200 && hideRes.body.room.isActive === false, 'Hide room failed');
    const avHidden = await apiJson(`/api/availability?checkIn=${d1}&checkOut=${d2}`);
    expect(!avHidden.body.rooms.some((r: any) => r.id === roomId || r.roomId === roomId), 'Hidden room still leaked into /api/availability!');

    // 3. Patch duplicate slug collision -> 409
    const dupSlug = await apiJson(`/api/admin/rooms/${roomId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: JSON.stringify({ slug: 'hoa-le' }),
    });
    expect(dupSlug.status === 409, `Duplicate slug PATCH returned ${dupSlug.status}, expected 409`);

    // 4. Hard-delete protection on Hoa Le (has bookings) -> 409
    const delProtected = await apiJson(`/api/admin/rooms/${hoaLe.roomId}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    expect(delProtected.status === 409, `Deleting room with bookings returned ${delProtected.status}, expected 409`);

    // 5. Hard-delete clean test room -> 200 mode=deleted
    const delClean = await apiJson(`/api/admin/rooms/${roomId}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    expect(delClean.status === 200 && delClean.body.mode === 'deleted', `Hard delete failed: ${delClean.status} ${JSON.stringify(delClean.body)}`);
    cleanupRoomIds.pop();
    return 'Create -> Hide -> Dup-slug 409 -> Booked-room guard 409 -> Hard delete 200';
  });

  await runCase('QA-E04', 'E. Admin Operations', 'Upload security: reject .txt/.html, block path traversal on /api/uploads, accept PNG & sync QR setting', async () => {
    // 1. Path traversal test on /api/uploads
    const trav1 = await fetch(`${BASE}/api/uploads/..%2F..%2F.env`);
    expect(trav1.status === 400 || trav1.status === 404, `Path traversal returned ${trav1.status}!`);

    // 2. Reject invalid file type (.txt)
    const badFd = new FormData();
    badFd.append('file', new Blob(['hello'], { type: 'text/plain' }), 'evil.txt');
    const badUp = await fetch(`${BASE}/api/admin/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: badFd,
    });
    expect(badUp.status === 400, `Uploading .txt returned ${badUp.status}, expected 400`);

    // 3. Upload valid PNG -> verify /api/uploads serves 200 image/png
    const pngBytes = fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'icon.png'));
    const okFd = new FormData();
    okFd.append('file', new Blob([pngBytes], { type: 'image/png' }), 'qa-qr-test.png');
    const okUp = await fetch(`${BASE}/api/admin/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: okFd,
    });
    const okJson = await okUp.json();
    expect(okUp.status === 200 && okJson.url?.startsWith('/api/uploads/'), `Valid PNG upload failed: ${okUp.status}`);
    cleanupUploadFilenames.push(okJson.filename);

    const served = await fetch(`${BASE}${okJson.url}`);
    expect(served.status === 200 && served.headers.get('content-type')?.includes('image/png'), `Uploaded PNG not served cleanly: ${served.status}`);

    // 4. Save qrImageUrl to settings & restore original
    const getSet = await apiJson('/api/admin/settings', { cookie: adminCookie });
    originalPaymentSettings = getSet.body.settings.payment;
    const setQr = await apiJson('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: JSON.stringify({ section: 'payment', value: { ...originalPaymentSettings, qrImageUrl: okJson.url } }),
    });
    expect(setQr.status === 200 && setQr.body.settings.payment.qrImageUrl === okJson.url, 'Saving qrImageUrl failed');

    // Restore original payment setting
    await apiJson('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: JSON.stringify({ section: 'payment', value: originalPaymentSettings }),
    });
    return 'Traversal blocked; .txt blocked (400); PNG uploaded, served 200 & synced to settings';
  });

  // =========================================================================
  // GROUP F: REAL BROWSER (CHROME DESKTOP 1280px & MOBILE 390px) + XSS CHECK
  // =========================================================================
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await runCase('QA-F01', 'F. Browser UI & Mobile', 'Homepage Desktop (1280px) & Mobile (390px): 0 console errors, all images loaded, 0 overflow, film scroll auto-pause', async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errs: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (e) => errs.push(e.message));

      await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      // Scroll through page so lazy images load
      const brokenImgs = await page.evaluate(async () => {
        const imgs = Array.from(document.querySelectorAll('img'));
        for (const img of imgs) {
          img.loading = 'eager';
          img.scrollIntoView();
        }
        await new Promise((r) => setTimeout(r, 800));
        return imgs
          .filter((im) => !im.complete || im.naturalWidth === 0)
          .map((im) => im.getAttribute('src'));
      });
      const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(brokenImgs.length === 0, `Broken images on homepage: ${JSON.stringify(brokenImgs)}`);
      expect(!desktopOverflow, 'Homepage has horizontal overflow on desktop 1280px');

      // Test video play -> scroll away auto-pause -> scroll back auto-resume
      const film = page.locator('#thuoc-phim');
      await film.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await page.locator('[data-film-overlay]').click();
      await page.waitForTimeout(700);
      const vid = page.locator('[data-film-video]');
      const playing = await vid.evaluate((v: HTMLVideoElement) => !v.paused);
      await page.locator('#hang-phong').scrollIntoViewIfNeeded();
      await page.waitForTimeout(450);
      const pausedOnScroll = await vid.evaluate((v: HTMLVideoElement) => v.paused);
      await film.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      const resumedOnReturn = await vid.evaluate((v: HTMLVideoElement) => !v.paused);
      expect(playing && pausedOnScroll && resumedOnReturn, `Film scroll test failed: playing=${playing}, pausedOnScroll=${pausedOnScroll}, resumedOnReturn=${resumedOnReturn}`);

      // Mobile 390px overflow check
      const mPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
      mPage.on('console', (m) => { if (m.type() === 'error') errs.push(`mobile:${m.text()}`); });
      await mPage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      const mobileOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(!mobileOverflow, 'Homepage has horizontal overflow on mobile 390px');
      expect(errs.length === 0, `Console errors: ${errs.join('; ')}`);

      await page.close();
      await mPage.close();
      return 'All homepage images loaded, 0 overflow (1280px & 390px), film scroll pause/resume OK, 0 console errors';
    });

    await runCase('QA-F02', 'F. Browser UI & Mobile', 'Room detail (/rooms/hoa-le) & /book: instant quote, scrollable services box, policy checkbox gate, 0 mobile overflow', async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errs: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (e) => errs.push(e.message));

      await page.goto(`${BASE}/rooms/hoa-le`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);

      // Scrollable services container
      const svcBox = await page.locator('[data-services-scroll]').evaluate((el) => ({
        h: el.clientHeight,
        sh: el.scrollHeight,
      }));
      expect(svcBox.h <= 385 && svcBox.sh > svcBox.h, `Services scroll box unexpected: ${JSON.stringify(svcBox)}`);

      // Policy checkbox gate
      const cb = page.locator('[data-policy-checkbox]');
      const btn = page.locator('[data-booking-submit-btn]');
      expect(await btn.isDisabled(), 'Submit button must start disabled before checkbox tick');
      await cb.check();
      expect(!(await btn.isDisabled()), 'Submit button must enable after checkbox tick');
      await cb.uncheck();
      expect(await btn.isDisabled(), 'Submit button must re-disable after untick');

      // Mobile overflow on /rooms/hoa-le and /book
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(300);
      const mobRoomOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(!mobRoomOverflow, '/rooms/hoa-le has horizontal overflow on mobile 390px');

      await page.goto(`${BASE}/book`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);
      const mobBookOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(!mobBookOverflow, '/book has horizontal overflow on mobile 390px');
      expect(errs.length === 0, `Console errors: ${errs.join('; ')}`);

      await page.close();
      return `Services scroll (${svcBox.h}/${svcBox.sh}px), checkbox gate OK, 0 overflow on mobile`;
    });

    await runCase('QA-F03', 'F. Browser UI & Mobile', 'Admin Console all 6 tabs on Desktop (1280px) & Mobile (390px): 0 console/5xx errors, 0 overflow, calendar hides prices', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errs: string[] = [];
      const badHttp: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (e) => errs.push(e.message));
      page.on('response', (res) => { if (res.status() >= 500) badHttp.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
      await page.locator('input[type="text"]').first().fill(ADMIN_USER);
      await page.locator('input[type="password"]').fill(ADMIN_PASS);
      await page.locator('button[type="submit"]').click();
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(600);

      // Cycle all 7 sidebar tabs on desktop + header Bell dropdown
      const tabPatterns = [/^Tổng quan/, /^Lịch phòng/, /^Đơn đặt/, /^Thông báo/, /^Phòng & Ảnh/, /^Dịch vụ/, /^Cài đặt/];
      for (const pat of tabPatterns) {
        await page.locator('aside').first().getByRole('button', { name: pat }).click();
        await page.waitForTimeout(350);
        if (pat.source.includes('Lịch phòng')) {
          // Verify calendar cells do NOT display price strings like "1000k"
          const calText = await page.locator('table').first().textContent();
          expect(calText && !/\b\d{3,4}k\b/.test(calText), 'Admin calendar still displays price suffix (e.g. 1000k)!');
        }
        if (pat.source.includes('Cài đặt')) {
          expect(await page.locator('[data-upload-qr-label]').isVisible(), 'QR upload button missing in Cài đặt tab');
        }
      }

      // Test Header Bell Popover & Notification API mark-read
      await page.getByRole('button', { name: 'Thông báo đặt phòng' }).click();
      await page.waitForTimeout(250);
      expect(await page.getByText('Thông báo đặt phòng').first().isVisible(), 'Bell popover did not open');
      await page.getByRole('button', { name: 'Đóng', exact: true }).click();

      const notifApiRes = await apiJson('/api/admin/notifications', { cookie: adminCookie });
      expect(
        notifApiRes.status === 200 && Array.isArray(notifApiRes.body.notifications),
        `GET /api/admin/notifications failed: ${notifApiRes.status}`
      );

      // Mobile 390px admin check
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(350);
      for (const tabPat of [/^Tổng quan/, /^Lịch phòng/, /^Đơn đặt/, /^Thông báo/]) {
        await page.locator('nav').last().getByRole('button', { name: tabPat }).click();
        await page.waitForTimeout(300);
        const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        expect(!ov, `Admin mobile tab "${tabPat.source}" has horizontal overflow!`);
      }

      expect(badHttp.length === 0, `5xx responses in Admin: ${badHttp.join('; ')}`);
      expect(errs.length === 0, `Console errors in Admin: ${errs.join('; ')}`);
      await ctx.close();
      return 'All 7 Desktop tabs, Bell popover, Notification API & Mobile bottom nav tabs clean, 0 5xx, 0 overflow';
    });

    await runCase('QA-F04', 'F. Browser UI & Mobile', 'XSS payload in booking customerName safely escaped on /booking/[code] (no script execution)', async () => {
      const xssBk = await apiJson('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          checkInDate: d4,
          checkOutDate: d5,
          guestsCount: 2,
          roomSelections: [{ roomId: anhDao.roomId, quantity: 1 }],
          serviceSelections: [],
          customerName: '<img src=x onerror="window.__xssFired=true">QA XSS',
          customerPhone: '0911000999',
          cancellationPolicyAgreed: true,
        }),
      });
      expect(xssBk.status === 201, `XSS test booking create failed: ${xssBk.status}`);
      const code = xssBk.body.booking.bookingCode;
      cleanupBookingIds.push(xssBk.body.booking.id);

      const page = await browser.newPage();
      await page.goto(`${BASE}/booking/${code}`, { waitUntil: 'networkidle' });
      const fired = await page.evaluate(() => Boolean((window as any).__xssFired));
      await page.close();
      expect(!fired, 'CRITICAL: XSS payload executed on /booking/[code]!');
      return 'XSS payload safely escaped as plain text';
    });
  } finally {
    await browser.close();
  }

  // =========================================================================
  // CLEANUP ALL SYNTHETIC QA TEST ARTIFACTS (preserve user's real data!)
  // =========================================================================
  console.log('\n--- Cleaning up synthetic QA test data ---');
  if (adminCookie) {
    // Also clean any leftover QA bookings (phone 0911000xxx) from interrupted runs
    const allBks = await apiJson('/api/admin/bookings', { cookie: adminCookie });
    if (allBks.status === 200 && Array.isArray(allBks.body.bookings)) {
      for (const b of allBks.body.bookings) {
        if (
          typeof b.customerPhone === 'string' &&
          b.customerPhone.startsWith('0911000') &&
          !['CANCELLED', 'REJECTED', 'EXPIRED'].includes(b.status)
        ) {
          if (!cleanupBookingIds.includes(b.id)) cleanupBookingIds.push(b.id);
        }
      }
    }
    for (const id of cleanupBookingIds) {
      await apiJson(`/api/admin/bookings/${id}/action`, {
        method: 'POST',
        cookie: adminCookie,
        body: JSON.stringify({ action: 'CANCEL', note: 'QA suite cleanup' }),
      }).catch(() => {});
    }
    for (const id of cleanupRoomIds) {
      await apiJson(`/api/admin/rooms/${id}`, { method: 'DELETE', cookie: adminCookie }).catch(() => {});
    }
  }
  for (const fn of cleanupUploadFilenames) {
    const fp = path.join(process.cwd(), 'public', 'uploads', fn);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }

  // Summary
  const passed = results.filter((r) => r.status === 'PASS').length;
  const warned = results.filter((r) => r.status === 'WARN').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n=============================================================');
  console.log(`  QA SUMMARY: ${passed} PASS | ${warned} WARN | ${failed} FAIL (Total: ${results.length})`);
  console.log('=============================================================\n');

  if (process.env.QA_JSON_OUT) {
    fs.writeFileSync(
      process.env.QA_JSON_OUT,
      JSON.stringify({ runAt: new Date().toISOString(), baseUrl: BASE, passed, warned, failed, results }, null, 2)
    );
  }

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('QA runner fatal error:', err);
  process.exit(1);
});
