import { auth } from "@clerk/nextjs/server";
import { redirect, notFound } from "next/navigation";
import { authConfigured } from "@/lib/auth-config";
import { DashboardView } from "./dashboard";
export async function DashboardEntry({
  section,
  create = false,
}: {
  section: string;
  create?: boolean;
}) {
  if (!authConfigured) redirect("/sign-in");
  if (!(await auth()).userId) redirect("/sign-in");
  if (
    !["", "archived", "ai-helper", "knowledge-base", "settings"].includes(
      section,
    )
  )
    notFound();
  return <DashboardView section={section} initialCreate={create} />;
}
