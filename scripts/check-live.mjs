// Waits until APP_URL is healthy and serving the right version.
//   EXPECT_VERSION=<sha>  that version must be live (after a deployment)
//   REJECT_VERSION=<sha>  any other version must be live (after a rollback)
const { APP_URL, EXPECT_VERSION, REJECT_VERSION, TIMEOUT_SECONDS = "60" } = process.env;
if (!APP_URL || !(EXPECT_VERSION || REJECT_VERSION)) {
  console.error("Set APP_URL, and EXPECT_VERSION or REJECT_VERSION.");
  process.exit(2);
}
const deadline = Date.now() + Number(TIMEOUT_SECONDS) * 1000;
let last = "no response";
do {
  try {
    const res = await fetch(new URL("/api/health", APP_URL), { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const text = await res.text();
    last = `HTTP ${res.status} ${text.slice(0, 200)}`;
    const { ok, version } = JSON.parse(text);
    if (ok === true && version && (EXPECT_VERSION ? version === EXPECT_VERSION : version !== REJECT_VERSION)) {
      console.log(`Live and healthy: ${version}`);
      process.exit(0);
    }
  } catch (e) {
    if (!(e instanceof SyntaxError)) last = String(e);
  }
  await new Promise((r) => setTimeout(r, 2000));
} while (Date.now() < deadline);
console.error(`Not live after ${TIMEOUT_SECONDS}s. Last answer: ${last}`);
process.exit(1);
