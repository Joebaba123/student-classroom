"use client";

import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { EMOJI, isBigEmoji, MAX_CHOICES, REACTIONS } from "@/lib/chatkit";
import type { ChatUpdate, Conversation, Message } from "@/lib/messages";
import { Avatar } from "./avatar";

// One time zone, so that the server and every reader agree on the time and day.
const PH = { timeZone: "Asia/Manila" } as const;
const time = new Intl.DateTimeFormat("en-PH", { ...PH, hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-PH", { ...PH, weekday: "long", month: "long", day: "numeric" });
const dayOf = (m?: Message) => m && day.format(new Date(m.created_at));

const POLL_MS = 3000;
const showOptions = (e: HTMLElement | null) => e?.scrollIntoView({ block: "nearest" });
type Act = (data: Record<string, unknown>) => Promise<boolean>;

function PollMaker({ act, close }: { act: Act; close: () => void }) {
  const [question, setQuestion] = useState("");
  const [choices, setChoices] = useState(["", ""]);
  const [busy, setBusy] = useState(false);
  return (
    <form className="tool field-form" aria-label="New poll" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      if (await act({ do: "poll", body: question, choices })) close();
      else setBusy(false);
    }}>
      <div className="field">
        <label htmlFor="poll-q">Question</label>
        <input id="poll-q" value={question} onChange={(e) => setQuestion(e.target.value)} required maxLength={200} placeholder="e.g. When should we meet?" />
      </div>
      {choices.map((c, i) => (
        <div className="field" key={i}>
          <label htmlFor={`poll-${i}`}>Choice {i + 1}</label>
          <input id={`poll-${i}`} value={c} required={i < 2} maxLength={80}
            onChange={(e) => setChoices(choices.map((old, j) => (j === i ? e.target.value : old)))} />
        </div>
      ))}
      <div className="row">
        <button className="button" disabled={busy}>Send poll</button>
        {choices.length < MAX_CHOICES && <button type="button" className="button quiet" onClick={() => setChoices([...choices, ""])}>Add a choice</button>}
        <button type="button" className="button quiet" onClick={close}>Cancel</button>
      </div>
    </form>
  );
}

function PollResult({ m, act, readOnly }: { m: Message; act: Act; readOnly: boolean }) {
  const choices = m.choices ?? [];
  const total = choices.reduce((n, c) => n + c.votes, 0);
  return (
    <div className="poll" role="group" aria-label={`Poll: ${m.body}`}>
      <strong>{m.body}</strong>
      {choices.map((c, i) => (
        <button key={i} type="button" className="choice" aria-pressed={c.mine} disabled={readOnly} onClick={() => void act({ do: "vote", message: m.id, choice: i + 1 })}>
          <span className="bar" style={{ width: `${total ? (c.votes / total) * 100 : 0}%` }} />
          <span>{c.text}</span><span>{c.votes}</span>
        </button>
      ))}
      <span className="note">{total} {total === 1 ? "vote" : "votes"}{!readOnly && ". Tap a choice to vote or change your vote."}</span>
    </div>
  );
}

function Body({ m, act, readOnly }: { m: Message; act: Act; readOnly: boolean }) {
  if (m.deleted) return <p className="gone">{m.body}</p>;
  if (m.kind === "poll") return <PollResult m={m} act={act} readOnly={readOnly} />;
  if (m.kind === "pick") return <p className="pick"><span aria-hidden="true">🎲 </span>Picked at random: <strong>{m.body}</strong></p>;
  return <p className={isBigEmoji(m.body) ? "big" : undefined}>{m.body}</p>;
}

