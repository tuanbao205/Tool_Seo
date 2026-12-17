import { ChevronRight, Layers3 } from "lucide-react";
import type { KeywordGroup } from "@hupuna/contracts";
import styles from "./keyword-research.module.css";

interface KeywordGroupsProps {
  readonly groups: readonly KeywordGroup[];
  readonly totalCount: number;
  readonly activeGroup: string | null;
  readonly onSelect: (group: string | null) => void;
}

export function KeywordGroups({
  groups,
  totalCount,
  activeGroup,
  onSelect,
}: KeywordGroupsProps) {
  return (
    <aside className={styles.groupPanel} aria-label="Nhóm từ khóa">
      <div className={styles.groupHeader}>
        <span>
          <Layers3 size={16} /> Nhóm modifier
        </span>
        <small>Theo số lượng</small>
      </div>
      <button
        type="button"
        className={styles.groupItem}
        data-active={activeGroup === null}
        onClick={() => onSelect(null)}
      >
        <span>Tất cả nhóm</span>
        <b>{totalCount}</b>
      </button>
      <div className={styles.groupList}>
        {groups.slice(0, 12).map((group) => (
          <button
            key={group.name}
            type="button"
            className={styles.groupItem}
            data-active={activeGroup === group.name}
            onClick={() => onSelect(group.name)}
          >
            <ChevronRight size={14} />
            <span>{group.name}</span>
            <small>{group.totalVolume.toLocaleString("vi-VN")}</small>
            <b>{group.count}</b>
          </button>
        ))}
      </div>
    </aside>
  );
}
