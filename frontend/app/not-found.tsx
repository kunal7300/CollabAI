import Link from "next/link";
export default function NotFound() {
  return (
    <main className="message">
      <h1>Page not found</h1>
      <p>This link may have changed.</p>
      <Link href="/">Back to CollabAI</Link>
    </main>
  );
}
