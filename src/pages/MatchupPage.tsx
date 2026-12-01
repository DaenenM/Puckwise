import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useGame, useHeadToHead, useSkaters, useTeams, type TeamRow } from '../api/queries';
import { formatSeason, type H2HGame, type HeadToHead } from '../api/nhl';
import type { Game, SkaterRow } from '../api/types';
import { DataTable, type Column } from '../components/DataTable';
import { Card, ErrorState, Loading, ResultChip, Segmented, SlideTabs, StatTile, TeamLogo, type Result } from '../components/ui';
import { dec, longDate, ordinal, pct, shortDate, signed } from '../utils/format';
import { gameStatus, isDone, isLive } from '../utils/game';
import { BoxScorePanel, GameSummaryPanel } from '../components/GameCenter';
import { TapeRow } from '../components/TapeRow';

type View = 'summary' | 'box' | 'history';
const VIEWS: View[] = ['summary', 'box', 'history'];

export default function MatchupPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const game = useGame(id);
  const teams = useTeams();
  const [seasons, setSeasons] = useState<'3' | '5' | '10'>('5');

  const away = game.data?.awayTeam;
  const home = game.data?.homeTeam;
  const h2h = useHeadToHead(away?.abbrev, home?.abbrev, Number(seasons));

  if (game.isPending) return <Loading label="Loading matchup…" />;
  if (game.isError) return <ErrorState error={game.error} retry={game.refetch} />;

  const g = game.data;
  const teamMap = new Map((teams.data ?? []).map((t) => [t.abbrev, t]));
  const a = teamMap.get(g.awayTeam.abbrev);
  const h = teamMap.get(g.homeTeam.abbrev);
  const showScore = g.gameState !== 'FUT' && g.gameState !== 'PRE';
  const live = isLive(g);
  const started = live || isDone(g);

  // The selected view lives in the URL (?tab=box) so refresh / back keep it. Games that
  // haven't started only have matchup history.
  const requested = params.get('tab') as View | null;
  const view: View = !started ? 'history' : requested && VIEWS.includes(requested) ? requested : 'summary';
  const setView = (v: View) =>
    setParams(
      (p) => {
        p.set('tab', v);
        return p;
      },
      { replace: true },
    );

  return (
    <>
      <Link to="/" className="back">← All games</Link>

      <section className="matchup-hero card">
        <HeroTeam team={g.awayTeam} row={a} label="Away" />
        <div className="hero-mid">
          {showScore ? (
            <div className="hero-score">
              {g.awayTeam.score ?? 0} <span>–</span> {g.homeTeam.score ?? 0}
            </div>
          ) : (
            <div className="hero-vs">VS</div>
          )}
          <div className="hero-status">{gameStatus(g)}</div>
          {showScore && g.awayTeam.sog != null && g.homeTeam.sog != null && (
            <div className="hero-shots" aria-label={`Shots on goal: ${g.awayTeam.abbrev} ${g.awayTeam.sog}, ${g.homeTeam.abbrev} ${g.homeTeam.sog}`}>
              <span className={g.awayTeam.sog > g.homeTeam.sog ? 'lead' : ''}>{g.awayTeam.sog}</span>
              <span className="hero-shots-label">Shots</span>
              <span className={g.homeTeam.sog > g.awayTeam.sog ? 'lead' : ''}>{g.homeTeam.sog}</span>
            </div>
          )}
          <div className="muted small">{g.gameDate && longDate(g.gameDate)}</div>
          <div className="muted small">{g.venue?.default}</div>
        </div>
        <HeroTeam team={g.homeTeam} row={h} label="Home" />
      </section>

      <div className="view-switch">
        <SlideTabs
          label="Matchup view"
          value={view}
          onChange={setView}
          options={[
            { value: 'summary', label: 'Game summary', disabled: !started, hint: 'Available once the game starts' },
            { value: 'box', label: 'Box score', disabled: !started, hint: 'Available once the game starts' },
            { value: 'history', label: 'Matchup history' },
          ]}
        />
        {live && (
          <span className="live-note">
            <span className="live-dot" aria-hidden /> Live · updates every 30 seconds
          </span>
        )}
        {!started && <span className="muted small">Game summary and box score unlock at puck drop.</span>}
      </div>

      {view === 'summary' && <GameSummaryPanel game={g} />}
      {view === 'box' && <BoxScorePanel game={g} />}
      {view === 'history' && (
        <>
          <ShotCards
            away={g.awayTeam.abbrev}
            home={g.homeTeam.abbrev}
            a={a}
            h={h}
            allTeams={teams.data ?? []}
            h2h={h2h.data}
            seasons={seasons}
          />

          <Card
            title="Head-to-head history"
            right={
              <Segmented
                value={seasons}
                onChange={setSeasons}
                options={[
                  { value: '3', label: '3 seasons' },
                  { value: '5', label: '5 seasons' },
                  { value: '10', label: '10 seasons' },
                ]}
              />
            }
          >
            {h2h.isPending && <Loading label="Building matchup history…" />}
            {h2h.isError && <ErrorState error={h2h.error} retry={h2h.refetch} />}
            {h2h.data && <HeadToHeadView data={h2h.data} away={g.awayTeam.abbrev} home={g.homeTeam.abbrev} />}
          </Card>

          {a && h && (
            <Card title="Tale of the tape" right={<span className="muted small">This season · better value highlighted</span>}>
              <TaleOfTheTape a={a} h={h} />
            </Card>
          )}

          <div className="two-col">
            <TopScorers abbrev={g.awayTeam.abbrev} />
            <TopScorers abbrev={g.homeTeam.abbrev} />
          </div>
        </>
      )}
    </>
  );
}

