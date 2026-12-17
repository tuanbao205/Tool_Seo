import type { DashboardSnapshot } from "@hupuna/contracts";
import { env } from "@/config/env";

interface DashboardEnvelope {
  readonly success: true;
  readonly data: DashboardSnapshot;
}

function isDashboardEnvelope(value: unknown): value is DashboardEnvelope {
  if (typeof value !== "object" || value === null) return false;
  if (!("success" in value) || !("data" in value)) return false;
  return (
    value.success === true &&
    typeof value.data === "object" &&
    value.data !== null
  );
}

export async function getDashboardSnapshot(): Promise<DashboardSnapshot> {
  const response = await fetch(`${env.apiUrl}/dashboard`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Không thể tải dashboard từ API");

  const payload: unknown = await response.json();
  if (!isDashboardEnvelope(payload))
    throw new Error("Dashboard response không đúng contract");
  return payload.data;
}
