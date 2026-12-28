"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const visible = () => document.visibilityState === "visible";

function every(ms: number, fn: () => void) {
  const timer = setInterval(() => { if (visible()) fn(); }, ms);
  return () => clearInterval(timer);
}

/** Tells the server that this person still has the site open. */
export function Presence({ side }: { side: string }) {
  useEffect(() => every(60_000, () => void fetch("/api/seen", { method: "POST", headers: { "x-side": side } }).catch(() => {})), [side]);
  return null;
}

/** Keeps a page up to date while someone is looking at it. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => every(seconds * 1000, () => router.refresh()), [router, seconds]);
  return null;
}

export function report(error: unknown) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  void fetch("/api/problems", {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json", "x-side": location.pathname.split("/")[1] },
    body: JSON.stringify({ message: message.slice(0, 500), place: location.pathname }),
  }).catch(() => {});
}

/** Reports errors that nothing on the page handled. */
export function ProblemReporter() {
  useEffect(() => {
    let sent = 0;
    const send = (e: unknown) => { if (sent++ < 5) report(e); };
    const onError = (e: ErrorEvent) => {
      // Browser extensions fail too, and that isn't this site's problem.
      if (e.error && (!e.filename || e.filename.startsWith(location.origin))) send(e.error);
    };
    const onRejection = (e: PromiseRejectionEvent) => { if (e.reason instanceof Error) send(e.reason); };
    addEventListener("error", onError);
    addEventListener("unhandledrejection", onRejection);
    return () => { removeEventListener("error", onError); removeEventListener("unhandledrejection", onRejection); };
  }, []);
  return null;
}

export function CopyButton({ text, children }: { text: string; children: string }) {
  const [said, setSaid] = useState("");
  return (
    <button type="button" className="button quiet" aria-live="polite" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setSaid("Copied"); } catch { setSaid("Couldn't copy"); }
      setTimeout(() => setSaid(""), 2000);
    }}>{said || children}</button>
  );
}
