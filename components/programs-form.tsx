"use client";

import { useActionState } from "react";
import { superviseAction } from "@/app/actions";
import { LEVEL_ORDER, LEVELS, type Program } from "@/lib/levels";

/** Ticks for what a school offers. */
export function ProgramsForm({ school, programs, offered }: { school: number; programs: Program[]; offered: number[] }) {
  const [state, action, pending] = useActionState(superviseAction, {});
  return (
    // The key shows what was really saved.
    <form action={action} className="field-form" key={offered.join()}>
      <input type="hidden" name="change" value="set-programs" />
      <input type="hidden" name="id" value={school} />
      {LEVEL_ORDER.map((level) => (
        <fieldset key={level}>
          <legend>{LEVELS[level].label}</legend>
          {programs.filter((p) => p.level === level).map((p) => (
            <label key={p.id} className="tick">
              <input type="checkbox" name="program" value={p.id} defaultChecked={offered.includes(p.id)} /> {p.short}
            </label>
          ))}
        </fieldset>
      ))}
      <button className="button" disabled={pending}>Save courses</button>
      {state.error && <p className="note error" role="alert">{state.error}</p>}
    </form>
  );
}
