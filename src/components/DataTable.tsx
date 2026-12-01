import { useMemo, useState, type ReactNode } from 'react';
import { makeTierer, TIER_LABELS, type Direction, type Tier } from '../utils/tiers';

export interface Column<T> {
  key: string;
  label: string;
  /** Tooltip describing the stat */
  title?: string;
  /** Numeric (or string) value used for sorting and color coding */
  value: (row: T) => number | string | null | undefined;
  /** Display override; defaults to the raw value */
  render?: (row: T) => ReactNode;
  /** If set, cells are color coded by percentile in this direction */
  tier?: Direction;
  align?: 'left' | 'right' | 'center';
  /** Keep this column pinned on horizontal scroll */
  sticky?: boolean;
  /**
   * Responsive priority: hide this column on narrower screens so the table fits
   * without horizontal scrolling. lg = under 1360px, md = under 1100px.
   */
  hide?: 'lg' | 'md';
  /** Initial sort direction when this header is first clicked */
  defaultDesc?: boolean;
  /** Column width in px, used when the table has `fixed` layout (others share the rest) */
  width?: number;
}

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  initialSort?: { key: string; desc: boolean };
  onRowClick?: (row: T) => void;
  /** Show a leading rank column */
  rank?: boolean;
  /** Rows used to compute color percentiles (defaults to `rows`) */
  tierPool?: T[];
  limit?: number;
  /** Draw a cut line (e.g. playoff line) after this many rows, while the table is in its original order */
  dividerAfter?: number;
  /** Fixed layout so several stacked tables line up column-for-column */
  fixed?: boolean;
  emptyText?: string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  initialSort,
  onRowClick,
  rank = false,
  tierPool,
  limit,
  dividerAfter,
  fixed = false,
  emptyText = 'No results',
}: Props<T>) {
  const [sort, setSort] = useState(initialSort);

  const tierers = useMemo(() => {
    const pool = tierPool ?? rows;
    const map = new Map<string, (v: number | null | undefined) => Tier | undefined>();
    for (const c of columns) {
      if (c.tier) map.set(c.key, makeTierer(pool.map((r) => c.value(r) as number), c.tier));
    }
    return map;
  }, [rows, tierPool, columns]);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const dir = sort.desc ? -1 : 1;
    return [...rows].sort((a, b) => {
      const va = col.value(a);
      const vb = col.value(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1; // nulls always last
      if (vb == null) return -1;
      if (typeof va === 'string' || typeof vb === 'string') return String(va).localeCompare(String(vb)) * dir;
      return (va - vb) * dir;
    });
  }, [rows, columns, sort]);

  const visible = limit ? sorted.slice(0, limit) : sorted;

  // The # column shows each row's real rank in the sorted stat (ties share a rank), not its
  // position on screen, so sorting low-to-high counts down from the bottom instead of
  // labelling the worst player "#1". Text columns and unsorted tables fall back to row order.
  const ranks = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!rank || !col || col.align === 'left') return null;
    // Rank 1 = best value: highest, unless the stat is 'lower is better' (GAA, giveaways, …)
    const best = col.tier ? col.tier === 'higher' : (col.defaultDesc ?? true);
    const nums = rows
      .map((r) => col.value(r))
      .filter((v): v is number => typeof v === 'number')
      .sort((x, y) => (best ? y - x : x - y));
    const firstIndex = new Map<number, number>();
    nums.forEach((v, i) => {
      if (!firstIndex.has(v)) firstIndex.set(v, i + 1);
    });
    return (row: T) => {
      const v = col.value(row);
      return typeof v === 'number' ? firstIndex.get(v) : undefined;
    };
  }, [rank, rows, columns, sort]);
  // Only meaningful while rows are in the order they were given (the user hasn't re-sorted).
  const showDivider = dividerAfter != null && sort === initialSort;

  const onHeader = (c: Column<T>) => {
    setSort((s) =>
      s?.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: c.defaultDesc ?? c.align !== 'left' },
    );
  };

  return (
    <div className="table-wrap">
      <table className={`data-table ${fixed ? 'fixed' : ''}`}>
        <thead>
          <tr>
            {rank && <th className="num rank sticky">#</th>}
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  title={c.title}
                  style={fixed && c.width ? { width: c.width } : undefined}
                  className={`${c.align === 'left' ? '' : c.align === 'center' ? 'center' : 'num'} ${c.sticky ? 'sticky' : ''} ${rank && c.sticky ? 'sticky-2' : ''} ${active ? 'sorted col-sorted' : ''} ${c.hide ? `hide-${c.hide}` : ''}`}
                  onClick={() => onHeader(c)}
                  aria-sort={active ? (sort!.desc ? 'descending' : 'ascending') : 'none'}
                >
                  {c.label}
                  <span className="sort-arrow">{active ? (sort!.desc ? '▼' : '▲') : ''}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {visible.length === 0 && (
            <tr>
              <td colSpan={columns.length + (rank ? 1 : 0)} className="empty">
                {emptyText}
              </td>
            </tr>
          )}
          {visible.map((row, i) => (
            <tr
              key={rowKey(row)}
              className={`${onRowClick ? 'clickable' : ''} ${showDivider && i === dividerAfter! - 1 ? 'cut-line' : ''}`}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {rank && <td className="num rank sticky">{ranks ? (ranks(row) ?? '—') : i + 1}</td>}
              {columns.map((c) => {
                const tier = tierers.get(c.key)?.(c.value(row) as number);
                const raw = c.value(row);
                return (
                  <td
                    key={c.key}
                    className={`${c.align === 'left' ? '' : c.align === 'center' ? 'center' : 'num'} ${c.sticky ? 'sticky' : ''} ${rank && c.sticky ? 'sticky-2' : ''} ${tier ? `tier tier-${tier}` : ''} ${c.hide ? `hide-${c.hide}` : ''} ${sort?.key === c.key ? 'col-sorted' : ''}`}
                  >
                    {c.render ? c.render(row) : (raw ?? '—')}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TierLegend() {
  return (
    <div className="legend">
      {(Object.keys(TIER_LABELS) as Tier[]).map((t) => (
        <span key={t} className="legend-item">
          <span className={`legend-swatch tier-${t}`} />
          {TIER_LABELS[t]}
        </span>
      ))}
    </div>
  );
}