export function Chat({ id, side, me, initial, intro, kind, leads, readOnly }: {
  id: number; side: string; me: number; initial: ChatUpdate; intro: string; kind: Conversation["kind"]; leads: boolean; readOnly: boolean;
}) {
  const [messages, setMessages] = useState(initial.messages);
  const [pinned, setPinned] = useState(initial.pinned);
  const [draft, setDraft] = useState(intro);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState(0);
  const [tool, setTool] = useState<"" | "emoji" | "poll">("");
  const [replyTo, setReplyTo] = useState<Message>();
  const last = useRef(initial.messages.at(-1)?.id ?? 0);
  const revision = useRef(initial.revision);
  const list = useRef<HTMLOListElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  // Changes when a message arrives or is deleted. The list of chats beside this one shows the latest.
  const shape = messages.map((m) => (m.deleted ? -m.id : m.id)).join();
  const shown = useRef(shape);
  useEffect(() => {
    if (shown.current === shape) return;
    shown.current = shape;
    router.refresh();
  }, [shape, router]);

  const sync = useCallback(async (data?: Record<string, unknown>) => {
    const res = await fetch(`/api/messages/${id}?after=${last.current}&since=${revision.current}`, data === undefined ? { headers: { "x-side": side } } : {
      method: "POST",
      headers: { "content-type": "application/json", "x-side": side },
      body: JSON.stringify(data),
    });
    const got = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(got.error ?? "Something went wrong. Try again.");
    const update: ChatUpdate = got;
    // Two answers can arrive out of order. An older one must not undo a newer one.
    const old = update.revision < revision.current;
    setMessages((before) => {
      const known = new Map(before.map((m) => [m.id, m]));
      for (const m of update.messages) if (!old || !known.has(m.id)) known.set(m.id, m);
      return [...known.values()].sort((a, b) => a.id - b.id);
    });
    if (!old) {
      setPinned(update.pinned);
      revision.current = update.revision;
    }
    last.current = Math.max(last.current, update.messages.at(-1)?.id ?? 0);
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

  /** Does one thing in the chat. False if it was refused. */
  const act: Act = async (data) => {
    try {
      await sync(data);
      setError("");
      setOpen(0);
      return true;
    } catch (e) {
      setError(e instanceof TypeError ? "Can't reach the server. Try again." : (e as Error).message);
      return false;
    }
  };

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    if (await act({ do: "send", body, reply_to: replyTo?.id })) {
      setDraft("");
      setReplyTo(undefined);
      setTool("");
    }
    setSending(false);
  }

  const canRun = kind !== "direct" && leads;
  return (
    <div className="chat">
      {pinned.length > 0 && (
        <section className="pins" aria-label="Pinned messages">
          <h2>Pinned</h2>
          <ul>
            {pinned.map((p) => (
              <li key={p.id}>
                <p><strong>{p.sender}:</strong> {p.body}</p>
                {leads && <button type="button" className="textlink" onClick={() => void act({ do: "unpin", message: p.id })}>Unpin</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ol className="chat-list" ref={list} aria-live="polite" aria-label="Messages" tabIndex={0}>
        {messages.length === 0 && <li className="empty">No messages yet. {intro ? "Your introduction is ready below." : !readOnly && "Say hello."}</li>}
        {messages.map((m, i) => {
          const newDay = dayOf(m) !== dayOf(messages[i - 1]);
          const first = newDay || messages[i - 1].sender_id !== m.sender_id;
          return (
          <Fragment key={m.id}>
          {newDay && <li className="day">{dayOf(m)}</li>}
          <li className={`msg${m.sender_id === me ? " mine" : ""}${first ? " first" : ""}`}>
            {m.sender_id !== me && first && <><Avatar name={m.sender} /><span className="msg-from">{m.sender}</span></>}
            {m.reply && <blockquote><strong>{m.reply.sender}</strong> {m.reply.body}</blockquote>}
            <Body m={m} act={act} readOnly={readOnly} />
            {m.reactions.length > 0 && (
              <div className="reactions">
                {m.reactions.map((r) => (
                  <button key={r.emoji} type="button" aria-pressed={r.mine} disabled={readOnly} title={r.names.join(", ")}
                    aria-label={`${r.emoji} from ${r.names.join(", ")}`} onClick={() => void act({ do: "react", message: m.id, emoji: r.emoji })}>
                    {r.emoji} {r.names.length}
                  </button>
                ))}
              </div>
            )}
            <div className="msg-foot">
              <time dateTime={m.created_at}>{time.format(new Date(m.created_at))}</time>
              {!m.deleted && !readOnly && (
                <button type="button" className="more" aria-expanded={open === m.id} aria-label={`Options for the message from ${m.sender_id === me ? "you" : m.sender}`}
                  onClick={() => setOpen(open === m.id ? 0 : m.id)}>React or reply</button>
              )}
            </div>
            {open === m.id && !m.deleted && (
              // It can open below the edge of the list, so bring it into view.
              <div className="options" ref={showOptions}>
                {REACTIONS.map((e) => (
                  <button key={e} type="button" className="emoji" aria-label={`React with ${e}`} onClick={() => void act({ do: "react", message: m.id, emoji: e })}>{e}</button>
                ))}
                <button type="button" onClick={() => { setReplyTo(m); setOpen(0); box.current?.focus(); }}>Reply</button>
                {leads && <button type="button" onClick={() => void act({ do: m.pinned ? "unpin" : "pin", message: m.id })}>{m.pinned ? "Unpin" : "Pin"}</button>}
                {(m.sender_id === me || (kind === "class" && leads)) && (
                  <button type="button" className="bad" onClick={() => { if (confirm("Delete this message for everyone? This can't be undone.")) void act({ do: "delete", message: m.id }); }}>Delete</button>
                )}
              </div>
            )}
          </li>
          </Fragment>
          );
        })}
      </ol>
      {error && <p className="note error" role="alert">{error}</p>}
      {tool === "poll" && <PollMaker act={act} close={() => setTool("")} />}
      {tool === "emoji" && (
        <div className="tool options" role="group" aria-label="Emoji">
          {EMOJI.map((e) => <button key={e} type="button" className="emoji" onClick={() => { setDraft((d) => d + e); box.current?.focus(); }}>{e}</button>)}
        </div>
      )}
      {intro && draft === intro && messages.length === 0 && (
        <p className="notice">We wrote this introduction from your details. Change it or add your question, then press Send.</p>
      )}
      {replyTo && (
        <p className="replying">
          <span>Replying to <strong>{replyTo.sender}</strong>: {replyTo.body.slice(0, 80)}</span>
          <button type="button" className="textlink" onClick={() => setReplyTo(undefined)}>Cancel reply</button>
        </p>
      )}
      {!readOnly && <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea ref={box} aria-label="Message" placeholder="Write a message" rows={1} maxLength={2000} value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); }
          }} />
        <button className="button" disabled={sending || !draft.trim()}>Send</button>
      </form>}
      {!readOnly && <div className="tools">
        <button type="button" aria-expanded={tool === "emoji"} onClick={() => setTool(tool === "emoji" ? "" : "emoji")}>Emoji</button>
        {canRun && (
          <>
            <button type="button" aria-expanded={tool === "poll"} onClick={() => setTool(tool === "poll" ? "" : "poll")}>Start a poll</button>
            <button type="button" onClick={() => void act({ do: "pick" })}>Pick a student at random</button>
          </>
        )}
      </div>}
    </div>
  );
}
