import { dec, pct, signed, svPct } from '../utils/format';
import type { Tier } from '../utils/tiers';

/** Raw stat bag from the player landing endpoint (season subSeason / seasonTotals row / careerTotals). */
export type StatBag = Record<string, unknown>;

const num = (s: StatBag, k: string) => (typeof s[k] === 'number' ? (s[k] as number) : undefined);
const str = (s: StatBag, k: string) => (typeof s[k] === 'string' ? (s[k] as string) : undefined);
const perGame = (s: StatBag, k: string) => {
  const gp = num(s, 'gamesPlayed');
  const v = num(s, k);
  return gp && v != null ? v / gp : undefined;
};

interface StatDef {
  label: string;
  value: (s: StatBag) => number | string | undefined;
  fmt?: (v: number) => string;
  /** Rate stats are compared against `compareTo` (this season vs career) */
  rate?: 'higher' | 'lower';
  sub?: (s: StatBag) => string | undefined;
  tone?: (s: StatBag) => Tier | undefined;
}

const plusMinusTone = (s: StatBag): Tier | undefined => {
  const v = num(s, 'plusMinus') ?? 0;
  return v > 0 ? 'elite' : v < 0 ? 'poor' : undefined;
};

// Key stats: shown as cards. Counts are chosen to divide evenly into rows (8 → 8/4/2, 6 → 6/3/2).
const SKATER_KEY: StatDef[] = [
  { label: 'Games', value: (s) => num(s, 'gamesPlayed') },
  { label: 'Goals', value: (s) => num(s, 'goals') },
  { label: 'Assists', value: (s) => num(s, 'assists') },
  { label: 'Points', value: (s) => num(s, 'points') },
  { label: 'Points / game', value: (s) => perGame(s, 'points'), fmt: (v) => dec(v), rate: 'higher' },
  { label: '+/-', value: (s) => num(s, 'plusMinus'), fmt: signed, tone: plusMinusTone },
  { label: 'Shots / game', value: (s) => perGame(s, 'shots'), fmt: (v) => dec(v, 1), rate: 'higher' },
  { label: 'Shooting %', value: (s) => num(s, 'shootingPctg'), fmt: (v) => pct(v), rate: 'higher' },
];

const SKATER_MORE: StatDef[] = [
  { label: 'Shots', value: (s) => num(s, 'shots') },
  { label: 'Avg TOI', value: (s) => str(s, 'avgToi') },
  { label: 'Power-play goals', value: (s) => num(s, 'powerPlayGoals') },
  { label: 'Power-play points', value: (s) => num(s, 'powerPlayPoints') },
  { label: 'Short-handed goals', value: (s) => num(s, 'shorthandedGoals') },
  { label: 'Short-handed points', value: (s) => num(s, 'shorthandedPoints') },
  { label: 'Game-winning goals', value: (s) => num(s, 'gameWinningGoals') },
  { label: 'Overtime goals', value: (s) => num(s, 'otGoals') },
  { label: 'Faceoff %', value: (s) => num(s, 'faceoffWinningPctg'), fmt: (v) => pct(v), rate: 'higher' },
  { label: 'Penalty minutes', value: (s) => num(s, 'pim') },
];

const GOALIE_KEY: StatDef[] = [
  { label: 'Games', value: (s) => num(s, 'gamesPlayed') },
  {
    label: 'Record',
    value: (s) => (num(s, 'wins') != null ? `${s.wins}-${s.losses ?? 0}-${s.otLosses ?? 0}` : undefined),
    sub: () => 'W-L-OTL',
  },
  { label: 'GAA', value: (s) => num(s, 'goalsAgainstAvg'), fmt: (v) => dec(v), rate: 'lower' },
  { label: 'Save %', value: (s) => num(s, 'savePctg'), fmt: svPct, rate: 'higher' },
  { label: 'Shutouts', value: (s) => num(s, 'shutouts') },
  { label: 'Shots against / game', value: (s) => perGame(s, 'shotsAgainst'), fmt: (v) => dec(v, 1) },
];

