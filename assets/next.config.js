const fs = require('fs');
const path = require('path');

const distDir = process.env.NEXT_DIST_DIR || '.next';

// Next adds each dist dir's generated route types to the tsconfig it is given.
// A second dist dir (the e2e suite, a side-by-side preview) gets its own
// tsconfig inside the ignored .next folder, so its types never land in
// tsconfig.json, where they would go stale and fail the main build's type
// check after a route moves.
function tsconfigPathFor(dir) {
  if (dir === '.next') {
    return 'tsconfig.json';
  }

  const file = path.join('.next', `tsconfig.${path.basename(dir)}.json`);
  const toRoot = path.relative(path.dirname(file), '.');
  const toDist = path.relative(path.dirname(file), dir);

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    `${JSON.stringify(
      {
        extends: `${toRoot}/tsconfig.json`,
        include: [
          `${toRoot}/next-env.d.ts`,
          `${toRoot}/**/*.ts`,
          `${toRoot}/**/*.tsx`,
          `./${toDist}/types/**/*.ts`,
          `./${toDist}/dev/types/**/*.ts`,
        ],
        exclude: [`${toRoot}/node_modules`],
      },
      null,
      2
    )}\n`
  );

  return file;
}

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
  distDir,
  partialPrefetching: true,
  // The dashboard page is gone. Old links and bookmarks land on the inbox.
  async redirects() {
    return [
      { source: '/dashboard', destination: '/submissions', permanent: false },
      // The form overview merged into the form's settings page.
      {
        source: '/forms/:formId([0-9a-fA-F-]{36})',
        destination: '/forms/:formId/edit',
        permanent: false,
      },
    ];
  },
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
  typescript: {
    tsconfigPath: tsconfigPathFor(distDir),
  },
};

module.exports = nextConfig;
