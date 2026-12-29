"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { changePassword, confirmPassword, endAllSessions, normalizeStudentNo, signIn, type Role } from "@/lib/accounts";
import { decide } from "@/lib/approvals";
import { finishChallenge, getChallenge, issueCode, setEmail, startChallenge, startReset } from "@/lib/challenges";
import { createGroup, joinClass, joinGroup, leaveGroup } from "@/lib/classes";
import { getDb, type Db } from "@/lib/db";
import { UserError, WrongGuess } from "@/lib/errors";
import { limited } from "@/lib/limits";
import { sendCode, sendDecision, sendEmailChanged } from "@/lib/mail";
import { openClassChat, openDirectChat, openGroupChat } from "@/lib/messages";
import { toId } from "@/lib/params";
import { setPrograms } from "@/lib/programs";
import { entrancePath, schoolRole, toSide } from "@/lib/roles";
import { addSchool, cancelInvite, createInvite, deleteSchool, findSchool, renameSchool, signUp, supervisedSchool, WrongCode } from "@/lib/schools";
import { signUpStudent, updateStudent, type StudentForm } from "@/lib/students";
import { deleteAccount, deleteClass } from "@/lib/supervising";
import { allowBack, changeCode, createClass, createClassGroup, deleteClassChat, deleteGroup, removeStudent, setGroup } from "@/lib/teaching";
import { challengeToken, connection, deviceIsTrusted, dropChallenge, keepChallenge, requireStudent, startSession, stopSession, trustThisDevice } from "@/lib/session";
import { markFixed, record, recordWrongPassword, reportProblem } from "@/lib/watching";

export interface FormState {
  error?: string;
  /** What was typed, so that an error doesn't wipe the form. */
  value?: string;
  extra?: string;
  /** Everything typed, on forms with several fields. */
  values?: StudentForm;
  /** A code that was just made, and what it is for. */
  made?: { code: string; role: "teacher" | "principal"; school: string };
  saved?: boolean;
}

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

/** Turns a UserError into a message for the form. Other errors go to the error page. */
async function attempt<T>(value: string, fn: () => Promise<T>): Promise<{ ok: T } | { state: FormState }> {
  try {
    return { ok: await fn() };
  } catch (e) {
    if (e instanceof UserError) return { state: { error: e.message, value } };
    throw e;
  }
}

const studentForm = (form: FormData): StudentForm => ({
  last: text(form, "last_name"), first: text(form, "first_name"), middle: text(form, "middle_initial"),
  suffix: text(form, "suffix"), program: text(form, "program"), year: text(form, "year_level"),
});

/** Which entrance a form was on. */
async function entranceOf(db: Db, form: FormData) {
  const who = text(form, "role");
  const role: Role = who === "admin" ? who : (schoolRole(who) ?? "student");
  const school = role === "admin" ? undefined : await findSchool(db, text(form, "school"));
  return { role, school };
}

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name");
  const code = text(form, "code");
  const db = await getDb();
  const { role, school } = await entranceOf(db, form);
  if (role === "student") return signUpStudentAction(form);
  const r = await attempt(name, async () => {
    try {
      return await limited(db, "staff-code", await connection(), () => signUp(db, role, school, name, text(form, "password"), code));
    } catch (e) {
      if (e instanceof WrongCode)
        await record(db, { name: "Someone", school_id: school?.id ?? null }, `typed a wrong ${role} code`, { kind: "wrong-code" });
      throw e;
    }
  });
  if ("state" in r) return { ...r.state, extra: code };
  await record(db, r.ok, `got a new ${role} ID`);
  await keepChallenge(await startChallenge(db, { studentId: r.ok.id, purpose: "email", next: "welcome", email: null }));
  redirect("/verify");
}

async function signUpStudentAction(form: FormData): Promise<FormState> {
  const db = await getDb();
  const { school } = await entranceOf(db, form);
  const values = studentForm(form);
  const r = await attempt("", async () =>
    limited(db, "sign-up", await connection(), () => signUpStudent(db, school, values, text(form, "password"))));
  if ("state" in r) return { ...r.state, values };
  await record(db, r.ok, "got a new student ID");
  await keepChallenge(await startChallenge(db, { studentId: r.ok.id, purpose: "email", next: "welcome", email: null }));
  redirect("/verify");
}