const GOALIE_MORE: StatDef[] = [
  { label: 'Starts', value: (s) => num(s, 'gamesStarted') },
  { label: 'Wins', value: (s) => num(s, 'wins') },
  { label: 'Losses', value: (s) => num(s, 'losses') },
  { label: 'OT losses', value: (s) => num(s, 'otLosses') },
  { label: 'Shots against', value: (s) => num(s, 'shotsAgainst') },
  {
    label: 'Saves',
    value: (s) => {
      const sa = num(s, 'shotsAgainst');
      const ga = num(s, 'goalsAgainst');
      return sa != null && ga != null ? sa - ga : undefined;
    },
  },
  { label: 'Goals against', value: (s) => num(s, 'goalsAgainst') },
  { label: 'Time on ice', value: (s) => str(s, 'timeOnIce') },
  { label: 'Assists', value: (s) => num(s, 'assists') },
  { label: 'Penalty minutes', value: (s) => num(s, 'pim') },
];

interface Resolved {
  label: string;
  value: string;
  sub?: string;
  tone?: Tier;
  /** ▲ / ▼ vs the comparison baseline */
  trend?: 'up' | 'down';
}

function resolve(defs: StatDef[], stats: StatBag, compareTo?: StatBag, compareLabel = 'Career'): Resolved[] {
  const out: Resolved[] = [];
  for (const d of defs) {
    const v = d.value(stats);
    if (v == null) continue;
    const r: Resolved = {
      label: d.label,
      value: typeof v === 'number' && d.fmt ? d.fmt(v) : String(v),
      sub: d.sub?.(stats),
      tone: d.tone?.(stats),
    };
    if (d.rate && compareTo && typeof v === 'number') {
      const base = d.value(compareTo);
      if (typeof base === 'number') {
        const baseShown = d.fmt ? d.fmt(base) : String(base);
        r.sub = `${compareLabel} ${baseShown}`;
        // Values that look identical once rounded are treated as equal (no color, no arrow).
        if (baseShown !== r.value) {
          const better = d.rate === 'higher' ? v > base : v < base;
          r.tone = better ? 'elite' : 'below';
          r.trend = v > base ? 'up' : 'down';
        }
      }
    }
    out.push(r);
  }
  return out;
}

export function PlayerStatCards({
  stats,
  isGoalie,
  compareTo,
  compareLabel,
}: {
  stats: StatBag;
  isGoalie: boolean;
  /** When given, rate stats show this baseline and are colored better/worse than it */
  compareTo?: StatBag;
  compareLabel?: string;
}) {
  const key = resolve(isGoalie ? GOALIE_KEY : SKATER_KEY, stats, compareTo, compareLabel);
  const more = resolve(isGoalie ? GOALIE_MORE : SKATER_MORE, stats, compareTo, compareLabel);

  return (
    <div className="stat-cards">
      <div className="key-cards" style={{ ['--cols' as string]: key.length }}>
        {key.map((c) => (
          <div key={c.label} className="key-card">
            <div className="label">{c.label}</div>
            <div className={`value ${c.tone ? `tier-${c.tone}` : ''}`}>{c.value}</div>
            <div className="sub">
              {c.trend && <span className={`trend tier-${c.tone ?? 'avg'}`}>{c.trend === 'up' ? '▲' : '▼'}</span>}
              {c.sub ?? ' '}
            </div>
          </div>
        ))}
      </div>

      {more.length > 0 && (
        <details className="more-stats">
          <summary>
            <span className="chevron" aria-hidden>›</span>
            More stats <span className="muted">({more.length})</span>
          </summary>
          <dl className="more-grid">
            {more.map((c) => (
              <div key={c.label} className="more-item">
                <dt>{c.label}</dt>
                <dd className={c.tone ? `tier-${c.tone}` : ''}>
                  {c.value}
                  {c.sub && <span className="more-sub">{c.sub}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}
