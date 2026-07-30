import type { Metadata } from "next";

import { RequestIntake } from "@/components/intake/request-intake";

export const metadata: Metadata = {
  title: "Submit Storm Request",
};

export const dynamic = "force-dynamic";

export default function RequestPage() {
  return <RequestIntake initialNow={new Date().toISOString()} />;
}
