// Finds this site's Vercel project in the account that owns VERCEL_TOKEN.
//   setup  creates the project if needed, and gives it its secrets
//   find   only looks the project up
//   url    prints the project's live address
//   previous  prints the id of the version that was live before this one
// setup and find pass the ids to later GitHub Actions steps.
import { appendFileSync } from "node:fs";

const { VERCEL_TOKEN, SITE, DATABASE_URL, ADMIN_CODE, MAIL_USER, MAIL_PASSWORD, MAIL_TEST_KEY, ID_PHOTO_KEY, GITHUB_ENV } = process.env;
const command = process.argv[2];

function stop(message) {
  console.error(message);
  process.exit(1);
}
if (!VERCEL_TOKEN) stop("The VERCEL_TOKEN secret is missing.");
if (!["staging", "production"].includes(SITE)) stop("SITE must be staging or production.");
if (!["setup", "find", "url", "previous"].includes(command))
  stop("Use: vercel-project.mjs setup | find | url | previous");

async function api(method, path, body) {
  const res = await fetch(`https://api.vercel.com${path}`, {
    method,
    headers: { authorization: `Bearer ${VERCEL_TOKEN}`, "content-type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (method === "GET" && res.status === 404) return undefined;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) stop(`Vercel refused ${method} ${path.split("?")[0]}: ${res.status} ${data.error?.message ?? ""}`);
  return data;
}

const teams = (await api("GET", "/v2/teams"))?.teams ?? [];
if (teams.length !== 1) stop(`The token can reach ${teams.length} Vercel teams. Create one limited to a single team.`);
const team = `teamId=${teams[0].id}`;
const name = `student-classroom-${SITE}`;

let project = await api("GET", `/v9/projects/${name}?${team}`);
if (!project && command === "setup") {
  project = await api("POST", `/v11/projects?${team}`, {
    name,
    framework: "nextjs",
    serverlessFunctionRegion: "sin1",
    // The live address is public. Every other deployment address needs a Vercel login.
    ssoProtection: { deploymentType: "prod_deployment_urls_and_all_previews" },
  });
  console.log(`Created ${name}.`);
}
if (!project) stop(`There is no Vercel project named ${name}.`);

if (command === "url") {
  const { domains = [] } = (await api("GET", `/v9/projects/${project.id}/domains?${team}`)) ?? {};
  const live = domains.find((d) => d.verified && !d.redirect && !d.gitBranch);
  if (!live) stop(`${name} has no live address yet.`);
  console.log(`https://${live.name}`);
} else if (command === "previous") {
  const { deployments = [] } =
    (await api("GET", `/v7/deployments?projectId=${project.id}&target=production&limit=50&${team}`)) ?? {};
  const current = deployments.find((d) => d.uid === project.targets?.production?.id);
  if (!current) stop("Can't tell which version is live now.");
  // PROMOTED means it was live at some point. Uploads that never went live don't count.
  const [previous] = deployments
    .filter((d) => d.created < current.created && d.readyState === "READY" && d.readySubstate === "PROMOTED")
    .sort((a, b) => b.created - a.created);
  if (!previous) stop("There is no earlier version to go back to.");
  console.log(previous.uid);
} else {
  if (command === "setup") {
    if (!DATABASE_URL) stop("The DATABASE_URL secret is missing.");
    if ((ADMIN_CODE ?? "").replace(/[^A-Za-z0-9]/g, "").length < 12)
      stop("The ADMIN_CODE secret needs at least 12 letters and numbers.");
    if (!MAIL_USER || !MAIL_PASSWORD) stop("The MAIL_USER and MAIL_PASSWORD secrets are missing.");
    if ((ID_PHOTO_KEY ?? "").length < 32) stop("The ID_PHOTO_KEY secret needs at least 32 characters.");
    // It lets made-up addresses skip real email, which only a test site may do.
    if (MAIL_TEST_KEY && SITE !== "staging") stop("Only staging may have MAIL_TEST_KEY.");
    for (const [key, value] of Object.entries({ DATABASE_URL, ADMIN_CODE, MAIL_USER, MAIL_PASSWORD, ID_PHOTO_KEY, ...(MAIL_TEST_KEY && { MAIL_TEST_KEY }) }))
      await api("POST", `/v10/projects/${project.id}/env?upsert=true&${team}`, {
        key, value, type: "sensitive", target: ["production"],
      });
  }
  if (GITHUB_ENV) appendFileSync(GITHUB_ENV, `VERCEL_ORG_ID=${teams[0].id}\nVERCEL_PROJECT_ID=${project.id}\n`);
  console.log(`Using ${name}.`);
}
