/**
 * Parlay leg model.
 *
 * Every leg is a probability estimate built from public NHL stats. There are no sportsbook
 * odds or prop lines in the NHL API, so for each leg we score a ladder of common book lines and
 * recommend one (see recommend()), and "fair odds" come from our own probabilities. Treat output as an informed estimate, not a guarantee.
 *
 * Player props (goals / assists / points / shots):
 *   1. Season rate per game, shrunk toward the league average for the player's position group
 *      (so a 4-game hot streak doesn't look like a 60-goal pace).
 *   2. Blended with the last-10-games rate (recent form).
 *   3. Scaled by how much the opponent allows vs league average, and by home ice.
 *   4. Converted to P(stat >= threshold) with a Poisson model.
 *   5. Blended with the player's actual hit rate on that line over his last 10 games.
 *
 * Team props (moneyline / total):
 *   Each team's expected goals = league avg x attack strength x opponent defensive weakness
 *   x home ice, with attack/defense blending season and last-10 form. A Poisson score grid
 *   gives regulation outcomes; ties go to OT/shootout (home wins ~52%, and the total gets +1).
 */
import type { SkaterGameRow } from '../api/nhl';
import type { Game, SkaterRow } from '../api/types';
import type { TeamRow } from '../api/queries';
import type { Tier } from './tiers';

export type PropType = 'goals' | 'assists' | 'points' | 'shots';
export type BetType = PropType | 'moneyline' | 'total';

export const BET_LABELS: Record<BetType, string> = {
  moneyline: 'Moneyline',
  total: 'Over / Under',
  goals: 'Goals',
  assists: 'Assists',
  points: 'Points',
  shots: 'Shots on goal',
};

const SINGULAR: Record<PropType, string> = { points: 'point', goals: 'goal', assists: 'assist', shots: 'shot' };

/** Player prop pick text: "2+ shots", "1+ point" (a book's "over 1.5" = 2 or more). */
export const propPick = (k: number, t: PropType) => `${k}+ ${k === 1 ? SINGULAR[t] : t}`;

/** Lines scored for each bet type (the lines sportsbooks commonly offer). */
export const LADDERS: Record<PropType | 'total', number[]> = {
  points: [0.5, 1.5, 2.5],
  goals: [0.5, 1.5],
  assists: [0.5, 1.5],
  shots: [1.5, 2.5, 3.5, 4.5, 5.5],
  total: [4.5, 5.5, 6.5, 7.5],
};

/** A line is "recommended" if the model gives it at least this chance of hitting. */
export const CONFIDENCE = 0.65;

/**
 * Picks the recommended option from a line ladder: the most ambitious line that still clears
 * the confidence bar (the lowest probability that is still >= CONFIDENCE). If no line clears
 * the bar, falls back to the safest line so the player can still appear (ranked lower).
 */
export function recommend<T extends { p: number }>(options: T[]): T {
  const confident = options.filter((o) => o.p >= CONFIDENCE);
  if (confident.length) return confident.reduce((a, b) => (b.p < a.p ? b : a));
  return options.reduce((a, b) => (b.p > a.p ? b : a));
}

export interface ParlayOptions {
  /** Legs in each parlay */
  legs: number;
  /** How many separate parlays to build */
  parlays: number;
  types: BetType[];
  minGames: number;
  /**
   * Optional target for each parlay's fair odds, in American odds (250 = +250, -150 = -150).
   * Legs are re-lined to land inside it (see tuneToOdds).
   */
  odds?: { min?: number; max?: number };
}

export interface Leg {
  id: string;
  type: BetType;
  gameId: number;
  /** e.g. "Connor McDavid" or "COL @ BOS" */
  subject: string;
  /** e.g. "2+ shots", "1+ point", "Over 5.5 goals" (game totals) */
  pick: string;
  probability: number;
  team: string;
  opponent: string;
  home: boolean;
  playerId?: number;
  /** Supporting numbers shown in the UI */
  detail: {
    projected?: number;
    seasonAvg?: number;
    recentAvg?: number;
    opponentFactor?: number;
    /** last N game values, most recent first, and whether each hit the line */
    recent?: { value: number; hit: boolean; date: string; opp: string }[];
    hitRate?: { hits: number; games: number };
    projectedScore?: { home: number; away: number };
    note?: string;
    /** Every line that was scored, with the recommended one marked */
    /** Every line that was scored: `chosen` = the line this leg uses, `recommended` = the model's pick */
    ladder?: { label: string; p: number; chosen: boolean; recommended: boolean }[];
  };
  /** Every line option for this pick, safest first; the odds tuner swaps between them */
  variants?: Leg[];
  /** Index of the model's recommended line within `variants` */
  recommendedIndex?: number;
  /** How big a departure this line is from the recommended one (0 = recommended); used by tuneToOdds */
  adjustCost?: number;
}

