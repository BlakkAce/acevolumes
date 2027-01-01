import { NextResponse, type NextRequest } from "next/server";

// Status-correct gate enforcement ahead of rendering: the [gate] catch-all
// would otherwise match every unknown path and PPR streams a 200 shell
// before notFound() can fire. Middleware runs first, so:
//   - the exact secret slug (and its subpaths) -> studio, noindex headers
//   - known public routes                    -> normal site
//   - everything else (wrong slugs, probes)  -> hard, body-less 404
// The dashboard still cryptographically verifies the session server-side —
// this fence is for correct statuses and not leaking that the studio exists.

const PUBLIC_ROUTES = ["/", "/about", "/blog", "/contact", "/founder", "/mortgage", "/services", "/work", "/privacy", "/terms", "/thank-you", "/book", "/new-year"];
const PATH_RE = /^[a-z0-9]+(-[a-z0-9]+)+$/;

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const slug = (process.env.STUDIO_PATH ?? "").trim().replace(/^\/+|\/+$/g, "");
  const configured =
    slug.length >= 6 &&
    PATH_RE.test(slug) &&
    (process.env.SESSION_SECRET ?? "").trim().length >= 32;

  const base = `/${slug}`;
  if (configured && (pathname === base || pathname.startsWith(`${base}/`))) {
    // NOTE: no redirects here — edge middleware validates Location as an
    // absolute URL, which leaks bind-address hosts behind proxies. The
    // dashboard page itself renders the login form when unauthenticated.
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    // Session-personal pages must NEVER be CDN-cached: a cached render would
    // serve one user's (or a logged-out) state to everyone. Vercel HITs on
    // `public` responses regardless of cookies — so make it explicit.
    res.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    res.headers.set("Vary", "Cookie");
    return res;
  }

  if (
    PUBLIC_ROUTES.some(
      (p) => pathname === p || (p !== "/" && pathname.startsWith(`${p}/`)),
    ) ||
    // Client links to invoices, proposals and contracts (unguessable tokens).
    pathname.startsWith("/api/track") ||
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/api/social") ||
    pathname.startsWith("/api/media") ||
    pathname.startsWith("/api/social/preview") ||
    pathname.startsWith("/invoice/") ||
    pathname.startsWith("/proposal/") ||
    pathname.startsWith("/contract/") ||
    pathname.startsWith("/portal/") ||
    pathname.startsWith("/stop/") ||
    pathname.startsWith("/api/stop/") ||
    // Generated metadata routes (opengraph-image, icons): extensionless.
    pathname.startsWith("/opengraph-image") ||
    pathname.startsWith("/twitter-image") ||
    pathname.startsWith("/apple-icon") ||
    pathname.startsWith("/icon") ||
    // public/ asset folders and files — anything else is a probe and 404s.
    pathname.startsWith("/img/") ||
    pathname.startsWith("/brand/") ||
    /\.(svg|webmanifest|txt|xml)$/i.test(pathname)
  ) {
    const res = NextResponse.next();
    if (/^\/(invoice|proposal|contract|portal|stop)\//.test(pathname)) {
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return res;
  }

  // Unknown paths render through Next: the [gate] catch-all notFound()s wrong
  // slugs (status-correct, no leak) and the branded not-found page shows for
  // everything else. The old body-less edge 404 existed for PPR shells; PPR
  // is gone, so real pages render with correct 404 statuses now.
  return NextResponse.next();
}

export const config = {
  // Site-wide matcher; the slug cannot be baked into a static matcher
  // without leaking it, so gate membership is decided inside.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png).*)"],
};
