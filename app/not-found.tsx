import Link from "next/link";
import { Site } from "@/components/shell";

export default function NotFound() {
  return (
    <Site><main className="narrow">
      <h1>We can&apos;t find that page</h1>
      <p>It may not exist, or you may not be a member of that school, class or chat.</p>
      <Link href="/dashboard" className="button">Go to my dashboard</Link>
      <p><Link href="/">See all schools</Link></p>
    </main></Site>
  );
}
