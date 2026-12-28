import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { signInAction, signOutAction, signUpAction } from "@/app/actions";
import type { Role } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { ENTRANCES, entrancePath, schoolRole } from "@/lib/roles";
import { findSchool, type School } from "@/lib/schools";
import { currentStudent } from "@/lib/session";
import { FieldForm } from "./forms";
import { IdCard } from "./shell";

type Props = { role: Role; school?: School };
export type SchoolParams = { params: Promise<{ school: string; who: string }> };

/** Reads /s/[school]/[who], or shows "not found". */
export async function schoolEntrance({ params }: SchoolParams): Promise<{ role: Role; school: School }> {
  const { school: slug, who } = await params;
  const role = schoolRole(who);
  const school = role && (await findSchool(await getDb(), slug));
  if (!role || !school) notFound();
  return { role, school };
}

const hidden = ({ role, school }: Props) => ({ role, school: school?.slug ?? "" });
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export async function Landing({ role, school }: Props) {
  const me = await currentStudent(role);
  // Already signed in on this side, so there is nothing to ask.
  if (me && me.school_id === (school?.id ?? null)) redirect(`/${role}/dashboard`);
  const { label, title, lead, noun, prefix } = ENTRANCES[role];
  const base = entrancePath(role, school?.slug);
  // A browser holds one person per side, so say so instead of opening another school.
  if (me)
    return (
      <main className="narrow">
        <h1>You&apos;re signed in as a {ENTRANCES[me.role].noun}</h1>
        <p>This browser is signed in as {me.name} ({me.student_no}){me.school && ` at ${me.school}`}.</p>
        <Link href={`/${role}/dashboard`} className="button">Go to my dashboard</Link>
        <form action={signOutAction}>
          <input type="hidden" name="role" value={role} />
          <input type="hidden" name="school" value={school?.slug ?? ""} />
          <button className="button quiet">Sign out and use someone else&apos;s ID</button>
        </form>
      </main>
    );
  return (
    <main className="landing">
      <div>
        <p><span className="mark lone">{school ? `${school.name} · ${label}` : label}</span></p>
        <h1>{title}</h1>
        <p className="lead">{lead}</p>
        <div className="row">
          <Link href={`${base}/signup`} className="button">Get a {noun} ID</Link>
          <Link href={`${base}/signin`} className="button quiet">Sign in</Link>
        </div>
        {school && <p><Link href={`/s/${school.slug}`}>Back to {school.name}</Link></p>}
        <p className="note">This is a test version. Please use a made-up name.</p>
      </div>
      <IdCard name="Your name here" no={`${prefix}-······`} role={role} />
    </main>
  );
}

export function SignIn({ role, school }: Props) {
  const { noun, prefix } = ENTRANCES[role];
  return (
    <main className="narrow">
      <div>
        {school && <p>{school.name}</p>}
        <h1>{capital(noun)} sign-in</h1>
      </div>
      <FieldForm action={signInAction} name="student_no" label={`${capital(noun)} ID`} submit="Sign in"
        password="current-password" hidden={hidden({ role, school })}
        inputProps={{ autoComplete: "username", placeholder: `${prefix}-`, maxLength: 20, className: "code" }} />
      <p className="note">Forgot your password? This version can&apos;t reset it, so get a new ID.</p>
      <p>No ID yet? <Link href={`${entrancePath(role, school?.slug)}/signup`}>Get one</Link></p>
    </main>
  );
}

export function SignUp({ role, school }: Props) {
  const { noun, example, code } = ENTRANCES[role];
  return (
    <main className="narrow">
      <div>
        {school && <p>{school.name}</p>}
        <h1>Get a {noun} ID</h1>
      </div>
      <FieldForm action={signUpAction} name="name" label="Made-up name" submit="Get my ID" password="new-password"
        hidden={hidden({ role, school })}
        extra={code ? { name: "code", label: code, maxLength: 40, required: true } : undefined}
        hint="Test version: don't use a real name. Passwords need at least 8 characters."
        inputProps={{ maxLength: 60, placeholder: `e.g. ${example}` }} />
      <p>Already have an ID? <Link href={`${entrancePath(role, school?.slug)}/signin`}>Sign in</Link></p>
    </main>
  );
}
