import {
  ArrowUpRight,
  Bot,
  CalendarDays,
  CircleAlert,
  Clock3,
  DatabaseZap,
  FilePlus2,
  MoreHorizontal,
  RefreshCcw,
  ScanSearch,
  Sparkles,
} from "lucide-react";
import type { CSSProperties } from "react";
import Link from "next/link";
import type { DashboardSnapshot, DataSourceHealth } from "@hupuna/contracts";
import { WORKFLOW_STATUS_LABEL } from "@hupuna/contracts";
import detailStyles from "./overview-detail.module.css";
import baseStyles from "./overview-page.module.css";

const styles: typeof baseStyles & typeof detailStyles = {
  ...baseStyles,
  ...detailStyles,
};

function SourceStatus({ source }: Readonly<{ source: DataSourceHealth }>) {
  return (
    <li className={styles.sourceItem}>
      <i data-status={source.status} aria-hidden="true" />
      <span><strong>{source.name}</strong><small>{source.detail}</small></span>
      <time>{source.lastSync}</time>
    </li>
  );
}

function Header({ project, opportunityCount }: Readonly<{ project: DashboardSnapshot["project"]; opportunityCount: number }>) {
  const date = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "2-digit", month: "long" }).format(new Date());
  return (
    <header className={styles.header}>
      <div>
        <span className="eyebrow">{date}</span>
        <h1 className="displayTitle">Bàn điều hành tăng trưởng</h1>
        <p>
          Chào Minh Anh. <strong>{project.name}</strong> có {opportunityCount} cơ hội từ snapshot mới nhất.
        </p>
      </div>
      <div className={styles.headerActions}>
        <Link className="secondaryButton" href="/performance"><RefreshCcw size={16} /> Đồng bộ GSC</Link>
        <Link className="primaryButton" href="/research"><FilePlus2 size={16} /> Nghiên cứu mới</Link>
      </div>
    </header>
  );
}

function Stats({ stats }: Readonly<{ stats: DashboardSnapshot["stats"] }>) {
  return (
    <section className={styles.stats} aria-label="Chỉ số chính">
      {stats.map((stat, index) => (
        <article className={styles.statCard} key={stat.label}>
          <div className={styles.statTop}>
            <span>{stat.label}</span>
            <em>0{index + 1}</em>
          </div>
          <strong>{stat.value}</strong>
          <small data-tone={stat.tone}>{stat.delta}</small>
        </article>
      ))}
    </section>
  );
}

function Pipeline({ pipeline }: Readonly<{ pipeline: DashboardSnapshot["pipeline"] }>) {
  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div><span className="eyebrow">Hệ thống sản xuất</span><h2>Content pipeline</h2></div>
        <button type="button" aria-label="Tùy chọn pipeline"><MoreHorizontal size={20} /></button>
      </div>
      <div className={styles.pipelineVisual} aria-label="Tiến độ content pipeline">
        {pipeline.map((stage, index) => (
          <div className={styles.pipelineStage} key={stage.label}>
            <div className={styles.stageTop}><span>0{index + 1}</span><strong>{stage.count}</strong></div>
            <div className={styles.track} role="progressbar" aria-valuenow={stage.percent} aria-valuemin={0} aria-valuemax={100} aria-label={stage.label}>
              <i style={{ height: `${stage.percent}%` }} />
            </div>
            <small>{stage.label}</small>
          </div>
        ))}
      </div>
      <div className={styles.pipelineNote}>
        <Bot size={18} />
        <p><strong>Pipeline live:</strong> Các cột được tổng hợp trực tiếp từ trạng thái content trong MongoDB.</p>
        <Link href="/content">Mở queue</Link>
      </div>
    </article>
  );
}

