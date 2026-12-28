"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Message } from "@/lib/messages";

const POLL_MS = 3000;

export function Chat({ id, side, me, initial }: { id: number; side: string; me: number; initial: Message[] }) {
  const [messages, setMessages] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const last = useRef(initial.at(-1)?.id ?? 0);
  const list = useRef<HTMLOListElement>(null);

  const sync = useCallback(async (body?: string) => {
    const res = await fetch(`/api/messages/${id}?after=${last.current}`, body === undefined ? { headers: { "x-side": side } } : {
      method: "POST",
      headers: { "content-type": "application/json", "x-side": side },
      body: JSON.stringify({ body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
    const fresh: Message[] = data.messages;
    // A poll and a send can overlap and return the same message, so skip known ids.
    setMessages((old) => {
      const seen = new Set(old.map((m) => m.id));
      return [...old, ...fresh.filter((m) => !seen.has(m.id))].sort((a, b) => a.id - b.id);
    });
    last.current = Math.max(last.current, fresh.at(-1)?.id ?? 0);
  }, [id, side]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const poll = async () => {
      if (document.visibilityState === "visible") {
        try {
          await sync();
          setError((e) => (e.startsWith("Can't") ? "" : e));
        } catch (e) {
          setError(e instanceof TypeError ? "Can't reach the server. Retrying." : (e as Error).message);
        }
      }
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    };
    timer = setTimeout(poll, POLL_MS);
    return () => { stopped = true; clearTimeout(timer); };
  }, [sync]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await sync(body);
      setDraft("");
      setError("");
    } catch (e) {
      setError(e instanceof TypeError ? "Can't reach the server. Your message is still here." : (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="chat">
      <ol className="chat-list" ref={list} aria-live="polite" aria-label="Messages" tabIndex={0}>
        {messages.length === 0 && <li className="empty">No messages yet. Say hello.</li>}
        {messages.map((m, i) => (
          <li key={m.id} className={m.sender_id === me ? "msg mine" : "msg"}>
            {m.sender_id !== me && messages[i - 1]?.sender_id !== m.sender_id && <span className="msg-from">{m.sender}</span>}
            <p>{m.body}</p>
            {/* The server and the reader can be in different time zones. */}
            <time dateTime={m.created_at} suppressHydrationWarning>
              {new Date(m.created_at).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}
            </time>
          </li>
        ))}
      </ol>
      {error && <p className="note error" role="alert">{error}</p>}
      <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea aria-label="Message" placeholder="Write a message" rows={1} maxLength={2000} value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); }
          }} />
        <button className="button" disabled={sending || !draft.trim()}>Send</button>
      </form>
    </div>
  );
}
