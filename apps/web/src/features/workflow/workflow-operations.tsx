"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Database,
  LoaderCircle,
} from "lucide-react";
import {
  allowedTransitions,
  type ContentItem,
  type WorkflowStatus,
  WORKFLOW_STATUS_LABEL,
} from "@hupuna/contracts";
import { useTransitionWorkflow, useWorkflowItems } from "./workflow.queries";
import {
  BriefPanel,
  FeedbackPanel,
  WordPressPanel,
} from "./workflow-extra-panels";
import styles from "./workflow-operations.module.css";

type OperationMode = "strategy" | "review" | "publishing";

interface OperationConfig {
  readonly kicker: string;
  readonly title: string;
  readonly description: string;
  readonly statuses: readonly WorkflowStatus[];
  readonly targets: readonly WorkflowStatus[];
  readonly empty: string;
  readonly note: string;
}

const CONFIG: Record<OperationMode, OperationConfig> = {
  strategy: {
    kicker: "Keyword strategy · API live",
    title: "Từ danh sách thành bản đồ tăng trưởng",
    description:
      "Biến keyword đã chọn thành backlog brief có trạng thái, owner và lịch sử version rõ ràng.",
    statuses: [
      "research_ready",
      "brief_draft",
      "brief_in_review",
      "brief_approved",
    ],
    targets: [
      "brief_draft",
      "brief_in_review",
      "brief_approved",
      "drafting",
      "archived",
    ],
    empty: "Chưa có keyword nào trong hàng đợi chiến lược.",
    note: "Mọi quyết định brief được lưu vào MongoDB và kiểm soát bởi state machine.",
  },
  review: {
    kicker: "Human quality gate · API live",
    title: "Duyệt điều quan trọng, không sửa việc lặp lại",
    description:
      "Reviewer quyết định phê duyệt hoặc yêu cầu chỉnh sửa; bài dưới 80 điểm bị chặn phía server.",
    statuses: ["content_in_review", "changes_requested"],
    targets: ["approved", "changes_requested", "drafting"],
    empty: "Không có bài nào đang chờ duyệt.",
    note: "Approval luôn gắn với version hiện tại; chỉnh sửa tiếp theo phải tạo vòng duyệt mới.",
  },
  publishing: {
    kicker: "Publishing operations · API live",
    title: "Xuất bản an toàn, có thể truy vết",
    description:
      "Điều phối bài đã duyệt qua lịch xuất bản và theo dõi trạng thái bằng workflow lưu trong MongoDB.",
    statuses: ["approved", "scheduled", "publishing", "published"],
    targets: ["approved", "scheduled", "publishing", "published", "monitoring"],
    empty: "Chưa có bài nào sẵn sàng xuất bản.",
    note: "Local chỉ mô phỏng trạng thái. Cần WordPress credential trước khi bật side effect đăng bài thật.",
  },
};

function isApprovalBlocked(item: ContentItem, status: WorkflowStatus): boolean {
  return status === "approved" && item.score < 80;
}

