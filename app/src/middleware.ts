// Lode has no sign-in: it is one student's program on their own computer. This keeps other web pages
// out. It answers only under its own address, and refuses writes that another site made.
import { NextResponse, type NextRequest } from "next/server";
import { knownHost, sameOrigin } from "@/lib/same-origin";

// These carry a token or a code of their own, and are called by programs, not by Lode's pages.
const TOKEN = /^\/api\/(extension|mcp|oauth|transcript|calendar)(\/|$)/;

export function middleware(request: NextRequest) {
  if (!knownHost(request.headers.get("host"))) return new NextResponse("Open Lode at http://localhost:3400.", { status: 421 });
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/") && request.method !== "GET" && !TOKEN.test(pathname) && !sameOrigin(request.headers)) {
    return NextResponse.json({ error: "cross_site" }, { status: 403 });
  }
  return NextResponse.next();
}

// Uploads are left out, because Next copies the body of every request that passes through here:
// api/upload makes the same two checks itself, and api/extension/upload needs the connection code.
export const config = { matcher: ["/((?!api/upload|api/extension/upload|_next/static).*)"] };
