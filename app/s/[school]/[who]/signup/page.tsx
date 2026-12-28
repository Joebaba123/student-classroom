import type { Metadata } from "next";
import { schoolEntrance, SignUp, type SchoolParams } from "@/components/entrance";

export const metadata: Metadata = { title: "Get an ID" };

export default async function Page(props: SchoolParams) {
  return <SignUp {...await schoolEntrance(props)} />;
}