export function WorkflowOperations({
  mode,
}: Readonly<{ mode: OperationMode }>) {
  const config = CONFIG[mode];
  const [selectedId, setSelectedId] = useState("");
  const workflowItems = useWorkflowItems();
  const transitionWorkflow = useTransitionWorkflow();
  const items = useMemo(() => workflowItems.data ?? [], [workflowItems.data]);
  const loading = workflowItems.isPending;
  const error =
    workflowItems.error instanceof Error
      ? workflowItems.error.message
      : transitionWorkflow.error instanceof Error
        ? transitionWorkflow.error.message
        : null;
  const [notice, setNotice] = useState<string | null>(null);
  const visibleItems = useMemo(
    () => items.filter((item) => config.statuses.includes(item.status)),
    [config.statuses, items],
  );
  const selected =
    visibleItems.find((item) => item.id === selectedId) ?? visibleItems[0];

  async function transition(status: WorkflowStatus) {
    if (!selected || isApprovalBlocked(selected, status)) return;
    setNotice(null);
    try {
      const updated = await transitionWorkflow.mutateAsync({
        id: selected.id,
        to: status,
      });
      setNotice(
        `Đã chuyển “${updated.title}” sang ${WORKFLOW_STATUS_LABEL[updated.status]}.`,
      );
    } catch {
      /* Lỗi được hiển thị từ mutation state. */
    }
  }

  const nextStatuses = selected
    ? allowedTransitions(selected.status).filter((status) =>
        config.targets.includes(status),
      )
    : [];

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className="eyebrow">{config.kicker}</span>
          <h1 className="displayTitle">{config.title}</h1>
          <p>{config.description}</p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/content" className="secondaryButton">
            Content Studio
          </Link>
          <Link href="/research" className="primaryButton">
            Nghiên cứu từ khóa
          </Link>
        </div>
      </header>

      <section className={styles.metrics} aria-label="Trạng thái hàng đợi">
        <article>
          <span>Working set</span>
          <strong>{visibleItems.length}</strong>
          <small>item trong hàng đợi</small>
        </article>
        <article>
          <span>Quality ready</span>
          <strong>
            {visibleItems.filter((item) => item.score >= 80).length}
          </strong>
          <small>đạt ngưỡng 80 điểm</small>
        </article>
        <article>
          <span>MongoDB</span>
          <strong>
            <Database size={26} />
          </strong>
          <small>persistence đang hoạt động</small>
        </article>
      </section>

      {error ? (
        <div className={styles.error} role="alert">
          <CircleAlert size={17} /> {error}
        </div>
      ) : null}
      {notice ? (
        <div className={styles.notice} role="status">
          <CheckCircle2 size={17} /> {notice}
        </div>
      ) : null}

      <section className={styles.workspace} aria-busy={loading}>
        <div className={styles.queue}>
          <div className={styles.sectionHeading}>
            <div>
              <span className="eyebrow">Live queue</span>
              <h2>Content workflow</h2>
            </div>
            <span>
              {loading ? "Đang tải…" : `${visibleItems.length} items`}
            </span>
          </div>
          {loading ? (
            <div className={styles.state}>
              <LoaderCircle className={styles.spinner} /> Đang đọc MongoDB…
            </div>
          ) : null}
          {!loading && visibleItems.length === 0 ? (
            <div className={styles.state}>{config.empty}</div>
          ) : null}
          <div className={styles.itemList}>
            {visibleItems.map((item) => (
              <button
                key={item.id}
                type="button"
                data-selected={selected?.id === item.id}
                onClick={() => setSelectedId(item.id)}
              >
                <span>
                  <b>{WORKFLOW_STATUS_LABEL[item.status]}</b>
                  <small>v{item.version}</small>
                </span>
                <strong>{item.title}</strong>
                <em>
                  {item.primaryKeyword} · {item.intent}
                </em>
                <span>
                  <small>{item.owner}</small>
                  <b>{item.score}/100</b>
                </span>
              </button>
            ))}
          </div>
        </div>

        <aside className={styles.inspector} aria-label="Thao tác workflow">
          {selected ? (
            <>
              <span className="eyebrow">Selected item</span>
              <h2>{selected.title}</h2>
              <dl>
                <div>
                  <dt>Trạng thái</dt>
                  <dd>{WORKFLOW_STATUS_LABEL[selected.status]}</dd>
                </div>
                <div>
                  <dt>Quality score</dt>
                  <dd>{selected.score}/100</dd>
                </div>
                <div>
                  <dt>Reviewer</dt>
                  <dd>{selected.reviewer ?? "Chưa gán"}</dd>
                </div>
                <div>
                  <dt>Version</dt>
                  <dd>v{selected.version}</dd>
                </div>
              </dl>
              <div className={styles.actions}>
                <span>Bước hợp lệ tiếp theo</span>
                {nextStatuses.map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={
                      transitionWorkflow.isPending ||
                      isApprovalBlocked(selected, status)
                    }
                    onClick={() => void transition(status)}
                  >
                    {WORKFLOW_STATUS_LABEL[status]}
                    <ArrowRight size={15} />
                  </button>
                ))}
                {nextStatuses.length === 0 ? (
                  <p>Item đã hoàn tất bước của module này.</p>
                ) : null}
              </div>
              {mode === "strategy" ? <BriefPanel item={selected} /> : null}
              {mode === "review" ? <FeedbackPanel item={selected} /> : null}
              {mode === "publishing" &&
              ["approved", "scheduled", "publishing"].includes(
                selected.status,
              ) ? (
                <WordPressPanel key={selected.id} item={selected} />
              ) : null}
            </>
          ) : (
            <div className={styles.state}>Chọn một item để xử lý.</div>
          )}
        </aside>
      </section>

      <aside className={styles.note}>
        <Database size={17} />
        <p>{config.note}</p>
      </aside>
    </div>
  );
}
