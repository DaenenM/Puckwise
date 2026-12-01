import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useBoxscore, useRightRail } from '../api/queries';
import type { BoxGoalie, BoxSkater, GameLanding, GameSummary, GoalEvent, RightRail } from '../api/types';
import { DataTable, type Column } from './DataTable';
import { TapePlainRow, TapeRow } from './TapeRow';
import { Card, ErrorState, Loading, Segmented, TeamLogo } from './ui';
import { pct, signed, svPct } from '../utils/format';
import { isLive, periodLabel, periodName } from '../utils/game';

/**
 * Game detail panels for the matchup page (shown once a game has started). Both refresh every
 * 30s while the game is live (see useGame / useBoxscore / useRightRail).
 */

/** Scoring summary, shootout, penalties, goals/shots by period, three stars and team stats. */
export function GameSummaryPanel({ game }: { game: GameLanding }) {
  const live = isLive(game);
  const rail = useRightRail(String(game.id), true, live);

  const away = game.awayTeam.abbrev;
  const home = game.homeTeam.abbrev;
  const summary = game.summary;
  const shootout = summary?.shootout?.events ?? [];

  return (
    <div className="gc-grid">
      <div className="gc-col">
        <Card title="Scoring">
          {summary ? (
            <ScoringSummary scoring={summary.scoring} away={away} home={home} />
          ) : (
            <div className="state">No scoring summary yet.</div>
          )}
        </Card>

        {shootout.length > 0 && (
          <Card title="Shootout">
            <ul className="so-list">
              {shootout.map((s) => (
                <li key={s.sequence} className={`so-row ${s.result === 'goal' ? 'so-goal' : ''}`}>
                  <span className="so-seq">{s.sequence}</span>
                  <TeamLogo abbrev={s.teamAbbrev.default} size={22} />
                  <Link to={`/player/${s.playerId}`} className="so-name">
                    {s.firstName.default} {s.lastName.default}
                  </Link>
                  <span className={`chip ${s.result === 'goal' ? 'chip-w' : 'chip-l'}`}>
                    {s.result === 'goal' ? 'GOAL' : s.result.toUpperCase()}
                  </span>
                  {s.gameWinner && <span className="badge">Winner</span>}
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card title="Penalties">
          <Penalties penalties={summary?.penalties ?? []} />
        </Card>
      </div>

      <div className="gc-col">
        <Card title="By period" className="flush">
          {rail.isPending ? <Loading /> : rail.data ? <Linescore rail={rail.data} away={away} home={home} /> : null}
        </Card>

        {summary?.threeStars && summary.threeStars.length > 0 && (
          <Card title="Three stars">
            <ol className="stars">
              {summary.threeStars.map((s) => (
                <li key={s.star} className="star-row">
                  <span className="star-num" aria-label={`Star ${s.star}`}>
                    {'★'.repeat(s.star)}
                  </span>
                  <img className="star-headshot" src={s.headshot} alt="" width={40} height={40} loading="lazy" />
                  <div className="star-main">
                    <Link to={`/player/${s.playerId}`} className="star-name">
                      {s.name.default}
                    </Link>
                    <span className="muted small">
                      <TeamLogo abbrev={s.teamAbbrev} size={14} /> {s.teamAbbrev} · {s.position}
                    </span>
                  </div>
                  <span className="star-line">
                    {s.position === 'G'
                      ? s.savePctg != null
                        ? `${svPct(s.savePctg)} SV%`
                        : ''
                      : `${s.goals ?? 0}G ${s.assists ?? 0}A`}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        )}

        {rail.data?.teamGameStats && rail.data.teamGameStats.length > 0 && (
          <Card title="Team stats">
            <TeamStats stats={rail.data.teamGameStats} away={away} home={home} />
          </Card>
        )}
      </div>
    </div>
  );
}

// ---------- Scoring ----------

const STRENGTH: Record<string, string> = { pp: 'PPG', sh: 'SHG' };
const MODIFIER: Record<string, string> = { 'empty-net': 'EN', 'penalty-shot': 'PS', 'own-goal': 'OG' };

function ScoringSummary({
  scoring,
  away,
  home,
}: {
  scoring: GameSummary['scoring'];
  away: string;
  home: string;
}) {
  // The shootout "goal" is listed as a period here; it's shown in its own card instead.
  const periods = scoring.filter((p) => p.periodDescriptor.periodType !== 'SO');
  if (periods.length === 0) return <div className="state">The game hasn&rsquo;t produced any goals yet.</div>;

  return (
    <div className="periods">
      {periods.map((p) => (
        <div key={p.periodDescriptor.number} className="period-block">
          <div className="period-head">{periodName(p.periodDescriptor)}</div>
          {p.goals.length === 0 ? (
            <div className="muted small period-empty">No goals</div>
          ) : (
            p.goals.map((g) => <GoalRow key={g.eventId} goal={g} away={away} home={home} />)
          )}
        </div>
      ))}
    </div>
  );
}

function GoalRow({ goal: g, away, home }: { goal: GoalEvent; away: string; home: string }) {
  const tags = [STRENGTH[g.strength], g.goalModifier ? MODIFIER[g.goalModifier] : undefined].filter(Boolean) as string[];
  const scorer = g.teamAbbrev.default;
  return (
    <div className="goal-row">
      <span className="goal-time">{g.timeInPeriod}</span>
      <TeamLogo abbrev={scorer} size={26} />
      <img className="goal-headshot" src={g.headshot} alt="" width={38} height={38} loading="lazy" />
      <div className="goal-main">
        <div className="goal-scorer">
          <Link to={`/player/${g.playerId}`}>{g.name.default}</Link>
          {g.goalsToDate != null && <span className="muted"> ({g.goalsToDate})</span>}
          {tags.map((t) => (
            <span key={t} className="badge goal-tag">
              {t}
            </span>
          ))}
        </div>
        <div className="muted small">
          {g.assists.length === 0 ? (
            'Unassisted'
          ) : (
            <>
              Assists:{' '}
              {g.assists.map((a, i) => (
                <span key={a.playerId}>
                  {i > 0 && ', '}
                  <Link to={`/player/${a.playerId}`} className="assist-link">
                    {a.name.default}
                  </Link>
                  {a.assistsToDate != null && ` (${a.assistsToDate})`}
                </span>
              ))}
            </>
          )}
          {g.shotType && <> · {g.shotType}</>}
        </div>
      </div>
      <div className="goal-side">
        <span className="goal-score">
          <span className={scorer === away ? 'scored' : ''}>
            {away} {g.awayScore}
          </span>
          {' – '}
          <span className={scorer === home ? 'scored' : ''}>
            {g.homeScore} {home}
          </span>
        </span>
        {g.highlightClipSharingUrl && (
          <a className="clip-link" href={g.highlightClipSharingUrl} target="_blank" rel="noreferrer">
            ▶ Watch
          </a>
        )}
      </div>
    </div>
  );
}

// ---------- Penalties ----------

const readable = (key: string) => {
  const s = key.replace(/-/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const PEN_TYPE: Record<string, string> = { MIN: 'Minor', MAJ: 'Major', MIS: 'Misconduct', GMIS: 'Game misconduct', MATCH: 'Match', BEN: 'Bench minor', PS: 'Penalty shot' };

function Penalties({ penalties }: { penalties: NonNullable<GameSummary['penalties']> }) {
  const any = penalties.some((p) => p.penalties.length > 0);
  if (!any) return <div className="muted small">No penalties.</div>;
  return (
    <div className="periods">
      {penalties
        .filter((p) => p.penalties.length > 0)
        .map((p) => (
          <div key={p.periodDescriptor.number} className="period-block">
            <div className="period-head">{periodName(p.periodDescriptor)}</div>
            {p.penalties.map((pen, i) => {
              const who = pen.committedByPlayer
                ? `${pen.committedByPlayer.sweaterNumber != null ? `#${pen.committedByPlayer.sweaterNumber} ` : ''}${pen.committedByPlayer.firstName.default.charAt(0)}. ${pen.committedByPlayer.lastName.default}`
                : 'Bench';
              return (
                <div key={i} className="pen-row">
                  <span className="goal-time">{pen.timeInPeriod}</span>
                  <TeamLogo abbrev={pen.teamAbbrev.default} size={22} />
                  <span className="pen-main">
                    <strong>{who}</strong> · {readable(pen.descKey)}
                    {pen.drawnBy && (
                      <span className="muted small">
                        {' '}
                        (drawn by {pen.drawnBy.firstName.default.charAt(0)}. {pen.drawnBy.lastName.default})
                      </span>
                    )}
                  </span>
                  <span className="pen-min">
                    {pen.duration} min{PEN_TYPE[pen.type] && pen.type !== 'MIN' ? ` · ${PEN_TYPE[pen.type]}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
    </div>
  );
}

// ---------- Linescore ----------

function Linescore({ rail, away, home }: { rail: RightRail; away: string; home: string }) {
  const goals = rail.linescore?.byPeriod ?? [];
  const shots = rail.shotsByPeriod ?? [];
  if (goals.length === 0) return <div className="state">No periods played yet.</div>;
  const totals = rail.linescore!.totals;
  const sog = { away: shots.reduce((a, p) => a + p.away, 0), home: shots.reduce((a, p) => a + p.home, 0) };
  const lead = (a: number, b: number) => (a > b ? 'lead' : '');

  const row = (label: string, abbrev: string, side: 'away' | 'home', data: typeof goals, total: number, other: number) => (
    <tr>
      <td>
        <span className="team-cell compact">
          <TeamLogo abbrev={abbrev} size={20} /> {label}
        </span>
      </td>
      {goals.map((p) => {
        const v = data.find((d) => d.periodDescriptor.number === p.periodDescriptor.number);
        return (
          <td key={p.periodDescriptor.number} className="num">
            {v ? v[side] : '—'}
          </td>
        );
      })}
      <td className={`num total ${lead(total, other)}`}>{total}</td>
    </tr>
  );

  // Shootout attempts aren't shots on goal, so the SO column shows "—" in the shots table
  const shotPeriods = shots.filter((s) => s.periodDescriptor.periodType !== 'SO');

  return (
    <div className="table-wrap">
      <table className="data-table linescore">
        <thead>
          <tr>
            <th>Goals</th>
            {goals.map((p) => (
              <th key={p.periodDescriptor.number} className="num">
                {periodLabel(p.periodDescriptor)}
              </th>
            ))}
            <th className="num">T</th>
          </tr>
        </thead>
        <tbody>
          {row(away, away, 'away', goals, totals.away, totals.home)}
          {row(home, home, 'home', goals, totals.home, totals.away)}
        </tbody>
        {shots.length > 0 && (
          <>
            <thead>
              <tr>
                <th>Shots</th>
                {goals.map((p) => (
                  <th key={p.periodDescriptor.number} className="num">
                    {periodLabel(p.periodDescriptor)}
                  </th>
                ))}
                <th className="num">T</th>
              </tr>
            </thead>
            <tbody>
              {row(away, away, 'away', shotPeriods, sog.away, sog.home)}
              {row(home, home, 'home', shotPeriods, sog.home, sog.away)}
            </tbody>
          </>
        )}
      </table>
    </div>
  );
}

// ---------- Team stats ----------

const TEAM_STATS: { key: string; label: string; fmt?: (v: number) => string; lower?: boolean }[] = [
  { key: 'sog', label: 'Shots on goal' },
  { key: 'faceoffWinningPctg', label: 'Faceoff %', fmt: (v) => pct(v) },
  { key: 'powerPlay', label: 'Power play' },
  { key: 'pim', label: 'Penalty minutes', lower: true },
  { key: 'hits', label: 'Hits' },
  { key: 'blockedShots', label: 'Blocked shots' },
  { key: 'giveaways', label: 'Giveaways', lower: true },
  { key: 'takeaways', label: 'Takeaways' },
];

function TeamStats({ stats, away, home }: { stats: NonNullable<RightRail['teamGameStats']>; away: string; home: string }) {
  const byKey = new Map(stats.map((s) => [s.category, s]));
  return (
    <div className="tape">
      <div className="tape-row tape-head">
        <span>{away}</span>
        <span />
        <span>{home}</span>
      </div>
      {TEAM_STATS.map((d) => {
        const s = byKey.get(d.key);
        if (!s) return null;
        if (typeof s.awayValue === 'number' && typeof s.homeValue === 'number') {
          return <TapeRow key={d.key} label={d.label} a={s.awayValue} b={s.homeValue} fmt={d.fmt ?? String} lower={d.lower} />;
        }
        return <TapePlainRow key={d.key} label={d.label} a={String(s.awayValue)} b={String(s.homeValue)} />;
      })}
    </div>
  );
}

// ---------- Box score ----------

const toiSeconds = (t: string) => {
  const [m, s] = t.split(':').map(Number);
  return (m || 0) * 60 + (s || 0);
};
const nonZero = (v: number): ReactNode => (v > 0 ? <span className="stat-pos">{v}</span> : v);

/** Every player's line for both teams. */
export function BoxScorePanel({ game }: { game: GameLanding }) {
  const box = useBoxscore(String(game.id), true);
  return <BoxScore box={box} away={game.awayTeam.abbrev} home={game.homeTeam.abbrev} />;
}

function BoxScore({ box, away, home }: { box: ReturnType<typeof useBoxscore>; away: string; home: string }) {
  const navigate = useNavigate();
  const [side, setSide] = useState<'away' | 'home'>('away');
  const team = side === 'away' ? box.data?.playerByGameStats?.awayTeam : box.data?.playerByGameStats?.homeTeam;

  const skaterCols = useMemo<Column<BoxSkater>[]>(
    () => [
      { key: 'num', label: '#', align: 'center', value: (r) => r.sweaterNumber ?? null },
      {
        key: 'name',
        label: 'Player',
        align: 'left',
        sticky: true,
        value: (r) => r.name.default,
        render: (r) => <span className="player-name">{r.name.default}</span>,
      },
      { key: 'pos', label: 'Pos', align: 'center', value: (r) => r.position },
      { key: 'g', label: 'G', title: 'Goals', value: (r) => r.goals, render: (r) => nonZero(r.goals) },
      { key: 'a', label: 'A', title: 'Assists', value: (r) => r.assists, render: (r) => nonZero(r.assists) },
      { key: 'p', label: 'P', title: 'Points', value: (r) => r.points, render: (r) => nonZero(r.points) },
      {
        key: 'pm',
        label: '+/-',
        title: 'Plus/minus',
        value: (r) => r.plusMinus,
        render: (r) => <span className={r.plusMinus > 0 ? 'tier-elite' : r.plusMinus < 0 ? 'tier-poor' : ''}>{signed(r.plusMinus)}</span>,
      },
      { key: 'sog', label: 'SOG', title: 'Shots on goal', value: (r) => r.sog },
      { key: 'hits', label: 'HIT', title: 'Hits', value: (r) => r.hits },
      { key: 'blk', label: 'BLK', title: 'Blocked shots', value: (r) => r.blockedShots },
      { key: 'pim', label: 'PIM', title: 'Penalty minutes', value: (r) => r.pim },
      {
        key: 'fo',
        label: 'FO%',
        title: 'Faceoff win %',
        // 0% and "took no faceoffs" look the same in this data; only centers reliably take draws
        value: (r) => (r.position === 'C' || r.faceoffWinningPctg > 0 ? r.faceoffWinningPctg : null),
        render: (r) => (r.position === 'C' || r.faceoffWinningPctg > 0 ? pct(r.faceoffWinningPctg) : '—'),
      },
      { key: 'gv', label: 'GV', title: 'Giveaways', hide: 'lg', value: (r) => r.giveaways },
      { key: 'tk', label: 'TK', title: 'Takeaways', hide: 'lg', value: (r) => r.takeaways },
      { key: 'shifts', label: 'Shifts', hide: 'md', value: (r) => r.shifts },
      { key: 'toi', label: 'TOI', title: 'Time on ice', value: (r) => toiSeconds(r.toi), render: (r) => r.toi },
    ],
    [],
  );

  const goalieCols = useMemo<Column<BoxGoalie>[]>(
    () => [
      { key: 'num', label: '#', align: 'center', value: (r) => r.sweaterNumber ?? null },
      {
        key: 'name',
        label: 'Goalie',
        align: 'left',
        sticky: true,
        value: (r) => r.name.default,
        render: (r) => <span className="player-name">{r.name.default}</span>,
      },
      { key: 'sa', label: 'SA', title: 'Shots against', value: (r) => r.shotsAgainst },
      { key: 'sv', label: 'SV', title: 'Saves', value: (r) => r.saves },
      { key: 'ga', label: 'GA', title: 'Goals against', value: (r) => r.goalsAgainst },
      {
        key: 'svpct',
        label: 'SV%',
        title: 'Save percentage',
        value: (r) => (r.shotsAgainst ? r.saves / r.shotsAgainst : null),
        render: (r) => (r.shotsAgainst ? svPct(r.saves / r.shotsAgainst) : '—'),
      },
      { key: 'ev', label: 'EV', title: 'Even-strength saves / shots', value: (r) => r.evenStrengthShotsAgainst },
      { key: 'pp', label: 'PP', title: 'Power-play saves / shots (while shorthanded)', value: (r) => r.powerPlayShotsAgainst },
      { key: 'sh', label: 'SH', title: 'Short-handed saves / shots', value: (r) => r.shorthandedShotsAgainst },
      { key: 'toi', label: 'TOI', title: 'Time on ice', value: (r) => toiSeconds(r.toi), render: (r) => r.toi },
    ],
    [],
  );

  const goalies = (team?.goalies ?? []).filter((g) => toiSeconds(g.toi) > 0);

  return (
    <Card
      title="Box score"
      className="flush"
      right={
        <Segmented
          value={side}
          onChange={setSide}
          options={[
            { value: 'away', label: `${away} (away)` },
            { value: 'home', label: `${home} (home)` },
          ]}
        />
      }
    >
      {box.isPending && <Loading label="Loading box score…" />}
      {box.isError && <ErrorState error={box.error} retry={box.refetch} />}
      {team && (
        <>
          <h3 className="section-head">Forwards</h3>
          <DataTable
            key={`f-${side}`}
            rows={team.forwards}
            columns={skaterCols}
            rowKey={(r) => r.playerId}
            initialSort={{ key: 'p', desc: true }}
            onRowClick={(r) => navigate(`/player/${r.playerId}`)}
          />
          <h3 className="section-head">Defense</h3>
          <DataTable
            key={`d-${side}`}
            rows={team.defense}
            columns={skaterCols}
            rowKey={(r) => r.playerId}
            initialSort={{ key: 'toi', desc: true }}
            onRowClick={(r) => navigate(`/player/${r.playerId}`)}
          />
          <h3 className="section-head">Goalies</h3>
          <DataTable
            key={`g-${side}`}
            rows={goalies}
            columns={goalieCols}
            rowKey={(r) => r.playerId}
            initialSort={{ key: 'toi', desc: true }}
            onRowClick={(r) => navigate(`/player/${r.playerId}`)}
            emptyText="No goalie stats yet"
          />
        </>
      )}
    </Card>
  );
}
