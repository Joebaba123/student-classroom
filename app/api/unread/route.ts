import { getDb } from "@/lib/db";
import { unreadSummary } from "@/lib/messages";
import { toId } from "@/lib/params";
import { currentMember } from "@/lib/session";

/** Open pages ask this every few seconds. `except` is the chat on the screen, which is being read already. */
export async function GET(req: Request) {
  const me = await currentMember();
  if (!me) return new Response(null, { status: 401 });
  return Response.json(await unreadSummary(await getDb(), me.id, toId(new URL(req.url).searchParams.get("except"))));
}
