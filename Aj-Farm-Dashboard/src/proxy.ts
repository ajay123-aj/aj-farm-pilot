import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifyToken } from "@/lib/token";

// Optimistic gate: send logged-out users to /login, and logged-in users away from it.
// Each page / API route still checks the session itself.
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = verifyToken(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/api/visit") return NextResponse.next();   // public: main-page visit counter

  if (pathname.startsWith("/login") || pathname.startsWith("/signup")) {
    return session ? NextResponse.redirect(new URL("/dashboard", req.url)) : NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // "/" is the public landing page, so it is not gated
  matcher: ["/login", "/signup", "/dashboard/:path*", "/api/:path*"],
};
