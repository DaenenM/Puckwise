/**
 * Stat color coding. A value is placed into a tier by its percentile among the
 * rows currently being compared (e.g. all qualifying skaters, or all 32 teams).
 */
export type Tier = 'elite' | 'good' | 'avg' | 'below' | 'poor';
export type Direction = 'higher' | 'lower';

export const TIER_LABELS: Record<Tier, string> = {
  elite: 'Top 10%',
  good: 'Top 30%',
  avg: 'Average',
  below: 'Bottom 30%',
  poor: 'Bottom 10%',
};

export function tierFromPercentile(p: number): Tier {
  if (p >= 0.9) return 'elite';
  if (p >= 0.7) return 'good';
  if (p > 0.3) return 'avg';
  if (p > 0.1) return 'below';
  return 'poor';
}

/**
 * Returns a function that maps a value to its tier within `values`.
 * Ties share the midpoint percentile so identical values get identical colors.
 */
export function makeTierer(values: Array<number | null | undefined>, direction: Direction = 'higher') {
  const sorted = values.filter((v): v is number => v != null && Number.isFinite(v)).sort((a, b) => a - b);
  const n = sorted.length;
  return (v: number | null | undefined): Tier | undefined => {
    if (v == null || n < 5) return undefined;
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m] < v) lo = m + 1;
      else hi = m;
    }
    const below = lo;
    let equal = 0;
    while (below + equal < n && sorted[below + equal] === v) equal++;
    let p = (below + equal / 2) / n;
    if (direction === 'lower') p = 1 - p;
    return tierFromPercentile(p);
  };
}
