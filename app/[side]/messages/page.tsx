import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Messenger } from "@/components/inbox";
import { requireStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Messages" };

export default async function Messages() {
  const me = await requireStudent();
  if (me.role === "admin") notFound();
  return <Messenger me={me}><p className="thread-empty">Choose a conversation to read it here.</p></Messenger>;
}
