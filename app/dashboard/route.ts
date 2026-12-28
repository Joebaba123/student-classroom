import { redirect } from "next/navigation";
import { signedIn } from "@/lib/session";

/** For links that don't say which side they mean. With several signed in, the front page lists them. */
export async function GET() {
  const people = await signedIn();
  redirect(people.length === 1 ? `/${people[0].role}/dashboard` : "/");
}
