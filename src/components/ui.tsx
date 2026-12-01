import { useRef, type ReactNode } from 'react';

export function TeamLogo({ abbrev, src, size = 32 }: { abbrev: string; src?: string; size?: number }) {
  const url = src ?? `https://assets.nhle.com/logos/nhl/svg/${abbrev}_dark.svg`;
  return (
    <img
      className="team-logo"
      src={url.replace('_light.svg', '_dark.svg')}
      alt={abbrev}
      width={size}
      height={size}
      loading="lazy"
    />
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          className={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Card({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="state">
      <div className="spinner" />
      {label}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="state error">
      <strong>Couldn't load data.</strong>
      <span>{error instanceof Error ? error.message : String(error)}</span>
      {retry && (
        <button className="btn" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export type Result = 'W' | 'L' | 'OTL';

export function ResultChip({ result, label }: { result: Result; label?: string }) {
  return <span className={`chip chip-${result.toLowerCase()}`}>{label ?? result}</span>;
}

export function StatTile({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="stat-tile">
      <div className="label">{label}</div>
      <div className={`value ${tone ? `tier-${tone}` : ''}`}>{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

/**
 * Equal-width tabs with a highlight that slides to the selected tab.
 * Arrow keys move between enabled tabs (roving tabindex, per the WAI-ARIA tabs pattern).
 */
export function SlideTabs<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; disabled?: boolean; hint?: string }[];
  value: T;
  onChange: (v: T) => void;
  /** Accessible name for the tab list */
  label: string;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const n = options.length;

  const move = (dir: 1 | -1) => {
    for (let step = 1; step < n; step++) {
      const i = (((index + dir * step) % n) + n) % n;
      if (!options[i].disabled) {
        onChange(options[i].value);
        buttons.current[i]?.focus();
        return;
      }
    }
  };

  return (
    <div
      className="slide-tabs"
      role="tablist"
      aria-label={label}
      style={{ ['--n' as string]: n }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          move(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      <span className="slide-thumb" style={{ transform: `translateX(${index * 100}%)` }} aria-hidden />
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            buttons.current[i] = el;
          }}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          disabled={o.disabled}
          title={o.disabled ? o.hint : undefined}
          className={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
