export function MetricSummary({
  label,
  value,
}: Readonly<{ label: string; value: string }>) {
  return (
    <span>
      <small>{label}</small>
      <strong>{value}</strong>
    </span>
  );
}