function HeroTeam({ team, row, label }: { team: Game['awayTeam'] & { record?: string }; row?: TeamRow; label: string }) {
  return (
    <Link to={`/team/${team.abbrev}`} className="hero-team">
      <TeamLogo abbrev={team.abbrev} src={team.darkLogo ?? team.logo} size={84} />
      <div className="hero-city">{team.placeName?.default}</div>
      <div className="hero-name">{team.commonName?.default}</div>
      <div className="hero-record">
        {row ? `${row.wins}-${row.losses}-${row.otLosses} · ${row.points} PTS` : team.record}
      </div>
      <div className="muted small">
        {label}
        {row && ` · ${ordinal(row.divisionSequence)} ${row.divisionName}`}
      </div>
    </Link>
  );
}


function HeadToHeadView({
  data,
  away,
  home,
}: {
  data: HeadToHead;
  away: string;
  home: string;
}) {
  const navigate = useNavigate();
  const { games, teamA, teamB } = data; // teamA = away, teamB = home
  const total = games.length;

  if (total === 0) return <div className="state">These teams haven't played each other in this span.</div>;

  const awayPct = teamA.wins / total;
  const leader = teamA.wins === teamB.wins ? null : teamA.wins > teamB.wins ? away : home;

  const resultFor = (g: Game, abbrev: string): Result => {
    const isHome = g.homeTeam.abbrev === abbrev;
    const mine = (isHome ? g.homeTeam.score : g.awayTeam.score) ?? 0;
    const theirs = (isHome ? g.awayTeam.score : g.homeTeam.score) ?? 0;
    if (mine > theirs) return 'W';
    return g.gameOutcome?.lastPeriodType !== 'REG' && g.gameType === 2 ? 'OTL' : 'L';
  };

  const columns: Column<H2HGame>[] = [
    { key: 'date', label: 'Date', align: 'left', value: (g) => g.startTimeUTC, render: (g) => shortDate(g.startTimeUTC) },
    {
      key: 'season',
      label: 'Season',
      align: 'left',
      value: (g) => g.season,
      render: (g) => (
        <>
          {formatSeason(g.season)} {g.gameType === 3 && <span className="badge badge-po">Playoffs</span>}
        </>
      ),
    },
    {
      key: 'matchup',
      label: 'Score',
      align: 'left',
      value: (g) => g.startTimeUTC,
      render: (g) => {
        const awayWon = (g.awayTeam.score ?? 0) > (g.homeTeam.score ?? 0);
        return (
          <span className="score-line">
            <span className={awayWon ? 'winner' : 'loser'}>
              {g.awayTeam.abbrev} {g.awayTeam.score}
            </span>
            <span className="at">@</span>
            <span className={!awayWon ? 'winner' : 'loser'}>
              {g.homeTeam.abbrev} {g.homeTeam.score}
            </span>
            {g.gameOutcome?.lastPeriodType !== 'REG' && <span className="badge">{g.gameOutcome?.lastPeriodType}</span>}
          </span>
        );
      },
    },
    {
      key: 'sog',
      label: 'Shots',
      title: 'Shots on goal (away – home)',
      align: 'center',
      value: (g) => (g.awaySog != null && g.homeSog != null ? g.awaySog + g.homeSog : null),
      render: (g) =>
        g.awaySog != null && g.homeSog != null ? (
          <span className="score-line">
            <span className={g.awaySog > g.homeSog ? 'winner' : 'loser'}>{g.awaySog}</span>
            <span className="at">–</span>
            <span className={g.homeSog > g.awaySog ? 'winner' : 'loser'}>{g.homeSog}</span>
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'res-away',
      label: away,
      align: 'center',
      value: (g) => resultFor(g, away),
      render: (g) => <ResultChip result={resultFor(g, away)} />,
    },
    {
      key: 'res-home',
      label: home,
      align: 'center',
      value: (g) => resultFor(g, home),
      render: (g) => <ResultChip result={resultFor(g, home)} />,
    },
  ];

  return (
    <>
      <div className="h2h-summary">
        <div className="h2h-side">
          <TeamLogo abbrev={away} size={44} />
          <div>
            <div className={`h2h-wins ${leader === away ? 'lead' : ''}`}>{teamA.wins}</div>
            <div className="muted small">
              {teamA.wins}-{teamA.losses}-{teamA.otLosses} · {teamA.goals} GF
            </div>
          </div>
        </div>
        <div className="h2h-center">
          <div className="label">{total} games</div>
          <div className="muted small">
            {leader ? `${leader} leads the series` : 'Series is even'}
          </div>
        </div>
        <div className="h2h-side right">
          <div>
            <div className={`h2h-wins ${leader === home ? 'lead' : ''}`}>{teamB.wins}</div>
            <div className="muted small">
              {teamB.wins}-{teamB.losses}-{teamB.otLosses} · {teamB.goals} GF
            </div>
          </div>
          <TeamLogo abbrev={home} size={44} />
        </div>
      </div>

      <div className="split-bar" aria-label={`${away} ${teamA.wins} wins, ${home} ${teamB.wins} wins`}>
        <div className="split-a" style={{ width: `${awayPct * 100}%` }}>
          {awayPct >= 0.12 && `${Math.round(awayPct * 100)}%`}
        </div>
        <div className="split-b">{1 - awayPct >= 0.12 && `${Math.round((1 - awayPct) * 100)}%`}</div>
      </div>

      <div className="tape h2h-tape">
        <TapeRow label="Goals / game" a={teamA.goals / total} b={teamB.goals / total} fmt={(v) => dec(v, 2)} />
        {data.gamesWithShots > 0 && (
          <>
            <TapeRow
              label="Shots / game"
              a={teamA.shots / data.gamesWithShots}
              b={teamB.shots / data.gamesWithShots}
              fmt={(v) => dec(v, 1)}
            />
            <TapeRow
              label="Shooting %"
              a={teamA.shots ? goalsInShotGames(games, away) / teamA.shots : 0}
              b={teamB.shots ? goalsInShotGames(games, home) / teamB.shots : 0}
              fmt={(v) => pct(v)}
            />
          </>
        )}
        {data.gamesWithShots > 0 && data.gamesWithShots < total && (
          <p className="muted small center-text">Shot data available for {data.gamesWithShots} of {total} games.</p>
        )}
      </div>

      <div className="form-row">
        <span className="label">Last {Math.min(10, total)} for {away}</span>
        <div className="chips">
          {games.slice(0, 10).map((g) => (
            <ResultChip key={g.id} result={resultFor(g, away)} />
          ))}
        </div>
      </div>

      <DataTable
        rows={games}
        columns={columns}
        rowKey={(g) => g.id}
        initialSort={{ key: 'date', desc: true }}
        onRowClick={(g) => navigate(`/game/${g.id}`)}
      />
    </>
  );
}

/** Goals scored by `abbrev` in games that have shot data (so shooting % uses matching samples). */
function goalsInShotGames(games: H2HGame[], abbrev: string) {
  return games.reduce((sum, g) => {
    if (g.awaySog == null || g.homeSog == null) return sum;
    return sum + ((g.homeTeam.abbrev === abbrev ? g.homeTeam.score : g.awayTeam.score) ?? 0);
  }, 0);
}


/**
 * Shot stat cards: each team's shots per game in this head-to-head, plus this season overall.
 * The higher value in each pair is highlighted.
 */
function ShotCards({
  away,
  home,
  a,
  h,
  allTeams,
  h2h,
  seasons,
}: {
  away: string;
  home: string;
  a?: TeamRow;
  h?: TeamRow;
  allTeams: TeamRow[];
  h2h?: HeadToHead;
  seasons: string;
}) {
  const n = h2h?.gamesWithShots ?? 0;
  const awayH2H = n ? h2h!.teamA.shots / n : undefined;
  const homeH2H = n ? h2h!.teamB.shots / n : undefined;
  const awaySeason = a?.shotsForPerGame;
  const homeSeason = h?.shotsForPerGame;

  const rank = (v?: number) =>
    v == null ? undefined : allTeams.filter((t) => (t.shotsForPerGame ?? -Infinity) > v).length + 1;
  const lead = (mine?: number, theirs?: number) => (mine != null && theirs != null && mine > theirs ? 'elite' : undefined);

  const label = (abbrev: string, text: string) => (
    <span className="tile-team-label">
      <TeamLogo abbrev={abbrev} size={18} /> {abbrev} {text}
    </span>
  );

  return (
    <div className="tiles shot-tiles">
      <StatTile
        label={label(away, `shots/game vs ${home}`)}
        value={awayH2H != null ? dec(awayH2H, 1) : h2h ? '—' : '…'}
        tone={lead(awayH2H, homeH2H)}
        sub={h2h ? (n ? `Head-to-head · ${n} games, last ${seasons} seasons` : 'No shot data for this matchup') : 'Loading head-to-head…'}
      />
      <StatTile
        label={label(home, `shots/game vs ${away}`)}
        value={homeH2H != null ? dec(homeH2H, 1) : h2h ? '—' : '…'}
        tone={lead(homeH2H, awayH2H)}
        sub={h2h ? (n ? `Head-to-head · ${n} games, last ${seasons} seasons` : 'No shot data for this matchup') : 'Loading head-to-head…'}
      />
      <StatTile
        label={label(away, 'shots/game this season')}
        value={awaySeason != null ? dec(awaySeason, 1) : '—'}
        tone={lead(awaySeason, homeSeason)}
        sub={awaySeason != null ? `${ordinal(rank(awaySeason)!)} in NHL · allows ${dec(a?.shotsAgainstPerGame, 1)}` : undefined}
      />
      <StatTile
        label={label(home, 'shots/game this season')}
        value={homeSeason != null ? dec(homeSeason, 1) : '—'}
        tone={lead(homeSeason, awaySeason)}
        sub={homeSeason != null ? `${ordinal(rank(homeSeason)!)} in NHL · allows ${dec(h?.shotsAgainstPerGame, 1)}` : undefined}
      />
    </div>
  );
}

type Metric = { label: string; get: (t: TeamRow) => number | undefined; fmt: (v: number) => string; lower?: boolean };

const METRICS: Metric[] = [
  { label: 'Points', get: (t) => t.points, fmt: String },
  { label: 'Point %', get: (t) => t.pointPctg, fmt: (v) => pct(v) },
  { label: 'Goal diff', get: (t) => t.goalDifferential, fmt: signed },
  { label: 'Goals for / game', get: (t) => t.goalsForPerGame, fmt: (v) => dec(v) },
  { label: 'Goals against / game', get: (t) => t.goalsAgainstPerGame, fmt: (v) => dec(v), lower: true },
  { label: 'Power play %', get: (t) => t.powerPlayPct, fmt: (v) => pct(v) },
  { label: 'Penalty kill %', get: (t) => t.penaltyKillPct, fmt: (v) => pct(v) },
  { label: 'Shots for / game', get: (t) => t.shotsForPerGame, fmt: (v) => dec(v, 1) },
  { label: 'Shots against / game', get: (t) => t.shotsAgainstPerGame, fmt: (v) => dec(v, 1), lower: true },
  {
    label: 'Shot diff / game',
    get: (t) => (t.shotsForPerGame != null && t.shotsAgainstPerGame != null ? t.shotsForPerGame - t.shotsAgainstPerGame : undefined),
    fmt: (v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)),
  },
  { label: 'Faceoff %', get: (t) => t.faceoffWinPct, fmt: (v) => pct(v) },
  { label: 'Last 10 (pts)', get: (t) => t.l10Wins * 2 + t.l10OtLosses, fmt: (v) => `${v} pts` },
];

