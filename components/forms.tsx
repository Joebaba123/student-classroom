"use client";

import { useActionState, useId, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/** A form with one main field, an optional password, and room for an error. */
export function FieldForm(props: {
  action: Action;
  name: string;
  label: string;
  hint?: string;
  submit: string;
  hidden?: Record<string, string | number>;
  extra?: { name: string; label: string; placeholder?: string; maxLength?: number; required?: boolean };
  password?: "new-password" | "current-password";
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}) {
  const [state, action, pending] = useActionState(props.action, {});
  const id = useId();
  return (
    <form action={action} className="field-form">
      {Object.entries(props.hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="field">
        <label htmlFor={id}>{props.label}</label>
        <input id={id} name={props.name} defaultValue={state.value} required autoComplete="off"
          aria-describedby={`${id}-note`} aria-invalid={!!state.error} {...props.inputProps} />
      </div>
      {props.extra && (
        <div className="field">
          <label htmlFor={`${id}-extra`}>{props.extra.label}</label>
          <input id={`${id}-extra`} name={props.extra.name} defaultValue={state.extra} autoComplete="off"
            placeholder={props.extra.placeholder} maxLength={props.extra.maxLength} required={props.extra.required} />
        </div>
      )}
      {props.password && (
        <div className="field">
          <label htmlFor={`${id}-pw`}>Password</label>
          <input id={`${id}-pw`} name="password" type="password" required maxLength={128}
            minLength={props.password === "new-password" ? 8 : undefined} autoComplete={props.password} />
        </div>
      )}
      <button className="button" disabled={pending}>{props.submit}</button>
      <p id={`${id}-note`} className={state.error ? "note error" : "note"} role={state.error ? "alert" : undefined}>
        {state.error ?? props.hint}
      </p>
    </form>
  );
}

/** One button that runs an action, after a question if `confirm` is set. */
export function ButtonForm(props: {
  action: Action;
  hidden: Record<string, string | number>;
  className?: string;
  confirm?: string;
  children: ReactNode;
}) {
  const [state, action, pending] = useActionState(props.action, {});
  return (
    <form action={action} className="button-form"
      onSubmit={(e) => { if (props.confirm && !window.confirm(props.confirm)) e.preventDefault(); }}>
      {Object.entries(props.hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className={props.className ?? "button quiet"} disabled={pending}>{props.children}</button>
      {state.error && <p className="note error" role="alert">{state.error}</p>}
    </form>
  );
}

/** A list that saves as soon as something is picked. */
export function PickForm(props: {
  action: Action;
  hidden: Record<string, string | number>;
  name: string;
  label: string;
  value: number;
  options: { value: number; label: string; disabled?: boolean }[];
}) {
  const [state, action, pending] = useActionState(props.action, {});
  return (
    <form action={action} className="button-form">
      {Object.entries(props.hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {/* The key resets the list to what was really saved, including after an error. */}
      <select key={`${props.value}-${state.error ?? ""}`} name={props.name} aria-label={props.label} defaultValue={props.value}
        aria-busy={pending} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        {props.options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
      </select>
      {state.error && <p className="note error" role="alert">{state.error}</p>}
    </form>
  );
}

/** Sends pictures back, with a reason from a list. */
export function ReasonForm(props: { action: Action; hidden: Record<string, string | number>; reasons: string[] }) {
  const [state, action, pending] = useActionState(props.action, {});
  const id = useId();
  return (
    <details>
      <summary>Ask for new pictures</summary>
      <form action={action} className="field-form">
        {Object.entries(props.hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <div className="field">
          <label htmlFor={id}>What&apos;s wrong?</label>
          <select id={id} name="reason" required defaultValue="">
            <option value="" disabled>Choose one</option>
            {props.reasons.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <button className="button quiet" disabled={pending}>Send back</button>
        {state.error && <p className="note error" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}
