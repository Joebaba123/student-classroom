import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { getDb } from "@/lib/db";
import { listConversations } from "@/lib/messages";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Messages" };

export default async function Messages() {
  const me = await requireStudent();
  const chats = await listConversations(await getDb(), me.id);
  return (
    <Shell>
      <h1>Messages</h1>
      {chats.length === 0 ? (
        <p className="empty">No chats yet. Open one from a class page.</p>
      ) : (
        <ul className="rows inbox">
          {chats.map((c) => (
            <li key={c.id}>
              <Link href={`/${me.role}/messages/${c.id}`}>
                <strong>{c.title}</strong> <span className="note">{c.subtitle}</span>
                <span className="preview">{c.last_body ? `${c.last_sender}: ${c.last_body}` : "No messages yet"}</span>
              </Link>
              {c.unread > 0 && <span className="badge" aria-label={`${c.unread} unread`}>{c.unread}</span>}
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}
