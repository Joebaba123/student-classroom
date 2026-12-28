export interface Problem {
  id: number;
  source: "server" | "browser";
  message: string;
  place: string;
  times: number;
  first_at: Date;
  last_at: Date;
  first_version: string;
  last_version: string;
  last_person: string | null;
}
export interface Finding { title: string; cause: string; todo: string }

const RULES: [RegExp, Finding][] = [
  [/failed to find server action|chunkloaderror|loading (css )?chunk|dynamically imported module/i, {
    title: "Someone had an old page open during an update",
    cause: "The site was updated while their page was still open.",
    todo: "Usually nothing. Reloading the page fixes it for them.",
  }],
  [/(relation|column|table) .*does not exist|violates .*constraint.*(role|school)/i, {
    title: "The app and the database don't match",
    cause: "The app expects a database change that hasn't been applied.",
    todo: "Check that the last Deploy run on GitHub finished. If it failed, run it again.",
  }],
  [/econnrefused|econnreset|enotfound|etimedout|connection (terminated|timeout)|timeout exceeded when trying to connect|too many (clients|connections)|terminating connection/i, {
    title: "The app couldn't reach the database",
    cause: "The database was asleep, too busy, or down.",
    todo: "If it happened once, nothing. If it keeps happening, open Neon and check the database's status and limits.",
  }],
  [/quota|exceeded .*(limit|allowance)|compute time/i, {
    title: "A plan limit was reached",
    cause: "The database or hosting plan ran out of its included usage.",
    todo: "Check the usage pages in Neon and Vercel.",
  }],
  [/failed to fetch|networkerror|load failed|network connection/i, {
    title: "Someone lost their connection",
    cause: "Their internet dropped, or the site didn't answer.",
    todo: "If many people have it at the same time, check whether the site opens for you.",
  }],
];

/** The likely cause of a problem, in plain words. A guess from its message, place and timing. */
export function explain(p: Problem, version: string): Finding {
  const known = RULES.find(([pattern]) => pattern.test(p.message))?.[1];
  if (known) return known;
  const isNew = p.first_version === version && version !== "dev";
  return {
    title: `A bug on ${p.place}`,
    cause: `The code ${p.source === "server" ? "on the server" : "in the browser"} failed. ` +
      (isNew ? "It first appeared in the version that is live now, so the latest update probably caused it."
        : p.last_version !== version ? "It hasn't happened since the latest update, so it may already be fixed." : "It started before the latest update."),
    todo: isNew ? "Copy the details to Claude. If people can't work, roll back." : "Copy the details to Claude to have it fixed.",
  };
}
