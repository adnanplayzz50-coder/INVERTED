import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  // INVERTED is public: no site password or session cookie is required.
  if (request.nextUrl.pathname === "/login") {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
