import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  distDir: process.env.BROWSER_TEST === '1' ? '.next/browser-tests' : '.next',
  poweredByHeader: false,
  output: 'standalone',
  async headers() {
    const securityHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
    ];
    if (process.env.NODE_ENV === 'production') {
      securityHeaders.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000' });
    }
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        source: '/winter-night-:width(640|750|828|1080|1200|1920|2048).avif',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
    ];
  },
};

export default nextConfig;
