import type { NextConfig } from 'next';

const config: NextConfig = {
  // Static files only: deployed to Cloudflare Pages, no server runtime.
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  transpilePackages: ['@funpath/core', '@funpath/shared', '@funpath/sim'],
};

export default config;
