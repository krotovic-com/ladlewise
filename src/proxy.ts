import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check: sends visitors without a session cookie to sign-in.
 * Pages still validate the session on the server (requireUser).
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Everything except sign-in, invitation links, the offline page, PWA files, API routes, Next internals and static files.
  matcher: [
    "/((?!sign-in|invite|offline|api|_next/static|_next/image|brand|icons|pwa|sw.js|manifest.webmanifest|favicon.ico).*)",
  ],
};
