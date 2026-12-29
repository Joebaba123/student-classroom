"use client";

import { useActionState } from "react";
import { makeCodeAction } from "@/app/actions";
import { CopyButton } from "./live";

type CodeRole = "teacher" | "principal";

/** Makes a random code with one click and shows it, ready to copy. */
export function CodeMaker({ roles, school, schools }: { roles: CodeRole[]; school?: number; schools?: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState(makeCodeAction, {});
  return (
    <form action={action} className="field-form">
      {schools ? (
        <div className="field">
          <label htmlFor="code-school">School for the code</label>
          {/* The key keeps the chosen school after a code is made. */}
          <select id="code-school" key={state.made?.code ?? state.error} name="id" defaultValue={state.value}>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      ) : <input type="hidden" name="id" value={school} />}
      <div className="row">
        {roles.map((role) => (
          <button key={role} className="button" name="role" value={role} disabled={pending}>Make a {role} code</button>
        ))}
      </div>
      <div aria-live="polite">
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
