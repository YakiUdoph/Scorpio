"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="page">
      <h1>Something went wrong</h1>
      <p>Your files are still saved with this check.</p>
      <button className="primary" onClick={reset}>Try again</button>
    </main>
  );
}
