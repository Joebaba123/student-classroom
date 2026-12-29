import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Chat } from "@/components/chat";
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
  return (
    <Shell>
      {chat.watching ? <Link href="/teacher/dashboard">My classes</Link> : <Link href={`/${me.role}/messages`}>All messages</Link>}
      <div className="titlebar">
        <div>
          <h1>{chat.title}</h1>
          <p>{chat.subtitle}</p>
        </div>
      </div>
      {chat.watching ? <p className="notice chat-notice">You&apos;re viewing this group&apos;s chat. The students know their teacher can read it.</p>
        : chat.watched && <p className="notice chat-notice">Your teacher can read this group chat.</p>}
      <Chat key={chat.id} id={chat.id} side={me.role} me={me.id} initial={initial} intro={intro}
        kind={chat.kind} leads={chat.leads} readOnly={chat.watching} />
    </Shell>
  );
}
