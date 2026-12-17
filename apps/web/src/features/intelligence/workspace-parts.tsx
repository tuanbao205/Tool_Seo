import { Database, Sparkles } from "lucide-react";
import type { ConnectorStatus } from "@hupuna/contracts";
import styles from "./intelligence-workspace.module.css";

export function ConnectorCard({ status }: Readonly<{ status: ConnectorStatus | null }>) {
  return <aside className={styles.connector} data-state={status?.state ?? "not_configured"}>
    <i /><span><strong>{status?.label ?? "Đang kiểm tra connector"}</strong><small>{status ? `${status.state} · ${status.detail}` : "Chưa có lần chạy"}</small></span>
  </aside>;
}

export function EmptyState({ title, detail }: Readonly<{ title: string; detail: string }>) {
  return <div className={styles.empty}><Database size={24} /><strong>{title}</strong><span>{detail}</span></div>;
}

export function Metric({ label, value, detail }: Readonly<{ label: string; value: string; detail: string }>) {
  return <article><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

export function WorkingHeader({ title, count }: Readonly<{ title: string; count: string }>) {
  return <header><h2>{title}</h2><span><Sparkles size={13} /> {count}</span></header>;
}
