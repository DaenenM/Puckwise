import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useClubSchedule, useGoalies, useSkaters, useTeams, type TeamRow } from '../api/queries';
import { isFinal } from '../api/nhl';
import type { Game } from '../api/types';
import { DataTable, TierLegend } from '../components/DataTable';
import { currentTeam, goalieColumns, skaterColumns } from '../components/playerColumns';
import { Card, ErrorState, Loading, ResultChip, StatTile, TeamLogo, type Result } from '../components/ui';
import { dec, gameTime, ordinal, pct, signed } from '../utils/format';

/** "Nov 30" or, with weekday, "Wed, Dec 3" */
const tileDate = (utc: string, weekday = false) =>
  new Date(utc).toLocaleDateString([], { ...(weekday ? { weekday: 'short' as const } : {}), month: 'short', day: 'numeric' });
import { makeTierer, type Tier } from '../utils/tiers';

type TileDef = { label: string; get: (t: TeamRow) => number | undefined; fmt: (v: number) => string; lower?: boolean };

const TILES: TileDef[] = [
  { label: 'Points', get: (t) => t.points, fmt: String },
  { label: 'Point %', get: (t) => t.pointPctg, fmt: (v) => pct(v) },
  { label: 'Goal diff', get: (t) => t.goalDifferential, fmt: signed },
  { label: 'GF / game', get: (t) => t.goalsForPerGame, fmt: (v) => dec(v) },
  { label: 'GA / game', get: (t) => t.goalsAgainstPerGame, fmt: (v) => dec(v), lower: true },
  { label: 'Shots / game', get: (t) => t.shotsForPerGame, fmt: (v) => dec(v, 1) },
  { label: 'Shots against / game', get: (t) => t.shotsAgainstPerGame, fmt: (v) => dec(v, 1), lower: true },
  { label: 'Power play', get: (t) => t.powerPlayPct, fmt: (v) => pct(v) },
  { label: 'Penalty kill', get: (t) => t.penaltyKillPct, fmt: (v) => pct(v) },
  { label: 'Faceoff %', get: (t) => t.faceoffWinPct, fmt: (v) => pct(v) },
];

function leagueRank(all: TeamRow[], team: TeamRow, def: TileDef) {
  const v = def.get(team);
  if (v == null) return undefined;
  const better = all.filter((t) => {
    const o = def.get(t);
    return o != null && (def.lower ? o < v : o > v);
  }).length;
  return better + 1;
}

