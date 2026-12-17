import { AlertTriangle, LoaderCircle, Search } from "lucide-react";
import styles from "./keyword-research.module.css";
import { RESEARCH_MARKETS } from "./research-markets";

interface KeywordResearchLandingProps {
  readonly seed: string;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly onSeedChange: (value: string) => void;
  readonly onAnalyze: () => void;
  readonly market: string;
  readonly onMarketChange: (country: string) => void;
}

const examples = ["hộp carton", "thùng carton giá sỉ", "màng xốp hơi"] as const;

export function KeywordResearchLanding({
  seed,
  isLoading,
  error,
  onSeedChange,
  onAnalyze,
  market,
  onMarketChange,
}: KeywordResearchLandingProps) {
  return (
    <div className={styles.landingPage}>
      <section className={styles.landingHero}>
        <span>Công cụ nghiên cứu từ khóa đa nguồn</span>
        <h1>Tìm cơ hội SEO với Hupuna Keyword Magic.</h1>
        <p>
          Mở rộng seed qua nhiều bề mặt tìm kiếm, hợp nhất trùng lặp và làm giàu
          bằng volume, CPC, KD có nguồn gốc rõ ràng.
        </p>
        <p>
          Nhập một từ hoặc cụm từ. Hệ thống sẽ lưu research run vào MongoDB và
          giữ metric là trống nếu chưa có connector dữ liệu hợp lệ.
        </p>

        <form
          className={styles.landingForm}
          onSubmit={(event) => {
            event.preventDefault();
            onAnalyze();
          }}
        >
          <div className={styles.exampleRow}>
            <label htmlFor="landing-seed">Từ khóa gốc</label>
            <span>
              Ví dụ:
              {examples.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => onSeedChange(example)}
                >
                  {example}
                </button>
              ))}
            </span>
          </div>
          <label className={styles.landingInput}>
            <Search size={18} />
            <input
              id="landing-seed"
              value={seed}
              onChange={(event) => onSeedChange(event.target.value)}
              placeholder="Nhập từ khóa"
              autoFocus
            />
          </label>
          <div className={styles.landingOptions}>
            <div>
              <strong>Bao bì Hupuna</strong>
              <small>hupuna.com.vn · workspace context</small>
            </div>
            <label>
              <span className="srOnly">Thị trường</span>
              <select
                value={market}
                onChange={(event) => onMarketChange(event.target.value)}
              >
                {RESEARCH_MARKETS.map((item) => (
                  <option key={item.country} value={item.country}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={isLoading || seed.trim().length < 2}
            >
              {isLoading ? (
                <LoaderCircle className={styles.spin} size={16} />
              ) : null}
              {isLoading ? "Đang phân tích" : "Tìm kiếm"}
            </button>
          </div>
        </form>

        {error ? (
          <div className={styles.landingError} role="alert">
            <AlertTriangle size={16} /> {error}
          </div>
        ) : null}
        <small className={styles.sourcePromise}>
          7 nguồn discovery · 8 nguồn volume/KD · không tạo dữ liệu giả
        </small>
      </section>

      <section className={styles.landingInfo}>
        <article>
          <h2>Hupuna Keyword Magic là gì?</h2>
          <p>
            Một không gian nghiên cứu từ khóa kết hợp Google, YouTube, News,
            Shopping, DuckDuckGo, Bing và Wikipedia để tìm long-tail theo từng
            loại ý định.
          </p>
          <p>
            Dữ liệu metric chạy theo waterfall có kiểm soát chi phí, từ Google
            Ads đến các nhà cung cấp SEO chuyên dụng.
          </p>
        </article>
        <article>
          <h2>Vì sao kết quả đáng tin cậy hơn?</h2>
          <p>
            Mỗi từ khóa giữ provenance, thời điểm thu thập và trạng thái metric.
            Autocomplete không bao giờ được trình bày như search volume.
          </p>
          <p>
            Bạn có thể lọc theo intent, khoảng volume/KD/CPC, competition,
            confidence, độ mới, SERP feature và nguồn; sau đó lưu hoặc gửi thẳng
            sang quy trình chiến lược nội dung.
          </p>
        </article>
      </section>
    </div>
  );
}
