import Link from "next/link";
import type { ReactNode } from "react";
import type { Me } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { listConversations } from "@/lib/messages";
import { Avatar } from "./avatar";
import { Shell } from "./shell";

const PH = { timeZone: "Asia/Manila" } as const;
const day = new Intl.DateTimeFormat("en-PH", { ...PH, month: "short", day: "numeric" });
const time = new Intl.DateTimeFormat("en-PH", { ...PH, hour: "numeric", minute: "2-digit" });
const when = (at: Date) => (day.format(at) === day.format(new Date()) ? time : day).format(at);

/** Everyone's chats on the left and the open one on the right. A phone shows one of the two. */
export async function Messenger({ me, open, children }: { me: Me; open?: number; children: ReactNode }) {
  const chats = await listConversations(await getDb(), me.id);
  return (
    <Shell wide>
      <div className={open ? "messenger has-open" : "messenger"}>
        <section className="inbox" aria-label="Conversations">
          <div className="inbox-head">
            {open ? <h2>Messages</h2> : <h1>Messages</h1>}
            <Link href={`/${me.role}/contact`}>New message</Link>
          </div>
          {chats.length === 0 && <p className="empty">No chats yet. Start one with <strong>New message</strong>, or open one from a class page.</p>}
          <ul>
            {chats.map((c) => (
              <li key={c.id} className={c.unread && c.id !== open ? "unread" : undefined}>
                <Avatar name={c.title} />
                <Link href={`/${me.role}/messages/${c.id}`} aria-current={c.id === open ? "page" : undefined}>
                  <span className="inbox-top"><strong>{c.title}</strong>{c.last_at && <time>{when(c.last_at)}</time>}</span>
                  <span className="note">{c.subtitle}</span>
                  <span className="preview">{c.last_body ? `${c.last_sender === me.name ? "You" : c.last_sender}: ${c.last_body}` : "No messages yet"}</span>
                </Link>
                {c.unread > 0 && c.id !== open && <span className="badge" aria-label={`${c.unread} new`}>{c.unread}</span>}
              </li>
            ))}
          </ul>
        </section>
        <div className="thread">{children}</div>
      </div>
    </Shell>
  );
}
