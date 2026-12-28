import { NextResponse, type NextRequest } from "next/server";

/** Tells the server which side of the site a page is on, so that it uses that side's sign-in. */
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-side", req.nextUrl.pathname.split("/")[1]);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/(student|teacher|principal|admin)/:path*"] };
