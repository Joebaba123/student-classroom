import type { Metadata } from "next";
import { Landing, schoolEntrance, type SchoolParams } from "@/components/entrance";

export async function generateMetadata(props: SchoolParams): Promise<Metadata> {
  return { title: (await schoolEntrance(props)).school.name };
}

export default async function Page(props: SchoolParams) {
  return <Landing {...await schoolEntrance(props)} />;
}