/** True when a leg was moved off the model's recommended line (to hit an odds target). */
export const isAdjusted = (l: Leg) => l.variants != null && l.variants.indexOf(l) !== l.recommendedIndex;

/**
 * Links a set of line options together and returns the recommended one (the candidate).
 * `cost` says how far each option is from the recommendation. The default is squared ladder
 * steps, so the tuner prefers nudging two legs one line each over moving one leg two lines.
 */
function withVariants(
  variants: Leg[],
  recommendedIndex: number,
  cost: (i: number) => number = (i) => (i - recommendedIndex) ** 2,
): Leg {
  variants.forEach((v, i) => {
    v.variants = variants;
    v.recommendedIndex = recommendedIndex;
    v.adjustCost = cost(i);
  });
  return variants[recommendedIndex];
}

// ---------- probability helpers ----------

function poissonPmf(lambda: number, k: number): number {
  let p = Math.exp(-lambda);
  for (let i = 1; i <= k; i++) p *= lambda / i;
  return p;
}

/** P(X >= k) for X ~ Poisson(lambda) */
export function poissonAtLeast(lambda: number, k: number): number {
  if (k <= 0) return 1;
  let cdf = 0;
  for (let i = 0; i < k; i++) cdf += poissonPmf(lambda, i);
  return Math.max(0, Math.min(1, 1 - cdf));
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** American odds for a probability (the "fair" price with no bookmaker margin). */
export function americanOdds(p: number): string {
  if (p <= 0 || p >= 1) return '—';
  return p >= 0.5 ? `${Math.round((-100 * p) / (1 - p))}` : `+${Math.round((100 * (1 - p)) / p)}`;
}

/** Color tier for a hit probability. */
export function probTier(p: number): Tier {
  if (p >= 0.7) return 'elite';
  if (p >= 0.6) return 'good';
  if (p >= 0.5) return 'avg';
  if (p >= 0.4) return 'below';
  return 'poor';
}

/** Implied probability of American odds: +250 -> 0.286, -150 -> 0.6 */
export function americanToProb(odds: number): number {
  return odds >= 0 ? 100 / (odds + 100) : -odds / (-odds + 100);
}

export const formatAmerican = (odds: number) => (odds > 0 ? `+${odds}` : String(odds));

/**
 * Converts an optional American-odds range into a probability window. Longer odds mean a
 * lower probability, so the "min" odds bound the probability from above and "max" from below.
 */
export function oddsWindow(odds?: ParlayOptions['odds']): { lo: number; hi: number } | undefined {
  if (!odds || (odds.min == null && odds.max == null)) return undefined;
  let hi = odds.min != null ? americanToProb(odds.min) : 1;
  let lo = odds.max != null ? americanToProb(odds.max) : 0;
  if (lo > hi) [lo, hi] = [hi, lo]; // entered backwards
  return { lo, hi };
}

export const decimalOdds = (p: number) => (p > 0 ? (1 / p).toFixed(2) : '—');

// ---------- inputs ----------

export interface SlateContext {
  games: Game[];
  teams: TeamRow[];
  skaters: SkaterRow[];
  recentGames: SkaterGameRow[];
  /** Slate date (YYYY-MM-DD), used to drop players who haven't played lately (injured/scratched) */
  date: string;
}

const RECENT_N = 10;
const HOME_ICE = 1.03;
const PRIOR_GAMES = 6; // strength of the shrink-toward-average prior

const statOfRow = (r: SkaterGameRow, t: PropType) => r[t];
const seasonTotal = (s: SkaterRow, t: PropType) => s[t];

const daysBetween = (a: string, b: string) =>
  Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86_400_000);

// ---------- team model ----------

