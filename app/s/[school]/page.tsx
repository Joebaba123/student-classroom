import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { chosenCourse, withCourse } from "@/components/entrance";
import { Site } from "@/components/shell";
import { getDb } from "@/lib/db";
import { findProgram } from "@/lib/programs";
import { findSchool } from "@/lib/schools";

type Props = { params: Promise<{ school: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function read({ params }: Pick<Props, "params">) {
  return (await findSchool(await getDb(), (await params).school)) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await read(props)).name };
}

export default async function SchoolPage(props: Props) {
  const school = await read(props);
  const slug = await chosenCourse(props.searchParams);
  const course = slug && (await findProgram(await getDb(), slug));
  const to = (who: string) => withCourse(`/s/${school.slug}/${who}`, course ? course.slug : undefined);
  return (
    <Site><main className="narrow">
      <div>
        {course && <p className="kicker">{course.short}</p>}
        <h1>{school.name}</h1>
      </div>
      <p>Who are you?</p>
      <ul className="ledger choices">
        <li>
          <Link href={to("student")}>I&apos;m a student</Link>
          <p>Get your ID right away.</p>
        </li>
        <li>
          <Link href={to("teacher")}>I&apos;m a teacher</Link>
          <p>You need the code your principal made for you.</p>
        </li>
      </ul>
      <p><Link href={to("principal")}>I&apos;m the principal</Link></p>
      <p className="note"><Link href="/">Not your school? Start again</Link></p>
    </main></Site>
  );
}
