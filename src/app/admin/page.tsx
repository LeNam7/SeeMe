import React from 'react';
import type { Metadata, Viewport } from 'next';
import { ensureSeeded } from '@/db/seed';
import { getAdminSession } from '@/lib/auth';
import { AdminConsole } from '@/components/AdminConsole';

export const dynamic = 'force-dynamic';

export const viewport: Viewport = {
  themeColor: '#221f1c',
};

export const metadata: Metadata = {
  title: 'Hệ thống Quản trị SEEME Homestay',
  robots: { index: false, follow: false },
  manifest: '/manifest-admin.json',
  appleWebApp: {
    capable: true,
    title: 'SEEME Admin',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
};

export default async function AdminPage() {
  await ensureSeeded();
  const session = await getAdminSession();
  return <AdminConsole initialSession={session} />;
}
