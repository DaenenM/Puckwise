import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTeams, type TeamRow } from '../api/queries';
import { DataTable, TierLegend, type Column } from '../components/DataTable';
import { ErrorState, Loading, ResultChip, Segmented, TeamLogo } from '../components/ui';
import { dec, pct, signed, signedDec } from '../utils/format';

type View = 'standings' | 'stats' | 'splits';

const teamCol: Column<TeamRow> = {
  key: 'team',
  label: 'Team',
  align: 'left',
  sticky: true,
  value: (t) => t.teamName.default,
  render: (t) => (
    <span className="team-cell">
      <TeamLogo abbrev={t.abbrev} src={t.teamLogo} size={24} />
      <span className="team-cell-name">{t.teamName.default}</span>
      <span className="team-cell-abbrev">{t.abbrev}</span>
    </span>
  ),
};

const record = (w: number, l: number, o: number) => `${w}-${l}-${o}`;

const COLUMNS: Record<View, Column<TeamRow>[]> = {
  standings: [
    teamCol,
    { key: 'gp', label: 'GP', title: 'Games played', value: (t) => t.gamesPlayed },
    { key: 'w', label: 'W', title: 'Wins', value: (t) => t.wins, tier: 'higher' },
    { key: 'l', label: 'L', title: 'Regulation losses', value: (t) => t.losses, tier: 'lower' },
    { key: 'otl', label: 'OTL', title: 'Overtime/shootout losses', value: (t) => t.otLosses },
    { key: 'pts', label: 'PTS', title: 'Points', value: (t) => t.points, tier: 'higher' },
    { key: 'ptpct', label: 'P%', title: 'Points percentage', value: (t) => t.pointPctg, render: (t) => pct(t.pointPctg), tier: 'higher' },
    { key: 'rw', hide: 'lg', label: 'RW', title: 'Regulation wins', value: (t) => t.regulationWins, tier: 'higher' },
    { key: 'gf', hide: 'md', label: 'GF', title: 'Goals for', value: (t) => t.goalFor, tier: 'higher' },
    { key: 'ga', hide: 'md', label: 'GA', title: 'Goals against', value: (t) => t.goalAgainst, tier: 'lower' },
    { key: 'diff', label: 'DIFF', title: 'Goal differential', value: (t) => t.goalDifferential, render: (t) => signed(t.goalDifferential), tier: 'higher' },
    { key: 'sf', label: 'SF/GP', title: 'Shots for per game', value: (t) => t.shotsForPerGame, render: (t) => dec(t.shotsForPerGame, 1), tier: 'higher' },
    { key: 'sa', label: 'SA/GP', title: 'Shots against per game', value: (t) => t.shotsAgainstPerGame, render: (t) => dec(t.shotsAgainstPerGame, 1), tier: 'lower' },
    {
      key: 'l10',
      label: 'L10',
      title: 'Record in last 10 games',
      value: (t) => t.l10Wins * 2 + t.l10OtLosses,
      render: (t) => record(t.l10Wins, t.l10Losses, t.l10OtLosses),
      tier: 'higher',
    },
    {
      key: 'strk',
      label: 'STRK',
      title: 'Current streak',
      align: 'center',
      value: (t) => (t.streakCode === 'W' ? t.streakCount : -t.streakCount),
      render: (t) => (
        <ResultChip
          result={t.streakCode === 'W' ? 'W' : t.streakCode === 'L' ? 'L' : 'OTL'}
          label={`${t.streakCode}${t.streakCount}`}
        />
      ),
    },
  ],
  stats: [
    teamCol,
    { key: 'gp', label: 'GP', value: (t) => t.gamesPlayed },
    { key: 'gfpg', label: 'GF/GP', title: 'Goals for per game', value: (t) => t.goalsForPerGame, render: (t) => dec(t.goalsForPerGame), tier: 'higher' },
    { key: 'gapg', label: 'GA/GP', title: 'Goals against per game', value: (t) => t.goalsAgainstPerGame, render: (t) => dec(t.goalsAgainstPerGame), tier: 'lower' },
    { key: 'pp', label: 'PP%', title: 'Power play %', value: (t) => t.powerPlayPct, render: (t) => pct(t.powerPlayPct), tier: 'higher' },
    { key: 'pk', label: 'PK%', title: 'Penalty kill %', value: (t) => t.penaltyKillPct, render: (t) => pct(t.penaltyKillPct), tier: 'higher' },
    { key: 'sf', label: 'SF/GP', title: 'Shots for per game', value: (t) => t.shotsForPerGame, render: (t) => dec(t.shotsForPerGame, 1), tier: 'higher' },
    { key: 'sa', label: 'SA/GP', title: 'Shots against per game', value: (t) => t.shotsAgainstPerGame, render: (t) => dec(t.shotsAgainstPerGame, 1), tier: 'lower' },
    {
      key: 'sdiff',
      label: 'S DIFF',
      title: 'Shot differential per game',
      value: (t) => (t.shotsForPerGame != null && t.shotsAgainstPerGame != null ? t.shotsForPerGame - t.shotsAgainstPerGame : null),
      render: (t) => (t.shotsForPerGame != null && t.shotsAgainstPerGame != null ? signedDec(t.shotsForPerGame - t.shotsAgainstPerGame) : '—'),
      tier: 'higher',
    },
    { key: 'fo', label: 'FO%', title: 'Faceoff win %', value: (t) => t.faceoffWinPct, render: (t) => pct(t.faceoffWinPct), tier: 'higher' },
  ],
  splits: [
    teamCol,
    {
      key: 'home',
      label: 'Home',
      title: 'Home record (sorted by home points)',
      value: (t) => t.homeWins * 2 + t.homeOtLosses,
      render: (t) => record(t.homeWins, t.homeLosses, t.homeOtLosses),
      tier: 'higher',
    },
    {
      key: 'road',
      label: 'Road',
      title: 'Road record (sorted by road points)',
      value: (t) => t.roadWins * 2 + t.roadOtLosses,
      render: (t) => record(t.roadWins, t.roadLosses, t.roadOtLosses),
      tier: 'higher',
    },
    {
      key: 'l10',
      label: 'Last 10',
      value: (t) => t.l10Wins * 2 + t.l10OtLosses,
      render: (t) => record(t.l10Wins, t.l10Losses, t.l10OtLosses),
      tier: 'higher',
    },
    { key: 'div', label: 'Div rank', value: (t) => t.divisionSequence, tier: 'lower' },
    { key: 'conf', label: 'Conf rank', value: (t) => t.conferenceSequence, tier: 'lower' },
    { key: 'lg', label: 'League rank', value: (t) => t.leagueSequence, tier: 'lower' },
  ],
};

