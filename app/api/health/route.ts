import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Used by deployment and rollback checks: is this commit live, and can it reach its data? */
export async function GET() {
  const version = process.env.APP_VERSION;
  try {
    await (await getDb()).query("select 1 from classes limit 1");
    return Response.json({ ok: true, version });
  } catch (e) {
    console.error("Health check failed:", e);
    return Response.json({ ok: false, version }, { status: 503 });
  }
}
