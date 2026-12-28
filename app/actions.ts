"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isPrincipalCode, register, signIn, type Role } from "@/lib/accounts";
import { createGroup, joinClass, joinGroup, leaveGroup } from "@/lib/classes";
import { getDb } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { openClassChat, openDirectChat, openGroupChat } from "@/lib/messages";
import { toId } from "@/lib/params";
import { roleFromPath } from "@/lib/roles";
import { deleteAccount, deleteClass } from "@/lib/supervising";
import { allowBack, changeCode, createClass, createClassGroup, deleteClassChat, deleteGroup, removeStudent, setGroup } from "@/lib/teaching";
import { currentStudent, requireStudent, startSession, stopSession } from "@/lib/session";

export interface FormState {
  error?: string;
  /** What was typed, so that an error doesn't wipe the form. */
  value?: string;
  extra?: string;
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

const roleIn = (form: FormData): Role => roleFromPath(text(form, "role")) ?? "student";

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name");
  const role = roleIn(form);
  const r = await attempt(name, async () => {
    if (role === "principal" && !isPrincipalCode(text(form, "principal_code")))
      throw new UserError("That isn't the principal code.");
    return register(await getDb(), name, text(form, "password"), role);
  });
  if ("state" in r) return r.state;
  await startSession(r.ok.id);
  redirect("/welcome");
}

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const no = text(form, "student_no");
  const r = await attempt(no, async () => signIn(await getDb(), no, text(form, "password"), roleIn(form)));
  if ("state" in r) return r.state;
  await startSession(r.ok.id);
  redirect("/dashboard");
}

/** Returns to the entrance named in the form, or else to the person's own. */
export async function signOutAction(form: FormData): Promise<void> {
  const me = await currentStudent();
  await stopSession();
  redirect(`/${roleFromPath(text(form, "to")) ?? me?.role ?? "student"}`);
}

export async function joinClassAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const code = text(form, "code");
  const r = await attempt(code, async () => joinClass(await getDb(), me.id, code));
  if ("state" in r) return r.state;
  redirect(`/classes/${r.ok.id}`);
}

export async function createGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const name = text(form, "name");
  const classId = toId(form.get("class_id"));
  const r = await attempt(name, async () => createGroup(await getDb(), me.id, classId, name));
  if ("state" in r) return r.state;
  revalidatePath(`/classes/${classId}`);
  return {};
}

export async function joinGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const r = await attempt("", async () => joinGroup(await getDb(), me.id, toId(form.get("group_id"))));
  revalidatePath("/classes/[id]", "page");
  return "state" in r ? r.state : {};
}

export async function leaveGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  await leaveGroup(await getDb(), me.id, toId(form.get("group_id")));
  revalidatePath("/classes/[id]", "page");
  return {};
}

export async function openChatAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const id = toId(form.get("id"));
  const open = { class: openClassChat, group: openGroupChat, direct: openDirectChat }[text(form, "kind")];
  if (!open) return { error: "That chat doesn't exist." };
  const r = await attempt("", async () => open(await getDb(), me.id, id));
  if ("state" in r) return r.state;
  redirect(`/messages/${r.ok}`);
}

export async function createClassAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const name = text(form, "name");
  const schedule = text(form, "schedule");
  const r = await attempt(name, async () => createClass(await getDb(), me.id, name, schedule));
  if ("state" in r) return { ...r.state, extra: schedule };
  redirect(`/classes/${r.ok}`);
}

export async function createClassGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const classId = toId(form.get("class_id"));
  const name = text(form, "name");
  const size = text(form, "size");
  const r = await attempt(name, async () => createClassGroup(await getDb(), me.id, classId, name, Number(size || 5)));
  if ("state" in r) return { ...r.state, extra: size };
  revalidatePath(`/classes/${classId}`);
  return {};
}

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
  revalidatePath(`/classes/${classId}`);
  return "state" in r ? r.state : {};
}

/** The principal's deletions. lib/supervising.ts checks that they are the principal. */
export async function superviseAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireStudent();
  const id = toId(form.get("id"));
  const r = await attempt("", async () => {
    const db = await getDb();
    switch (text(form, "change")) {
      case "delete-account": return deleteAccount(db, me.id, id);
      case "delete-class": return deleteClass(db, me.id, id);
      default: throw new UserError("That isn't something you can change.");
    }
  });
  revalidatePath("/dashboard");
  return "state" in r ? r.state : {};
}
