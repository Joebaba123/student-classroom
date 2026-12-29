import { sendPictures } from "@/lib/approvals";
import { getDb } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { limited } from "@/lib/limits";
import { currentStudent } from "@/lib/session";
import { record } from "@/lib/watching";

const bytes = async (v: FormDataEntryValue | null) => (v instanceof Blob ? Buffer.from(await v.arrayBuffer()) : Buffer.alloc(0));

/** Takes the ID and selfie. A route and not an action, because actions accept only small forms. */
export async function POST(req: Request) {
  if ((req.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin") return new Response(null, { status: 403 });
  const me = await currentStudent();
  if (!me) return Response.json({ error: "Sign in again to send your pictures." }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > 4_000_000) return Response.json({ error: "Those pictures are too large." }, { status: 413 });
  const db = await getDb();
  try {
    const form = await req.formData();
    await limited(db, "id-photos", String(me.id), async () => sendPictures(db, me.id, await bytes(form.get("id_card")), await bytes(form.get("selfie"))));
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
  await record(db, me, "sent their ID for approval");
  return new Response(null, { status: 204 });
}
