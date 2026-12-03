/**
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  // Extra hostnames allowed to load the dev server, comma separated, such as
  // a tunnel or tailnet name used to test on a phone. Set in a local env file.
  allowedDevOrigins: (process.env.DEV_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  cacheComponents: true,
  distDir: process.env.NEXT_DIST_DIR || '.next',
  partialPrefetching: true,
  // Proxy submissions so cross-origin redirects do not turn Origin into null.
  async rewrites() {
    return [
      {
        source: '/f/:formId([a-zA-Z0-9-]+)',
        destination: `${process.env.INTERNAL_API_HOST || process.env.NEXT_PUBLIC_API_HOST}/v1/submissions/:formId`,
      },
    ];
  },
  images: {
    qualities: [60, 75],
  },
  output: 'standalone',
};

module.exports = nextConfig;