const INITIAL_SORT: Record<View, { key: string; desc: boolean }> = {
  standings: { key: 'pts', desc: true },
  stats: { key: 'gfpg', desc: true },
  splits: { key: 'lg', desc: false },
};

type Grouping = 'wildcard' | 'division' | 'conference' | 'league';

interface Section {
  title: string;
  rows: TeamRow[];
  /** Playoff cut line after this many rows */
  dividerAfter?: number;
}

interface Block {
  /** Optional heading over a set of sections (e.g. "Eastern Conference" in the wild card view) */
  heading?: string;
  sections: Section[];
}

const by = (key: keyof TeamRow) => (x: TeamRow, y: TeamRow) => (x[key] as number) - (y[key] as number);
const uniq = (xs: string[]) => [...new Set(xs)].sort();

/** Splits teams into the NHL's standard standings layouts, in official (tiebreaker-aware) order. */
function buildBlocks(teams: TeamRow[], grouping: Grouping): Block[] {
  const conferences = uniq(teams.map((t) => t.conferenceName));
  const divisionsOf = (conf: string) => uniq(teams.filter((t) => t.conferenceName === conf).map((t) => t.divisionName));

  switch (grouping) {
    case 'league':
      return [{ sections: [{ title: 'National Hockey League', rows: [...teams].sort(by('leagueSequence')) }] }];
    case 'conference':
      return [
        {
          sections: conferences.map((c) => ({
            title: `${c} Conference`,
            rows: teams.filter((t) => t.conferenceName === c).sort(by('conferenceSequence')),
          })),
        },
      ];
    case 'division':
      return [
        {
          sections: conferences.flatMap(divisionsOf).map((d) => ({
            title: `${d} Division`,
            rows: teams.filter((t) => t.divisionName === d).sort(by('divisionSequence')),
          })),
        },
      ];
    case 'wildcard':
      // Per conference: top 3 of each division qualify, then the next two best records are the wild cards.
      return conferences.map((c) => {
        const confTeams = teams.filter((t) => t.conferenceName === c);
        const isDivisionSpot = (t: TeamRow) => t.wildcardSequence === 0 || (t.wildcardSequence == null && t.divisionSequence <= 3);
        return {
          heading: `${c} Conference`,
          sections: [
            ...divisionsOf(c).map((d) => ({
              title: `${d} Division`,
              rows: confTeams.filter((t) => t.divisionName === d && isDivisionSpot(t)).sort(by('divisionSequence')),
            })),
            {
              title: 'Wild Card',
              rows: confTeams.filter((t) => !isDivisionSpot(t)).sort(by('wildcardSequence')),
              dividerAfter: 2,
            },
          ],
        };
      });
  }
}

