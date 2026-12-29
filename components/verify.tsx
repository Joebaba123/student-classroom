"use client";

import { useActionState } from "react";
import { checkCodeAction, otherEmailAction, resendCodeAction, sendCodeAction } from "@/app/actions";
import { FieldForm } from "./forms";

export function EmailForm() {
  return <FieldForm action={sendCodeAction} name="email" label="Gmail or Yahoo address" submit="Send me a code"
    inputProps={{ type: "email", autoComplete: "email", maxLength: 254, placeholder: "name@gmail.com" }} />;
}

export function CodeForm({ reset, trust, other }: { reset: boolean; trust: boolean; other: boolean }) {
  const [state, action, pending] = useActionState(checkCodeAction, {});
  const [again, resend, sending] = useActionState(resendCodeAction, {});
  return (
    <>
      <form action={action} className="field-form">
        <div className="field">
          <label htmlFor="code">6-digit code</label>
          <input id="code" name="code" className="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={10} defaultValue={state.value} aria-invalid={!!state.error} />
        </div>
        {reset && ([["new", "New password"], ["again", "New password again"]] as const).map(([name, label]) => (
          <div className="field" key={name}>
            <label htmlFor={name}>{label}</label>
            <input id={name} name={name} type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
          </div>
        ))}
        {trust && <label className="tick"><input type="checkbox" name="trust" /> Don&apos;t ask for a code on this device for 30 days</label>}
        {trust && <p className="note">Leave this empty on a shared or school computer.</p>}
        {state.error && <p className="note error" role="alert">{state.error}</p>}
        <button className="button" disabled={pending}>{reset ? "Save new password" : "Continue"}</button>
      </form>
      <div className="row">
        <form action={resend}><button className="button quiet" disabled={sending}>Send a new code</button></form>
        {other && <form action={otherEmailAction}><button className="button quiet">Use another email</button></form>}
      </div>
      <p className={again.error ? "note error" : "note"} role="status">{again.error ?? (again.saved ? "Sent. Use the code in the newest email." : "")}</p>
    </>
  );
}
