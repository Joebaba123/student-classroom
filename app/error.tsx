"use client";

export default function ErrorPage() {
  return (
    <main className="narrow">
      <h1>Something went wrong</h1>
      <p>Your last action may not have been saved. Reload the page and check.</p>
      <button className="button" onClick={() => location.reload()}>Reload</button>
    </main>
  );
}
