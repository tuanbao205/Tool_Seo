import { ArrowUpRight, CalendarDays, CircleUserRound } from "lucide-react";
import type { ContentItem } from "@hupuna/contracts";
import { WORKFLOW_STATUS_LABEL } from "@hupuna/contracts";
import styles from "./content-studio.module.css";

interface ContentCardProps {
  readonly item: ContentItem;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}

export function ContentCard({ item, selected, onSelect }: ContentCardProps) {
  return (
    <button
      type="button"
      className={styles.contentCard}
      data-selected={selected}
      onClick={() => onSelect(item.id)}
      aria-pressed={selected}
    >
      <span className={styles.cardStatus}>{WORKFLOW_STATUS_LABEL[item.status]}</span>
      <strong>{item.title}</strong>
      <small>{item.primaryKeyword}</small>
      <span className={styles.cardMeta}>
        <span><CircleUserRound size={14} /> {item.owner}</span>
        <span><CalendarDays size={14} /> {item.dueDate ?? "Chưa đặt"}</span>
      </span>
      <span className={styles.cardFooter}>
        <span>SEO score <b>{item.score}</b></span>
        <ArrowUpRight size={16} />
      </span>
    </button>
  );
}