export function leagueAverages(teams: TeamRow[]) {
  return {
    gf: mean(teams.map((t) => t.goalsForPerGame ?? t.goalFor / Math.max(1, t.gamesPlayed))),
    sa: mean(teams.map((t) => t.shotsAgainstPerGame ?? 30)),
  };
}

/**
 * How far team ratings are pulled back toward league average. Raw attack x defense ratings
 * compound extremes (a strong team vs a weak one looks like an 80% lock); the NHL is high-parity,
 * so we keep only part of each team's deviation from average.
 */
const TEAM_REGRESSION = 0.55;

function teamRates(t: TeamRow, lgGf?: number) {
  const gp = Math.max(1, t.gamesPlayed);
  const l10 = Math.max(1, t.l10GamesPlayed ?? 10);
  const gfSeason = t.goalFor / gp;
  const gaSeason = t.goalAgainst / gp;
  const gfRecent = t.l10GoalsFor != null ? t.l10GoalsFor / l10 : gfSeason;
  const gaRecent = t.l10GoalsAgainst != null ? t.l10GoalsAgainst / l10 : gaSeason;
  const gf = 0.7 * gfSeason + 0.3 * gfRecent;
  const ga = 0.7 * gaSeason + 0.3 * gaRecent;
  if (lgGf == null) return { gf, ga };
  return { gf: lgGf + (gf - lgGf) * TEAM_REGRESSION, ga: lgGf + (ga - lgGf) * TEAM_REGRESSION };
}

/** Expected goals for each side and the full regulation score grid. */
export function projectGame(home: TeamRow, away: TeamRow, lgGf: number) {
  const h = teamRates(home, lgGf);
  const a = teamRates(away, lgGf);
  const lh = lgGf * (h.gf / lgGf) * (a.ga / lgGf) * HOME_ICE;
  const la = (lgGf * (a.gf / lgGf) * (h.ga / lgGf)) / HOME_ICE;
  const MAX = 12;
  let pHome = 0;
  let pAway = 0;
  let pTie = 0;
  const totals = new Map<number, number>(); // final total incl. the OT/SO deciding goal
  for (let i = 0; i <= MAX; i++) {
    for (let j = 0; j <= MAX; j++) {
      const p = poissonPmf(lh, i) * poissonPmf(la, j);
      if (i > j) pHome += p;
      else if (j > i) pAway += p;
      else pTie += p;
      const t = i + j + (i === j ? 1 : 0);
      totals.set(t, (totals.get(t) ?? 0) + p);
    }
  }
  return { lh, la, pHomeWin: pHome + pTie * 0.52, pAwayWin: pAway + pTie * 0.48, totals };
}

// ---------- candidate generation ----------

