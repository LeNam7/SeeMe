import * as webpushMod from 'web-push';
import { count, eq } from 'drizzle-orm';
import { db, ensureDbSchema, schema } from '@/db';

const webpush =
  (webpushMod as unknown as { default?: typeof webpushMod }).default || webpushMod;

const VAPID_SETTING_KEY = 'web_push_vapid_keys';
const LAST_PUSH_STATUS_KEY = 'web_push_last_status';

export interface PushDeliveryDiagnostic {
  at: string;
  title: string;
  total: number;
  sent: number;
  failed: number;
  removed: number;
  lastError: string | null;
}

export interface SubscribedDeviceSummary {
  id: number;
  deviceLabel: string;
  gatewayHost: string;
  updatedAt: string;
}

export interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  bookingCode?: string;
}

let cachedVapid: VapidKeyPair | null = null;

function resolveVapidSubject(): string {
  const explicit = process.env.VAPID_SUBJECT?.trim();
  if (explicit && (explicit.startsWith('mailto:') || explicit.startsWith('https://'))) {
    return explicit;
  }
  // Apple Push (web.push.apple.com) & FCM both reliably accept mailto: subjects
  return 'mailto:admin@seemehomestay.vn';
}

export async function getOrCreateVapidKeys(): Promise<VapidKeyPair> {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim() || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = resolveVapidSubject();

  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject };
  }

  if (cachedVapid) {
    return cachedVapid;
  }

  await ensureDbSchema();
  const [existing] = await db
    .select()
    .from(schema.siteSettings)
    .where(eq(schema.siteSettings.key, VAPID_SETTING_KEY));

  if (existing && existing.value && typeof existing.value === 'object') {
    const val = existing.value as Partial<VapidKeyPair>;
    if (typeof val.publicKey === 'string' && typeof val.privateKey === 'string' && val.publicKey && val.privateKey) {
      cachedVapid = {
        publicKey: val.publicKey,
        privateKey: val.privateKey,
        subject,
      };
      return cachedVapid;
    }
  }

  // Generate fresh RFC 8292 VAPID keypair and persist in PostgreSQL site_settings
  const generated = webpush.generateVAPIDKeys();
  const toStore = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    createdAt: new Date().toISOString(),
  };

  await db
    .insert(schema.siteSettings)
    .values({ key: VAPID_SETTING_KEY, value: toStore })
    .onConflictDoNothing();

  // Re-read in case of concurrent cold-start generation
  const [stored] = await db
    .select()
    .from(schema.siteSettings)
    .where(eq(schema.siteSettings.key, VAPID_SETTING_KEY));

  const val = (stored?.value || toStore) as Partial<VapidKeyPair>;
  cachedVapid = {
    publicKey: String(val.publicKey || generated.publicKey),
    privateKey: String(val.privateKey || generated.privateKey),
    subject,
  };
  return cachedVapid;
}

export async function savePushSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  username: string;
  deviceLabel?: string;
  userAgent?: string;
}) {
  await ensureDbSchema();
  const now = new Date();
  await db
    .insert(schema.pushSubscriptions)
    .values({
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      username: input.username,
      deviceLabel: input.deviceLabel || null,
      userAgent: input.userAgent || null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.pushSubscriptions.endpoint,
      set: {
        p256dh: input.p256dh,
        auth: input.auth,
        username: input.username,
        deviceLabel: input.deviceLabel || null,
        userAgent: input.userAgent || null,
        updatedAt: now,
      },
    });
}

export async function removePushSubscription(endpoint: string) {
  await ensureDbSchema();
  await db
    .delete(schema.pushSubscriptions)
    .where(eq(schema.pushSubscriptions.endpoint, endpoint));
}

export async function getPushSubscriptionsCount(): Promise<number> {
  await ensureDbSchema();
  const [{ value }] = await db.select({ value: count() }).from(schema.pushSubscriptions);
  return Number(value || 0);
}

export async function getPushDiagnostics(): Promise<{
  devices: SubscribedDeviceSummary[];
  lastStatus: PushDeliveryDiagnostic | null;
}> {
  await ensureDbSchema();
  const [rows, statusRows] = await Promise.all([
    db.select().from(schema.pushSubscriptions),
    db
      .select()
      .from(schema.siteSettings)
      .where(eq(schema.siteSettings.key, LAST_PUSH_STATUS_KEY)),
  ]);

  const devices: SubscribedDeviceSummary[] = rows.map((r) => {
    let gatewayHost = 'unknown';
    try {
      gatewayHost = new URL(r.endpoint).host;
    } catch {}
    return {
      id: r.id,
      deviceLabel: r.deviceLabel || 'Thiết bị quản trị',
      gatewayHost,
      updatedAt: r.updatedAt.toISOString(),
    };
  });

  const lastStatus =
    statusRows[0] && statusRows[0].value && typeof statusRows[0].value === 'object'
      ? (statusRows[0].value as PushDeliveryDiagnostic)
      : null;

  return { devices, lastStatus };
}

async function saveLastPushDiagnostic(diag: PushDeliveryDiagnostic) {
  await db
    .insert(schema.siteSettings)
    .values({ key: LAST_PUSH_STATUS_KEY, value: diag, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: schema.siteSettings.key,
      set: { value: diag, updatedAt: new Date() },
    })
    .catch(() => {});
}

export async function sendOwnerPushNotification(
  payload: PushPayload,
  onlyEndpoint?: string
): Promise<{ total: number; sent: number; failed: number; removed: number; lastError?: string }> {
  await ensureDbSchema();
  const subs = onlyEndpoint
    ? await db
        .select()
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.endpoint, onlyEndpoint))
    : await db.select().from(schema.pushSubscriptions);

  if (subs.length === 0) {
    return { total: 0, sent: 0, failed: 0, removed: 0 };
  }

  const vapid = await getOrCreateVapidKeys();
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const jsonBody = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/admin',
    tag: payload.tag || 'seemee-booking',
    bookingCode: payload.bookingCode || '',
    timestamp: Date.now(),
  });

  let sent = 0;
  let failed = 0;
  let removed = 0;
  let lastError: string | undefined;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          jsonBody,
          { TTL: 3600, urgency: 'high' }
        );
        sent += 1;
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        const bodyText =
          typeof err === 'object' && err !== null && 'body' in err
            ? String((err as { body?: unknown }).body || '')
            : '';
        if (statusCode === 404 || statusCode === 410) {
          await removePushSubscription(sub.endpoint).catch(() => {});
          removed += 1;
          lastError = `HTTP ${statusCode} (thiết bị hết hạn, đã tự gỡ): ${bodyText}`.trim();
        } else {
          failed += 1;
          lastError = `HTTP ${statusCode || 'ERR'}: ${bodyText || (err instanceof Error ? err.message : String(err))}`.trim();
        }
      }
    })
  );

  await saveLastPushDiagnostic({
    at: new Date().toISOString(),
    title: payload.title,
    total: subs.length,
    sent,
    failed,
    removed,
    lastError: lastError || null,
  });

  return { total: subs.length, sent, failed, removed, lastError };
}
