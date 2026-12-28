"use client";

import { useEffect } from "react";
import { report } from "@/components/live";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  // An error with a digest happened on the server, which has already recorded it.
  useEffect(() => { if (!error.digest) report(error); }, [error]);
  return (
    <main className="narrow">
      <h1>Something went wrong</h1>
      <p>Your last action may not have been saved. Reload the page and check.</p>
      <button className="button" onClick={() => location.reload()}>Reload</button>
    </main>
  );
}