function OpportunityList({ items }: Readonly<{ items: DashboardSnapshot["opportunities"] }>) {
  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div><span className="eyebrow">Nên làm tiếp theo</span><h2>Cơ hội ưu tiên</h2></div>
        <button type="button" className={styles.textButton}>Xem tất cả <ArrowUpRight size={14} /></button>
      </div>
      <ol className={styles.opportunityList}>
        {items.length === 0 ? <li><div><strong>Chưa có cơ hội đã xác minh</strong><small>Kết nối SERP và chạy phân tích đối thủ để tạo danh sách ưu tiên.</small></div></li> : null}
        {items.map((item, index) => (
          <li key={item.id}>
            <span className={styles.rank}>{index + 1}</span>
            <div><strong>{item.cluster}</strong><small>{item.evidence}</small></div>
            <span className={styles.intent}>{item.intent}</span>
            <span className={styles.score}>{item.priority}</span>
            <button type="button" aria-label={`Mở cơ hội ${item.cluster}`}><ArrowUpRight size={17} /></button>
          </li>
        ))}
      </ol>
    </article>
  );
}

function Competitors({ items }: Readonly<{ items: DashboardSnapshot["competitors"] }>) {
  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div><span className="eyebrow">Thị trường tìm kiếm</span><h2>Đối thủ đang dịch chuyển</h2></div>
        <ScanSearch size={21} />
      </div>
      <div className={styles.tableWrap}>
        <table>
          <thead><tr><th>Domain</th><th>Overlap</th><th>Missing</th><th>Visibility</th><th>7 ngày</th></tr></thead>
          <tbody>
            {items.length === 0 ? <tr><td colSpan={5}>Chưa có dữ liệu SERP đã xác minh.</td></tr> : null}
            {items.map((item) => (
              <tr key={item.domain}>
                <td><strong>{item.domain}</strong></td>
                <td><span className={styles.miniBar}><i style={{ width: `${item.overlap}%` }} /></span>{item.overlap}%</td>
                <td>{item.missingKeywords}</td>
                <td>{item.visibility}</td>
                <td data-movement={item.movement >= 0 ? "up" : "down"}>{item.movement >= 0 ? "+" : ""}{item.movement}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

function ActiveContent({ items }: Readonly<{ items: DashboardSnapshot["contentItems"] }>) {
  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div><span className="eyebrow">Đang vận hành</span><h2>Content cần chú ý</h2></div>
        <CalendarDays size={21} />
      </div>
      <ul className={styles.contentList}>
        {items.map((item) => (
          <li key={item.id}>
            <div className={styles.scoreRing} style={{ "--score": `${item.score * 3.6}deg` } as CSSProperties}><span>{item.score}</span></div>
            <div><strong>{item.title}</strong><small>{item.primaryKeyword} · v{item.version}</small></div>
            <span className={styles.status}>{WORKFLOW_STATUS_LABEL[item.status]}</span>
            <span className={styles.owner}>{item.owner.split(" ").at(-1)}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function OverviewPage({ data }: Readonly<{ data: DashboardSnapshot }>) {
  return (
    <div className={styles.page}>
      <Header project={data.project} opportunityCount={data.opportunities.length} />
      <section className={styles.sourceStrip} aria-labelledby="source-health-title">
        <div><DatabaseZap size={19} /><span><strong id="source-health-title">Data pulse</strong><small>Nguồn dữ liệu và độ mới</small></span></div>
        <ul>{data.sourceHealth.map((source) => <SourceStatus key={source.name} source={source} />)}</ul>
        <button type="button" aria-label="Xem cảnh báo nguồn"><CircleAlert size={18} /></button>
      </section>
      <Stats stats={data.stats} />
      <section className={styles.mainGrid}>
        <Pipeline pipeline={data.pipeline} />
        <OpportunityList items={data.opportunities} />
      </section>
      <section className={styles.lowerGrid}>
        <Competitors items={data.competitors} />
        <ActiveContent items={data.contentItems} />
      </section>
      <footer className={styles.pageFooter}>
        <Sparkles size={16} /><span>Insights được tạo từ snapshot có provenance.</span>
        <Clock3 size={15} /><span>Cập nhật trực tiếp từ API và MongoDB.</span>
      </footer>
    </div>
  );
}

