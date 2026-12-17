export function formatPerformanceDuration(minutes) {
  if (minutes === null || minutes === undefined) return "-";
  const numeric = Number(minutes);
  if (!Number.isFinite(numeric) || numeric < 0) return "-";

  const value = Math.round(numeric);
  const hours = Math.floor(value / 60);
  const remainder = value % 60;

  if (hours > 0) return `${hours}j ${remainder}m`;
  return `${remainder} menit`;
}

export function formatPerformanceChange(percent) {
  if (percent === null || percent === undefined) return null;
  if (percent === 0) return "0%";
  return `${percent > 0 ? "+" : ""}${percent}%`;
}

export function formatAttentionThreshold(minutes) {
  const numeric = Number(minutes);
  if (!Number.isFinite(numeric) || numeric <= 0) return "6 jam";
  if (numeric % 60 === 0) return `${numeric / 60} jam`;
  return `${numeric} menit`;
}
