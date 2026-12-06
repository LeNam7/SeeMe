import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { ensureSeeded } from '@/db/seed';
import { requireAdminApi } from '@/lib/admin-guard';

const reviewPlatformSchema = z.enum(['GOOGLE_MAPS', 'FACEBOOK']);

const createReviewSchema = z.object({
  authorName: z.string().trim().min(2).max(120),
  sourcePlatform: reviewPlatformSchema.default('GOOGLE_MAPS'),
  sourceLabel: z.string().trim().min(2).max(160).optional(),
  sourceDate: z.string().trim().min(2).max(80),
  rating: z.number().int().min(1).max(5).default(5),
  quote: z.string().trim().min(5).max(2000),
  isPublished: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(50),
});

const patchReviewSchema = z.object({
  id: z.number().int().positive(),
  authorName: z.string().trim().min(2).max(120).optional(),
  sourcePlatform: reviewPlatformSchema.optional(),
  sourceLabel: z.string().trim().min(2).max(160).optional(),
  sourceDate: z.string().trim().min(2).max(80).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  quote: z.string().trim().min(5).max(2000).optional(),
  isPublished: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

function defaultSourceLabel(platform: 'GOOGLE_MAPS' | 'FACEBOOK'): string {
  return platform === 'GOOGLE_MAPS'
    ? 'Đánh giá trên Google Maps'
    : 'Đánh giá công khai trên Facebook Fanpage';
}

export async function GET() {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const reviews = await db
    .select()
    .from(schema.reviews)
    .orderBy(asc(schema.reviews.sortOrder), asc(schema.reviews.id));
  return NextResponse.json({ reviews });
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dữ liệu đánh giá không hợp lệ.' }, { status: 400 });
  }

  const data = parsed.data;
  const [created] = await db
    .insert(schema.reviews)
    .values({
      authorName: data.authorName,
      sourcePlatform: data.sourcePlatform,
      sourceLabel: data.sourceLabel || defaultSourceLabel(data.sourcePlatform),
      sourceDate: data.sourceDate,
      rating: data.rating,
      quote: data.quote,
      isPublished: data.isPublished,
      sortOrder: data.sortOrder,
    })
    .returning();

  return NextResponse.json({ review: created }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = patchReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dữ liệu cập nhật đánh giá không hợp lệ.' }, { status: 400 });
  }

  const { id, ...fields } = parsed.data;
  const updatePayload: Record<string, unknown> = {};
  if (fields.authorName !== undefined) updatePayload.authorName = fields.authorName;
  if (fields.sourcePlatform !== undefined) {
    updatePayload.sourcePlatform = fields.sourcePlatform;
    if (fields.sourceLabel === undefined) {
      updatePayload.sourceLabel = defaultSourceLabel(fields.sourcePlatform);
    }
  }
  if (fields.sourceLabel !== undefined) updatePayload.sourceLabel = fields.sourceLabel;
  if (fields.sourceDate !== undefined) updatePayload.sourceDate = fields.sourceDate;
  if (fields.rating !== undefined) updatePayload.rating = fields.rating;
  if (fields.quote !== undefined) updatePayload.quote = fields.quote;
  if (fields.isPublished !== undefined) updatePayload.isPublished = fields.isPublished;
  if (fields.sortOrder !== undefined) updatePayload.sortOrder = fields.sortOrder;

  const [updated] = await db
    .update(schema.reviews)
    .set(updatePayload)
    .where(eq(schema.reviews.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: 'Không tìm thấy đánh giá.' }, { status: 404 });
  }
  return NextResponse.json({ review: updated });
}

export async function DELETE(req: NextRequest) {
  await ensureSeeded();
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Thiếu ID đánh giá.' }, { status: 400 });
  }

  await db.delete(schema.reviews).where(eq(schema.reviews.id, id));
  return NextResponse.json({ ok: true });
}
