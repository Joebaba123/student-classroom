"use client";

import Link from "next/link";
import { useState } from "react";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Every school, to scroll through or narrow by typing. */
export function SchoolPicker({ schools }: { schools: { slug: string; name: string }[] }) {
  const [typed, setTyped] = useState("");
  const found = schools.filter((s) => plain(s.name).includes(plain(typed.trim())));
  return (
    <section className="picker">
      <div className="field">
        <label htmlFor="school">School name</label>
        <input id="school" type="search" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </div>
      <ul className="ledger" aria-label="Schools">
        {found.map((s) => <li key={s.slug}><Link href={`/s/${s.slug}`}>{s.name}</Link></li>)}
      </ul>
      {found.length === 0 && (
        <p className="empty">{schools.length ? "No school has that name. Check the spelling, or ask your teacher." : "No schools have been added yet."}</p>
      )}
    </section>
  );
}
