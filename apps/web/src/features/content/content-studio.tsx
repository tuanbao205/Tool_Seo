"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  GitBranch,
  LoaderCircle,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  allowedTransitions,
  type ContentItem,
  type WorkflowStatus,
  WORKFLOW_STATUS_LABEL,
} from "@hupuna/contracts";
import { seoApi } from "@/lib/api/seo-api";
import { ContentCard } from "./content-card";
import styles from "./content-studio.module.css";

interface Lane {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly statuses: readonly WorkflowStatus[];
}

const LANES: readonly Lane[] = [
  { id: "research", label: "Research", description: "Dữ liệu đã đủ", statuses: ["backlog", "research_ready"] },
  { id: "brief", label: "Brief", description: "Sườn và intent", statuses: ["brief_draft", "brief_in_review", "brief_approved"] },
  { id: "draft", label: "Production", description: "AI + biên tập", statuses: ["drafting", "changes_requested"] },
  { id: "review", label: "Quality gate", description: "Người duyệt quyết định", statuses: ["content_in_review", "approved"] },
  { id: "delivery", label: "Delivery", description: "Đăng và học", statuses: ["scheduled", "publishing", "published", "monitoring", "update_required"] },
];

function Inspector({ item, busy, onTransition }: Readonly<{
  item: ContentItem;
  busy: boolean;
  onTransition: (status: WorkflowStatus) => Promise<void>;
}>) {
  const nextStatuses = allowedTransitions(item.status);
  return (
    <aside className={styles.inspector} aria-label={`Chi tiết ${item.title}`}>
      <div className={styles.inspectorTop}>
        <span className="eyebrow">Selected workflow</span>
        <span className={styles.version}>v{item.version}</span>
      </div>
      <h2>{item.title}</h2>
      <p>{item.primaryKeyword} · {item.intent}</p>
      <div className={styles.qualityScore}>
        <span><ShieldCheck size={19} /> Quality score</span>
        <strong>{item.score}<small>/100</small></strong>
      </div>
      <dl>
        <div><dt>Owner</dt><dd>{item.owner}</dd></div>
        <div><dt>Reviewer</dt><dd>{item.reviewer ?? "Chưa gán"}</dd></div>
        <div><dt>Trạng thái</dt><dd>{WORKFLOW_STATUS_LABEL[item.status]}</dd></div>
        <div><dt>Hạn xử lý</dt><dd>{item.dueDate ?? "Chưa đặt"}</dd></div>
      </dl>
      <div className={styles.gate} data-ready={item.score >= 80}>
        {item.score >= 80 ? <CheckCircle2 size={17} /> : <ShieldCheck size={17} />}
        <span><strong>{item.score >= 80 ? "Đủ quality gate" : "Chưa đủ quality gate"}</strong><small>Approval yêu cầu tối thiểu 80 điểm.</small></span>
      </div>
      <div className={styles.transitionActions}>
        <span>Bước hợp lệ tiếp theo</span>
        {nextStatuses.map((status) => (
          <button key={status} type="button" disabled={busy} onClick={() => void onTransition(status)}>
            {WORKFLOW_STATUS_LABEL[status]} <ArrowRight size={15} />
          </button>
        ))}
      </div>
    </aside>
  );
}

export function ContentStudio({ initialItems }: Readonly<{ initialItems: readonly ContentItem[] }>) {
  const [items, setItems] = useState<readonly ContentItem[]>(initialItems);
  const [selectedId, setSelectedId] = useState(initialItems[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filteredItems = useMemo(
    () => items.filter((item) => `${item.title} ${item.primaryKeyword}`.toLowerCase().includes(query.toLowerCase())),
    [items, query],
  );
  const selectedItem = items.find((item) => item.id === selectedId) ?? items[0];

  useEffect(() => {
    let active = true;
    seoApi.listWorkflowItems()
      .then((data) => {
        if (!active) return;
        setItems(data); setSelectedId((current) => current || data[0]?.id || ""); setError(null);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Không thể tải workflow"); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  async function transitionSelected(status: WorkflowStatus) {
    if (!selectedItem || (status === "approved" && selectedItem.score < 80)) return;
    setIsTransitioning(true); setError(null);
    try {
      const updated = await seoApi.transitionWorkflow(selectedItem.id, status);
      setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể chuyển trạng thái");
    } finally {
      setIsTransitioning(false);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div><span className="eyebrow">Content operating system</span><h1 className="displayTitle">Content Studio</h1><p>Một board duy nhất từ research đã xác minh đến nội dung đang tạo kết quả.</p></div>
        <div className={styles.headerActions}><Link href="/strategy" className="secondaryButton"><GitBranch size={16} /> Strategy</Link><Link href="/research" className="primaryButton"><Plus size={16} /> Thêm từ Research</Link></div>
      </header>

      <section className={styles.aiStrip}>
        <span><Bot size={20} /><strong>AI planner</strong></span>
        <p>Đã học 27 bài được duyệt. Kịch bản “commercial evidence-first” đang có first-pass rate tốt nhất: 82%.</p>
        <button type="button" disabled title="Kích hoạt ở phase AI learning">Rule candidates <Sparkles size={15} /></button>
      </section>

      {error ? <div className={styles.errorNotice} role="alert">{error}</div> : null}

      <div className={styles.toolbar}>
        <label><span className="srOnly">Tìm nội dung</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm title hoặc keyword…" /></label>
        <span>{isLoading ? "Đang đọc MongoDB…" : `${filteredItems.length} content items · API live`}</span>
      </div>

      <div className={styles.workspace}>
        <section className={styles.board} aria-label="Content workflow board" aria-busy={isLoading}>
          {isLoading && items.length === 0 ? <div className={styles.loading}><LoaderCircle size={22} /> Đang tải workflow…</div> : null}
          {LANES.map((lane) => {
            const laneItems = filteredItems.filter((item) => lane.statuses.includes(item.status));
            return (
              <div className={styles.lane} key={lane.id}>
                <div className={styles.laneHeader}><span><strong>{lane.label}</strong><small>{lane.description}</small></span><b>{laneItems.length}</b></div>
                <div className={styles.laneItems}>{laneItems.map((item) => <ContentCard key={item.id} item={item} selected={item.id === selectedId} onSelect={setSelectedId} />)}{laneItems.length === 0 ? <p className={styles.emptyLane}>Không có item</p> : null}</div>
              </div>
            );
          })}
        </section>
        {selectedItem ? <Inspector item={selectedItem} busy={isTransitioning} onTransition={transitionSelected} /> : null}
      </div>
    </div>
  );
}
