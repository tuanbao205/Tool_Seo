import { LoaderCircle, Search, Sparkles } from "lucide-react";
import type { ResearchSnapshot } from "@hupuna/contracts";
import { RESEARCH_MARKETS } from "./research-markets";
import styles from "./keyword-research.module.css";

interface ResearchPageHeaderProps {
  readonly snapshot: ResearchSnapshot;
  readonly seed: string;
  readonly country: string;
  readonly isLoading: boolean;
  readonly onSeedChange: (value: string) => void;
  readonly onCountryChange: (value: string) => void;
  readonly onAnalyze: () => void;
}

export function ResearchPageHeader({
  snapshot,
  seed,
  country,
  isLoading,
  onSeedChange,
  onCountryChange,
  onAnalyze,
}: ResearchPageHeaderProps) {
  return (
    <>
      <header className={styles.header}>
        <div>
          <span className="eyebrow">Keyword intelligence</span>
          <h1 className="displayTitle">
            Công cụ ma thuật từ khóa: <strong>{snapshot.run.seed}</strong>
          </h1>
          <p>Phân nhóm, lọc và chọn cơ hội từ dữ liệu đa nguồn.</p>
        </div>
        <div className={styles.market}>
          <span>Database</span>
          <label>
            <span className="srOnly">Database</span>
            <select
              value={country}
              onChange={(event) => onCountryChange(event.target.value)}
            >
              {RESEARCH_MARKETS.map((item) => (
                <option key={item.country} value={item.country}>
                  {item.label} · {item.locale}
                </option>
              ))}
            </select>
          </label>
          <small>
            Cập nhật {new Date(snapshot.run.createdAt).toLocaleString("vi-VN")}
          </small>
        </div>
      </header>
      <form
        className={styles.searchBar}
        onSubmit={(event) => {
          event.preventDefault();
          onAnalyze();
        }}
      >
        <Search size={20} aria-hidden="true" />
        <label className="srOnly" htmlFor="seed-keyword">
          Seed keyword
        </label>
        <input
          id="seed-keyword"
          value={seed}
          onChange={(event) => onSeedChange(event.target.value)}
          placeholder="Nhập seed keyword…"
        />
        <button type="submit" disabled={isLoading}>
          {isLoading ? (
            <LoaderCircle className={styles.spin} size={16} />
          ) : (
            <Sparkles size={16} />
          )}
          {isLoading ? "Đang chạy" : "Phân tích"}
        </button>
      </form>
    </>
  );
}
