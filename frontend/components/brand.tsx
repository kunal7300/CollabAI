import Link from "next/link";
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="CollabAI home">
      <svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true">
        {["#ffbf00", "#ff476d", "#5382ff", "#0dd2e9", "#00b893"].map((c, i) => (
          <path
            key={c}
            d="M24 23 L24 2 Q35 2 41 9 L28 23 Z"
            fill={c}
            transform={`rotate(${i * 72} 24 24)`}
          />
        ))}
      </svg>
      CollabAI
    </Link>
  );
}