export async function updateStudentAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const values = studentForm(form);
  const r = await attempt("", async () => updateStudent(await getDb(), me.id, values));
  if ("state" in r) return { ...r.state, values };
  await record(await getDb(), me, "updated their details");
  revalidatePath("/[side]", "layout");
  return { saved: true };
}

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const no = text(form, "student_no");
  const db = await getDb();
  const { role, school } = await entranceOf(db, form);
  if (role !== "admin" && !school) return { error: "Choose your school first.", value: no };
  const r = await attempt(no, async () => {
    try {
      return await limited(db, "password", await connection(), () => signIn(db, no, text(form, "password"), role, school?.id ?? null));
    } catch (e) {
      if (e instanceof WrongGuess) await recordWrongPassword(db, normalizeStudentNo(no, role));
      throw e;
    }
  });
  if ("state" in r) return r.state;
  const { id, email } = r.ok;
  if (email && (await deviceIsTrusted(r.ok))) {
    await startSession(r.ok, school?.slug);
    await record(db, r.ok, "signed in");
    redirect(`/${role}/dashboard`);
  }
  // Someone from before emails were asked for confirms one now.
  const token = await startChallenge(db, { studentId: id, purpose: email ? "sign-in" : "email", next: "dashboard", email });
  const sent = await attempt(no, () => deliver(db, token));
  if ("state" in sent) return sent.state;
  await keepChallenge(token);
  redirect("/verify");
}

/** Emails a new code. A reset sends it after answering, so that the time taken doesn't show whether the ID exists. */
async function deliver(db: Db, token: string): Promise<void> {
  const send = async () => {
    try {
      await issueCode(db, token, sendCode);
    } catch (e) {
      if (e instanceof UserError) throw e;
      console.error("Could not send an email:", e);
      await reportProblem(db, { source: "server", message: `Email could not be sent. ${e instanceof Error ? e.message.replace(/\S+@\S+/g, "(address)") : ""}`, place: "/verify" });
      throw new UserError("We couldn't send the email. Check the address, or try again in a few minutes.");
    }
  };
  if ((await getChallenge(db, token))?.purpose === "reset") after(() => send().catch((e) => { if (!(e instanceof UserError)) throw e; }));
  else await send();
}

/** Saves the address to confirm and sends a code there. */
export async function sendCodeAction(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email");
  const db = await getDb();
  const token = await challengeToken();
  const r = await attempt(email, async () => {
    await setEmail(db, token, email);
    try {
      await deliver(db, token);
    } catch (e) {
      await setEmail(db, token); // Asks again, because the address may be what's wrong.
      throw e;
    }
  });
  if ("state" in r) return r.state;
  revalidatePath("/verify");
  return {};
}

export async function resendCodeAction(): Promise<FormState> {
  const db = await getDb();
  const token = await challengeToken();
  const r = await attempt("", () => deliver(db, token));
  return "state" in r ? r.state : { saved: true };
}

export async function otherEmailAction(): Promise<void> {
  await attempt("", async () => setEmail(await getDb(), await challengeToken()));
  revalidatePath("/verify");
}

export async function checkCodeAction(_: FormState, form: FormData): Promise<FormState> {
  const db = await getDb();
  const token = await challengeToken();
  const code = text(form, "code");
  const r = await attempt(code, async () => {
    if (text(form, "new") !== text(form, "again")) throw new UserError("The two new passwords aren't the same.");
    return finishChallenge(db, token, code, text(form, "new"));
  });
  if ("state" in r) return r.state;
  const { student, purpose, next, email, oldEmail } = r.ok;
  if (!student) return {};
  await dropChallenge();
  if (oldEmail && oldEmail !== email) after(() => sendEmailChanged(oldEmail).catch((e) => console.error("Could not tell the old address:", e)));
  await record(db, student, purpose === "reset" ? "reset their password" : next === "dashboard" ? "signed in" : "confirmed their email");
  // Changing the address doesn't sign anyone in.
  if (next === "security") redirect(`/${student.role}/security`);
  await startSession(student, student.school_slug ?? undefined);
  if (form.has("trust")) await trustThisDevice(student);
  redirect(`/${student.role}/${next}`);
}

