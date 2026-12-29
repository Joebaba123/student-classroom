import type { Metadata } from "next";
import { changeEmailAction, signOutEverywhereAction } from "@/app/actions";
import { FieldForm } from "@/components/forms";
import { PasswordForm } from "@/components/password-form";
import { Shell } from "@/components/shell";
import { countSessions } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { maskEmail } from "@/lib/mail";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Password and security" };

export default async function Security() {
  const me = await requireStudent({ pending: true });
  const devices = await countSessions(await getDb(), me.id);
  return (
    <Shell>
      <div className="form-page">
        <h1>Password and security</h1>
        <h2>Email</h2>
        <p>{me.email ? <>Sign-in codes go to <strong>{maskEmail(me.email)}</strong></> : "You haven't added an email yet. Without one, you can't get back in if you forget your password."}</p>
        <details className="panel" open={!me.email}>
          <summary>{me.email ? "Change my email" : "Add my email"}</summary>
          <FieldForm action={changeEmailAction} name="email" label="Gmail or Yahoo address" submit="Send a code there" password="current-password"
            hint="We'll ask for the code next." inputProps={{ type: "email", autoComplete: "email", maxLength: 254 }} />
        </details>
        <h2>Password</h2>
        <div className="panel"><PasswordForm /></div>
        <h2>Where you&apos;re signed in</h2>
        <p>{devices === 1 ? "Only on this browser." : `On ${devices} browsers, including this one.`}</p>
        <form action={signOutEverywhereAction}><button className="button quiet">Sign out everywhere</button></form>
        <p className="note">Use this if you lost your phone or forgot to sign out on a shared computer. You&apos;ll sign in again here too.</p>
      </div>
    </Shell>
  );
}
