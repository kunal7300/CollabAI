import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { authConfigured } from "@/lib/auth-config";
import { WorkspaceOverview } from "@/components/workspace/overview";
export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!authConfigured || !(await auth()).userId) redirect("/sign-in");
  return <WorkspaceOverview id={(await params).id} />;
}