export async function forgotPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const no = text(form, "student_no");
  const db = await getDb();
  const { role, school } = await entranceOf(db, form);
  if (role !== "admin" && !school) return { error: "Choose your school first.", value: no };
  const r = await attempt(no, async () => limited(db, "reset", await connection(), () => startReset(db, normalizeStudentNo(no, role), role, school?.id ?? null)));
  if ("state" in r) return r.state;
  await keepChallenge(r.ok);
  await deliver(db, r.ok);
  redirect("/verify");
}

export async function changeEmailAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent({ pending: true });
  const email = text(form, "email");
  const db = await getDb();
  const r = await attempt(email, async () => {
    await confirmPassword(db, me.id, text(form, "password"));
    const token = await startChallenge(db, { studentId: me.id, purpose: "email", next: "security", email: null });
    await setEmail(db, token, email);
    await deliver(db, token);
    return token;
  });
  if ("state" in r) return r.state;
  await keepChallenge(r.ok);
  redirect("/verify");
}

/** Signs out the side named in the form, or else the page's own, and returns to its entrance. */
export async function signOutAction(form: FormData): Promise<void> {
  const role = toSide(text(form, "role"));
  const me = await stopSession(role);
  if (me) await record(await getDb(), me, "signed out");
  if (role && form.has("school")) redirect(entrancePath(role, text(form, "school")));
  redirect(!role && me ? entrancePath(me.role, me.school_slug) : "/");
}

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent({ pending: true });
  const db = await getDb();
  const r = await attempt("", async () => {
    if (text(form, "new") !== text(form, "again")) throw new UserError("The two new passwords aren't the same.");
    await changePassword(db, me.id, text(form, "current"), text(form, "new"));
  });
  if ("state" in r) return r.state;
  await startSession(me);
  await record(db, me, "changed their password");
  revalidatePath("/[side]/security", "page");
  return { saved: true };
}

export async function signOutEverywhereAction(): Promise<void> {
  const me = await requireStudent({ pending: true });
  const db = await getDb();
  await endAllSessions(db, me.id);
  await record(db, me, "signed out of all their devices");
  redirect(entrancePath(me.role, me.school_slug));
}

export async function joinClassAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const code = text(form, "code");
  const db = await getDb();
  const r = await attempt(code, () => limited(db, "class-code", String(me.id), () => joinClass(db, me.id, code)));
  if ("state" in r) return r.state;
  await record(await getDb(), me, `joined the class ${r.ok.name}`);
  redirect(`/${me.role}/classes/${r.ok.id}`);
}

export async function createGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const name = text(form, "name");
  const classId = toId(form.get("class_id"));
  const r = await attempt(name, async () => createGroup(await getDb(), me.id, classId, name));
  if ("state" in r) return r.state;
  await record(await getDb(), me, "created a group");
  revalidatePath("/[side]/classes/[id]", "page");
  return {};
}

export async function joinGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const r = await attempt("", async () => joinGroup(await getDb(), me.id, toId(form.get("group_id"))));
  if ("ok" in r) await record(await getDb(), me, "joined a group");
  revalidatePath("/[side]/classes/[id]", "page");
  return "state" in r ? r.state : {};
}

export async function leaveGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  await leaveGroup(await getDb(), me.id, toId(form.get("group_id")));
  await record(await getDb(), me, "left a group");
  revalidatePath("/[side]/classes/[id]", "page");
  return {};
}

export async function openChatAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const id = toId(form.get("id"));
  const open = { class: openClassChat, group: openGroupChat, direct: openDirectChat }[text(form, "kind")];
  if (!open) return { error: "That chat doesn't exist." };
  const r = await attempt("", async () => open(await getDb(), me.id, id));
  if ("state" in r) return r.state;
  redirect(`/${me.role}/messages/${r.ok}`);
}

export async function createClassAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const name = text(form, "name");
  const schedule = text(form, "schedule");
  const r = await attempt(name, async () => createClass(await getDb(), me.id, name, schedule));
  if ("state" in r) return { ...r.state, extra: schedule };
  await record(await getDb(), me, `created the class ${name.trim()}`);
  redirect(`/${me.role}/classes/${r.ok}`);
}

