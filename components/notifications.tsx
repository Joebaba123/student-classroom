"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { UnreadSummary } from "@/lib/messages";
import { NavLink } from "./nav";

const WATCHED_MS = 3000;
/** A tab in the background still shows the number in its title, but asks less often and gives up after a while. */
const HIDDEN_MS = 15_000;
const HIDDEN_FOR_MS = 10 * 60_000;

/** The Messages link, with a number that updates by itself and a note when something new arrives. */
export function MessagesLink({ side, initial }: { side: string; initial: UnreadSummary }) {
  const path = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(initial.unread);
  const [note, setNote] = useState<UnreadSummary["latest"]>(null);
  const newest = useRef(initial.latest?.message ?? 0);
  const inbox = `/${side}/messages`;
  const open = path.startsWith(`${inbox}/`) ? path.slice(inbox.length + 1) : "";

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let hiddenAt = 0;
    const ask = async () => {
      clearTimeout(timer);
      const hidden = document.visibilityState === "hidden";
      hiddenAt = hidden ? hiddenAt || Date.now() : 0;
      if (hidden && Date.now() - hiddenAt > HIDDEN_FOR_MS) return; // Coming back to the tab starts it again.
      try {
        const res = await fetch(`/api/unread?except=${open}`, { headers: { "x-side": side } });
        if (stopped) return;
        if (res.status === 401) return;
        if (res.ok) {
          const now: UnreadSummary = await res.json();
          setUnread(now.unread);
          if (now.latest && now.latest.message > newest.current) {
            newest.current = now.latest.message;
            setNote(now.latest);
            if (path.startsWith(inbox)) router.refresh();
          }
        }
      } catch { /* Offline for a moment. The next try will tell. */ }
      if (!stopped) {
        clearTimeout(timer);
        timer = setTimeout(ask, document.visibilityState === "hidden" ? HIDDEN_MS : WATCHED_MS);
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible") void ask(); };
    timer = setTimeout(ask, WATCHED_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [side, open, path, inbox, router]);

  useEffect(() => {
    const title = document.title.replace(/^\(\d+\) /, "");
    document.title = unread ? `(${unread}) ${title}` : title;
  }, [unread, note]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 8000);
    return () => clearTimeout(timer);
  }, [note]);

  return (
    <>
      <NavLink href={inbox}>
        Messages{unread > 0 && <span className="badge alert" aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>}
      </NavLink>
      <div className="toasts" role="status">
        {note && (
          <div className="toast">
            <Link href={`${inbox}/${note.id}`} onClick={() => setNote(null)}>
              New message from <strong>{note.sender}</strong>{note.kind !== "direct" && ` in ${note.title}`}
            </Link>
            <button type="button" aria-label="Close" onClick={() => setNote(null)}>×</button>
          </div>
        )}
      </div>
    </>
  );
}
