import type {
  Boxscore,
  GameLanding,
  RightRail,
  ClubSchedule,
  Game,
  GoalieRow,
  PlayerLanding,
  Roster,
  ScheduleResponse,
  SkaterRow,
  Standing,
  TeamSummary,
} from './types';

// Proxied paths (see vite.config.ts) — the NHL APIs don't allow browser CORS.
const WEB = '/nhl-web';
const STATS = '/nhl-stats';

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Request failed (${res.status}): ${url}`);
  return res.json() as Promise<T>;
}

/** NHL season id for a date, e.g. 20262027. Seasons roll over in September. */
export function seasonIdFor(date = new Date()): number {
  const y = date.getFullYear();
  const start = date.getMonth() >= 8 ? y : y - 1;
  return start * 10000 + start + 1;
}

export function previousSeasons(count: number, from = seasonIdFor()): number[] {
  const startYear = Math.floor(from / 10000);
  return Array.from({ length: count }, (_, i) => {
    const s = startYear - i;
    return s * 10000 + s + 1;
  });
}

export function formatSeason(id: number): string {
  const s = String(id);
  return `${s.slice(0, 4)}-${s.slice(6, 8)}`;
}

// ---------- api-web.nhle.com ----------

/** Local date as YYYY-MM-DD. (`/now` endpoints redirect off-proxy, so we always pass explicit dates.) */
export function isoDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const getSchedule = (date = isoDate()) => get<ScheduleResponse>(`${WEB}/schedule/${date}`);

export const getStandings = (date = isoDate()) =>
  get<{ standings: Standing[] }>(`${WEB}/standings/${date}`).then((r) => r.standings);

export const getRoster = (abbrev: string, season = seasonIdFor()) =>
  get<Roster>(`${WEB}/roster/${abbrev}/${season}`);

export const getPlayer = (id: number | string) => get<PlayerLanding>(`${WEB}/player/${id}/landing`);

export const getClubSchedule = (abbrev: string, season = seasonIdFor()) =>
  get<ClubSchedule>(`${WEB}/club-schedule-season/${abbrev}/${season}`);

// ---------- api.nhle.com/stats (filterable) ----------

/**
 * The stats API returns at most 100 rows per page, so fetch every page in parallel.
 *
 * Pages MUST use a stable sort: without one the API's row order shifts between requests, and
 * paging through all skaters returned 6 duplicated players and 6 missing ones (duplicate ids
 * also made sorted tables show the wrong row). We sort by the row's unique key and de-duplicate
 * on it as a safety net.
 */
async function getAllPages<T>(report: string, cayenneExp: string, extraParams = ''): Promise<T[]> {
  const entity = report.startsWith('team') ? 'teamId' : 'playerId';
  const keys = extraParams.includes('isGame=true') ? [entity, 'gameId'] : [entity];
  const sort = encodeURIComponent(JSON.stringify(keys.map((property) => ({ property, direction: 'ASC' }))));
  const base = `${STATS}/${report}?cayenneExp=${encodeURIComponent(cayenneExp)}&limit=100&sort=${sort}${extraParams}`;
  const first = await get<{ data: T[]; total: number }>(`${base}&start=0`);
  const pages = Math.ceil(first.total / 100);
  const rest = await mapLimit(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) => (i + 1) * 100),
    6, // be polite to the API: at most 6 page requests in flight
    (start) => get<{ data: T[] }>(`${base}&start=${start}`).then((r) => r.data),
  );
  const seen = new Set<string>();
  return first.data.concat(...rest).filter((row) => {
    const id = keys.map((k) => (row as Record<string, unknown>)[k]).join(':');
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Like Promise.all(items.map(fn)) but with at most `limit` calls running at once. */
async function mapLimit<I, O>(items: I[], limit: number, fn: (item: I) => Promise<O>): Promise<O[]> {
  const out = new Array<O>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const seasonExp = (season: number, gameType: number) =>
  `seasonId=${season} and gameTypeId=${gameType}`;

export async function getSkaters(season = seasonIdFor(), gameType = 2): Promise<SkaterRow[]> {
  const exp = seasonExp(season, gameType);
  const [summary, realtime, faceoffs] = await Promise.all([
    getAllPages<SkaterRow>('skater/summary', exp),
    getAllPages<{ playerId: number; hits: number; blockedShots: number; takeaways: number; giveaways: number }>(
      'skater/realtime',
      exp,
    ).catch(() => []),
    getAllPages<{ playerId: number; totalFaceoffs: number }>('skater/faceoffwins', exp).catch(() => []),
  ]);
  const rt = new Map(realtime.map((r) => [r.playerId, r]));
  const fo = new Map(faceoffs.map((f) => [f.playerId, f.totalFaceoffs]));
  return summary.map((s) => {
    const r = rt.get(s.playerId);
    const totalFaceoffs = fo.get(s.playerId);
    return {
      ...s,
      ...(r && { hits: r.hits, blockedShots: r.blockedShots, takeaways: r.takeaways, giveaways: r.giveaways }),
      // A FO% from a handful of draws (e.g. 1-for-1 = 100%) is noise; hide it below the threshold.
      faceoffWinPct: totalFaceoffs != null && totalFaceoffs < MIN_FACEOFFS ? null : s.faceoffWinPct,
    };
  });
}

const MIN_FACEOFFS = 50;

/** One skater's line from a single game (stats API, isGame=true). */
export interface SkaterGameRow {
  playerId: number;
  skaterFullName: string;
  positionCode: string;
  teamAbbrev: string;
  opponentTeamAbbrev: string;
  homeRoad: 'H' | 'R';
  gameId: number;
  gameDate: string;
  goals: number;
  assists: number;
  points: number;
  shots: number;
  timeOnIcePerGame: number;
}

/** Every game line since `sinceDate` for all skaters on the given teams (regular season). */
export function getRecentSkaterGames(teams: string[], sinceDate: string, season = seasonIdFor()) {
  if (teams.length === 0) return Promise.resolve([] as SkaterGameRow[]);
  const list = teams.map((t) => `"${t}"`).join(',');
  return getAllPages<SkaterGameRow>(
    'skater/summary',
    `${seasonExp(season, 2)} and teamAbbrev in (${list}) and gameDate>="${sinceDate}"`,
    '&isAggregate=false&isGame=true',
  );
}

export const getGoalies = (season = seasonIdFor(), gameType = 2) =>
  getAllPages<GoalieRow>('goalie/summary', seasonExp(season, gameType));

export const getTeamSummaries = (season = seasonIdFor(), gameType = 2) =>
  getAllPages<TeamSummary>('team/summary', seasonExp(season, gameType));

// ---------- Head-to-head ----------

/** A head-to-head game, with shots on goal attached when the stats API has them. */
export type H2HGame = Game & { awaySog?: number; homeSog?: number };

export interface H2HSide {
  wins: number;
  losses: number;
  otLosses: number;
  goals: number;
  shots: number;
}

export interface HeadToHead {
  games: H2HGame[];
  /** Number of games that have shot data (averages divide by this, not games.length) */
  gamesWithShots: number;
  /** record from teamA's perspective */
  teamA: H2HSide;
  teamB: H2HSide;
}

export const isFinal = (g: Game) => g.gameState === 'OFF' || g.gameState === 'FINAL';

/**
 * Shots on goal for a set of games, keyed by gameId then team abbrev.
 * One stats-API call returns a row per team per game, so this is cheap.
 */
async function getGameShots(gameIds: number[]): Promise<Map<number, Record<string, number>>> {
  const out = new Map<number, Record<string, number>>();
  if (gameIds.length === 0) return out;
  const rows = await getAllPages<{ gameId: number; opponentTeamAbbrev: string; shotsForPerGame: number }>(
    'team/summary',
    `gameId in (${gameIds.join(',')})`,
    '&isAggregate=false&isGame=true',
  );
  for (const r of rows) {
    // Each row is one team's line; we know its opponent, so record shots *against* that opponent
    // under a "vs:" key and resolve it to the team itself below.
    const rec = out.get(r.gameId) ?? {};
    rec[`vs:${r.opponentTeamAbbrev}`] = r.shotsForPerGame;
    out.set(r.gameId, rec);
  }
  return out;
}

/**
 * Head-to-head history between two clubs over the last `seasons` seasons
 * (regular season + playoffs). Built from teamA's season schedules.
 */
export async function getHeadToHead(teamA: string, teamB: string, seasons = 5): Promise<HeadToHead> {
  const schedules = await Promise.all(
    previousSeasons(seasons).map((s) => getClubSchedule(teamA, s).catch(() => null)),
  );
  const seen = new Set<number>();
  const games: H2HGame[] = [];
  for (const sched of schedules) {
    for (const g of sched?.games ?? []) {
      const opp = g.homeTeam.abbrev === teamA ? g.awayTeam.abbrev : g.homeTeam.abbrev;
      if (opp !== teamB || !isFinal(g) || g.gameType === 1 || seen.has(g.id)) continue;
      seen.add(g.id);
      games.push({ ...g });
    }
  }
  games.sort((a, b) => b.startTimeUTC.localeCompare(a.startTimeUTC));

  // Shots are a nice-to-have: if the stats API fails, still return the record.
  const shots = await getGameShots(games.map((g) => g.id)).catch(() => new Map<number, Record<string, number>>());

  const a: H2HSide = { wins: 0, losses: 0, otLosses: 0, goals: 0, shots: 0 };
  const b: H2HSide = { wins: 0, losses: 0, otLosses: 0, goals: 0, shots: 0 };
  let gamesWithShots = 0;
  for (const g of games) {
    const sog = shots.get(g.id);
    // The away team's shots are on the row whose opponent is the home team, and vice versa.
    const awaySog = sog?.[`vs:${g.homeTeam.abbrev}`];
    const homeSog = sog?.[`vs:${g.awayTeam.abbrev}`];
    if (awaySog != null && homeSog != null) {
      g.awaySog = awaySog;
      g.homeSog = homeSog;
      gamesWithShots++;
    }

    const aIsHome = g.homeTeam.abbrev === teamA;
    const aScore = (aIsHome ? g.homeTeam.score : g.awayTeam.score) ?? 0;
    const bScore = (aIsHome ? g.awayTeam.score : g.homeTeam.score) ?? 0;
    a.goals += aScore;
    b.goals += bScore;
    if (g.awaySog != null && g.homeSog != null) {
      a.shots += aIsHome ? g.homeSog : g.awaySog;
      b.shots += aIsHome ? g.awaySog : g.homeSog;
    }
    const extra = g.gameOutcome?.lastPeriodType !== 'REG' && g.gameType === 2;
    if (aScore > bScore) {
      a.wins++;
      if (extra) b.otLosses++;
      else b.losses++;
    } else {
      b.wins++;
      if (extra) a.otLosses++;
      else a.losses++;
    }
  }
  return { games, gamesWithShots, teamA: a, teamB: b };
}

/** Game header + summary (scoring, penalties, three stars, shootout). */
export const getGame = (id: number | string) => get<GameLanding>(`${WEB}/gamecenter/${id}/landing`);

/** Every player's line for one game. */
export const getBoxscore = (id: number | string) => get<Boxscore>(`${WEB}/gamecenter/${id}/boxscore`);

/** Linescore (goals/shots by period) and team game stats. */
export const getRightRail = (id: number | string) => get<RightRail>(`${WEB}/gamecenter/${id}/right-rail`);
