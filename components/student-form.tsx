"use client";

import { useActionState, useState } from "react";
import { signUpAction, updateStudentAction, type FormState } from "@/app/actions";
import { LEVEL_ORDER, LEVELS, SUFFIXES, type Program } from "@/lib/levels";
import type { StudentForm } from "@/lib/students";

function NameFields({ v }: { v?: Partial<StudentForm> }) {
  return (
    <>
      <div className="field">
        <label htmlFor="last">Last name</label>
        <input id="last" name="last_name" defaultValue={v?.last} required maxLength={40} autoComplete="off" placeholder="e.g. Sampleton" />
      </div>
      <div className="field">
        <label htmlFor="first">First name</label>
        <input id="first" name="first_name" defaultValue={v?.first} required maxLength={40} autoComplete="off" placeholder="e.g. Kiwi" />
      </div>
      <div className="pair">
        <div className="field">
          <label htmlFor="middle">Middle initial</label>
          <input id="middle" name="middle_initial" defaultValue={v?.middle} maxLength={2} autoComplete="off" placeholder="Optional" />
        </div>
        <div className="field">
          <label htmlFor="suffix">Suffix</label>
          <select id="suffix" name="suffix" defaultValue={v?.suffix ?? ""}>
            <option value="">None</option>
            {SUFFIXES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
    </>
  );
}

function StudyFields({ programs, start }: { programs: Program[]; start: { program: string; year: string } }) {
  const only = programs.length === 1 ? programs[0].slug : "";
  const [slug, setSlug] = useState(programs.some((p) => p.slug === start.program) ? start.program : only);
  const [year, setYear] = useState(start.year);
  if (!programs.length) return null;
  const chosen = programs.find((p) => p.slug === slug);
  const years = chosen ? LEVELS[chosen.level].years : [];
  return (
    <>
      <div className="field">
        <label htmlFor="program">Course or strand</label>
        <select id="program" name="program" required value={slug} onChange={(e) => setSlug(e.target.value)}>
          <option value="">Choose one</option>
          {LEVEL_ORDER.map((level) => {
            const here = programs.filter((p) => p.level === level);
            return here.length > 0 && (
              <optgroup key={level} label={LEVELS[level].label}>
                {here.map((p) => <option key={p.id} value={p.slug}>{p.short}</option>)}
              </optgroup>
            );
          })}
        </select>
      </div>
      <div className="field">
        <label htmlFor="year">Year or grade level</label>
        <select id="year" name="year_level" required disabled={!chosen} value={years.includes(year) ? year : ""} onChange={(e) => setYear(e.target.value)}>
          <option value="">{chosen ? "Choose one" : "Choose a course or strand first"}</option>
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      </div>
    </>
  );
}

/** React empties a form after its action, so a new key fills in again what was typed. */
function useAttempts(action: (s: FormState, f: FormData) => Promise<FormState>) {
  const [state, run, pending] = useActionState(async (old: FormState & { n?: number }, form: FormData): Promise<FormState & { n?: number }> => ({ ...(await action(old, form)), n: (old.n ?? 0) + 1 }), {});
  return { state, run, pending, attempt: state.n ?? 0 };
}

export function StudentSignUp({ programs, course, hidden }: { programs: Program[]; course?: string; hidden: Record<string, string> }) {
  const { state, run, pending, attempt } = useAttempts(signUpAction);
  return (
    <form action={run} className="field-form">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <p className="notice">This is a test version, so make up a name. Don&apos;t use a real one.</p>
      <div className="field-form" key={attempt}>
        <NameFields v={state.values} />
        <StudyFields programs={programs} start={{ program: state.values?.program ?? course ?? "", year: state.values?.year ?? "" }} />
        <div className="field">
          <label htmlFor="pw">Password</label>
          <input id="pw" name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" aria-describedby="pw-note" />
          <p id="pw-note" className="note">At least 8 characters.</p>
        </div>
      </div>
      {state.error && <p className="note error" role="alert">{state.error}</p>}
      <button className="button" disabled={pending}>Get my ID</button>
    </form>
  );
}

export function StudentDetails({ programs, now, askName }: { programs: Program[]; now: StudentForm; askName: boolean }) {
  const { state, run, pending, attempt } = useAttempts(updateStudentAction);
  const v = state.values ?? now;
  return (
    <form action={run} className="field-form">
      <div className="field-form" key={attempt}>
        {askName && <NameFields v={v} />}
        <StudyFields programs={programs} start={v} />
      </div>
      {state.error && <p className="note error" role="alert">{state.error}</p>}
      {state.saved && <p className="notice" role="status">Saved.</p>}
      <button className="button" disabled={pending}>Save my details</button>
    </form>
  );
}
