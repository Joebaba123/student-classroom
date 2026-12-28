import { getDb } from "@/lib/db";
import { currentStudent } from "@/lib/session";
import { reportProblem } from "@/lib/watching";

/** Pages send their own errors here, so that the super admin sees them. */
export async function POST(req: Request) {
  // Browsers say where a request comes from. Other sites have no business here.
  if (req.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
  const text = await req.text();
  if (text.length > 4000) return new Response(null, { status: 413 });
  let data: { message?: unknown; place?: unknown } | null = null;
  try { data = JSON.parse(text); } catch { /* refused below */ }
  if (typeof data?.message !== "string" || typeof data.place !== "string") return new Response(null, { status: 400 });
  const me = await currentStudent();
  await reportProblem(await getDb(), {
    source: "browser", message: data.message, place: data.place, person: me && `${me.name} (${me.student_no})`,
  });
  return new Response(null, { status: 204 });
}
