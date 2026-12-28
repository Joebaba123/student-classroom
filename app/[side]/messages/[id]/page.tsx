import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Chat } from "@/components/chat";
import { Shell } from "@/components/shell";
import { getDb } from "@/lib/db";
import { getConversation, readMessages } from "@/lib/messages";
import { toId } from "@/lib/params";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStudent();
  const db = await getDb();
  const chat = await getConversation(db, me.id, toId((await params).id));
  if (!chat) notFound();
  const initial = await readMessages(db, me.id, chat.id);
  return (
    <Shell>
      <Link href={`/${me.role}/messages`}>All messages</Link>
      <div className="titlebar">
        <div>
          <h1>{chat.title}</h1>
          <p>{chat.subtitle}</p>
        </div>
      </div>
      <Chat key={chat.id} id={chat.id} side={me.role} me={me.id} initial={initial} />
    </Shell>
  );
}