export function buildCandidates(ctx: SlateContext, opts: ParlayOptions): Leg[] {
  const teamMap = new Map(ctx.teams.map((t) => [t.abbrev, t]));
  const lg = leagueAverages(ctx.teams);
  const legs: Leg[] = [];
  const wantProps = opts.types.filter((t): t is PropType => ['goals', 'assists', 'points', 'shots'].includes(t));

  // Position-group league averages per game (prior for shrinkage)
  const pool = ctx.skaters.filter((s) => s.gamesPlayed >= 5);
  const priors = new Map<string, number>();
  for (const grp of ['F', 'D'] as const) {
    const g = pool.filter((s) => (grp === 'D' ? s.positionCode === 'D' : s.positionCode !== 'D'));
    for (const t of ['goals', 'assists', 'points', 'shots'] as PropType[]) {
      const totGp = g.reduce((a, s) => a + s.gamesPlayed, 0) || 1;
      priors.set(`${grp}:${t}`, g.reduce((a, s) => a + seasonTotal(s, t), 0) / totGp);
    }
  }

  // Recent game rows grouped by player, most recent first
  const byPlayer = new Map<number, SkaterGameRow[]>();
  for (const r of ctx.recentGames) {
    const arr = byPlayer.get(r.playerId) ?? [];
    arr.push(r);
    byPlayer.set(r.playerId, arr);
  }
  for (const arr of byPlayer.values()) arr.sort((a, b) => b.gameDate.localeCompare(a.gameDate));


  for (const game of ctx.games) {
    const homeAb = game.homeTeam.abbrev;
    const awayAb = game.awayTeam.abbrev;
    const home = teamMap.get(homeAb);
    const away = teamMap.get(awayAb);
    if (!home || !away) continue;
    const proj = projectGame(home, away, lg.gf);
    const label = `${awayAb} @ ${homeAb}`;

    if (opts.types.includes('moneyline')) {
      const homeFav = proj.pHomeWin >= proj.pAwayWin;
      const mk = (homeSide: boolean, favorite: boolean): Leg => ({
        id: `ml-${game.id}`,
        type: 'moneyline',
        gameId: game.id,
        subject: label,
        pick: `${homeSide ? homeAb : awayAb} to win`,
        probability: homeSide ? proj.pHomeWin : proj.pAwayWin,
        team: homeSide ? homeAb : awayAb,
        opponent: homeSide ? awayAb : homeAb,
        home: homeSide,
        detail: {
          projectedScore: { home: proj.lh, away: proj.la },
          note: favorite ? 'Includes overtime and shootout' : 'Underdog · includes overtime and shootout',
        },
      });
      // Favorite is recommended. Taking the underdog bets against our own pick, so it's a last
      // resort for long-odds targets (costlier than moving two prop lines two steps each).
      legs.push(withVariants([mk(homeFav, true), mk(!homeFav, false)], 0, (i) => (i === 0 ? 0 : 9)));
    }

    if (opts.types.includes('total')) {
      const pOverAt = (line: number) => {
        let p = 0;
        for (const [t, q] of proj.totals) if (t > line) p += q;
        return p;
      };
      // Score over AND under at every line, then recommend one.
      const options = LADDERS.total.flatMap((line) => {
        const over = pOverAt(line);
        return [
          { side: 'Over' as const, line, p: over },
          { side: 'Under' as const, line, p: 1 - over },
        ];
      });
      const best = recommend(options);
      const sorted = [...options].sort((x, y) => y.p - x.p); // safest first
      const variants = sorted.map(
        (o): Leg => ({
          id: `tot-${game.id}`,
          type: 'total',
          gameId: game.id,
          subject: label,
          pick: `${o.side} ${o.line} goals`,
          probability: o.p,
          team: homeAb,
          opponent: awayAb,
          home: true,
          detail: {
            projected: proj.lh + proj.la,
            projectedScore: { home: proj.lh, away: proj.la },
            note: 'Total includes the OT/shootout deciding goal',
            ladder: options
              .filter((x) => x.side === o.side)
              .map((x) => ({
                label: `${x.side === 'Over' ? 'O' : 'U'} ${x.line}`,
                p: x.p,
                chosen: x === o,
                recommended: x === best,
              })),
          },
        }),
      );
      // Moving along the same side (O5.5 -> O6.5) is a normal step; switching sides is a bigger change.
      const lineStep = (o: (typeof sorted)[number]) => LADDERS.total.indexOf(o.line) - LADDERS.total.indexOf(best.line);
      legs.push(
        withVariants(variants, sorted.indexOf(best), (i) => (sorted[i].side === best.side ? 0 : 4) + lineStep(sorted[i]) ** 2),
      );
    }

    if (wantProps.length === 0) continue;

    for (const side of [
      { team: home, ab: homeAb, opp: away, oppAb: awayAb, isHome: true },
      { team: away, ab: awayAb, opp: home, oppAb: homeAb, isHome: false },
    ]) {
      const roster = ctx.skaters.filter((s) => s.teamAbbrevs.split(',').at(-1) === side.ab && s.gamesPlayed >= opts.minGames);
      const oppGa = teamRates(side.opp, lg.gf).ga;
      const oppSa = side.opp.shotsAgainstPerGame ?? lg.sa;

      for (const s of roster) {
        const recent = (byPlayer.get(s.playerId) ?? []).slice(0, RECENT_N);
        // Skip players who haven't dressed recently (injured, scratched, sent down)
        if (recent.length === 0 || daysBetween(recent[0].gameDate, ctx.date) > 8) continue;
        // Skip fringe minutes: under ~11 min/game recently
        if (mean(recent.map((r) => r.timeOnIcePerGame)) < 660) continue;

        const grp = s.positionCode === 'D' ? 'D' : 'F';
        for (const t of wantProps) {
          const prior = priors.get(`${grp}:${t}`) ?? 0;
          const seasonRate = (seasonTotal(s, t) + prior * PRIOR_GAMES) / (s.gamesPlayed + PRIOR_GAMES);
          const recentVals = recent.map((r) => statOfRow(r, t));
          const recentRate = mean(recentVals);
          const base = recent.length >= 3 ? 0.6 * seasonRate + 0.4 * recentRate : seasonRate;

          const oppFactor = clamp(t === 'shots' ? oppSa / lg.sa : oppGa / lg.gf, 0.8, 1.2);
          const lambda = base * oppFactor * (side.isHome ? HOME_ICE : 1 / HOME_ICE);

          // Score every line on the ladder, then recommend one.
          const options = LADDERS[t].map((line) => {
            const k = Math.floor(line) + 1; // "over 2.5" means >= 3
            const pModel = poissonAtLeast(lambda, k);
            const hits = recentVals.filter((v) => v >= k).length;
            const pHist = (hits + 1) / (recent.length + 2); // Laplace-smoothed hit rate
            const p = recent.length >= 5 ? 0.7 * pModel + 0.3 * pHist : pModel;
            return { line, k, p, hits };
          });
          const best = recommend(options);

          // One leg per line (ladder order = safest first)
          const variants = options.map(
            (o): Leg => ({
              id: `${t}-${s.playerId}`,
              type: t,
              gameId: game.id,
              subject: s.skaterFullName,
              pick: propPick(o.k, t),
              probability: o.p,
              team: side.ab,
              opponent: side.oppAb,
              home: side.isHome,
              playerId: s.playerId,
              detail: {
                projected: lambda,
                seasonAvg: seasonTotal(s, t) / Math.max(1, s.gamesPlayed),
                recentAvg: recent.length ? recentRate : undefined,
                opponentFactor: oppFactor,
                recent: recent.map((r) => ({
                  value: statOfRow(r, t),
                  hit: statOfRow(r, t) >= o.k,
                  date: r.gameDate,
                  opp: r.opponentTeamAbbrev,
                })),
                hitRate: { hits: o.hits, games: recent.length },
                ladder: options.map((x) => ({ label: `${x.k}+`, p: x.p, chosen: x === o, recommended: x === best })),
              },
            }),
          );
          legs.push(withVariants(variants, options.indexOf(best)));
        }
      }
    }
  }
  return legs.sort((a, b) => b.probability - a.probability);
}

