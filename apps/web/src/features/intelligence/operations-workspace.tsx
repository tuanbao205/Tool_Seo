"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { seoApi } from "@/lib/api/seo-api";
import { EmptyState, Metric, WorkingHeader } from "./workspace-parts";
import styles from "./intelligence-workspace.module.css";

export function OperationsWorkspace() {
  const operations = useQuery({ queryKey: ["operations"], queryFn: seoApi.getOperations, refetchInterval: 30_000 });
  const data = operations.data;
  const active = data?.connectors.filter((connector) => connector.state === "active").length ?? 0;
  const failed = data?.recentJobs.filter((job) => job.status === "failed").length ?? 0;
  return <div className={styles.page}>
    <header className={styles.header}><div><span className="eyebrow">Provider operations</span><h1 className="displayTitle">Tích hợp, quota và job ledger</h1><p>Theo dõi connector, cost guard, job gần nhất, raw artifact và outbox trên MongoDB. Secret chỉ đọc từ environment phía server.</p></div><button className="primaryButton" type="button" onClick={() => void operations.refetch()}><RefreshCw size={16} /> Làm mới</button></header>
    {operations.error instanceof Error ? <div className={styles.error}>{operations.error.message}</div> : null}
    <section className={styles.metrics}><Metric label="Active connectors" value={`${active}/${data?.connectors.length ?? 0}`} detail="đang có credential/public access" /><Metric label="Quota hôm nay" value={`${data?.quota.usedUnits ?? 0}/${data?.quota.limitUnits ?? 0}`} detail="provider cost units" /><Metric label="Recent jobs" value={String(data?.recentJobs.length ?? 0)} detail="20 job gần nhất" /><Metric label="Failed jobs" value={String(failed)} detail="cần xử lý" /></section>
    <div className={styles.twoColumns}><section className={styles.panel}><WorkingHeader title="Connector registry" count={`${data?.connectors.length ?? 0} nguồn`} />{data ? <div className={styles.tableWrap}><table><thead><tr><th>Connector</th><th>Trạng thái</th><th>Chi tiết</th><th>Checked</th></tr></thead><tbody>{data.connectors.map((connector) => <tr key={connector.id}><td><strong>{connector.label}</strong></td><td><span className={styles.badge} data-tone={connector.state === "active" ? "low" : "medium"}>{connector.state}</span></td><td>{connector.detail}</td><td>{new Date(connector.checkedAt).toLocaleString("vi-VN")}</td></tr>)}</tbody></table></div> : <EmptyState title="Đang tải registry" detail="API operations chưa phản hồi." />}</section><section className={styles.panel}><WorkingHeader title="Job gần nhất" count={`${data?.recentJobs.length ?? 0} job`} /><div className={`${styles.list} ${styles.jobList}`}>{data?.recentJobs.map((job) => <article key={job.id}><strong>{job.type}</strong><p>{job.status} · {job.progress}% · {job.provider ?? "internal"}</p><small>{job.costUnits} units · {new Date(job.updatedAt).toLocaleString("vi-VN")}{job.error ? ` · ${job.error}` : ""}</small></article>)}</div></section></div>
  </div>;
}
