"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, ScanSearch } from "lucide-react";
import { seoApi } from "@/lib/api/seo-api";
import { EmptyState, Metric, WorkingHeader } from "./workspace-parts";
import styles from "./intelligence-workspace.module.css";

const queryKey = ["site-audit", "latest"] as const;

export function SiteAuditWorkspace() {
  const client = useQueryClient();
  const latest = useQuery({ queryKey, queryFn: seoApi.getLatestSiteAudit });
  const [url, setUrl] = useState("https://hupuna.com.vn");
  const [maxPages, setMaxPages] = useState(10);
  const run = useMutation({ mutationFn: seoApi.runSiteAudit, onSuccess: (data) => client.setQueryData(queryKey, data) });
  const data = run.data ?? latest.data ?? null;
  const error = run.error ?? latest.error;
  const critical = data?.issues.filter((issue) => issue.severity === "critical").length ?? 0;
  const high = data?.issues.filter((issue) => issue.severity === "high").length ?? 0;

  return <div className={styles.page}>
    <header className={styles.header}><div><span className="eyebrow">Technical health · crawler live</span><h1 className="displayTitle">Site Audit có giới hạn và kiểm soát</h1><p>Crawl cùng origin, kiểm tra HTTP, title, description, H1, canonical, indexability, thin content, ảnh thiếu alt và thời gian phản hồi.</p></div><aside className={styles.connector} data-state="active"><i /><span><strong>Hupuna crawler</strong><small>Chặn private IP · tối đa 25 trang/lần</small></span></aside></header>
    <form className={styles.form} onSubmit={(event) => { event.preventDefault(); run.mutate({ url, maxPages }); }}><label style={{ gridColumn: "span 2" }}>URL bắt đầu<input type="url" value={url} onChange={(event) => setUrl(event.target.value)} /></label><label>Giới hạn trang<select value={maxPages} onChange={(event) => setMaxPages(Number(event.target.value))}><option value="5">5 trang</option><option value="10">10 trang</option><option value="25">25 trang</option></select></label><button type="submit" disabled={run.isPending}>{run.isPending ? <LoaderCircle className={styles.spinner} size={16} /> : <ScanSearch size={16} />} Chạy audit</button></form>
    {error instanceof Error ? <div className={styles.error}>{error.message}</div> : null}
    <section className={styles.metrics}><Metric label="Health score" value={data ? String(data.healthScore) : "—"} detail="100 trừ severity penalty" /><Metric label="Pages crawled" value={String(data?.pages.length ?? 0)} detail="same-origin HTML" /><Metric label="Critical" value={String(critical)} detail="HTTP/crawl failure" /><Metric label="High" value={String(high)} detail="title/H1/indexability" /></section>
    <div className={styles.twoColumns}><section className={styles.panel}><WorkingHeader title="Issues thực tế" count={`${data?.issues.length ?? 0} lỗi`} />{data && data.issues.length > 0 ? <div className={styles.tableWrap}><table><thead><tr><th>Severity</th><th>Issue</th><th>URL</th></tr></thead><tbody>{data.issues.map((issue, index) => <tr key={`${issue.code}-${issue.url}-${index}`}><td><span className={styles.badge} data-tone={issue.severity}>{issue.severity}</span></td><td><strong>{issue.message}</strong><br />{issue.code}</td><td>{issue.url}</td></tr>)}</tbody></table></div> : <EmptyState title="Chưa có audit run" detail="Nhập website public và chạy crawler để có dữ liệu thật." />}</section><section className={styles.panel}><WorkingHeader title="Trang đã crawl" count={`${data?.pages.length ?? 0} URL`} /><div className={styles.list}>{data?.pages.map((page) => <article key={page.url}><strong>{page.title ?? "Không có title"}</strong><p>{page.url}</p><small>HTTP {page.statusCode} · {page.wordCount} từ · {page.responseMs}ms · H1 {page.h1Count}</small></article>)}</div></section></div>
  </div>;
}
