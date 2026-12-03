import { PublicView } from "@/components/workspace/public-view";
export const metadata = {
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};
export default async function Shared({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <PublicView token={(await params).token} />;
}
