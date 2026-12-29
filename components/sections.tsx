"use client";

import { useSearchParams } from "next/navigation";
import { createContext, use, useEffect, useRef, type MouseEvent, type ReactNode } from "react";

const Open = createContext<{ open: string; chosen: boolean; go: (id: string) => void }>({ open: "", chosen: false, go: () => {} });

/**
 * A page in parts. A wide screen shows them all in two columns. A small one shows a row of
 * buttons and one part at a time. The address remembers which, so Back and refresh keep it.
 */
export function Sections({ items, children }: { items: { id: string; label: string }[]; children: ReactNode }) {
  const params = useSearchParams();
  const box = useRef<HTMLDivElement>(null);
  const wanted = params.get("view");
  const chosen = items.some((i) => i.id === wanted);
  const open = chosen ? wanted! : items[0].id;
  const address = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("view", id);
    return `?${next}`;
  };
  const go = (id: string) => {
    window.history.replaceState(null, "", address(id));
    // From far down a long list, start the next part at its top.
    if (box.current && box.current.getBoundingClientRect().top < 0) box.current.scrollIntoView();
  };
  const onClick = (e: MouseEvent, id: string) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    go(id);
  };
  return (
    <Open value={{ open, chosen, go }}>
      <div className="dash" ref={box}>
        <nav className="sections" aria-label="Sections">
          {items.map((i) => (
            <a key={i.id} href={address(i.id)} aria-current={i.id === open ? "true" : undefined} onClick={(e) => onClick(e, i.id)}>{i.label}</a>
          ))}
        </nav>
        {children}
      </div>
    </Open>
  );
}

/** One part of the page. `of` names the sections it belongs to; `expand` unfolds its list when chosen. */
export function Part({ of, top, expand, children }: { of: string; top?: boolean; expand?: boolean; children: ReactNode }) {
  const { open, chosen } = use(Open);
  const box = useRef<HTMLDivElement>(null);
  const here = of.split(" ").includes(open);
  useEffect(() => {
    const fold = box.current?.querySelector("details");
    if (expand && chosen && here && fold) fold.open = true;
  });
  return <div ref={box} className={`part${here ? " open" : ""}${top ? " top" : ""}`}>{children}</div>;
}

/** After something is added in one section, shows the list it was added to. */
export function ShowAdded({ count, from, to }: { count: number; from: string; to: string }) {
  const { open, go } = use(Open);
  const before = useRef(count);
  useEffect(() => {
    if (count > before.current && open === from) go(to);
    before.current = count;
  });
  return null;
}

/** Keeps the chosen section when a search form reloads the page. */
export function KeepSection() {
  const { open, chosen } = use(Open);
  return chosen ? <input type="hidden" name="view" value={open} /> : null;
}
