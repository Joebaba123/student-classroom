import { getDb } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { readMessages, sendMessage } from "@/lib/messages";
import { toId } from "@/lib/params";
import { currentStudent } from "@/lib/session";
import { record } from "@/lib/watching";

type Context = { params: Promise<{ id: string }> };

async function handle(req: Request, { params }: Context, send: boolean) {
  const me = await currentStudent();
  if (!me) return Response.json({ error: "Sign in again to keep chatting." }, { status: 401 });
  const id = toId((await params).id);
  const after = toId(new URL(req.url).searchParams.get("after"));
  const db = await getDb();
  try {
    if (send) {
      const data: unknown = await req.json().catch(() => null);
      const body = data && typeof data === "object" && "body" in data ? data.body : "";
      await sendMessage(db, me.id, id, typeof body === "string" ? body : "");
      await record(db, me, "is sending messages", { quietMinutes: 5 });
    }
    return Response.json({ messages: await readMessages(db, me.id, id, after) });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

export const GET = (req: Request, ctx: Context) => handle(req, ctx, false);
export const POST = (req: Request, ctx: Context) => handle(req, ctx, true);
