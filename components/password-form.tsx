"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/app/actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, {});
  const field = (name: string, label: string, kind: "current-password" | "new-password") => (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} type="password" required minLength={kind === "new-password" ? 8 : undefined} maxLength={128} autoComplete={kind} />
    </div>
  );
  return (
    <form action={action} className="field-form">
      {field("current", "Current password", "current-password")}
      {field("new", "New password", "new-password")}
      {field("again", "New password again", "new-password")}
      <button className="button" disabled={pending}>Change password</button>
      {state.error ? <p className="note error" role="alert">{state.error}</p>
        : <p className="note" role="status">{state.saved ? "Password changed. Your other devices were signed out." : "Changing it signs out your other devices."}</p>}
    </form>
  );
}
