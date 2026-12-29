import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { StudentDetails } from "@/components/student-form";
import { getDb } from "@/lib/db";
import { programsAt } from "@/lib/programs";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "My details" };

export default async function Details() {
  const me = await requireStudent();
  if (me.role !== "student" || !me.school_id) notFound();
  const programs = await programsAt(await getDb(), me.school_id);
  const askName = !me.last_name;
  return (
    <Shell>
      <div className="form-page">
        <h1>My details</h1>
        {!askName && <p>{me.name}</p>}
        {!askName && programs.length === 0 ? <p className="empty">Your school hasn&apos;t listed its courses yet.</p> : (
          <div className="panel">
            <StudentDetails programs={programs} askName={askName} now={{
              last: "", first: "", middle: "", suffix: "", program: me.program_slug ?? "", year: me.year_level ?? "",
            }} />
          </div>
        )}
      </div>
    </Shell>
  );
}
