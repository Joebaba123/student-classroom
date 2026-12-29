"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createContext, use, useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import type { Role } from "@/lib/accounts";
import { HOME, type Section } from "@/lib/sections";

const Open = createContext<{ open: string; chosen: boolean; go: (id: string) => void }>({ open: "", chosen: false, go: () => {} });

/** The address remembers the section, so Back and refresh keep it. */
function useSection(items: Section[]) {
  const params = useSearchParams();
  const wanted = params.get("view");
  const chosen = items.some((i) => i.id === wanted);
  const address = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("view", id);
    return `?${next}`;
  };
  const go = (id: string) => {
    window.history.replaceState(null, "", address(id));
    window.scrollTo(0, 0);
  };
  return { open: chosen ? wanted! : items[0].id, chosen, address, go };
}

/** A page in parts. It shows the one chosen in the sidebar, or in the menu on a small screen. */
export function Sections({ items, children }: { items: Section[]; children: ReactNode }) {
  return <Open value={useSection(items)}><div className="dash">{children}</div></Open>;
}

/** Links to a page's sections. A page without its own gets its dashboard's. */
export function SectionLinks({ side, items, onChoose }: { side: Role; items?: Section[]; onChoose?: () => void }) {
  const { open, address, go } = useSection(items ?? HOME[side]);
  const onClick = (e: MouseEvent, id: string) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    onChoose?.();
    if (!items) return;
    e.preventDefault();
    go(id);
  };
  return (items ?? HOME[side]).map((i) => (
    <Link key={i.id} href={items ? address(i.id) : `/${side}/dashboard?view=${i.id}`} prefetch={false}
      aria-current={items && i.id === open ? "true" : undefined} onClick={(e) => onClick(e, i.id)}>{i.label}</Link>
  ));
}

/** The menu beside the school's name on a small screen. `children` go at its end. */
export function Menu({ side, items, children }: { side: Role; items?: Section[]; children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  return (
    <div className="menu">
      <button type="button" className="menu-button" popoverTarget="menu">Menu</button>
      <div id="menu" className="menu-list" popover="auto" ref={list}>
        <nav aria-label="Sections"><SectionLinks side={side} items={items} onChoose={() => list.current?.hidePopover()} /></nav>
        {children}
      </div>
    </div>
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
