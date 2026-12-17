"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { seoApi } from "@/lib/api/seo-api";
import { ConnectorCard, EmptyState, Metric, WorkingHeader } from "./workspace-parts";
import styles from "./intelligence-workspace.module.css";

const queryKey = ["performance", "latest"] as const;
const isoDate = (date: Date) => date.toISOString().slice(0, 10);

export function PerformanceWorkspace() {
  const client = useQueryClient();
  const latest = useQuery({ queryKey, queryFn: seoApi.getLatestPerformance });
  const [siteUrl, setSiteUrl] = useState("sc-domain:hupuna.com.vn");
  const [endDate, setEndDate] = useState(() => isoDate(new Date()));
  const [startDate, setStartDate] = useState(() => { const date = new Date(); date.setDate(date.getDate() - 28); return isoDate(date); });
  const sync = useMutation({ mutationFn: seoApi.syncPerformance, onSuccess: (data) => client.setQueryData(queryKey, data) });
  const data = sync.data ?? latest.data ?? null;
  const error = sync.error ?? latest.error;

  return <div className={styles.page}>
    <header className={styles.header}><div><span className="eyebrow">Measure and learn · GSC live</span><h1 className="displayTitle">Hiệu suất organic có nguồn</h1><p>Đồng bộ query/page từ Search Console; tính clicks, impressions, CTR, vị trí trung bình và near-win theo khoảng ngày đã chọn.</p></div><ConnectorCard status={data?.provider ?? null} /></header>
    <form className={styles.form} onSubmit={(event) => { event.preventDefault(); sync.mutate({ siteUrl, startDate, endDate, rowLimit: 1_000 }); }}>
      <label>GSC property<input value={siteUrl} onChange={(event) => setSiteUrl(event.target.value)} /></label><label>Từ ngày<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label>Đến ngày<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
      <button type="submit" disabled={sync.isPending}>{sync.isPending ? <LoaderCircle className={styles.spinner} size={16} /> : <RefreshCw size={16} />} Đồng bộ GSC</button>
    </form>
    {data?.provider.state === "not_configured" ? <div className={styles.notice}>Cần GSC_ACCESS_TOKEN và GSC_SITE_URL. Snapshot demo đã bị loại bỏ; khi chưa kết nối mọi metric là 0/no-data có trạng thái rõ ràng.</div> : null}
    {error instanceof Error ? <div className={styles.error}>{error.message}</div> : null}
    <section className={styles.metrics}><Metric label="Clicks" value={(data?.totals.clicks ?? 0).toLocaleString("vi-VN")} detail={`${startDate} → ${endDate}`} /><Metric label="Impressions" value={(data?.totals.impressions ?? 0).toLocaleString("vi-VN")} detail="GSC final data" /><Metric label="CTR" value={`${((data?.totals.ctr ?? 0) * 100).toFixed(1)}%`} detail="clicks / impressions" /><Metric label="Near wins" value={String(data?.totals.nearWins ?? 0)} detail="position 4–20" /></section>
    <section className={styles.panel}><WorkingHeader title="Query performance" count={`${data?.rows.length ?? 0} dòng`} />{data && data.rows.length > 0 ? <div className={styles.tableWrap}><table><thead><tr><th>Query</th><th>Page</th><th>Clicks</th><th>Impressions</th><th>CTR</th><th>Position</th></tr></thead><tbody>{data.rows.slice(0, 100).map((row) => <tr key={`${row.query}-${row.page}`}><td><strong>{row.query}</strong></td><td>{row.page}</td><td>{row.clicks}</td><td>{row.impressions}</td><td>{(row.ctr * 100).toFixed(1)}%</td><td>{row.position.toFixed(1)}</td></tr>)}</tbody></table></div> : <EmptyState title="Chưa có dữ liệu GSC" detail="Kết nối property đã xác minh để đồng bộ dữ liệu thực." />}</section>
  </div>;
}
