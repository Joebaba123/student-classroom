import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Schools, Step } from "@/components/finder";
import { getDb } from "@/lib/db";
import { LEVELS } from "@/lib/levels";
import { findProgram, schoolsOffering } from "@/lib/programs";

type Props = { params: Promise<{ level: string; course: string }> };

async function read({ params }: Props) {
  const { level, course } = await params;
  const program = await findProgram(await getDb(), course);
  return program?.level === level ? program : notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await read(props)).short };
}

export default async function CoursePage(props: Props) {
  const p = await read(props);
  return (
    <Step title={`Schools with ${p.short}`} trail={[
      { href: `/find/${p.level}`, label: LEVELS[p.level].label }, { href: `/find/${p.level}/${p.slug}`, label: p.short },
    ]}>
      <Schools schools={await schoolsOffering(await getDb(), p.id)} course={p.slug} />
    </Step>
  );
}
