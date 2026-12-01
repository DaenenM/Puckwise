import { useQuery } from '@tanstack/react-query';
import {
  getClubSchedule,
  getBoxscore,
  getGame,
  getRightRail,
  getGoalies,
  getHeadToHead,
  getPlayer,
  getRoster,
  getSchedule,
  getSkaters,
  getStandings,
  getTeamSummaries,
  seasonIdFor,
} from './nhl';
import type { Standing, TeamSummary } from './types';

const MIN = 60_000;

/** Poll every 30s while a game is in progress; stop once it's final. */
const LIVE_POLL = 30_000;
const isLiveState = (state?: string) => state === 'LIVE' || state === 'CRIT';

export const useSchedule = (date?: string) =>
  useQuery({
    queryKey: ['schedule', date],
    queryFn: () => getSchedule(date),
    staleTime: MIN,
    // keep scores on the games list fresh while anything is live
    refetchInterval: (q) =>
      q.state.data?.gameWeek.some((d) => d.games.some((g) => isLiveState(g.gameState))) ? 60_000 : false,
  });

export const useStandings = () =>
  useQuery({ queryKey: ['standings'], queryFn: () => getStandings(), staleTime: 10 * MIN });

export const useSkaters = (season = seasonIdFor(), gameType = 2) =>
  useQuery({ queryKey: ['skaters', season, gameType], queryFn: () => getSkaters(season, gameType), staleTime: 10 * MIN });

export const useGoalies = (season = seasonIdFor(), gameType = 2) =>
  useQuery({ queryKey: ['goalies', season, gameType], queryFn: () => getGoalies(season, gameType), staleTime: 10 * MIN });

export const usePlayer = (id: string) =>
  useQuery({ queryKey: ['player', id], queryFn: () => getPlayer(id), staleTime: 10 * MIN });

export const useRoster = (abbrev: string) =>
  useQuery({ queryKey: ['roster', abbrev], queryFn: () => getRoster(abbrev), staleTime: 60 * MIN });

export const useClubSchedule = (abbrev: string) =>
  useQuery({ queryKey: ['club-schedule', abbrev], queryFn: () => getClubSchedule(abbrev), staleTime: 5 * MIN });

export const useGame = (id: string) =>
  useQuery({
    queryKey: ['game', id],
    queryFn: () => getGame(id),
    staleTime: 15_000,
    refetchInterval: (q) => (isLiveState(q.state.data?.gameState) ? LIVE_POLL : false),
  });

export const useBoxscore = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: ['boxscore', id],
    queryFn: () => getBoxscore(id),
    enabled,
    staleTime: 15_000,
    refetchInterval: (q) => (isLiveState(q.state.data?.gameState) ? LIVE_POLL : false),
  });

export const useRightRail = (id: string, enabled: boolean, live: boolean) =>
  useQuery({
    queryKey: ['right-rail', id],
    queryFn: () => getRightRail(id),
    enabled,
    staleTime: 15_000,
    refetchInterval: live ? LIVE_POLL : false,
  });

export const useHeadToHead = (a?: string, b?: string, seasons = 5) =>
  useQuery({
    queryKey: ['h2h', a, b, seasons],
    queryFn: () => getHeadToHead(a!, b!, seasons),
    enabled: !!a && !!b,
    staleTime: 30 * MIN,
  });

/** Standings + advanced team stats joined into one row per team. */
export type TeamRow = Standing & Partial<TeamSummary> & { abbrev: string };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function useTeams() {
  const season = seasonIdFor();
  return useQuery({
    queryKey: ['teams', season],
    staleTime: 10 * MIN,
    queryFn: async (): Promise<TeamRow[]> => {
      const [standings, summaries] = await Promise.all([
        getStandings(),
        getTeamSummaries(season).catch(() => [] as TeamSummary[]),
      ]);
      const byName = new Map(summaries.map((s) => [norm(s.teamFullName), s]));
      return standings.map((s) => ({
        ...byName.get(norm(s.teamName.default)),
        ...s,
        abbrev: s.teamAbbrev.default,
      }));
    },
  });
}
