"use client"; // Displays the Rank Math SEO score badge with clear semantic color states.

type Props = {
  score: number | null | undefined;
  /** True when WP REST meta did not expose rank_math_seo_score (Bridge < 1.2.0). */
  needsBridgeUpgrade?: boolean;
};

export function SeoScoreBadge({ score, needsBridgeUpgrade = false }: Props) {
  if (typeof score === "number" && score > 0) {
    const tone =
      score >= 81
        ? "bg-ok/10 text-ok"
        : score >= 51
          ? "bg-warn/10 text-warn"
          : "bg-danger/10 text-danger";
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${tone}`}
        title="Điểm Rank Math SEO thực tế từ WordPress"
      >
        {score}/100
      </span>
    );
  }

  if (needsBridgeUpgrade) {
    return (
      <span
        className="inline-flex items-center rounded-full bg-raised px-2 py-0.5 text-xs text-muted"
        title="Cập nhật plugin Hupuna SEO Bridge lên v1.2.0 để đọc điểm Rank Math từ WordPress"
      >
        Cần Bridge 1.2
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center rounded-full bg-raised px-2 py-0.5 text-xs text-muted"
      title="Rank Math chỉ lưu điểm sau khi bài được mở và lưu ít nhất 1 lần trong WP Admin"
    >
      Chưa chấm WP
    </span>
  );
}
