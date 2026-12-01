import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSchedule, useSkaters, useTeams } from '../api/queries';
import { getRecentSkaterGames, isoDate } from '../api/nhl';
import { DataTable, type Column } from '../components/DataTable';
import { Card, ErrorState, Loading, Segmented, TeamLogo } from '../components/ui';
import { dec, longDate, pct } from '../utils/format';
import {
  americanOdds,
  BET_LABELS,
  buildCandidates,
  buildParlays,
  decimalOdds,
  CONFIDENCE,
  formatAmerican,
  isAdjusted,
  oddsWindow,
  probTier,
  type BetType,
  type Leg,
  type ParlayOptions,
} from '../utils/parlay';

const ALL_TYPES: BetType[] = ['moneyline', 'total', 'points', 'goals', 'assists', 'shots'];

/** Quick picks for the odds target (American odds as typed into the inputs). */
const ODDS_PRESETS = [
  { label: 'Any', min: '', max: '' },
  { label: 'Safer', min: '+100', max: '+300' },
  { label: 'Balanced', min: '+300', max: '+700' },
  { label: 'Long shot', min: '+700', max: '+2000' },
];

/** "+250" / "250" / "-150" -> number; blank -> null; anything else (or |odds| < 100) -> 'invalid'. */
function parseAmerican(text: string): number | null | 'invalid' {
  const t = text.replace(/\s/g, '');
  if (!t) return null;
  if (!/^[+-]?\d+$/.test(t)) return 'invalid';
  const n = Number(t);
  return Math.abs(n) < 100 ? 'invalid' : n;
}

const formatRange = (r: ParlayOptions['odds']) =>
  r ? `${r.min != null ? formatAmerican(r.min) : 'any'} to ${r.max != null ? formatAmerican(r.max) : 'any'}` : '';

const RECENT_WINDOW_DAYS = 24; // ~10 games of recent form

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

interface Result {
  parlays: Leg[][];
  candidates: Leg[];
  gameCount: number;
  date: string;
  requested: { parlays: number; legs: number };
  /** The odds target this set was built for, if any */
  target?: ParlayOptions['odds'];
  /** 1 = the model's top picks; 2+ = reshuffled sets from pressing Generate again */
  set: number;
}

