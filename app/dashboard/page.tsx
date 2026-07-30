import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getDashboardData } from "@/lib/dashboard/get-dashboard-data";

export const metadata: Metadata = {
  title: "Manager Command Center",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ request?: string | string[] }>;
}) {
  const parameters = await searchParams;
  const data = await getDashboardData();
  const requestedId =
    typeof parameters.request === "string"
      ? parameters.request
      : null;
  const initialSelectedRequestId = data.requests.some(
    ({ id }) => id === requestedId,
  )
    ? requestedId
    : null;

  return (
    <DashboardShell
      initialData={data}
      initialSelectedRequestId={initialSelectedRequestId}
    />
  );
}
