import { getPicture } from "@/lib/approvals";
import { getDb } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { toId } from "@/lib/params";
import { toSide } from "@/lib/roles";
import { currentMember } from "@/lib/session";

/** Shows one picture to the person who decides. `as` is their side, since an image can't send a header. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; picture: string }> }) {
  const { id, picture } = await params;
  const side = toSide(new URL(req.url).searchParams.get("as") ?? "");
  const me = side && (await currentMember(side));
  if (!me || (picture !== "id_card" && picture !== "selfie")) return new Response(null, { status: 404 });
  try {
    const body = await getPicture(await getDb(), me.id, toId(id), picture);
    return new Response(new Uint8Array(body), {
      headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "cross-origin-resource-policy": "same-origin", "content-security-policy": "default-src 'none'" },
    });
  } catch (e) {
    if (e instanceof UserError) return new Response(null, { status: 404 });
    throw e;
  }
}
