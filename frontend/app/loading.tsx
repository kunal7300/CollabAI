export default function Loading() {
  return (
    <main className="message" aria-busy="true" aria-label="Loading workspace">
      <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
      <div className="mt-6 h-24 animate-pulse rounded-xl bg-slate-100" />
    </main>
  );
}
