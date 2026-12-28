import type { Metadata } from "next";
import { schoolEntrance, SignIn, type SchoolParams } from "@/components/entrance";

export const metadata: Metadata = { title: "Sign in" };

export default async function Page(props: SchoolParams) {
  return <SignIn {...await schoolEntrance(props)} />;
}
