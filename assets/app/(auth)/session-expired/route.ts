import { NextRequest, NextResponse } from 'next/server';

import { safeRedirectPath } from 'utils/destination';
import { AUTH_COOKIES, ExpiredSessionError, fetchProfile } from 'utils/profile';

export async function GET(req: NextRequest) {
  const token = req.cookies.get('access_token')?.value;
  const userId = req.cookies.get('user_id')?.value;

  // A redirect from webmail stays cross-site through the whole chain.
  // Confirm expiry before letting an external link sign anyone out.
  if (req.headers.get('sec-fetch-site') === 'cross-site') {
    // Subresource requests may omit SameSite cookies. Leave them untouched.
    if (!token || !userId)
      return NextResponse.redirect(new URL('/login', req.nextUrl));
    try {
      await fetchProfile(token, userId);
      return NextResponse.redirect(new URL('/submissions', req.nextUrl));
    } catch (error) {
      if (!(error instanceof ExpiredSessionError)) throw error;
    }
  }

  const login = new URL('/login', req.nextUrl);
  const destination = safeRedirectPath(
    req.nextUrl.searchParams.get('destination'),
    ''
  );
  if (destination) login.searchParams.set('destination', destination);
  const response = NextResponse.redirect(login);
  AUTH_COOKIES.forEach((name) => response.cookies.delete(name));
  return response;
}
