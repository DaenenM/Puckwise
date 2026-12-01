export const pct = (v: number | null | undefined, digits = 1) =>
  v == null ? '—' : `${(v * 100).toFixed(digits)}%`;

/** Save percentage in hockey style: .915 */
export const svPct = (v: number | null | undefined) =>
  v == null ? '—' : v.toFixed(3).replace(/^0/, '');

export const dec = (v: number | null | undefined, digits = 2) => (v == null ? '—' : v.toFixed(digits));

/** Signed decimal, e.g. +2.4 / -1.1 */
export const signedDec = (v: number | null | undefined, digits = 1) =>
  v == null ? '—' : v > 0 ? `+${v.toFixed(digits)}` : v.toFixed(digits);

export const signed = (v: number | null | undefined) => (v == null ? '—' : v > 0 ? `+${v}` : String(v));

/** Seconds -> m:ss */
export const toi = (seconds: number | null | undefined) => {
  if (seconds == null) return '—';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const gameTime = (utc: string) =>
  new Date(utc).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });

export const shortDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

export const height = (inches: number) => `${Math.floor(inches / 12)}'${inches % 12}"`;

export const age = (birthDate: string) => {
  const b = new Date(birthDate);
  const now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) a--;
  return a;
};

export const positionName: Record<string, string> = {
  C: 'Center',
  L: 'Left Wing',
  R: 'Right Wing',
  D: 'Defense',
  G: 'Goalie',
};

export const ordinal = (n: number) => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
};
