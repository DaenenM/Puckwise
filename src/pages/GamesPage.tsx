import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSchedule, useStandings } from '../api/queries';
import { isoDate } from '../api/nhl';
import type { Game, Standing } from '../api/types';
import { ErrorState, Loading, TeamLogo } from '../components/ui';
import { longDate } from '../utils/format';
import { gameStatus, isDone, isLive } from '../utils/game';

export default function GamesPage() {
  const [date, setDate] = useState(isoDate());
  const [team, setTeam] = useState('');
  const schedule = useSchedule(date);
  const standings = useStandings();

  const byAbbrev = useMemo(
    () => new Map((standings.data ?? []).map((s) => [s.teamAbbrev.default, s])),
    [standings.data],
  );
  const teams = useMemo(
    () => (standings.data ?? []).map((s) => s.teamAbbrev.default).sort(),
    [standings.data],
  );

  const days = (schedule.data?.gameWeek ?? [])
    .map((d) => ({
      ...d,
      games: team ? d.games.filter((g) => g.homeTeam.abbrev === team || g.awayTeam.abbrev === team) : d.games,
    }))
    .filter((d) => d.games.length > 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Games</h1>
          <p className="muted">Upcoming games and results. Pick a game to see the head-to-head history.</p>
        </div>
        <div className="toolbar">
          <select value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Filter by team">
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t} value={t}>
                {byAbbrev.get(t)?.teamName.default ?? t}
              </option>
            ))}
          </select>
          <div className="btn-group">
            <button
              className="btn"
              disabled={!schedule.data?.previousStartDate}
              onClick={() => setDate(schedule.data!.previousStartDate!)}
            >
              ‹ Prev week
            </button>
            <button className="btn" onClick={() => setDate(isoDate())}>
              Today
            </button>
            <button
              className="btn"
              disabled={!schedule.data?.nextStartDate}
              onClick={() => setDate(schedule.data!.nextStartDate!)}
            >
              Next week ›
            </button>
          </div>
        </div>
      </div>

      {schedule.isPending && <Loading label="Loading schedule…" />}
      {schedule.isError && <ErrorState error={schedule.error} retry={schedule.refetch} />}
      {schedule.isSuccess && days.length === 0 && <div className="state">No games scheduled this week.</div>}

      {days.map((day) => (
        <section key={day.date} className="day">
          <h2 className="day-title">
            {longDate(day.date)}
            {day.date === isoDate() && <span className="badge">Today</span>}
            <span className="muted small">{day.games.length} games</span>
          </h2>
          <div className="game-grid">
            {day.games.map((g) => (
              <GameCard key={g.id} game={g} standings={byAbbrev} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function GameCard({ game, standings }: { game: Game; standings: Map<string, Standing> }) {
  const done = isDone(game);
  const live = isLive(game);
  const showScore = done || live;
  const away = game.awayTeam;
  const home = game.homeTeam;
  const awayWon = done && (away.score ?? 0) > (home.score ?? 0);
  const homeWon = done && (home.score ?? 0) > (away.score ?? 0);

  const row = (t: Game['awayTeam'], won: boolean, lost: boolean, side: string) => {
    const s = standings.get(t.abbrev);
    return (
      <div className={`gc-team ${lost ? 'lost' : ''}`}>
        <TeamLogo abbrev={t.abbrev} src={t.darkLogo ?? t.logo} size={36} />
        <div className="gc-name">
          <span className="gc-city">{t.placeName?.default}</span>
          <span className="gc-club">{t.commonName?.default ?? t.abbrev}</span>
        </div>
        <span className="gc-record">
          {s ? `${s.wins}-${s.losses}-${s.otLosses}` : side}
        </span>
        {showScore && <span className={`gc-score ${won ? 'won' : ''}`}>{t.score ?? 0}</span>}
      </div>
    );
  };

  return (
    <Link to={`/game/${game.id}`} className="game-card">
      <div className="gc-top">
        <span className={`gc-status ${live ? 'live' : done ? 'final' : ''}`}>{gameStatus(game)}</span>
        <span className="muted small">
          {game.gameType === 3 ? 'Playoffs' : game.gameType === 1 ? 'Preseason' : ''}
          {game.tvBroadcasts?.length ? ` ${game.tvBroadcasts.slice(0, 2).map((b) => b.network).join(' · ')}` : ''}
        </span>
      </div>
      {row(away, awayWon, homeWon, 'Away')}
      {row(home, homeWon, awayWon, 'Home')}
      <div className="gc-foot">
        <span className="muted small">{game.venue?.default}</span>
        <span className="link-text">{showScore ? 'Game summary →' : 'Matchup history →'}</span>
      </div>
    </Link>
  );
}
