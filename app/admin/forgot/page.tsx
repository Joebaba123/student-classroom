import type { Metadata } from "next";
import { Forgot } from "@/components/entrance";

export const metadata: Metadata = { title: "Forgot password", robots: "noindex" };

export default function Page() {
  return <Forgot role="admin" />;
}