export default function TeamsPage() {
  const teams = useTeams();
  const navigate = useNavigate();
  const [view, setView] = useState<View>('standings');
  const [grouping, setGrouping] = useState<Grouping>('wildcard');

  const blocks = useMemo(() => buildBlocks(teams.data ?? [], grouping), [teams.data, grouping]);
  // Standings keep the official order (which includes tiebreakers); stat views sort by their headline stat.
  const initialSort = view === 'standings' ? undefined : INITIAL_SORT[view];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Teams</h1>
          <p className="muted">Click any column to sort. Colors compare each team to the whole league.</p>
        </div>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'standings', label: 'Standings' },
            { value: 'stats', label: 'Team stats' },
            { value: 'splits', label: 'Splits & ranks' },
          ]}
        />
      </div>

      <div className="tabs" role="tablist" aria-label="Standings grouping">
        {(
          [
            ['wildcard', 'Wild Card'],
            ['division', 'Division'],
            ['conference', 'Conference'],
            ['league', 'League'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={grouping === value}
            className={grouping === value ? 'active' : ''}
            onClick={() => setGrouping(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {teams.isPending && <Loading label="Loading teams…" />}
      {teams.isError && <ErrorState error={teams.error} retry={teams.refetch} />}
      {teams.data &&
        blocks.map((block, bi) => (
          <div key={block.heading ?? bi} className="standings-block">
            {block.heading && <h2 className="block-heading">{block.heading}</h2>}
            {block.sections.map((section) => (
              <div key={section.title} className="card flush">
                <h3 className="section-head">
                  {section.title}
                  {section.dividerAfter != null && <span className="muted small"> · dashed line = playoff cutoff</span>}
                </h3>
                <DataTable
                  key={`${view}-${grouping}`}
                  rows={section.rows}
                  columns={COLUMNS[view]}
                  rowKey={(t) => t.abbrev}
                  initialSort={initialSort}
                  tierPool={teams.data}
                  rank
                  fixed
                  dividerAfter={section.dividerAfter}
                  onRowClick={(t) => navigate(`/team/${t.abbrev}`)}
                />
              </div>
            ))}
          </div>
        ))}
      {teams.data && <TierLegend />}
    </>
  );
}