function TaleOfTheTape({ a, h }: { a: TeamRow; h: TeamRow }) {
  return (
    <div className="tape">
      <div className="tape-row tape-head">
        <span>{a.abbrev}</span>
        <span />
        <span>{h.abbrev}</span>
      </div>
      {METRICS.map((m) => {
        const va = m.get(a);
        const vh = m.get(h);
        if (va == null || vh == null) return null;
        return <TapeRow key={m.label} label={m.label} a={va} b={vh} fmt={m.fmt} lower={m.lower} />;
      })}
      <div className="tape-row">
        <span className="tape-num plain">
          {a.l10Wins}-{a.l10Losses}-{a.l10OtLosses}
        </span>
        <span className="tape-label">Last 10 record</span>
        <span className="tape-num plain">
          {h.l10Wins}-{h.l10Losses}-{h.l10OtLosses}
        </span>
      </div>
      <div className="tape-row">
        <span className="tape-num plain">
          <ResultChip result={a.streakCode === 'W' ? 'W' : a.streakCode === 'L' ? 'L' : 'OTL'} label={`${a.streakCode}${a.streakCount}`} />
        </span>
        <span className="tape-label">Streak</span>
        <span className="tape-num plain">
          <ResultChip result={h.streakCode === 'W' ? 'W' : h.streakCode === 'L' ? 'L' : 'OTL'} label={`${h.streakCode}${h.streakCount}`} />
        </span>
      </div>
    </div>
  );
}

