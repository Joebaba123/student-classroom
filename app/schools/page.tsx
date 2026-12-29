import type { Metadata } from "next";
import Link from "next/link";
import { SchoolPicker } from "@/components/picker";
import { Site } from "@/components/shell";
import { getDb } from "@/lib/db";
import { listSchools } from "@/lib/schools";

export const metadata: Metadata = { title: "All schools" };
// Without this, the list would be the one from when the site was built.
export const dynamic = "force-dynamic";

export default async function AllSchools() {
  const schools = await listSchools(await getDb());
  return (
    <Site>
      <main className="finder">
        <nav className="trail" aria-label="Your choices"><Link href="/">Start</Link></nav>
        <h1>All schools</h1>
        <SchoolPicker schools={schools.map(({ slug, name }) => ({ slug, name }))} />
      </main>
    </Site>
  );
}
