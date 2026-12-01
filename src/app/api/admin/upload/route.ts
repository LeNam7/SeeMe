import { NextRequest, NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs/promises';
import { db, ensureDbSchema, schema } from '@/db';
import { requireAdminApi } from '@/lib/admin-guard';

const ALLOWED_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_SIZE_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const { errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Thiếu tệp ảnh tải lên.' }, { status: 400 });
    }

    const ext = ALLOWED_EXT[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: 'Dung lượng ảnh tối đa 4 MB.' }, { status: 400 });
    }

    const safeBase = file.name
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .slice(0, 40);
    const filename = `${Date.now()}-${safeBase || 'photo'}${ext}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    // Persist in PostgreSQL so uploads survive across Vercel Serverless instances
    await ensureDbSchema();
    const normalizedMime = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
    await db
      .insert(schema.uploadedMedia)
      .values({
        filename,
        contentType: normalizedMime,
        dataBase64: bytes.toString('base64'),
        sizeBytes: bytes.length,
      })
      .onConflictDoUpdate({
        target: schema.uploadedMedia.filename,
        set: {
          contentType: normalizedMime,
          dataBase64: bytes.toString('base64'),
          sizeBytes: bytes.length,
        },
      });

    // Best-effort write to local disk (works on local dev & VPS; safely skipped on read-only serverless)
    try {
      const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
      await fs.mkdir(uploadsDir, { recursive: true });
      await fs.writeFile(path.join(uploadsDir, filename), bytes);
    } catch {
      // Read-only filesystem (e.g. Vercel Serverless) — DB copy is authoritative
    }

    return NextResponse.json({
      url: `/api/uploads/${filename}`,
      filename,
      size: file.size,
      sourceType: 'uploaded',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi tải ảnh lên.' },
      { status: 500 }
    );
  }
}