function TopScorers({ abbrev }: { abbrev: string }) {
  const skaters = useSkaters();
  const navigate = useNavigate();
  const rows = useMemo(
    () => (skaters.data ?? []).filter((s) => s.teamAbbrevs.split(',').at(-1) === abbrev),
    [skaters.data, abbrev],
  );
  const pool = useMemo(() => (skaters.data ?? []).filter((s) => s.gamesPlayed >= 5), [skaters.data]);

  const columns: Column<SkaterRow>[] = [
    { key: 'name', label: 'Player', align: 'left', value: (r) => r.skaterFullName },
    { key: 'gp', label: 'GP', value: (r) => r.gamesPlayed },
    { key: 'g', label: 'G', value: (r) => r.goals, tier: 'higher' },
    { key: 'a', label: 'A', value: (r) => r.assists, tier: 'higher' },
    { key: 'p', label: 'P', value: (r) => r.points, tier: 'higher' },
    { key: 'pm', label: '+/-', value: (r) => r.plusMinus, render: (r) => signed(r.plusMinus), tier: 'higher' },
  ];

  return (
    <Card title={<><TeamLogo abbrev={abbrev} size={24} /> Top scorers</>}>
      {skaters.isPending ? (
        <Loading />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.playerId}
          initialSort={{ key: 'p', desc: true }}
          tierPool={pool}
          limit={8}
          onRowClick={(r) => navigate(`/player/${r.playerId}`)}
        />
      )}
    </Card>
  );
}
