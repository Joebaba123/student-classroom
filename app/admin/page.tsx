import type { Metadata } from "next";
import { Landing } from "@/components/entrance";

export const metadata: Metadata = { title: "Super admin", robots: "noindex" };

export default function Page() {
  return <Landing role="admin" />;
}
