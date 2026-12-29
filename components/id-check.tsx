"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

// An ID needs small print to stay readable. A face doesn't.
const LONGEST = { id_card: 1600, selfie: 900 };

/**
 * Draws the picture smaller and saves it as a new JPEG. That also leaves out what
 * phones hide in pictures, such as where they were taken.
 */
async function shrink(file: File, canvas: HTMLCanvasElement, longest: number): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No picture"))), "image/jpeg", 0.82));
}

function PictureField({ name, label, hint, onPick }: { name: keyof typeof LONGEST; label: string; hint: string; onPick: (b: Blob | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"empty" | "ready" | "bad">("empty");
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <p id={`${name}-hint`} className="note">{hint}</p>
      <input id={name} type="file" accept="image/*" aria-describedby={`${name}-hint`} onChange={async (e) => {
        const file = e.target.files?.[0];
        onPick(null);
        if (!file) return setState("empty");
        try { onPick(await shrink(file, canvas.current!, LONGEST[name])); setState("ready"); } catch { setState("bad"); }
      }} />
      <canvas ref={canvas} className="picture" hidden={state !== "ready"} role="img" aria-label={`Your ${label.toLowerCase()}`} />
      {state === "bad" && <p className="note error" role="alert">We couldn&apos;t open that picture. Try a JPG or PNG.</p>}
    </div>
  );
}

export function PicturesForm({ side }: { side: string }) {
  const router = useRouter();
  const pictures = useRef<{ id_card?: Blob | null; selfie?: Blob | null }>({});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const { id_card, selfie } = pictures.current;
    if (!id_card || !selfie) return setError("Add both pictures first.");
    setSending(true);
    setError("");
    const form = new FormData();
    form.set("id_card", id_card);
    form.set("selfie", selfie);
    try {
      const res = await fetch("/api/id-check", { method: "POST", headers: { "x-side": side }, body: form });
      if (res.ok) return router.refresh();
      setError((await res.json().catch(() => null))?.error ?? "Something went wrong. Try again.");
    } catch { setError("You seem to be offline. Try again."); }
    setSending(false);
  };
  return (
    <form className="field-form" onSubmit={send}>
      <PictureField name="id_card" label="Picture of your valid ID" hint="The whole front, with your name and face easy to read." onPick={(b) => { pictures.current.id_card = b; }} />
      <PictureField name="selfie" label="Picture of you" hint="Your face in the middle, in good light. No hat, mask or sunglasses. This goes on your ID card." onPick={(b) => { pictures.current.selfie = b; }} />
      {error && <p className="note error" role="alert">{error}</p>}
      <button className="button" disabled={sending}>{sending ? "Sending…" : "Send for approval"}</button>
    </form>
  );
}
