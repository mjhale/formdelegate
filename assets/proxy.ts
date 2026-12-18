import { NextRequest, NextResponse } from 'next/server';

const protectedRoutes = [
  '/account',
  '/forms',
  '/submissions',
  '/support',
  '/user-confirmation/request',
];
const publicRoutes = ['/login', '/signup', '/reset-password'];

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  const isProtectedRoute =
    path !== '/submissions/success' &&
    protectedRoutes.some((route) => path.startsWith(route));
  const isPublicRoute = publicRoutes.find((route) => path.startsWith(route));

  const accessToken = req.cookies.get('access_token')?.value;
  const userId = req.cookies.get('user_id')?.value;

  const destination = path + req.nextUrl.search;
  if (isProtectedRoute && (!accessToken || !userId)) {
    const redirectParams = new URLSearchParams({ destination });
    const loginUrl = new URL(`/login?${redirectParams}`, req.nextUrl);
    return NextResponse.redirect(loginUrl);
  }

  if (isPublicRoute && accessToken && userId) {
    return NextResponse.redirect(new URL('/submissions', req.nextUrl));
  }

  // Overwrite any client-provided value. Server components and actions need
  // the original address when the API rejects an otherwise present token.
  const headers = new Headers(req.headers);
  headers.set('x-fd-destination', destination);
  return NextResponse.next({ request: { headers } });
}

// Routes Middleware should not run on
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|.*\\.png$).*)'],
};
