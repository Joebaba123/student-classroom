import { currentStudent } from "@/lib/session";

/** Open pages call this every minute. Reading who is signed in also records that they're here. */
export async function POST() {
  return new Response(null, { status: (await currentStudent()) ? 204 : 401 });
}
