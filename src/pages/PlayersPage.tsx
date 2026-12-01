import { useDeferredValue, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGoalies, useSkaters, useTeams } from '../api/queries';
import { formatSeason, previousSeasons, seasonIdFor } from '../api/nhl';
import { DataTable, TierLegend } from '../components/DataTable';
import { goalieColumns, skaterColumns } from '../components/playerColumns';
import { ErrorState, Loading, Segmented } from '../components/ui';

type Kind = 'skaters' | 'goalies';
type Pos = 'all' | 'F' | 'C' | 'L' | 'R' | 'D';

const PAGE = 50;

const matchesFilters = (name: string, teamAbbrevs: string, team: string, query: string) =>
  (!team || teamAbbrevs.split(',').includes(team)) && (!query || name.toLowerCase().includes(query));

export default function PlayersPage() {
  const navigate = useNavigate();
  const [kind, setKind] = useState<Kind>('skaters');
  const [season, setSeason] = useState(seasonIdFor());
  const [gameType, setGameType] = useState<'2' | '3'>('2');
  const [team, setTeam] = useState('');
  const [pos, setPos] = useState<Pos>('all');
  const [minGp, setMinGp] = useState(5);
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const query = useDeferredValue(search.trim().toLowerCase());

  const skaters = useSkaters(season, Number(gameType));
  const goalies = useGoalies(season, Number(gameType));
  const teams = useTeams();
  const active = kind === 'skaters' ? skaters : goalies;

  // Slider tops out at the most games anyone has actually played (not a fixed 60), and the
  // heavy filtering/recoloring runs on a deferred copy so dragging stays smooth.
  const maxGp = useMemo(() => {
    const list = (kind === 'skaters' ? skaters.data : goalies.data) ?? [];
    return Math.max(1, ...list.map((p) => p.gamesPlayed));
  }, [kind, skaters.data, goalies.data]);
  const minGpValue = Math.min(minGp, maxGp);
  const minGpDeferred = useDeferredValue(minGpValue);

  const teamOptions = useMemo(
    () => (teams.data ?? []).map((t) => ({ abbrev: t.abbrev, name: t.teamName.default })).sort((a, b) => a.name.localeCompare(b.name)),
    [teams.data],
  );

  // The pool colors are computed against: everyone meeting GP + position filters, regardless of team/search.
  const skaterPool = useMemo(
    () =>
      (skaters.data ?? []).filter(
        (s) =>
          s.gamesPlayed >= minGpDeferred &&
          (pos === 'all' || (pos === 'F' ? s.positionCode !== 'D' : s.positionCode === pos)),
      ),
    [skaters.data, minGpDeferred, pos],
  );
  const goaliePool = useMemo(() => (goalies.data ?? []).filter((g) => g.gamesPlayed >= minGpDeferred), [goalies.data, minGpDeferred]);

  const skaterRows = useMemo(
    () => skaterPool.filter((s) => matchesFilters(s.skaterFullName, s.teamAbbrevs, team, query)),
    [skaterPool, team, query],
  );
  const goalieRows = useMemo(
    () => goaliePool.filter((g) => matchesFilters(g.goalieFullName, g.teamAbbrevs, team, query)),
    [goaliePool, team, query],
  );

  const sColumns = useMemo(() => skaterColumns(), []);
  const gColumns = useMemo(() => goalieColumns(), []);
  const total = kind === 'skaters' ? skaterRows.length : goalieRows.length;

  const resetPaging = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setShown(PAGE);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Players</h1>
          <p className="muted">Filter, search and sort every skater and goalie. Colors rank each stat against the filtered pool.</p>
        </div>
        <Segmented
          value={kind}
          onChange={resetPaging(setKind)}
          options={[
            { value: 'skaters', label: 'Skaters' },
            { value: 'goalies', label: 'Goalies' },
          ]}
        />
      </div>

      <div className="filters card">
        <label className="field grow">
          <span className="label">Search</span>
          <input
            type="search"
            placeholder="Player name…"
            value={search}
            onChange={(e) => resetPaging(setSearch)(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="label">Season</span>
          <select value={season} onChange={(e) => resetPaging(setSeason)(Number(e.target.value))}>
            {previousSeasons(10).map((s) => (
              <option key={s} value={s}>
                {formatSeason(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="label">Type</span>
          <select value={gameType} onChange={(e) => resetPaging(setGameType)(e.target.value as '2' | '3')}>
            <option value="2">Regular season</option>
            <option value="3">Playoffs</option>
          </select>
        </label>
        <label className="field">
          <span className="label">Team</span>
          <select value={team} onChange={(e) => resetPaging(setTeam)(e.target.value)}>
            <option value="">All teams</option>
            {teamOptions.map((t) => (
              <option key={t.abbrev} value={t.abbrev}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {kind === 'skaters' && (
          <div className="field">
            <span className="label">Position</span>
            <Segmented
              value={pos}
              onChange={resetPaging(setPos)}
              options={[
                { value: 'all', label: 'All' },
                { value: 'F', label: 'F' },
                { value: 'C', label: 'C' },
                { value: 'L', label: 'LW' },
                { value: 'R', label: 'RW' },
                { value: 'D', label: 'D' },
              ]}
            />
          </div>
        )}
        <label className="field min-games">
          <span className="min-games-head">
            <span className="label">Min games</span>
            <span className="min-games-value">{minGpValue}</span>
          </span>
          <input
            type="range"
            min={0}
            max={maxGp}
            step={1}
            value={minGpValue}
            onChange={(e) => resetPaging(setMinGp)(Number(e.target.value))}
            aria-label="Minimum games played"
          />
        </label>
      </div>

      {active.isPending && <Loading label={`Loading ${kind}…`} />}
      {active.isError && <ErrorState error={active.error} retry={active.refetch} />}
      {active.isSuccess && (
        <div className="card flush players-table">
          <div className="table-meta">
            <span className="muted small">
              {total} {kind} · {formatSeason(season)} {gameType === '3' ? 'playoffs' : 'regular season'}
            </span>
            <TierLegend />
          </div>
          {kind === 'skaters' ? (
            <DataTable
              key={`s-${season}-${gameType}`}
              rows={skaterRows}
              columns={sColumns}
              rowKey={(r) => r.playerId}
              initialSort={{ key: 'p', desc: true }}
              tierPool={skaterPool}
              rank
              fixed
              limit={shown}
              onRowClick={(r) => navigate(`/player/${r.playerId}`)}
              emptyText="No skaters match these filters"
            />
          ) : (
            <DataTable
              key={`g-${season}-${gameType}`}
              rows={goalieRows}
              columns={gColumns}
              rowKey={(r) => r.playerId}
              initialSort={{ key: 'w', desc: true }}
              tierPool={goaliePool}
              rank
              fixed
              limit={shown}
              onRowClick={(r) => navigate(`/player/${r.playerId}`)}
              emptyText="No goalies match these filters"
            />
          )}
          {total > shown && (
            <div className="more">
              <button className="btn" onClick={() => setShown((n) => n + PAGE)}>
                Show more ({total - shown} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
