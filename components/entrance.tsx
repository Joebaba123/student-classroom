import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { forgotPasswordAction, signInAction, signOutAction, signUpAction } from "@/app/actions";
import type { Role } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { programsAt } from "@/lib/programs";
import { ENTRANCES, entrancePath, schoolRole } from "@/lib/roles";
import { findSchool, type School } from "@/lib/schools";
import { currentStudent } from "@/lib/session";
import { FieldForm } from "./forms";
import { IdCard } from "./idcard";
import { Site } from "./shell";
import { StudentSignUp } from "./student-form";

/** `course` is the course or strand chosen on the way here, so that sign-up can fill it in. */
type Props = { role: Role; school?: School; course?: string };
type Search = Promise<Record<string, string | string[] | undefined>>;
export type SchoolParams = { params: Promise<{ school: string; who: string }>; searchParams: Search };

/** The course in an address such as /s/some-school?course=stem. */
export async function chosenCourse(search: Search): Promise<string | undefined> {
  const { course } = await search;
  return typeof course === "string" && /^[a-z0-9-]{1,60}$/.test(course) ? course : undefined;
}
export const withCourse = (path: string, course?: string) => (course ? `${path}?course=${course}` : path);

/** Reads /s/[school]/[who], or shows "not found". */
export async function schoolEntrance({ params, searchParams }: SchoolParams): Promise<{ role: Role; school: School; course?: string }> {
  const { school: slug, who } = await params;
  const role = schoolRole(who);
  const school = role && (await findSchool(await getDb(), slug));
  if (!role || !school) notFound();
  return { role, school, course: await chosenCourse(searchParams) };
}

const hidden = ({ role, school }: Props) => ({ role, school: school?.slug ?? "" });
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export async function Landing({ role, school, course }: Props) {
  const me = await currentStudent(role);
  // Already signed in on this side, so there is nothing to ask.
  if (me && me.school_id === (school?.id ?? null)) redirect(`/${role}/dashboard`);
  const { label, title, lead, noun, prefix } = ENTRANCES[role];
  const base = entrancePath(role, school?.slug);
  // A browser holds one person per side, so say so instead of opening another school.
  if (me)
    return (
      <Site><main className="narrow">
        <h1>You&apos;re signed in as a {ENTRANCES[me.role].noun}</h1>
        <p>This browser is signed in as {me.name} ({me.student_no}){me.school && ` at ${me.school}`}.</p>
        <Link href={`/${role}/dashboard`} className="button">Go to my dashboard</Link>
        <form action={signOutAction}>
          <input type="hidden" name="role" value={role} />
          <input type="hidden" name="school" value={school?.slug ?? ""} />
          <button className="button quiet">Sign out and use someone else&apos;s ID</button>
        </form>
      </main></Site>
    );
  return (
    <Site><main className="landing">
      <div>
        <p><span className="mark lone">{school ? `${school.name} · ${label}` : label}</span></p>
        <h1>{title}</h1>
        <p className="lead">{lead}</p>
        <div className="row">
          <Link href={withCourse(`${base}/signup`, course)} className="button">Get a {noun} ID</Link>
          <Link href={withCourse(`${base}/signin`, course)} className="button quiet">Sign in</Link>
        </div>
        {school && <p><Link href={withCourse(`/s/${school.slug}`, course)}>Back to {school.name}</Link></p>}
        <p className="note">This is a test version. Please use a made-up name.</p>
      </div>
      <IdCard school={school?.name} no={`${prefix}-······`} role={role} />
    </main></Site>
  );
}

export function SignIn({ role, school, course }: Props) {
  const { noun, prefix } = ENTRANCES[role];
  return (
    <Site><main className="narrow sheet">
      <div>
        {school && <p className="kicker">{school.name}</p>}
        <h1>{capital(noun)} sign-in</h1>
      </div>
      <FieldForm action={signInAction} name="student_no" label={`${capital(noun)} ID`} submit="Sign in"
        password="current-password" hidden={hidden({ role, school })}
        inputProps={{ autoComplete: "username", placeholder: `${prefix}-`, maxLength: 20, className: "code" }} />
      <p><Link href={withCourse(`${entrancePath(role, school?.slug)}/forgot`, course)}>Forgot your password?</Link></p>
      <p>No ID yet? <Link href={withCourse(`${entrancePath(role, school?.slug)}/signup`, course)}>Get one</Link></p>
    </main></Site>
  );
}

export function Forgot({ role, school, course }: Props) {
  const { noun, prefix } = ENTRANCES[role];
  return (
    <Site><main className="narrow sheet">
      <div>
        {school && <p className="kicker">{school.name}</p>}
        <h1>Forgot your password?</h1>
      </div>
      <p>Enter your {noun} ID. We&apos;ll send a code to the email on your account.</p>
      <FieldForm action={forgotPasswordAction} name="student_no" label={`${capital(noun)} ID`} submit="Send a code" hidden={hidden({ role, school })}
        inputProps={{ autoComplete: "username", placeholder: `${prefix}-`, maxLength: 20, className: "code" }} />
      <p><Link href={withCourse(`${entrancePath(role, school?.slug)}/signin`, course)}>Back to sign-in</Link></p>
    </main></Site>
  );
}

export async function SignUp({ role, school, course }: Props) {
  const { noun, example, code } = ENTRANCES[role];
  const programs = role === "student" && school ? await programsAt(await getDb(), school.id) : [];
  return (
    <Site><main className="narrow sheet">
      <div>
        {school && <p className="kicker">{school.name}</p>}
        <h1>Get a {noun} ID</h1>
      </div>
      {role === "student" && school ? (
        <StudentSignUp programs={programs} course={course} hidden={hidden({ role, school })} />
      ) : <FieldForm action={signUpAction} name="name" label="Made-up name" submit="Get my ID" password="new-password"
        hidden={hidden({ role, school })}
        extra={code ? { name: "code", label: code, maxLength: 40, required: true } : undefined}
        hint="Test version: don't use a real name. Passwords need at least 8 characters."
        inputProps={{ maxLength: 60, placeholder: `e.g. ${example}` }} />}
      <p>Already have an ID? <Link href={withCourse(`${entrancePath(role, school?.slug)}/signin`, course)}>Sign in</Link></p>
    </main></Site>
  );
}