export async function createClassGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const classId = toId(form.get("class_id"));
  const name = text(form, "name");
  const size = text(form, "size");
  const r = await attempt(name, async () => createClassGroup(await getDb(), me.id, classId, name, Number(size || 5)));
  if ("state" in r) return { ...r.state, extra: size };
  await record(await getDb(), me, "created a group");
  revalidatePath("/[side]/classes/[id]", "page");
  return {};
}

const CLASS_CHANGES: Record<string, string> = {
  remove: "removed a student from a class",
  allow: "let a student rejoin a class",
  "delete-class-chat": "deleted a class chat",
  "delete-group": "deleted a group",
  "set-group": "changed a student's group",
  "new-code": "changed a class code",
};

/** The teacher's one-button changes to a class. lib/teaching.ts checks that they own it. */
export async function manageClassAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const classId = toId(form.get("class_id"));
  const studentId = toId(form.get("student_id"));
  const r = await attempt("", async () => {
    const db = await getDb();
    switch (text(form, "change")) {
      case "remove": return removeStudent(db, me.id, classId, studentId);
      case "allow": return allowBack(db, me.id, classId, studentId);
      case "delete-class-chat": return deleteClassChat(db, me.id, classId);
      case "delete-group": return deleteGroup(db, me.id, classId, toId(form.get("group_id")));
      case "set-group": return setGroup(db, me.id, classId, studentId, toId(form.get("group_id")));
      case "new-code": return changeCode(db, me.id, classId);
      default: throw new UserError("That isn't something you can change.");
    }
  });
  if ("ok" in r) await record(await getDb(), me, CLASS_CHANGES[text(form, "change")]);
  revalidatePath("/[side]/classes/[id]", "page");
  return "state" in r ? r.state : {};
}

/** Makes a random code with one click. */
export async function makeCodeAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const id = toId(form.get("id"));
  const role = text(form, "role") === "principal" ? "principal" : "teacher";
  const db = await getDb();
  const r = await attempt(String(id || ""), () => createInvite(db, me.id, id, role));
  if ("state" in r) return r.state;
  const school = await supervisedSchool(db, me.id, id);
  await record(db, me, `made a ${role} code`);
  revalidatePath("/[side]/dashboard", "page");
  return { value: String(id), made: { code: r.ok, role, school: school?.name ?? "" } };
}

/** Approves new staff, or sends their pictures back with a reason. lib/approvals.ts checks who may. */
export async function decideAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const db = await getDb();
  const reason = form.has("reason") ? text(form, "reason") : null;
  const r = await attempt("", () => decide(db, me.id, toId(form.get("id")), reason));
  revalidatePath("/[side]/dashboard", "page");
  if ("state" in r) return r.state;
  const { name, student_no, role, email } = r.ok;
  await record(db, me, `${reason === null ? "approved" : "sent back the pictures of"} the ${role} ${name} (${student_no})`);
  if (email) after(() => sendDecision(email, reason).catch((e) => console.error("Could not email a decision:", e)));
  return {};
}

/** What principals and the super admin change. lib/ checks which of them may do each. */
export async function superviseAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const id = toId(form.get("id"));
  const typed = text(form, "typed");
  const r = await attempt(typed, async () => {
    const db = await getDb();
    switch (text(form, "change")) {
      case "delete-account": return `deleted the account ${await deleteAccount(db, me.id, id)}`;
      case "delete-class": return `deleted the class ${await deleteClass(db, me.id, id)}`;
      case "set-programs": await setPrograms(db, me.id, id, form.getAll("program").map(toId)); return "changed the courses a school offers";
      case "cancel-code": await cancelInvite(db, me.id, id); return "cancelled a code";
      case "add-school": return `added the school ${(await addSchool(db, me.id, typed)).name}`;
      case "rename-school": await renameSchool(db, me.id, id, typed); return "renamed a school";
      case "delete-school": return `deleted the school ${await deleteSchool(db, me.id, id, typed)}`;
      case "fixed": await markFixed(db, me.id, id); return "marked a problem as fixed";
      default: throw new UserError("That isn't something you can change.");
    }
  });
  if ("ok" in r) await record(await getDb(), me, r.ok);
  revalidatePath("/[side]/dashboard", "page");
  if ("state" in r) return r.state;
  if (text(form, "change") === "delete-school") redirect("/admin/dashboard");
  return {};
}
