import { NextResponse, type NextRequest } from "next/server";
import { toSide } from "./lib/roles";

/**
 * Tells the server which side of the site a page is on, so that it uses that
 * side's sign-in. Also lets the browser run only scripts that carry this visit's
 * nonce, so that code someone manages to slip into a page does nothing.
 */
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  const side = toSide(req.nextUrl.pathname.split("/")[1]);
  if (side) headers.set("x-side", side);

  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
  const policy = [
    "default-src 'self'",
    // Development tools need eval.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  headers.set("content-security-policy", policy); // Next.js reads the nonce from here.
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("content-security-policy", policy);
  return res;
}

export const config = { matcher: ["/((?!api/|_next/|icon.svg).*)"] };
