export type Localized = { default: string; fr?: string };

export type GameState = 'FUT' | 'PRE' | 'LIVE' | 'CRIT' | 'FINAL' | 'OFF' | string;

export interface GameTeam {
  id: number;
  abbrev: string;
  commonName?: Localized;
  placeName?: Localized;
  logo: string;
  darkLogo?: string;
  score?: number;
}

export interface PeriodDescriptor {
  number: number;
  periodType: 'REG' | 'OT' | 'SO';
}

export interface Game {
  id: number;
  season: number;
  gameType: number; // 1 pre, 2 regular, 3 playoffs
  gameDate?: string;
  startTimeUTC: string;
  gameState: GameState;
  gameScheduleState?: string; // OK, PPD (postponed), CNCL, ...

  venue?: Localized;
  awayTeam: GameTeam;
  homeTeam: GameTeam;
  periodDescriptor?: PeriodDescriptor;
  /** Present on live games from the gamecenter endpoints */
  clock?: { timeRemaining: string; secondsRemaining: number; running: boolean; inIntermission: boolean };
  gameOutcome?: { lastPeriodType: 'REG' | 'OT' | 'SO' };
  tvBroadcasts?: { network: string; countryCode: string }[];
}

export interface ScheduleDay {
  date: string;
  dayAbbrev: string;
  numberOfGames: number;
  games: Game[];
}

export interface ScheduleResponse {
  nextStartDate?: string;
  previousStartDate?: string;
  gameWeek: ScheduleDay[];
}

export interface Standing {
  seasonId: number;
  teamAbbrev: Localized;
  teamName: Localized;
  teamCommonName: Localized;
  placeName: Localized;
  teamLogo: string;
  conferenceName: string;
  divisionName: string;
  divisionSequence: number;
  conferenceSequence: number;
  leagueSequence: number;
  wildcardSequence: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  otLosses: number;
  points: number;
  pointPctg: number;
  regulationWins: number;
  goalFor: number;
  goalAgainst: number;
  goalDifferential: number;
  homeGamesPlayed: number;
  roadGamesPlayed: number;
  homeGoalsFor: number;
  homeGoalsAgainst: number;
  roadGoalsFor: number;
  roadGoalsAgainst: number;
  homeWins: number;
  homeLosses: number;
  homeOtLosses: number;
  roadWins: number;
  roadLosses: number;
  roadOtLosses: number;
  l10GoalsFor: number;
  l10GoalsAgainst: number;
  l10GamesPlayed: number;
  l10Wins: number;
  l10Losses: number;
  l10OtLosses: number;
  streakCode: string;
  streakCount: number;
}

export interface TeamSummary {
  teamId: number;
  teamFullName: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  otLosses: number;
  points: number;
  pointPct: number;
  goalsForPerGame: number;
  goalsAgainstPerGame: number;
  powerPlayPct: number;
  penaltyKillPct: number;
  shotsForPerGame: number;
  shotsAgainstPerGame: number;
  faceoffWinPct: number;
}

export interface SkaterRow {
  playerId: number;
  skaterFullName: string;
  lastName: string;
  teamAbbrevs: string;
  positionCode: 'C' | 'L' | 'R' | 'D';
  gamesPlayed: number;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number;
  penaltyMinutes: number;
  pointsPerGame: number;
  ppGoals: number;
  ppPoints: number;
  shGoals: number;
  gameWinningGoals: number;
  shots: number;
  shootingPct: number | null;
  timeOnIcePerGame: number;
  faceoffWinPct: number | null;
  // merged from /skater/realtime
  hits?: number;
  blockedShots?: number;
  takeaways?: number;
  giveaways?: number;
}

export interface GoalieRow {
  playerId: number;
  goalieFullName: string;
  lastName: string;
  teamAbbrevs: string;
  gamesPlayed: number;
  gamesStarted: number;
  wins: number;
  losses: number;
  otLosses: number;
  goalsAgainstAverage: number;
  savePct: number;
  shutouts: number;
  saves: number;
  shotsAgainst: number;
  goalsAgainst: number;
}

export interface RosterPlayer {
  id: number;
  headshot: string;
  firstName: Localized;
  lastName: Localized;
  sweaterNumber?: number;
  positionCode: string;
  shootsCatches: string;
  heightInInches: number;
  weightInPounds: number;
  birthDate: string;
  birthCountry: string;
}

export interface Roster {
  forwards: RosterPlayer[];
  defensemen: RosterPlayer[];
  goalies: RosterPlayer[];
}

export interface PlayerSeasonTotal {
  season: number;
  gameTypeId: number;
  leagueAbbrev: string;
  teamName: Localized;
  gamesPlayed: number;
  goals?: number;
  assists?: number;
  points?: number;
  plusMinus?: number;
  pim?: number;
  wins?: number;
  losses?: number;
  otLosses?: number;
  goalsAgainstAvg?: number;
  savePctg?: number;
  shutouts?: number;
}

