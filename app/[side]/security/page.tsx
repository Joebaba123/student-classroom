import type { Metadata } from "next";
import { signOutEverywhereAction } from "@/app/actions";
import { PasswordForm } from "@/components/password-form";
import { Shell } from "@/components/shell";
import { countSessions } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Password and security" };

export default async function Security() {
  const me = await requireStudent();
  const devices = await countSessions(await getDb(), me.id);
  return (
    <Shell>
      <div className="form-page">
        <h1>Password and security</h1>
        <div className="panel"><PasswordForm /></div>
        <h2>Where you&apos;re signed in</h2>
        <p>{devices === 1 ? "Only on this browser." : `On ${devices} browsers, including this one.`}</p>
        <form action={signOutEverywhereAction}><button className="button quiet">Sign out everywhere</button></form>
        <p className="note">Use this if you lost your phone or forgot to sign out on a shared computer. You&apos;ll sign in again here too.</p>
      </div>
    </Shell>
  );
}
