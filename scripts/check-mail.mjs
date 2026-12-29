// Signs in to the email account that sends codes, without sending anything.
import { createTransport } from "nodemailer";

const { MAIL_USER: user, MAIL_PASSWORD } = process.env;
try {
  await createTransport({ service: "gmail", auth: { user, pass: MAIL_PASSWORD?.replace(/\s/g, "") }, connectionTimeout: 15_000 }).verify();
  console.log("The email account works.");
} catch (e) {
  console.error(`Google refused the email account (${e.code ?? "error"} ${e.responseCode ?? ""}). MAIL_USER must be the full Gmail address, and MAIL_PASSWORD an app password made in that account.`);
  process.exit(1);
}
