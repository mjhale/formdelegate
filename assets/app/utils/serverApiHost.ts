import 'server-only';

export const serverApiHost =
  process.env.INTERNAL_API_HOST || process.env.NEXT_PUBLIC_API_HOST;
