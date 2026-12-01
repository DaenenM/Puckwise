import type { GoalieRow, SkaterRow } from '../api/types';
import type { Column } from './DataTable';
import { TeamLogo } from './ui';
import { dec, pct, signed, svPct, toi } from '../utils/format';

const currentTeam = (teams: string) => teams.split(',').at(-1) ?? teams;

export function skaterColumns(opts: { showTeam?: boolean } = {}): Column<SkaterRow>[] {
  const cols: Column<SkaterRow>[] = [
    {
      key: 'name',
      label: 'Player',
      align: 'left',
      sticky: true,
      width: 180,
      value: (r) => r.lastName,
      render: (r) => <span className="player-name">{r.skaterFullName}</span>,
    },
  ];
  if (opts.showTeam !== false) {
    cols.push({
      key: 'team',
      width: 112,
      label: 'Team',
      align: 'left',
      value: (r) => currentTeam(r.teamAbbrevs),
      render: (r) => (
        <span className="team-cell compact">
          <TeamLogo abbrev={currentTeam(r.teamAbbrevs)} size={20} />
          {r.teamAbbrevs.replace(/,/g, ', ')}
        </span>
      ),
    });
  }
  cols.push(
    { key: 'pos', label: 'Pos', align: 'center', width: 54, value: (r) => r.positionCode },
    { key: 'gp', label: 'GP', title: 'Games played', value: (r) => r.gamesPlayed },
    { key: 'g', label: 'G', title: 'Goals', value: (r) => r.goals, tier: 'higher' },
    { key: 'a', label: 'A', title: 'Assists', value: (r) => r.assists, tier: 'higher' },
    { key: 'p', label: 'P', title: 'Points', value: (r) => r.points, tier: 'higher' },
    { key: 'pm', width: 54, label: '+/-', title: 'Plus/minus', value: (r) => r.plusMinus, render: (r) => signed(r.plusMinus), tier: 'higher' },
    { key: 'ppg', width: 60, label: 'P/GP', title: 'Points per game', value: (r) => r.pointsPerGame, render: (r) => dec(r.pointsPerGame), tier: 'higher' },
    { key: 'ppp', hide: 'md', label: 'PPP', title: 'Power play points', value: (r) => r.ppPoints, tier: 'higher' },
    { key: 'shg', hide: 'lg', label: 'SHG', title: 'Short-handed goals', value: (r) => r.shGoals },
    { key: 'gwg', hide: 'lg', label: 'GWG', title: 'Game-winning goals', value: (r) => r.gameWinningGoals, tier: 'higher' },
    { key: 's', label: 'S', title: 'Shots on goal', value: (r) => r.shots, tier: 'higher' },
    {
      key: 'sgp',
      label: 'S/GP',
      title: 'Shots on goal per game',
      value: (r) => (r.gamesPlayed ? r.shots / r.gamesPlayed : null),
      render: (r) => (r.gamesPlayed ? dec(r.shots / r.gamesPlayed, 1) : '—'),
      tier: 'higher',
    },
    { key: 'spct', width: 68, label: 'S%', title: 'Shooting percentage', value: (r) => r.shootingPct, render: (r) => pct(r.shootingPct), tier: 'higher' },
    { key: 'toi', width: 72, label: 'TOI/GP', title: 'Average time on ice', value: (r) => r.timeOnIcePerGame, render: (r) => toi(r.timeOnIcePerGame), tier: 'higher' },
    { key: 'fo', hide: 'md', width: 68, label: 'FO%', title: 'Faceoff win % (min. 50 faceoffs)', value: (r) => r.faceoffWinPct, render: (r) => pct(r.faceoffWinPct), tier: 'higher' },
    { key: 'pim', hide: 'lg', label: 'PIM', title: 'Penalty minutes', value: (r) => r.penaltyMinutes },
    { key: 'hits', hide: 'md', label: 'HIT', title: 'Hits', value: (r) => r.hits, tier: 'higher' },
    { key: 'blk', hide: 'md', label: 'BLK', title: 'Blocked shots', value: (r) => r.blockedShots, tier: 'higher' },
    { key: 'tk', hide: 'lg', label: 'TK', title: 'Takeaways', value: (r) => r.takeaways, tier: 'higher' },
    { key: 'gv', hide: 'lg', label: 'GV', title: 'Giveaways (fewer is better)', value: (r) => r.giveaways, tier: 'lower' },
  );
  return cols;
}

export function goalieColumns(opts: { showTeam?: boolean } = {}): Column<GoalieRow>[] {
  const cols: Column<GoalieRow>[] = [
    {
      key: 'name',
      label: 'Goalie',
      align: 'left',
      sticky: true,
      width: 180,
      value: (r) => r.lastName,
      render: (r) => <span className="player-name">{r.goalieFullName}</span>,
    },
  ];
  if (opts.showTeam !== false) {
    cols.push({
      key: 'team',
      width: 112,
      label: 'Team',
      align: 'left',
      value: (r) => currentTeam(r.teamAbbrevs),
      render: (r) => (
        <span className="team-cell compact">
          <TeamLogo abbrev={currentTeam(r.teamAbbrevs)} size={20} />
          {r.teamAbbrevs.replace(/,/g, ', ')}
        </span>
      ),
    });
  }
  cols.push(
    { key: 'gp', label: 'GP', title: 'Games played', value: (r) => r.gamesPlayed },
    { key: 'gs', hide: 'lg', label: 'GS', title: 'Games started', value: (r) => r.gamesStarted },
    { key: 'w', label: 'W', title: 'Wins', value: (r) => r.wins, tier: 'higher' },
    { key: 'l', label: 'L', title: 'Losses', value: (r) => r.losses },
    { key: 'otl', label: 'OTL', title: 'Overtime losses', value: (r) => r.otLosses },
    { key: 'gaa', width: 60, label: 'GAA', title: 'Goals against average (lower is better)', value: (r) => r.goalsAgainstAverage, render: (r) => dec(r.goalsAgainstAverage), tier: 'lower' },
    { key: 'svpct', width: 62, label: 'SV%', title: 'Save percentage', value: (r) => r.savePct, render: (r) => svPct(r.savePct), tier: 'higher' },
    { key: 'so', label: 'SO', title: 'Shutouts', value: (r) => r.shutouts, tier: 'higher' },
    { key: 'sa', hide: 'md', label: 'SA', title: 'Shots against', value: (r) => r.shotsAgainst },
    { key: 'sv', label: 'SV', title: 'Saves', value: (r) => r.saves, tier: 'higher' },
    { key: 'ga', hide: 'md', label: 'GA', title: 'Goals against', value: (r) => r.goalsAgainst },
  );
  return cols;
}

export { currentTeam };
