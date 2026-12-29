import { getDb, type Db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { deleteMessage, pickSomeone, react, readChat, sendMessage, sendPoll, setPinned, vote } from "@/lib/messages";
import { toId } from "@/lib/params";
import { currentStudent } from "@/lib/session";
import { record } from "@/lib/watching";

type Context = { params: Promise<{ id: string }> };

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Does what the chat asked for. lib/messages.ts checks that this person may. */
async function act(db: Db, me: number, chat: number, data: Record<string, unknown>): Promise<void> {
  const message = toId(data.message);
  switch (data.do ?? "send") {
    case "send": return sendMessage(db, me, chat, text(data.body), toId(data.reply_to));
    case "poll": return sendPoll(db, me, chat, text(data.body), Array.isArray(data.choices) ? data.choices.map(text) : []);
    case "pick": return pickSomeone(db, me, chat);
    case "react": return react(db, me, chat, message, text(data.emoji));
    case "vote": return vote(db, me, chat, message, Number(data.choice));
    case "pin": return setPinned(db, me, chat, message, true);
    case "unpin": return setPinned(db, me, chat, message, false);
    case "delete": return deleteMessage(db, me, chat, message);
    default: throw new UserError("That isn't something you can do in a chat.");
  }
}

async function handle(req: Request, { params }: Context, change: boolean) {
  // Browsers say where a request comes from. Other sites may not write here.
  if (change && (req.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin") return new Response(null, { status: 403 });
  const me = await currentStudent();
  if (!me) return Response.json({ error: "Sign in again to keep chatting." }, { status: 401 });
  const id = toId((await params).id);
  const query = new URL(req.url).searchParams;
  const since = query.has("since") ? toId(query.get("since")) : undefined;
  const db = await getDb();
  try {
    if (change) {
      const data: unknown = await req.json().catch(() => null);
      await act(db, me.id, id, data && typeof data === "object" ? (data as Record<string, unknown>) : {});
      await record(db, me, "is using the chats", { quietMinutes: 5 });
    }
    return Response.json(await readChat(db, me.id, id, toId(query.get("after")), since));
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

export const GET = (req: Request, ctx: Context) => handle(req, ctx, false);
export const POST = (req: Request, ctx: Context) => handle(req, ctx, true);
