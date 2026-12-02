import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { previewDevUserEmail, signInPreviewDevUser, SIGN_IN_PATHS } from '@/lib/supabase/preview-dev-login';

export async function updateSession(request: NextRequest) {
  // Intercept Supabase OAuth code landing at root ("/") and redirect instantly
  // to /auth/callback before the page renders — avoids the visible ?code= URL pause.
  if (request.nextUrl.pathname === '/') {
    const code = request.nextUrl.searchParams.get('code');
    if (code) {
      const url = request.nextUrl.clone();
      url.pathname = '/auth/callback';
      url.search = `?code=${code}`;
      return NextResponse.redirect(url);
    }
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: Avoid writing any logic between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  let {
    data: { user },
  } = await supabase.auth.getUser();

  // Vercel previews only (see preview-dev-login.ts): sign everyone in as the dev test account and skip the
  // sign-in pages, so a preview can be checked without any auth setup. Never runs in production.
  const devEmail = previewDevUserEmail();
  if (devEmail) {
    if (!user && (await signInPreviewDevUser(supabase, devEmail))) {
      ({ data: { user } } = await supabase.auth.getUser());
    }
    if (user && SIGN_IN_PATHS.some((p) => request.nextUrl.pathname === p)) {
      const url = request.nextUrl.clone();
      url.pathname = '/dashboard';
      url.search = '';
      const redirect = NextResponse.redirect(url);
      supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      return redirect;
    }
  }

  // Only routes that actually require a session go here. Everything else (marketing
  // pages, blog, legal pages, and any path that doesn't match a real route at all)
  // must fall through untouched so nonexistent URLs 404 normally instead of getting
  // swept into a redirect to /sign-in. That was turning dead/mistyped URLs into
  // "Page with redirect" entries in Search Console instead of clean 404s.
  const PROTECTED_PREFIXES = ['/dashboard'];

  if (!user && PROTECTED_PREFIXES.some((prefix) => request.nextUrl.pathname.startsWith(prefix))) {
    const url = request.nextUrl.clone();
    url.pathname = '/sign-in';
    return NextResponse.redirect(url);
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is. If you're
  // creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return supabaseResponse;
}
