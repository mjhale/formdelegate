import { NextRequest, NextResponse } from 'next/server';

import { AUTH_COOKIES } from 'utils/profile';

// Pages redirect here when the API rejects the stored access token. The proxy
// only checks that the auth cookies exist, so they have to be cleared before
// the login page will render instead of bouncing back to the dashboard.
export function GET(req: NextRequest) {
  const response = NextResponse.redirect(new URL('/login', req.nextUrl));

  // Ignore requests started by other sites so they can't sign people out.
  if (req.headers.get('sec-fetch-site') !== 'cross-site') {
    AUTH_COOKIES.forEach((name) => response.cookies.delete(name));
  }

  return response;
}