const LOG_STEP = 0.01; // resolution of the search over combined log-probability

/**
 * Re-lines a parlay so its combined probability lands inside `target` (from oddsWindow).
 *
 * Each leg can use any of its line variants. A small dynamic program over combined
 * log-probability finds, for every reachable hit chance, the combination with the smallest total
 * departure from the recommended lines (see adjustCost). We then take the in-range combination
 * with the smallest departure (ties: closest to the middle of the range). If nothing reaches the
 * range, we return the closest combination.
 */
export function tuneToOdds(legs: Leg[], target: { lo: number; hi: number }): Leg[] {
  const options = legs.map((l) => l.variants ?? [l]);

  type State = { logp: number; cost: number; picks: number[] };
  let states = new Map<number, State>([[0, { logp: 0, cost: 0, picks: [] }]]);
  options.forEach((vs) => {
    const next = new Map<number, State>();
    for (const st of states.values()) {
      vs.forEach((v, j) => {
        const logp = st.logp + Math.log(Math.max(v.probability, 1e-6));
        const cost = st.cost + (v.adjustCost ?? 0);
        const key = Math.round(logp / LOG_STEP);
        const cur = next.get(key);
        if (!cur || cost < cur.cost) next.set(key, { logp, cost, picks: [...st.picks, j] });
      });
    }
    states = next;
  });

  const lo = target.lo > 0 ? Math.log(target.lo) : -Infinity;
  const hi = Math.log(target.hi);
  const aim = Number.isFinite(lo) && target.hi < 1 ? (lo + hi) / 2 : Number.isFinite(lo) ? lo : hi;
  const miss = (x: number) => (x > hi ? x - hi : x < lo ? lo - x : 0);

  let best: State | undefined;
  for (const st of states.values()) {
    if (!best) {
      best = st;
      continue;
    }
    const dm = miss(st.logp) - miss(best.logp);
    if (dm < -1e-9 || (Math.abs(dm) <= 1e-9 && (st.cost < best.cost || (st.cost === best.cost && Math.abs(st.logp - aim) < Math.abs(best.logp - aim))))) {
      best = st;
    }
  }
  return legs.map((_, i) => options[i][best!.picks[i]]);
}

