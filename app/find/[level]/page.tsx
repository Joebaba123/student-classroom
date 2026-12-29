import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Courses, Schools, Step } from "@/components/finder";
import { getDb } from "@/lib/db";
import { LEVELS, toLevel } from "@/lib/levels";
import { listOffered, schoolsOffering } from "@/lib/programs";

type Props = { params: Promise<{ level: string }> };

const read = async ({ params }: Props) => toLevel((await params).level) ?? notFound();

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: LEVELS[await read(props)].label };
}

export default async function LevelPage(props: Props) {
  const level = await read(props);
  const db = await getDb();
  const courses = await listOffered(db, level);
  return (
    <Step title={LEVELS[level].pick} trail={[{ href: `/find/${level}`, label: LEVELS[level].label }]}>
      {/* Junior high has no strands, so there is nothing to choose before the school. */}
      {level === "jhs" && courses.length === 1
        ? <Schools schools={await schoolsOffering(db, courses[0].id)} course={courses[0].slug} />
        : <Courses level={level} courses={courses} />}
    </Step>
  );
}
