import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { ensureSeeded } from '@/db/seed';
import { getAllSiteSettings } from '@/lib/settings';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicFooter } from '@/components/PublicFooter';
import { MediaLibraryClient } from '@/components/MediaLibraryClient';
import { LIBRARY_PHOTOS, LIBRARY_VIDEOS } from '@/data/libraryMedia';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Thư viện Video & Ảnh thực tế | SEEME Homestay Lô Lô Chải',
  description: `Khám phá ${LIBRARY_VIDEOS.length} thước phim và ${LIBRARY_PHOTOS.length} hình ảnh thực tế tại SEEME Homestay, thôn Lô Lô Chải, dưới chân Cột cờ Lũng Cú, Hà Giang.`,
};

export default async function MediaLibraryPage() {
  await ensureSeeded();
  const settings = await getAllSiteSettings();

  return (
    <>
      <PublicHeader hotline={settings.brand.hotline} hotlineRaw={settings.brand.hotlineRaw} />
      <main id="top" className="pb-16 lg:pb-0">
        <Suspense
          fallback={
            <div className="min-h-[60vh] bg-[#f6f1e7] flex items-center justify-center text-sm text-[#5c5750]">
              Đang tải thư viện thực tế SEEME...
            </div>
          }
        >
          <MediaLibraryClient />
        </Suspense>
      </main>
      <PublicFooter brand={settings.brand} />
    </>
  );
}
