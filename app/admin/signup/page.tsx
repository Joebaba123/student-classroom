import type { Metadata } from "next";
import { SignUp } from "@/components/entrance";

export const metadata: Metadata = { title: "Get an ID", robots: "noindex" };

export default function Page() {
  return <SignUp role="admin" />;
}
