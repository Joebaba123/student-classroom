import { getCardPhoto } from "@/lib/approvals";
import { getDb } from "@/lib/db";
import { toSide } from "@/lib/roles";
import { currentMember } from "@/lib/session";

/** The picture on the signed-in person's own ID card. Nobody can ask for someone else's. */
export async function GET(req: Request) {
  const side = toSide(new URL(req.url).searchParams.get("as") ?? "");
  const me = side && (await currentMember(side));
  const photo = me && (await getCardPhoto(await getDb(), me.id));
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "cross-origin-resource-policy": "same-origin", "content-security-policy": "default-src 'none'" },
  });
}
