import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth-config";
import { getSafeCallbackUrl } from "@/lib/validations/auth";

const { auth } = NextAuth(authConfig);

const PUBLIC_PAGE_PATHS = new Set(["/", "/login", "/offline"]);
const DEFAULT_AUTHENTICATED_PATH = "/dashboard";

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const isLoggedIn = Boolean(req.auth?.user);

  if (pathname.startsWith("/api/")) {
    if (pathname.startsWith("/api/auth/")) {
      return NextResponse.next();
    }

    if (
      pathname === "/api/db-check" &&
      process.env.NODE_ENV !== "production"
    ) {
      return NextResponse.next();
    }

    if (!isLoggedIn) {
      return NextResponse.json(
        {
          success: false,
          message: "Autentikasi diperlukan.",
        },
        { status: 401 }
      );
    }

    return NextResponse.next();
  }

  const isPublicPage = PUBLIC_PAGE_PATHS.has(pathname);

  if (pathname === "/" && isLoggedIn) {
    return NextResponse.redirect(
      new URL(DEFAULT_AUTHENTICATED_PATH, req.url)
    );
  }

  if (!isPublicPage && !isLoggedIn) {
    const loginUrl = new URL("/login", req.url);
    const callbackUrl = getSafeCallbackUrl(
      `${pathname}${search}`,
      DEFAULT_AUTHENTICATED_PATH
    );
    if (callbackUrl !== DEFAULT_AUTHENTICATED_PATH) {
      loginUrl.searchParams.set("callbackUrl", callbackUrl);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    // Endpoint Auth.js (/api/auth/*) tidak perlu melewati middleware auth;
    // mencegah pemanggilan getSession ganda yang menulis ulang cookie CSRF.
    "/((?!api/auth|_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
