import { createHmac } from "node:crypto";
import { UserError } from "./errors";

const DOMAINS = ["gmail.com", "googlemail.com", "yahoo.com", "yahoo.com.ph", "ymail.com", "rocketmail.com"];
/** Nobody can have an address here, so tests use it. */
const TEST_DOMAIN = "example.com";

/** On a developer's own computer nothing is sent, and the page shows the code. */
export const isLocal = () => !process.env.DATABASE_URL && !process.env.VERCEL;
// Staging has MAIL_TEST_KEY, so that the check after a deployment can work out the
// codes for made-up addresses. Production must not have it.
const testKey = () => process.env.MAIL_TEST_KEY || (isLocal() ? "local" : undefined);

/** The code for an address that gets no email, or undefined for a real one. */
export function testCode(email: string): string | undefined {
  const key = testKey();
  if (!key || !(isLocal() || email.endsWith(`@${TEST_DOMAIN}`))) return undefined;
  return String(createHmac("sha256", key).update(email).digest().readUInt32BE() % 1_000_000).padStart(6, "0");
}

export function cleanEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]+$/.test(email)) throw new UserError("Enter a full email address, such as name@gmail.com.");
  const domain = email.split("@")[1];
  if (!DOMAINS.includes(domain) && !(domain === TEST_DOMAIN && testKey())) throw new UserError("Use a Gmail or Yahoo address.");
  return email;
}

/** "k•••@gmail.com" */
export const maskEmail = (email: string) => `${email[0]}•••@${email.split("@")[1]}`;

async function send(to: string, subject: string, text: string): Promise<void> {
  if (testCode(to)) return;
  const user = process.env.MAIL_USER;
  const pass = process.env.MAIL_PASSWORD?.replace(/\s/g, "");
  if (!user || !pass) throw new Error("MAIL_USER and MAIL_PASSWORD are not set.");
  const { createTransport } = await import("nodemailer");
  await createTransport({ service: "gmail", auth: { user, pass }, connectionTimeout: 10_000, socketTimeout: 15_000 })
    .sendMail({ from: { name: "Student Classroom", address: user }, to, subject, text });
}

const WHY = {
  email: "Use it to confirm this email address.",
  "sign-in": "Use it to finish signing in. If this wasn't you, someone knows your password: sign in and change it.",
  reset: "Use it to choose a new password. If you didn't ask for this, ignore this email.",
};

export const sendCode = (to: string, code: string, purpose: keyof typeof WHY) =>
  send(to, `${code} is your Student Classroom code`, `Your code is ${code}\n\n${WHY[purpose]}\n\nIt works for 10 minutes. Never give it to anyone, even a teacher.`);

export const sendDecision = (to: string, reason: string | null) =>
  reason === null
    ? send(to, "Your Student Classroom account is approved", "Your ID was checked and you're approved. Sign in to start.\n\nThe picture of your valid ID was deleted. The picture of you is now on your ID card, under My ID.")
    : send(to, "Please send new pictures to Student Classroom", `Your pictures were sent back: ${reason}.\n\nSign in to send new ones. The old ones were deleted.`);

export const sendEmailChanged = (to: string) =>
  send(to, "Your Student Classroom email was changed", "Your account now uses a different email address.\n\nIf this wasn't you, tell your teacher or principal right away.");
