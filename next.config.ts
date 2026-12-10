import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite', 'web-push'],
  outputFileTracingExcludes: {
    '*': ['./public/assets/library/**'],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
