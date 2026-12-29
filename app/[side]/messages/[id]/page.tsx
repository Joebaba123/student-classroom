import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Chat } from "@/components/chat";
import { Messenger } from "@/components/inbox";
import { Shell } from "@/components/shell";
import { getDb } from "@/lib/db";
import { introduction, studies } from "@/lib/levels";
import { getConversation, readChat } from "@/lib/messages";
import { toId } from "@/lib/params";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStudent();
  const db = await getDb();
  const chat = await getConversation(db, me.id, toId((await params).id));
  if (!chat) notFound();
  const initial = await readChat(db, me.id, chat.id);
  const toStaff = me.role === "student" && (chat.other_role === "teacher" || chat.other_role === "principal");
  const intro = toStaff && initial.messages.length === 0 ? introduction({ ...me, studies: studies(me) }, chat.title) : "";
  const thread = (
    <>
      <header className="thread-head">
        {chat.watching ? <Link href="/teacher/dashboard">My classes</Link> : <Link className="back" href={`/${me.role}/messages`}>All messages</Link>}
        <h1>{chat.title}</h1>
        <p className="note">
          {chat.subtitle}
          {chat.watching ? ". You can read this chat but not write in it. The students know." : chat.watched && ". Your teacher can read this group chat."}
        </p>
      </header>
      <Chat key={chat.id} id={chat.id} side={me.role} me={me.id} initial={initial} intro={intro}
        kind={chat.kind} leads={chat.leads} readOnly={chat.watching} />
    </>
  );
  // A teacher looking at a group's chat isn't in it, so it has no place in their own list.
  if (chat.watching) return <Shell wide><div className="messenger alone"><div className="thread">{thread}</div></div></Shell>;
  return <Messenger me={me} open={chat.id}>{thread}</Messenger>;
}
