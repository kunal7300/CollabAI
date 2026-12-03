import { DashboardEntry } from "@/components/dashboard/entry";
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  return (
    <DashboardEntry section="" create={(await searchParams).create === "1"} />
  );
}
