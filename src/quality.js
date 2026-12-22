// A stable 30 Hz cadence can be a device cap. Cutting resolution can't lift it.
export function nextQuality(current, fps, steady30) {
  if (fps < 27) return Math.max(0.66, current - 0.12)
  if (fps > 57 || (fps >= 29 && fps <= 31 && steady30)) return Math.min(1, current + 0.06)
  return current
}
