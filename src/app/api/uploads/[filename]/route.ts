import { NextRequest, NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { db, ensureDbSchema, schema } from '@/db';

export const dynamic = 'force-dynamic';

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    const safeName = path.basename(filename);
    if (!safeName || safeName !== filename || safeName.includes('..')) {
      return new NextResponse('Invalid filename', { status: 400 });
    }

    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      return new NextResponse('Unsupported file type', { status: 400 });
    }

    // 1. Try local disk first (fast path on local dev & VPS)
    try {
      const filePath = path.join(process.cwd(), 'public', 'uploads', safeName);
      const bytes = await fs.readFile(filePath);
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    } catch {
      // Fallback to PostgreSQL media store (authoritative on Vercel Serverless)
    }

    await ensureDbSchema();
    const [media] = await db
      .select()
      .from(schema.uploadedMedia)
      .where(eq(schema.uploadedMedia.filename, safeName))
      .limit(1);

    if (!media) {
      return new NextResponse('File not found', { status: 404 });
    }

    const bytes = Buffer.from(media.dataBase64, 'base64');
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': media.contentType || contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return new NextResponse('File not found', { status: 404 });
  }
}
