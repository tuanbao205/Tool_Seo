import {
  AlertTriangle,
  CheckCircle2,
  CircleSlash2,
  Layers3,
} from "lucide-react";
import type { ResearchProviderSummary } from "@hupuna/contracts";
import styles from "./keyword-research.module.css";

interface ResearchProviderStatusProps {
  readonly providers: readonly ResearchProviderSummary[];
}

export function ResearchProviderStatus({
  providers,
}: ResearchProviderStatusProps) {
  const discoveryCount = providers.filter(
    (provider) => provider.dataKind === "suggestions",
  ).length;
  const metricCount = providers.length - discoveryCount;
  const succeededCount = providers.filter(
    (provider) => provider.status === "succeeded",
  ).length;

  return (
    <details
      className={styles.providerPanel}
      aria-label="Nguồn dữ liệu research"
    >
      <summary className={styles.providerSummary}>
        <div>
          <Layers3 size={18} aria-hidden="true" />
          <span>
            <strong>Nguồn phân tích đa kênh</strong>
            <small>
              {discoveryCount} discovery · {metricCount} metrics · provenance
              trên từng từ khóa
            </small>
          </span>
        </div>
        <p>
          <CheckCircle2 size={15} aria-hidden="true" /> {succeededCount}/
          {providers.length} nguồn phản hồi
        </p>
      </summary>
      <div className={styles.providerBar}>
        {providers.map((provider) => (
          <article
            key={provider.id}
            data-status={provider.status}
            title={provider.detail}
          >
            {provider.status === "succeeded" ? (
              <CheckCircle2 size={17} aria-hidden="true" />
            ) : provider.status === "not_configured" ? (
              <CircleSlash2 size={17} aria-hidden="true" />
            ) : (
              <AlertTriangle size={17} aria-hidden="true" />
            )}
            <span className={styles.providerCopy}>
              <span className={styles.providerTitle}>
                <strong>{provider.label}</strong>
                <em data-kind={provider.dataKind}>
                  {provider.dataKind === "suggestions"
                    ? "Discovery"
                    : "Metrics"}
                </em>
              </span>
              <small>
                {provider.itemCount} kết quả · {provider.detail}
              </small>
            </span>
          </article>
        ))}
      </div>
    </details>
  );
}
