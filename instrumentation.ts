import type { Instrumentation } from "next";

/** Next.js calls this for every error on the server that nothing else handled. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { getDb } = await import("./lib/db");
    const { studentForToken } = await import("./lib/accounts");
    const { reportProblem } = await import("./lib/watching");
    const db = await getDb();
    const side = request.headers["x-side"] ?? request.path.split("/")[1];
    const cookie = String(request.headers.cookie ?? "").match(new RegExp(`(?:^|;\\s*)session_${/^\w+$/.test(String(side)) ? side : "none"}=([\\w-]+)`))?.[1];
    const who = cookie ? await studentForToken(db, cookie) : undefined;
    await reportProblem(db, {
      source: "server",
      message: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
      place: context.routePath || request.path,
      person: who && `${who.name} (${who.student_no})`,
    });
  } catch (e) {
    // With the database down there is nowhere to write it but the log.
    console.error("Could not record a problem:", e);
  }
};
