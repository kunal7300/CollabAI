"use client";
export default function ErrorView({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <main className="message">
      <h1>We couldn’t open this page</h1>
      <p>Please retry in a moment.</p>
      <button onClick={reset}>Try again</button>
    </main>
  );
}
