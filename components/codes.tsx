"use client";

import { useActionState } from "react";
import { makeCodeAction } from "@/app/actions";
import { CopyButton } from "./live";

type CodeRole = "teacher" | "principal";

/** A person at a board for teachers, and a school building for principals. */
function Icon({ role }: { role: CodeRole }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
      {role === "teacher" ? <path d="M8 3h10v9h-6M5 8.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM2 17v-4a3 3 0 0 1 3-3h1l5-2.500M8 17v-5" /> : <path d="M2 17h16M4 17V9l6-4 6 4v8M8.500 17v-4h3v4M10 5V2h3.500v1.800H10" />}
    </svg>
  );
}

/** Makes a random code with one click and shows it, ready to copy. In a list of schools, `of` names the school. */
export function CodeMaker({ roles, school, of }: { roles: CodeRole[]; school: number; of?: string }) {
  const [state, action, pending] = useActionState(makeCodeAction, {});
  return (
    <form action={action} className={of ? "code-row" : "field-form"}>
      <input type="hidden" name="id" value={school} />
      {of && <h3>{of}</h3>}
      <div className="row">
        {roles.map((role) => (
          <button key={role} className={of ? "button quiet" : "button"} name="role" value={role} disabled={pending}
            aria-label={of && `Make a ${role} code for ${of}`}>
            {of ? <><Icon role={role} />{role === "teacher" ? "Teacher code" : "Principal code"}</> : `Make a ${role} code`}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="made">
        {state.made && (
          <div className="newcode">
            <p>New {state.made.role} code for {state.made.school}</p>
            <p className="classcode" data-testid="new-code">{state.made.code}</p>
            <CopyButton text={state.made.code}>Copy code</CopyButton>
          </div>
        )}
      </div>
      {state.error && <p className="note error" role="alert">{state.error}</p>}
    </form>
  );
}
