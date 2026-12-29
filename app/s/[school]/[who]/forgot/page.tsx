import type { Metadata } from "next";
import { schoolEntrance, Forgot, type SchoolParams } from "@/components/entrance";

export const metadata: Metadata = { title: "Forgot password" };

export default async function Page(props: SchoolParams) {
  return <Forgot {...await schoolEntrance(props)} />;
}