export default function TeamPage() {
  const { abbrev = '' } = useParams();
  const navigate = useNavigate();
  const teams = useTeams();
  const schedule = useClubSchedule(abbrev);
  const skaters = useSkaters();
  const goalies = useGoalies();

  const team = teams.data?.find((t) => t.abbrev === abbrev);

  const { recent, upcoming } = useMemo(() => {
    const games = (schedule.data?.games ?? []).filter((g) => g.gameType !== 1);
    return {
      recent: games.filter(isFinal).slice(-10).reverse(),
      upcoming: games.filter((g) => !isFinal(g)).slice(0, 10),
    };
  }, [schedule.data]);

  const record = useMemo(() => {
    const out = { w: 0, l: 0, otl: 0 };
    for (const g of recent) {
      const home = g.homeTeam.abbrev === abbrev;
      const mine = (home ? g.homeTeam.score : g.awayTeam.score) ?? 0;
      const theirs = (home ? g.awayTeam.score : g.homeTeam.score) ?? 0;
      if (mine > theirs) out.w++;
      else if (g.gameOutcome?.lastPeriodType !== 'REG' && g.gameType === 2) out.otl++;
      else out.l++;
    }
    return out;
  }, [recent, abbrev]);

  const teamSkaters = useMemo(() => (skaters.data ?? []).filter((s) => currentTeam(s.teamAbbrevs) === abbrev), [skaters.data, abbrev]);
  const teamGoalies = useMemo(() => (goalies.data ?? []).filter((s) => currentTeam(s.teamAbbrevs) === abbrev), [goalies.data, abbrev]);
  const skaterPool = useMemo(() => (skaters.data ?? []).filter((s) => s.gamesPlayed >= 5), [skaters.data]);
  const goaliePool = useMemo(() => (goalies.data ?? []).filter((s) => s.gamesPlayed >= 3), [goalies.data]);
  const sCols = useMemo(() => skaterColumns({ showTeam: false }), []);
  const gCols = useMemo(() => goalieColumns({ showTeam: false }), []);

  if (teams.isPending) return <Loading label="Loading team…" />;
  if (teams.isError) return <ErrorState error={teams.error} retry={teams.refetch} />;
  if (!team) return <div className="state">Team “{abbrev}” not found.</div>;

  const all = teams.data;

  const resultFor = (g: Game): Result => {
    const home = g.homeTeam.abbrev === abbrev;
    const mine = (home ? g.homeTeam.score : g.awayTeam.score) ?? 0;
    const theirs = (home ? g.awayTeam.score : g.homeTeam.score) ?? 0;
    if (mine > theirs) return 'W';
    return g.gameOutcome?.lastPeriodType !== 'REG' && g.gameType === 2 ? 'OTL' : 'L';
  };

  return (
    <>
      <Link to="/teams" className="back">← All teams</Link>

      <section className="team-hero card">
        <TeamLogo abbrev={abbrev} src={team.teamLogo} size={96} />
        <div>
          <div className="muted">{team.placeName.default}</div>
          <h1>{team.teamCommonName.default}</h1>
          <div className="hero-meta">
            <span className="big-record">
              {team.wins}-{team.losses}-{team.otLosses}
            </span>
            <span className="pill">{ordinal(team.divisionSequence)} in {team.divisionName}</span>
            <span className="pill">{ordinal(team.conferenceSequence)} in {team.conferenceName}</span>
            <span className="pill">{ordinal(team.leagueSequence)} in NHL</span>
          </div>
        </div>
      </section>

      <div className="tiles">
        {TILES.map((def) => {
          const v = def.get(team);
          if (v == null) return null;
          const tier: Tier | undefined = makeTierer(all.map(def.get), def.lower ? 'lower' : 'higher')(v);
          const rank = leagueRank(all, team, def);
          return <StatTile key={def.label} label={def.label} value={def.fmt(v)} tone={tier} sub={rank ? `${ordinal(rank)} in NHL` : undefined} />;
        })}
      </div>

      <Card
        title="Recent results"
        right={
          recent.length > 0 && (
            <span className="tile-summary">
              {record.w}-{record.l}-{record.otl} <span className="muted">last {recent.length}</span>
            </span>
          )
        }
      >
        {schedule.isPending && <Loading />}
        {schedule.isError && <ErrorState error={schedule.error} retry={schedule.refetch} />}
        {schedule.isSuccess && recent.length === 0 && <div className="state">No games played yet.</div>}
        <div className="game-tiles">
          {recent.map((g) => {
            const home = g.homeTeam.abbrev === abbrev;
            const opp = home ? g.awayTeam : g.homeTeam;
            const r = resultFor(g);
            const extra = g.gameOutcome?.lastPeriodType !== 'REG' ? g.gameOutcome?.lastPeriodType : undefined;
            return (
              <Link key={g.id} to={`/game/${g.id}`} className={`game-tile result-${r.toLowerCase()}`}>
                <div className="tile-top">
                  <ResultChip result={r} />
                  <span className="tile-date">{tileDate(g.startTimeUTC)}</span>
                </div>
                <div className="tile-opp">
                  <span className="tile-vs">{home ? 'vs' : '@'}</span>
                  <TeamLogo abbrev={opp.abbrev} size={26} />
                  <span>{opp.abbrev}</span>
                </div>
                <div className="tile-score">
                  {home ? g.homeTeam.score : g.awayTeam.score}–{home ? g.awayTeam.score : g.homeTeam.score}
                  {extra && <span className="badge">{extra}</span>}
                </div>
              </Link>
            );
          })}
        </div>
      </Card>

      <Card title="Upcoming games">
        {schedule.isPending && <Loading />}
        {schedule.isSuccess && upcoming.length === 0 && <div className="state">No upcoming games.</div>}
        <div className="game-tiles">
          {upcoming.map((g) => {
            const home = g.homeTeam.abbrev === abbrev;
            const opp = home ? g.awayTeam : g.homeTeam;
            return (
              <Link key={g.id} to={`/game/${g.id}`} className="game-tile upcoming" title="Matchup history">
                <div className="tile-top">
                  <span className="tile-day">{tileDate(g.startTimeUTC, true)}</span>
                  <span className="tile-date">{home ? 'Home' : 'Away'}</span>
                </div>
                <div className="tile-opp">
                  <span className="tile-vs">{home ? 'vs' : '@'}</span>
                  <TeamLogo abbrev={opp.abbrev} size={26} />
                  <span>{opp.abbrev}</span>
                </div>
                <div className="tile-time">{gameTime(g.startTimeUTC)}</div>
              </Link>
            );
          })}
        </div>
      </Card>

      <Card title="Skaters" right={<TierLegend />} className="flush">
        {skaters.isPending ? (
          <Loading />
        ) : (
          <DataTable
            rows={teamSkaters}
            columns={sCols}
            rowKey={(r) => r.playerId}
            initialSort={{ key: 'p', desc: true }}
            tierPool={skaterPool}
            onRowClick={(r) => navigate(`/player/${r.playerId}`)}
          />
        )}
      </Card>

      <Card title="Goalies" className="flush">
        {goalies.isPending ? (
          <Loading />
        ) : (
          <DataTable
            rows={teamGoalies}
            columns={gCols}
            rowKey={(r) => r.playerId}
            initialSort={{ key: 'gp', desc: true }}
            tierPool={goaliePool}
            onRowClick={(r) => navigate(`/player/${r.playerId}`)}
          />
        )}
      </Card>
    </>
  );
}
