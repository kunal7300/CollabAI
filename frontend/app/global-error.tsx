"use client";
export default function GlobalError({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <main>
          <h1>CollabAI could not load</h1>
          <button onClick={reset}>Try again</button>
        </main>
      </body>
    </html>
  );
}
