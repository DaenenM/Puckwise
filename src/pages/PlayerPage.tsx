import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePlayer } from '../api/queries';
import { formatSeason } from '../api/nhl';
import type { PlayerSeasonTotal } from '../api/types';
import { DataTable, type Column } from '../components/DataTable';
import { Card, ErrorState, Loading, ResultChip, Segmented, TeamLogo } from '../components/ui';
import { PlayerStatCards, type StatBag } from '../components/PlayerStatCards';
import { age, dec, height, positionName, shortDate, signed, svPct } from '../utils/format';

type Row = Record<string, any>;

export default function PlayerPage() {
  const { id = '' } = useParams();
  const player = usePlayer(id);
  const [careerType, setCareerType] = useState<'2' | '3'>('2');
  const [careerCardType, setCareerCardType] = useState<'regularSeason' | 'playoffs'>('regularSeason');

  const isGoalie = player.data?.position === 'G';

  const career = useMemo(
    () =>
      (player.data?.seasonTotals ?? []).filter(
        (s) => s.leagueAbbrev === 'NHL' && s.gameTypeId === Number(careerType),
      ),
    [player.data, careerType],
  );

  if (player.isPending) return <Loading label="Loading player…" />;
  if (player.isError) return <ErrorState error={player.error} retry={player.refetch} />;

  const p = player.data;
  // featuredStats has the core season line; the matching seasonTotals row adds TOI, faceoff %, shots against, etc.
  // Only merge when the player has a single NHL row this season (a traded player has one row per team).
  const featuredSeason = p.featuredStats?.season;
  const seasonRows = (p.seasonTotals ?? []).filter(
    (r) => r.season === featuredSeason && r.gameTypeId === 2 && r.leagueAbbrev === 'NHL',
  );
  const subSeason = p.featuredStats?.regularSeason?.subSeason;
  const season: StatBag | undefined = subSeason && {
    ...(seasonRows.length === 1 ? seasonRows[0] : {}),
    ...subSeason,
  };
  const careerRegular = p.careerTotals?.regularSeason;
  const careerStats = p.careerTotals?.[careerCardType];

  const last5Cols: Column<Row>[] = [
    { key: 'date', label: 'Date', align: 'left', value: (r) => r.gameDate, render: (r) => shortDate(r.gameDate) },
    {
      key: 'opp',
      label: 'Opponent',
      align: 'left',
      value: (r) => r.opponentAbbrev,
      render: (r) => (
        <span className="team-cell compact">
          {r.homeRoadFlag === 'H' ? 'vs' : '@'} <TeamLogo abbrev={r.opponentAbbrev} size={20} /> {r.opponentAbbrev}
        </span>
      ),
    },
    ...(isGoalie
      ? ([
          {
            key: 'dec',
            label: 'Dec',
            align: 'center',
            value: (r) => r.decision ?? '',
            render: (r) =>
              r.decision ? <ResultChip result={r.decision === 'W' ? 'W' : r.decision === 'L' ? 'L' : 'OTL'} label={r.decision} /> : '—',
          },
          { key: 'sa', label: 'SA', value: (r) => r.shotsAgainst },
          { key: 'ga', label: 'GA', value: (r) => r.goalsAgainst, tier: 'lower' },
          { key: 'sv', label: 'SV%', value: (r) => r.savePctg, render: (r) => svPct(r.savePctg), tier: 'higher' },
          { key: 'toi', label: 'TOI', value: (r) => r.toi },
        ] as Column<Row>[])
      : ([
          { key: 'g', label: 'G', value: (r) => r.goals, tier: 'higher' },
          { key: 'a', label: 'A', value: (r) => r.assists, tier: 'higher' },
          { key: 'p', label: 'P', value: (r) => r.points, tier: 'higher' },
          { key: 'pm', label: '+/-', value: (r) => r.plusMinus, render: (r) => signed(r.plusMinus), tier: 'higher' },
          { key: 's', label: 'S', value: (r) => r.shots },
          { key: 'pim', label: 'PIM', value: (r) => r.pim },
          { key: 'toi', label: 'TOI', value: (r) => r.toi },
        ] as Column<Row>[])),
  ];

  const careerCols: Column<PlayerSeasonTotal>[] = [
    { key: 'season', label: 'Season', align: 'left', sticky: true, value: (r) => r.season, render: (r) => formatSeason(r.season) },
    { key: 'team', label: 'Team', align: 'left', value: (r) => r.teamName.default },
    { key: 'gp', label: 'GP', value: (r) => r.gamesPlayed },
    ...(isGoalie
      ? ([
          { key: 'w', label: 'W', value: (r) => r.wins },
          { key: 'l', label: 'L', value: (r) => r.losses },
          { key: 'otl', label: 'OTL', value: (r) => r.otLosses },
          { key: 'gaa', label: 'GAA', value: (r) => r.goalsAgainstAvg, render: (r) => dec(r.goalsAgainstAvg), tier: 'lower' },
          { key: 'svpct', label: 'SV%', value: (r) => r.savePctg, render: (r) => svPct(r.savePctg), tier: 'higher' },
          { key: 'so', label: 'SO', value: (r) => r.shutouts },
        ] as Column<PlayerSeasonTotal>[])
      : ([
          { key: 'g', label: 'G', value: (r) => r.goals },
          { key: 'a', label: 'A', value: (r) => r.assists },
          { key: 'p', label: 'P', value: (r) => r.points },
          {
            key: 'ppg',
            label: 'P/GP',
            value: (r) => (r.gamesPlayed ? (r.points ?? 0) / r.gamesPlayed : null),
            render: (r) => (r.gamesPlayed ? dec((r.points ?? 0) / r.gamesPlayed) : '—'),
            tier: 'higher',
          },
          { key: 'pm', label: '+/-', value: (r) => r.plusMinus, render: (r) => signed(r.plusMinus) },
          { key: 'pim', label: 'PIM', value: (r) => r.pim },
        ] as Column<PlayerSeasonTotal>[])),
  ];

  const bio = [
    ['Age', age(p.birthDate)],
    ['Height', height(p.heightInInches)],
    ['Weight', `${p.weightInPounds} lb`],
    [isGoalie ? 'Catches' : 'Shoots', p.shootsCatches],
    ['Born', [p.birthCity?.default, p.birthCountry].filter(Boolean).join(', ')],
    [
      'Draft',
      p.draftDetails
        ? `${p.draftDetails.year} · ${p.draftDetails.teamAbbrev} · Rd ${p.draftDetails.round}, #${p.draftDetails.overallPick} overall`
        : 'Undrafted',
    ],
  ] as const;

  return (
    <>
      {p.currentTeamAbbrev ? (
        <Link to={`/team/${p.currentTeamAbbrev}`} className="back">← {p.fullTeamName?.default ?? 'Team'}</Link>
      ) : (
        <Link to="/players" className="back">← Players</Link>
      )}

      <section className="player-hero card">
        <img className="headshot" src={p.headshot} alt="" width={120} height={120} />
        <div className="player-hero-main">
          <div className="muted">
            {p.sweaterNumber != null && <strong className="sweater">#{p.sweaterNumber}</strong>} {positionName[p.position] ?? p.position}
            {p.currentTeamAbbrev && <> · {p.fullTeamName?.default}</>}
          </div>
          <h1>
            {p.firstName.default} {p.lastName.default}
          </h1>
          <dl className="bio">
            {bio.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        {p.currentTeamAbbrev && <TeamLogo abbrev={p.currentTeamAbbrev} src={p.teamLogo} size={72} />}
      </section>

      {season && (
        <>
          <h2 className="section-title">
            {p.featuredStats && formatSeason(p.featuredStats.season)} regular season
            {careerRegular && <span className="muted small section-note"> · rate stats compared with career average</span>}
          </h2>
          <PlayerStatCards stats={season} isGoalie={isGoalie} compareTo={careerRegular} />
        </>
      )}

      {p.careerTotals?.regularSeason && (
        <>
          <div className="section-row">
            <h2 className="section-title">NHL career</h2>
            <Segmented
              value={careerCardType}
              onChange={setCareerCardType}
              options={[
                { value: 'regularSeason', label: 'Regular season' },
                { value: 'playoffs', label: 'Playoffs' },
              ]}
            />
          </div>
          {careerStats ? (
            <PlayerStatCards stats={careerStats} isGoalie={isGoalie} />
          ) : (
            <div className="state">No NHL playoff games yet.</div>
          )}
        </>
      )}

      {p.last5Games && p.last5Games.length > 0 && (
        <Card title="Last 5 games" className="flush">
          <DataTable rows={p.last5Games} columns={last5Cols} rowKey={(r) => r.gameId} initialSort={{ key: 'date', desc: true }} />
        </Card>
      )}

      <Card
        title="NHL career by season"
        className="flush"
        right={
          <Segmented
            value={careerType}
            onChange={setCareerType}
            options={[
              { value: '2', label: 'Regular season' },
              { value: '3', label: 'Playoffs' },
            ]}
          />
        }
      >
        <p className="muted small pad">Rate stats are colored against the rest of this player's career (totals aren't, since the current season is still in progress).</p>
        <DataTable
          key={careerType}
          rows={career}
          columns={careerCols}
          rowKey={(r) => `${r.season}-${r.teamName.default}`}
          initialSort={{ key: 'season', desc: true }}
          emptyText="No NHL games for this selection"
        />
      </Card>
    </>
  );
}