/** Randomness for "generate again": draw among strong legs instead of always the single best. */
export interface ShuffleOptions {
  rng: () => number;
  /** Leg ids from the previous set; they're down-weighted so the new set looks different */
  avoid: Set<string>;
}

const SHUFFLE_POOL = 6; // draw from the top N eligible legs
const SHUFFLE_SHARPNESS = 6; // weight = p^6, so stronger legs are still strongly preferred
const REPEAT_PENALTY = 0.3; // weight multiplier for legs shown in the previous set

function pickLeg(eligible: Leg[], shuffle?: ShuffleOptions): Leg | undefined {
  if (!shuffle || eligible.length <= 1) return eligible[0];
  const pool = eligible.slice(0, SHUFFLE_POOL);
  const weights = pool.map(
    (l) => Math.pow(l.probability, SHUFFLE_SHARPNESS) * (shuffle.avoid.has(l.id) ? REPEAT_PENALTY : 1),
  );
  let r = shuffle.rng() * weights.reduce((x, y) => x + y, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/**
 * Builds `opts.parlays` separate parlays of `opts.legs` legs each.
 *
 * Without `shuffle`, parlays are filled greedily from the probability-sorted candidates (the
 * model's top picks). With `shuffle`, each slot is drawn from the strongest few eligible legs,
 * weighted toward higher probability and away from legs in the previous set. Rules either way:
 *  - No sharing across parlays: a player, or a game's moneyline/total, is used at most once in
 *    total, so the parlays are genuinely different (and one bad game can't sink all of them).
 *  - Each parlay starts with a leg of every selected bet type, then fills by probability.
 *  - Legs within a parlay are spread across games (same-game legs are correlated). If the slate
 *    has fewer games than legs, the per-game cap rises just enough to fit.
 *  - With an odds target, each finished parlay is re-lined to land in it (tuneToOdds).
 */
export function buildParlays(
  candidates: Leg[],
  opts: ParlayOptions,
  gameCount: number,
  shuffle?: ShuffleOptions,
): Leg[][] {
  const maxPerGame = Math.max(1, Math.ceil(opts.legs / Math.max(1, gameCount)));
  const target = oddsWindow(opts.odds);
  const usedPlayers = new Set<number>();
  const usedTeamLegs = new Set<string>(); // "${type}-${gameId}" for moneyline / total
  const parlays: Leg[][] = [];

  for (let n = 0; n < opts.parlays; n++) {
    const chosen: Leg[] = [];
    const perGame = new Map<number, number>();

    const canTake = (l: Leg) => {
      if ((perGame.get(l.gameId) ?? 0) >= maxPerGame) return false;
      if (l.playerId != null) return !usedPlayers.has(l.playerId);
      return !usedTeamLegs.has(`${l.type}-${l.gameId}`);
    };
    const take = (l: Leg) => {
      chosen.push(l);
      perGame.set(l.gameId, (perGame.get(l.gameId) ?? 0) + 1);
      if (l.playerId != null) usedPlayers.add(l.playerId);
      else usedTeamLegs.add(`${l.type}-${l.gameId}`);
    };

    for (const t of opts.types) {
      if (chosen.length >= opts.legs) break;
      const leg = pickLeg(candidates.filter((l) => l.type === t && canTake(l)), shuffle);
      if (leg) take(leg);
    }
    while (chosen.length < opts.legs) {
      const leg = pickLeg(candidates.filter(canTake), shuffle);
      if (!leg) break;
      take(leg);
    }
    if (chosen.length === 0) break; // nothing left on the slate
    const final = target ? tuneToOdds(chosen, target) : chosen;
    parlays.push(final.sort((a, b) => b.probability - a.probability));
  }
  // Greedy filling can leave a later parlay slightly stronger (an early pick may block a better
  // leg from the same game), so rank the finished parlays: Parlay 1 is always the most likely.
  const hitChance = (p: Leg[]) => p.reduce((acc, l) => acc * l.probability, 1);
  return parlays.sort((a, b) => hitChance(b) - hitChance(a));
}
