/**
 * Head-to-head comparison rows: each team's number at its end of the row, and a single split
 * bar in the middle where the two sides meet. Each side's length is its share of the combined
 * total (0–100%), and the side that leads the stat is drawn in green.
 */

/** Share of the bar for side A. Negative stats (e.g. goal differential) are shifted so the lower value starts at 0. */
function shareOfA(a: number, b: number): number {
  const shift = Math.min(0, a, b);
  const x = a - shift;
  const y = b - shift;
  return x + y === 0 ? 0.5 : x / (x + y);
}

export function TapeRow({
  label,
  a,
  b,
  fmt,
  lower = false,
}: {
  label: string;
  a: number;
  b: number;
  fmt: (v: number) => string;
  /** Lower is better (e.g. goals against, giveaways) */
  lower?: boolean;
}) {
  const aBetter = lower ? a < b : a > b;
  const bBetter = lower ? b < a : b > a;
  const share = shareOfA(a, b);
  const tone = (better: boolean, worse: boolean) => (better ? 'better' : worse ? 'worse' : '');
  return (
    <div className="tape-row">
      <span className={`tape-num ${tone(aBetter, bBetter)}`}>{fmt(a)}</span>
      <div className="tape-center">
        <span className="tape-label">{label}</span>
        <div className="tape-split" role="img" aria-label={`${label}: ${fmt(a)} to ${fmt(b)}`}>
          <span className={`tape-seg ${tone(aBetter, bBetter)}`} style={{ width: `${share * 100}%` }} />
          <span className={`tape-seg ${tone(bBetter, aBetter)}`} style={{ width: `${(1 - share) * 100}%` }} />
        </div>
      </div>
      <span className={`tape-num ${tone(bBetter, aBetter)}`}>{fmt(b)}</span>
    </div>
  );
}

/** A comparison row for values that aren't numbers (e.g. power play "1/4"): same layout, no bar. */
export function TapePlainRow({ label, a, b }: { label: string; a: string; b: string }) {
  return (
    <div className="tape-row">
      <span className="tape-num plain">{a}</span>
      <div className="tape-center">
        <span className="tape-label">{label}</span>
      </div>
      <span className="tape-num plain">{b}</span>
    </div>
  );
}