export interface PlayerLanding {
  playerId: number;
  firstName: Localized;
  lastName: Localized;
  currentTeamAbbrev?: string;
  fullTeamName?: Localized;
  teamLogo?: string;
  sweaterNumber?: number;
  position: string;
  headshot: string;
  heightInInches: number;
  weightInPounds: number;
  birthDate: string;
  birthCity?: Localized;
  birthCountry?: string;
  shootsCatches: string;
  draftDetails?: { year: number; round: number; pickInRound: number; overallPick: number; teamAbbrev: string };
  featuredStats?: {
    season: number;
    regularSeason?: { subSeason?: Record<string, number>; career?: Record<string, number> };
  };
  careerTotals?: {
    regularSeason?: Record<string, number | string>;
    playoffs?: Record<string, number | string>;
  };
  last5Games?: Array<Record<string, any>>;
  seasonTotals?: PlayerSeasonTotal[];
}

export interface ClubSchedule {
  currentSeason: number;
  games: Game[];
}

// ---------- Game center (live / final game detail) ----------

export interface GoalEvent {
  eventId: number;
  playerId: number;
  name: Localized;
  teamAbbrev: Localized;
  headshot: string;
  goalsToDate?: number;
  awayScore: number;
  homeScore: number;
  timeInPeriod: string;
  shotType?: string;
  /** ev = even strength, pp = power play, sh = short-handed */
  strength: string;
  /** e.g. "none", "empty-net", "penalty-shot", "own-goal" */
  goalModifier?: string;
  assists: { playerId: number; name: Localized; assistsToDate?: number; sweaterNumber?: number }[];
  highlightClipSharingUrl?: string;
}

export interface PenaltyEvent {
  timeInPeriod: string;
  /** MIN, MAJ, MIS (misconduct), BEN (bench minor), ... */
  type: string;
  duration: number;
  committedByPlayer?: { firstName: Localized; lastName: Localized; sweaterNumber?: number };
  servedBy?: { firstName: Localized; lastName: Localized; sweaterNumber?: number } | string;
  drawnBy?: { firstName: Localized; lastName: Localized; sweaterNumber?: number };
  teamAbbrev: Localized;
  /** e.g. "interference", "high-sticking" */
  descKey: string;
}

export interface ThreeStar {
  star: number;
  playerId: number;
  teamAbbrev: string;
  headshot: string;
  name: Localized;
  sweaterNo?: number;
  position: string;
  goals?: number;
  assists?: number;
  points?: number;
  savePctg?: number;
  goalsAgainstAverage?: number;
}

export interface ShootoutAttempt {
  sequence: number;
  playerId: number;
  teamAbbrev: Localized;
  firstName: Localized;
  lastName: Localized;
  shotType?: string;
  /** "goal" | "save" | "miss" | ... */
  result: string;
  gameWinner: boolean;
}

export interface GameSummary {
  scoring: { periodDescriptor: PeriodDescriptor; goals: GoalEvent[] }[];
  penalties?: { periodDescriptor: PeriodDescriptor; penalties: PenaltyEvent[] }[];
  threeStars?: ThreeStar[];
  shootout?: { events: ShootoutAttempt[] };
}

export type GameLanding = Game & {
  awayTeam: GameTeam & { record?: string; sog?: number };
  homeTeam: GameTeam & { record?: string; sog?: number };
  summary?: GameSummary;
};

export interface BoxSkater {
  playerId: number;
  sweaterNumber?: number;
  name: Localized;
  position: string;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number;
  pim: number;
  hits: number;
  powerPlayGoals: number;
  sog: number;
  faceoffWinningPctg: number;
  toi: string;
  blockedShots: number;
  shifts: number;
  giveaways: number;
  takeaways: number;
}

export interface BoxGoalie {
  playerId: number;
  sweaterNumber?: number;
  name: Localized;
  position: string;
  /** "saves/shots" strings, e.g. "21/23" */
  evenStrengthShotsAgainst: string;
  powerPlayShotsAgainst: string;
  shorthandedShotsAgainst: string;
  goalsAgainst: number;
  toi: string;
  starter?: boolean;
  shotsAgainst: number;
  saves: number;
  decision?: string;
}

export interface BoxTeam {
  forwards: BoxSkater[];
  defense: BoxSkater[];
  goalies: BoxGoalie[];
}

export interface Boxscore {
  gameState: GameState;
  playerByGameStats?: { awayTeam: BoxTeam; homeTeam: BoxTeam };
}

export interface PeriodSplit {
  periodDescriptor: PeriodDescriptor;
  away: number;
  home: number;
}

export interface RightRail {
  linescore?: { byPeriod: PeriodSplit[]; totals: { away: number; home: number } };
  shotsByPeriod?: PeriodSplit[];
  teamGameStats?: { category: string; awayValue: number | string; homeValue: number | string }[];
}
