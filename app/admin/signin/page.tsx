import type { Metadata } from "next";
import { SignIn } from "@/components/entrance";

export const metadata: Metadata = { title: "Sign in", robots: "noindex" };

export default function Page() {
  return <SignIn role="admin" />;
}
