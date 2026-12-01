import type { Game, PeriodDescriptor } from '../api/types';
import { gameTime, ordinal } from './format';

export const isLive = (g: Game) => g.gameState === 'LIVE' || g.gameState === 'CRIT';
export const isDone = (g: Game) => g.gameState === 'OFF' || g.gameState === 'FINAL';

/** "1st", "2nd", "3rd", "OT", "2OT" (playoffs), "SO" */
export function periodLabel(pd?: PeriodDescriptor): string {
  if (!pd) return '';
  if (pd.periodType === 'SO') return 'SO';
  if (pd.periodType === 'OT') return pd.number > 4 ? `${pd.number - 3}OT` : 'OT';
  return ordinal(pd.number);
}

/** Long form for section headings: "1st Period", "Overtime", "Shootout" */
export function periodName(pd: PeriodDescriptor): string {
  if (pd.periodType === 'SO') return 'Shootout';
  if (pd.periodType === 'OT') return pd.number > 4 ? `${ordinal(pd.number - 3)} Overtime` : 'Overtime';
  return `${ordinal(pd.number)} Period`;
}

export function gameStatus(g: Game): string {
  if (isLive(g)) {
    const p = periodLabel(g.periodDescriptor);
    if (!p || !g.clock) return 'LIVE';
    if (g.clock.inIntermission) return `${p} INT`;
    return g.periodDescriptor?.periodType === 'SO' ? 'Shootout' : `${p} ${g.clock.timeRemaining}`;
  }
  if (isDone(g)) {
    const t = g.gameOutcome?.lastPeriodType ?? g.periodDescriptor?.periodType;
    return t && t !== 'REG' ? `Final/${t}` : 'Final';
  }
  if (g.gameScheduleState && g.gameScheduleState !== 'OK') return g.gameScheduleState;
  return gameTime(g.startTimeUTC);
}
