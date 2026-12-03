import { DashboardEntry } from "@/components/dashboard/entry";
export default async function DashboardSection({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return <DashboardEntry section={(await params).section} />;
}