export default function ParlayPage() {
  const today = isoDate();
  const [date, setDate] = useState(today);
  const [opts, setOpts] = useState<ParlayOptions>({
    legs: 4,
    parlays: 3,
    types: ['moneyline', 'points', 'shots'],
    minGames: 10,
  });

  // Odds target: raw text in the inputs, parsed into opts for each run
  const [oddsText, setOddsText] = useState({ min: '', max: '' });
  const parsedMin = parseAmerican(oddsText.min);
  const parsedMax = parseAmerican(oddsText.max);
  const oddsError =
    parsedMin === 'invalid' || parsedMax === 'invalid' ? 'Use American odds like +250 or -150 (100 or more either way).' : null;
  const runOpts: ParlayOptions = {
    ...opts,
    odds:
      oddsError || (parsedMin == null && parsedMax == null)
        ? undefined
        : { min: (parsedMin as number | null) ?? undefined, max: (parsedMax as number | null) ?? undefined },
  };

  const schedule = useSchedule(date);
  const teams = useTeams();
  const skaters = useSkaters();

  // Only games that haven't started can be bet on
  const slate = useMemo(
    () =>
      (schedule.data?.gameWeek.find((d) => d.date === date)?.games ?? []).filter(
        (g) => g.gameState === 'FUT' || g.gameState === 'PRE',
      ),
    [schedule.data, date],
  );

  const queryClient = useQueryClient();

  const generate = useMutation({
    mutationFn: async (run: { set: number; avoid: string[] }): Promise<Result> => {
      const abbrevs = [...new Set(slate.flatMap((g) => [g.homeTeam.abbrev, g.awayTeam.abbrev]))].sort();
      const since = addDays(date, -RECENT_WINDOW_DAYS);
      // Cached, so "generate again" doesn't re-download every game log
      const recentGames = await queryClient.fetchQuery({
        queryKey: ['recentSkaterGames', since, abbrevs.join(',')],
        queryFn: () => getRecentSkaterGames(abbrevs, since),
        staleTime: 10 * 60_000,
      });
      const candidates = buildCandidates(
        { games: slate, teams: teams.data ?? [], skaters: skaters.data ?? [], recentGames, date },
        runOpts,
      );
      const shuffle = run.set > 1 ? { rng: Math.random, avoid: new Set(run.avoid) } : undefined;
      return {
        parlays: buildParlays(candidates, runOpts, slate.length, shuffle),
        candidates,
        gameCount: slate.length,
        date,
        requested: { parlays: opts.parlays, legs: opts.legs },
        target: runOpts.odds,
        set: run.set,
      };
    },
  });

  // Pressing Generate again with the same settings reshuffles; changing any setting starts over
  // from the model's top picks.
  const settingsKey = JSON.stringify({ date, ...runOpts });
  const [lastKey, setLastKey] = useState<string | null>(null);
  const isRepeat = generate.data != null && lastKey === settingsKey;
  const runGenerate = () => {
    const prev = isRepeat ? generate.data : undefined;
    setLastKey(settingsKey);
    generate.mutate({
      set: prev ? prev.set + 1 : 1,
      avoid: prev ? prev.parlays.flat().map((l) => l.id) : [],
    });
  };

  const set = <K extends keyof ParlayOptions>(k: K, v: ParlayOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));
  const toggleType = (t: BetType) =>
    set('types', opts.types.includes(t) ? opts.types.filter((x) => x !== t) : [...opts.types, t]);

  const ready = teams.isSuccess && skaters.isSuccess && schedule.isSuccess;
  const canGenerate = ready && slate.length > 0 && opts.types.length > 0 && !oddsError && !generate.isPending;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Parlay builder</h1>
          <p className="muted">
            Choose how many parlays and legs you want. We score every option on the slate using season stats, recent
            form and the matchup, then build the most likely parlays.
          </p>
        </div>
      </div>

      <div className="parlay-layout">
        {/* ---------- Form ---------- */}
        <form
          className="card parlay-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (canGenerate) runGenerate();
          }}
        >
          <section className="pf-group">
            <div className="pf-label-row">
              <span className="pf-label">Slate</span>
              <span className="pf-meta">
                {schedule.isPending ? 'Loading…' : `${slate.length} game${slate.length === 1 ? '' : 's'}${date === today ? ' left' : ''}`}
              </span>
            </div>
            <div className="pf-date">
              <input
                type="date"
                className="pf-control"
                value={date}
                min={today}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                aria-label="Slate date"
              />
              <Segmented
                value={date === today ? 'today' : date === addDays(today, 1) ? 'tomorrow' : 'other'}
                onChange={(v) => v !== 'other' && setDate(v === 'today' ? today : addDays(today, 1))}
                options={[
                  { value: 'today', label: 'Today' },
                  { value: 'tomorrow', label: 'Tomorrow' },
                ]}
              />
            </div>
          </section>

          <div className="pf-steppers">
            <Stepper label="Parlays" value={opts.parlays} min={1} max={10} onChange={(v) => set('parlays', v)} />
            <Stepper label="Legs each" value={opts.legs} min={2} max={12} onChange={(v) => set('legs', v)} />
          </div>

          <section className="pf-group">
            <span className="pf-label">Target odds</span>
            <div className="pf-odds">
              <label className="pf-odds-input">
                <span>Min</span>
                <input
                  inputMode="numeric"
                  placeholder="Any"
                  value={oddsText.min}
                  onChange={(e) => setOddsText((o) => ({ ...o, min: e.target.value }))}
                  aria-label="Minimum parlay odds"
                  aria-invalid={parsedMin === 'invalid'}
                />
              </label>
              <span className="pf-to">to</span>
              <label className="pf-odds-input">
                <span>Max</span>
                <input
                  inputMode="numeric"
                  placeholder="Any"
                  value={oddsText.max}
                  onChange={(e) => setOddsText((o) => ({ ...o, max: e.target.value }))}
                  aria-label="Maximum parlay odds"
                  aria-invalid={parsedMax === 'invalid'}
                />
              </label>
            </div>
            <div className="pf-presets" role="group" aria-label="Odds presets">
              {ODDS_PRESETS.map((p) => {
                const on = oddsText.min.trim() === p.min && oddsText.max.trim() === p.max;
                return (
                  <button
                    type="button"
                    key={p.label}
                    className={`pf-option ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    title={p.min ? `${p.min} to ${p.max}` : 'No odds target'}
                    onClick={() => setOddsText({ min: p.min, max: p.max })}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            {oddsError && <span className="pf-error">{oddsError}</span>}
          </section>

          <section className="pf-group">
            <span className="pf-label">Bet types</span>
            <div className="pf-types" role="group" aria-label="Bet types">
              {ALL_TYPES.map((t) => {
                const on = opts.types.includes(t);
                return (
                  <button
                    type="button"
                    key={t}
                    className={`pf-option pf-type ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    onClick={() => toggleType(t)}
                  >
                    <span className="pf-check" aria-hidden>
                      {on ? '✓' : ''}
                    </span>
                    {BET_LABELS[t]}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="pf-group">
            <div className="pf-label-row">
              <label className="pf-label" htmlFor="pf-min-games">
                Min games played
              </label>
              <span className="pf-value">{opts.minGames}</span>
            </div>
            <input
              id="pf-min-games"
              type="range"
              min={3}
              max={30}
              value={opts.minGames}
              onChange={(e) => set('minGames', Number(e.target.value))}
            />
          </section>

          <button type="submit" className="btn btn-primary pf-submit" disabled={!canGenerate}>
            {generate.isPending
              ? 'Crunching the numbers…'
              : isRepeat
                ? '↻ Generate new parlays'
                : `Generate ${opts.parlays} parlay${opts.parlays === 1 ? '' : 's'}`}
          </button>
          {ready && slate.length === 0 && <p className="pf-warning">No upcoming games on this date.</p>}
          {ready && opts.types.length === 0 && <p className="pf-warning">Pick at least one bet type.</p>}
        </form>

        {/* ---------- Results ---------- */}
        <div className="parlay-results">
          {!ready && <Loading label="Loading teams and player stats…" />}
          {generate.isPending && <Loading label="Pulling recent game logs and scoring every leg…" />}
          {generate.isError && <ErrorState error={generate.error} retry={runGenerate} />}
          {ready && !generate.data && !generate.isPending && (
            <div className="card empty-results">
              <div className="empty-icon">🏒</div>
              <h2>Build your parlays</h2>
              <p className="muted">Set your options and hit Generate. Every pick comes with the numbers behind it.</p>
            </div>
          )}
          {generate.data && !generate.isPending && <ParlayResults result={generate.data} />}

          <p className="disclaimer">
            These are statistical estimates from public NHL data, not guarantees. There are no sportsbook lines in this
            data, so for each leg we score the lines books commonly offer and recommend the highest one with at
            least a {Math.round(CONFIDENCE * 100)}% chance. &ldquo;Fair odds&rdquo; are what our probabilities imply;
            compare them with your book&rsquo;s price. Hit chances treat legs as independent.
            Please gamble responsibly (21+/19+ depending on where you live).
          </p>
        </div>
      </div>
    </>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="pf-group">
      <span className="pf-label">{label}</span>
      <div className="stepper">
        <button type="button" className="btn" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Decrease ${label}`}>
          −
        </button>
        <span className="stepper-value" aria-live="polite">
          {value}
        </span>
        <button type="button" className="btn" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`Increase ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}

function ParlayResults({ result }: { result: Result }) {
  const { parlays, candidates, requested } = result;
  const used = new Set(parlays.flat().map((l) => l.id));
  const alternates = candidates.filter((c) => !used.has(c.id)).slice(0, 15);
  const shortParlays = parlays.length < requested.parlays;
  const shortLegs = parlays.some((p) => p.length < requested.legs);

  // Which parlays couldn't be re-lined into the odds target, and which way they missed
  const range = oddsWindow(result.target);
  const hitChance = (p: Leg[]) => p.reduce((acc, l) => acc * l.probability, 1);
  const tooLong = range ? parlays.filter((p) => hitChance(p) < range.lo - 1e-9).length : 0;
  const tooShort = range ? parlays.filter((p) => hitChance(p) > range.hi + 1e-9).length : 0;

  const altCols: Column<Leg>[] = [
    {
      key: 'subject',
      label: 'Pick',
      align: 'left',
      value: (l) => l.subject,
      render: (l) => (
        <span className="team-cell compact">
          <TeamLogo abbrev={l.team} size={20} />
          <strong>{l.subject}</strong>&nbsp;<span className="muted">{l.pick}</span>
        </span>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      align: 'left',
      value: (l) => BET_LABELS[l.type],
      render: (l) => <span className={`bet-pill bet-${l.type}`}>{BET_LABELS[l.type]}</span>,
    },
    { key: 'game', label: 'Game', align: 'left', value: (l) => `${l.team} ${l.home ? 'vs' : '@'} ${l.opponent}` },
    {
      key: 'l10',
      label: 'L10 hits',
      value: (l) => (l.detail.hitRate ? l.detail.hitRate.hits / Math.max(1, l.detail.hitRate.games) : null),
      render: (l) => (l.detail.hitRate ? `${l.detail.hitRate.hits}/${l.detail.hitRate.games}` : '—'),
    },
    {
      key: 'p',
      label: 'Hit %',
      value: (l) => l.probability,
      render: (l) => <span className={`tier-${probTier(l.probability)}`}>{pct(l.probability, 0)}</span>,
    },
  ];

  return (
    <>
      <div className="results-head">
        <h2>
          {result.set > 1 && <span className="set-badge">Set {result.set}</span>}
          {parlays.length} parlay{parlays.length === 1 ? '' : 's'} · {longDate(result.date)}
          {result.target && <span className="target-chip">Target {formatRange(result.target)}</span>}
        </h2>
        <span className="muted small">
          {result.set > 1 ? 'Reshuffled from the strongest picks' : "The model's top picks"} · strongest parlay first ·
          no player or game bet is repeated across parlays
        </span>
      </div>
      {(shortParlays || shortLegs) && (
        <p className="notice">
          This slate only has {result.gameCount} game{result.gameCount === 1 ? '' : 's'}, so there weren&rsquo;t enough
          different picks for {requested.parlays} × {requested.legs}. Try fewer parlays or legs, or add more bet types.
        </p>
      )}

      {(tooLong > 0 || tooShort > 0) && (
        <p className="notice">
          {tooLong + tooShort} of {parlays.length} parlay{parlays.length === 1 ? '' : 's'} couldn&rsquo;t reach{' '}
          {formatRange(result.target)} with {requested.legs} legs, even on the{' '}
          {tooLong ? 'safest' : 'boldest'} lines; {tooLong + tooShort === 1 ? 'it shows' : 'they show'} the closest
          possible. {tooLong ? 'For shorter odds, try fewer legs.' : 'For longer odds, try more legs.'}
        </p>
      )}

      {parlays.map((legs, i) => (
        <ParlayCard key={i} number={i + 1} legs={legs} target={result.target} />
      ))}

      {alternates.length > 0 && (
        <Card title="Next best picks" right={<span className="muted small">Not used in any parlay above</span>} className="flush">
          <DataTable rows={alternates} columns={altCols} rowKey={(l) => l.id} />
        </Card>
      )}
    </>
  );
}

function ParlayCard({ number, legs, target }: { number: number; legs: Leg[]; target?: ParlayOptions['odds'] }) {
  const combined = legs.reduce((p, l) => p * l.probability, 1);
  const games = new Set(legs.map((l) => l.gameId)).size;
  const range = oddsWindow(target);
  const inRange = !range || (combined >= range.lo - 1e-9 && combined <= range.hi + 1e-9);
  const adjusted = legs.filter(isAdjusted).length;

  return (
    <section className="parlay-card" aria-label={`Parlay ${number}`}>
      <header className="parlay-head">
        <div className="parlay-title">
          <span className="parlay-num">Parlay {number}</span>
          <span className="muted small">
            {legs.length} legs · {games} game{games === 1 ? '' : 's'}
            {adjusted > 0 && ` · ${adjusted} line${adjusted === 1 ? '' : 's'} adjusted`}
          </span>
          {range &&
            (inRange ? (
              <span className="target-ok">✓ In your odds range</span>
            ) : (
              <span className="target-miss">Closest possible to {formatRange(target)}</span>
            ))}
        </div>
        <div className="parlay-stats">
          <div>
            <div className="label">Hit chance</div>
            {/* Parlays are long shots by nature, so the per-leg color scale doesn't apply here */}
            <div className="parlay-stat-value accent">{pct(combined, 1)}</div>
          </div>
          <div>
            <div className="label">Fair odds</div>
            <div className="parlay-stat-value">{americanOdds(combined)}</div>
          </div>
          <div>
            <div className="label">Decimal</div>
            <div className="parlay-stat-value">{decimalOdds(combined)}</div>
          </div>
        </div>
      </header>
      <div className="parlay-legs">
        {legs.map((l, i) => (
          <LegRow key={l.id} leg={l} index={i + 1} />
        ))}
      </div>
    </section>
  );
}

function LegRow({ leg, index }: { leg: Leg; index: number }) {
  const d = leg.detail;
  const tier = probTier(leg.probability);
  const statWord = leg.type === 'shots' ? 'shots' : leg.type;
  const oppWord = leg.type === 'shots' ? 'shots' : 'goals';
  const oppPct = d.opponentFactor != null ? Math.round((d.opponentFactor - 1) * 100) : null;

  // Supporting numbers as compact label/value blocks
  const facts: { label: string; value: string; tone?: string; hint?: string }[] = [];
  if (d.projected != null) facts.push({ label: 'Projected', value: dec(d.projected, 2), hint: `Projected ${leg.playerId ? statWord : 'total goals'} this game` });
  if (d.seasonAvg != null) facts.push({ label: 'Season', value: dec(d.seasonAvg, 2), hint: `Season average ${statWord} per game` });
  if (d.recentAvg != null) facts.push({ label: `Last ${d.recent?.length}`, value: dec(d.recentAvg, 2), hint: `Average ${statWord} per game over the last ${d.recent?.length} games` });
  if (oppPct != null)
    facts.push({
      label: `vs ${leg.opponent}`,
      value: oppPct === 0 ? 'Avg' : `${oppPct > 0 ? '+' : '−'}${Math.abs(oppPct)}%`,
      tone: oppPct > 0 ? 'tier-elite' : oppPct < 0 ? 'tier-below' : '',
      hint: `${leg.opponent} allows ${oppPct === 0 ? 'league-average' : `${Math.abs(oppPct)}% ${oppPct > 0 ? 'more' : 'fewer'}`} ${oppWord} than average`,
    });
  if (d.projectedScore)
    facts.push({
      label: `Score ${leg.home ? leg.opponent : leg.team}–${leg.home ? leg.team : leg.opponent}`,
      value: `${dec(d.projectedScore.away, 1)} – ${dec(d.projectedScore.home, 1)}`,
    });

  return (
    <article className="leg-row">
      <div className="leg-index">{index}</div>

      <header className="leg-head">
        <div className="leg-top">
          <span className={`bet-pill bet-${leg.type}`}>{BET_LABELS[leg.type]}</span>
          <span className="leg-game">
            <TeamLogo abbrev={leg.team} size={18} /> {leg.team} {leg.home ? 'vs' : '@'} {leg.opponent}
          </span>
          {isAdjusted(leg) && (
            <span className="adjusted-tag" title="Moved off the recommended line to fit your odds target">
              Adjusted for odds
            </span>
          )}
        </div>
        <div className="leg-title">
          {leg.playerId ? <Link to={`/player/${leg.playerId}`}>{leg.subject}</Link> : <Link to={`/game/${leg.gameId}`}>{leg.subject}</Link>}
          <span className="leg-pick" title={d.note}>
            {leg.pick}
          </span>
        </div>
      </header>

      {facts.length > 0 && (
        <div className="leg-facts">
          {facts.map((f) => (
            <div key={f.label} className="leg-fact" title={f.hint}>
              <span className="leg-fact-label">{f.label}</span>
              <span className={`leg-fact-value ${f.tone ?? ''}`}>{f.value}</span>
            </div>
          ))}
        </div>
      )}

      {d.ladder && d.ladder.length > 1 && (
        <div className="leg-section leg-lines">
          <span
            className="leg-section-label"
            title={`★ = recommended (the highest line with at least a ${Math.round(CONFIDENCE * 100)}% chance) · highlighted = the line this leg uses`}
          >
            Lines
          </span>
          <div className="ladder">
            {d.ladder.map((r) => (
              <span key={r.label} className={`ladder-step ${r.chosen ? 'chosen' : ''} ${r.recommended ? 'recommended' : ''}`}>
                {r.label} <strong className={`tier-${probTier(r.p)}`}>{pct(r.p, 0)}</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {d.recent && d.recent.length > 0 && (
        <div className="leg-section leg-recent">
          <span className="leg-section-label">Last {d.recent.length}</span>
          <div className="hit-strip" aria-label="Recent games">
            {[...d.recent].reverse().map((r) => (
              <span key={r.date} className={`hit-box ${r.hit ? 'hit' : 'miss'}`} title={`${r.date} vs ${r.opp}: ${r.value}`}>
                {r.value}
              </span>
            ))}
            {d.hitRate && (
              <span className="hit-count">
                {d.hitRate.hits}/{d.hitRate.games}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="leg-prob">
        <div className={`leg-prob-value tier-${tier}`}>{pct(leg.probability, 0)}</div>
        <div className="prob-bar">
          <div className={`prob-fill fill-${tier}`} style={{ width: `${leg.probability * 100}%` }} />
        </div>
        <div className="leg-fair">Fair {americanOdds(leg.probability)}</div>
      </div>
    </article>
  );
}
