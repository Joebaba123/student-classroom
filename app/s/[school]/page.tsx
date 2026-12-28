import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { findSchool } from "@/lib/schools";

type Props = { params: Promise<{ school: string }> };

async function read({ params }: Props) {
  return (await findSchool(await getDb(), (await params).school)) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await read(props)).name };
}

export default async function SchoolPage(props: Props) {
  const school = await read(props);
  return (
    <main className="narrow">
      <h1>{school.name}</h1>
      <p>Are you a student or a teacher?</p>
      <ul className="choices">
        <li>
          <Link href={`/s/${school.slug}/student`}>I&apos;m a student</Link>
          <p>Get your ID right away.</p>
        </li>
        <li>
          <Link href={`/s/${school.slug}/teacher`}>I&apos;m a teacher</Link>
          <p>You need the code your principal made for you.</p>
        </li>
      </ul>
      <p className="note"><Link href={`/s/${school.slug}/principal`}>I&apos;m the principal</Link></p>
      <p className="note"><Link href="/">Not your school? See all schools</Link></p>
    </main>
  );
}
