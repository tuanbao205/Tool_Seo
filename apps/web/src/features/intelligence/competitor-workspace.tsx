"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Search } from "lucide-react";
import { seoApi } from "@/lib/api/seo-api";
import { ConnectorCard, EmptyState, Metric, WorkingHeader } from "./workspace-parts";
import styles from "./intelligence-workspace.module.css";

const queryKey = ["competitors", "latest"] as const;

export function CompetitorWorkspace() {
  const client = useQueryClient();
  const latest = useQuery({ queryKey, queryFn: seoApi.getLatestCompetitorAnalysis });
  const [keywords, setKeywords] = useState("hộp carton\nthùng carton giá sỉ");
  const [ownDomain, setOwnDomain] = useState("hupuna.com.vn");
  const [competitors, setCompetitors] = useState("");
  const analyze = useMutation({
    mutationFn: seoApi.analyzeCompetitors,
    onSuccess: (data) => client.setQueryData(queryKey, data),
  });
  const data = analyze.data ?? latest.data ?? null;
  const error = analyze.error ?? latest.error;
  const run = () => analyze.mutate({
    keywords: keywords.split(/[\n,]/).map((value) => value.trim()).filter(Boolean),
    ownDomain: ownDomain.trim() || undefined,
    competitorDomains: competitors.split(/[\n,]/).map((value) => value.trim()).filter(Boolean),
    country: "VN", language: "vi",
  });

  return <div className={styles.page}>
    <header className={styles.header}><div><span className="eyebrow">Competitor intelligence · API live</span><h1 className="displayTitle">Phân tích SERP và khoảng trống đối thủ</h1><p>Thu thập top organic result theo keyword, nhận diện search competitor và tính Missing/Weak/Strong từ dữ liệu có provenance.</p></div><ConnectorCard status={data?.provider ?? null} /></header>
    <form className={styles.form} onSubmit={(event) => { event.preventDefault(); run(); }}>
      <label>Keywords<textarea rows={2} value={keywords} onChange={(event) => setKeywords(event.target.value)} /></label>
      <label>Website của bạn<input value={ownDomain} onChange={(event) => setOwnDomain(event.target.value)} /></label>
      <label>Đối thủ xác nhận<input value={competitors} onChange={(event) => setCompetitors(event.target.value)} placeholder="domain1.vn, domain2.vn" /></label>
      <button type="submit" disabled={analyze.isPending}>{analyze.isPending ? <LoaderCircle className={styles.spinner} size={16} /> : <Search size={16} />} Phân tích</button>
    </form>
    {data?.provider.state === "not_configured" ? <div className={styles.notice}>Thêm DATAFORSEO_LOGIN và DATAFORSEO_PASSWORD để chạy SERP live. Hệ thống không dùng bảng demo thay thế.</div> : null}
    {error instanceof Error ? <div className={styles.error}>{error.message}</div> : null}
    <section className={styles.metrics}><Metric label="Keywords" value={String(data?.keywords.length ?? 0)} detail="trong lần phân tích" /><Metric label="Organic results" value={String(data?.results.length ?? 0)} detail="top 20 mỗi keyword" /><Metric label="Search competitors" value={String(data?.competitorDomains.length ?? 0)} detail="xác nhận hoặc tự khám phá" /><Metric label="Missing gaps" value={String(data?.gaps.filter((gap) => gap.gap === "missing").length ?? 0)} detail="keyword cần tạo nội dung" /></section>
    <section className={styles.panel}><WorkingHeader title="Keyword gap" count={`${data?.gaps.length ?? 0} keyword`} />{data && data.gaps.length > 0 ? <div className={styles.tableWrap}><table><thead><tr><th>Keyword</th><th>Gap</th><th>Hupuna</th><th>Đối thủ tốt nhất</th><th>Action</th></tr></thead><tbody>{data.gaps.map((gap) => <tr key={gap.keyword}><td><strong>{gap.keyword}</strong></td><td><span className={styles.badge}>{gap.gap}</span></td><td>{gap.ownRank ? `#${gap.ownRank}` : "—"}</td><td>{gap.bestCompetitorRank ? `#${gap.bestCompetitorRank} · ${gap.bestCompetitorDomain}` : "—"}</td><td>{gap.action}</td></tr>)}</tbody></table></div> : <EmptyState title="Chưa có SERP snapshot" detail="Chạy phân tích sau khi cấu hình DataForSEO; kết quả trống không được thay bằng fixture." />}</section>
  </div>;
}
