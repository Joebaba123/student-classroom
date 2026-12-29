import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/actions";
import { PicturesForm } from "@/components/id-check";
import { AutoRefresh } from "@/components/live";
import { Site } from "@/components/shell";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "ID check" };

export default async function Approval() {
  const me = await requireStudent({ pending: true });
  if (me.approval === "approved") redirect(`/${me.role}/dashboard`);
  const who = me.role === "principal" ? "the super admin" : "your principal";
  return (
    <Site><main className="narrow sheet">
      {me.approval === "waiting" ? (
        <>
          <AutoRefresh seconds={15} />
          <h1>Waiting for approval</h1>
          <p>We sent your pictures to {who}. You&apos;ll get an email when they decide, and then you can start. You can close this page.</p>
        </>
      ) : (
        <>
          <h1>Show that it&apos;s you</h1>
          {me.review_note && <p className="notice" role="status">Your last pictures were sent back: <strong>{me.review_note}</strong>. Please send new ones.</p>}
          <p>To keep students safe, {who} compares your ID with your face before you can use your account.</p>
          <p className="notice">This is a test version. Use sample pictures, not a real ID or a real face.</p>
          <PicturesForm side={me.role} />
          <p className="note">Only {who}{me.role === "teacher" && " and the super admin"} can see these pictures. They&apos;re stored encrypted, and deleted when there&apos;s a decision, or after 30 days without one. If you&apos;re approved, the picture of you stays on your ID card, which only you can open.</p>
        </>
      )}
      <p className="note">Signed in as {me.name} ({me.student_no})</p>
      <form action={signOutAction}><button className="button quiet">Sign out</button></form>
    </main></Site>
  );
}
