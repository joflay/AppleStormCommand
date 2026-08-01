import type { Metadata } from "next";

import { CustomerDashboard } from "@/components/customer/customer-dashboard";

export const metadata: Metadata = {
  title: "Your Storm Request",
  description:
    "Track the preliminary priority, progress, and manager-approved appointment for a storm request.",
};

export default function CustomerStatusPage() {
  return <CustomerDashboard />;
}
