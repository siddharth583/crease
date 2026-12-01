export type Role = 'bat' | 'bowl' | 'ar' | 'wk';

/** `common`: plays for both sides (a joker when numbers are short); counted once in the stats. */
export type Player = { id: string; name: string; common?: boolean; role?: Role };

/** `captain` and `keeper` are player ids: who usually leads and keeps for a saved side. */
export type Team = { id: string; name: string; players: Player[]; captain?: string; keeper?: string };

export type Rules = {
  overs: number;
  playersPerSide: number;
  /** Penalty run for a wide or no-ball. Local games often play 0. */
  extraRun: number;
  /** Wides and no-balls are bowled again (they don't count as a ball of the over). */
  reball: boolean;
  /** The last batter can keep batting alone. */
  lastManStands: boolean;
  /** Most overs one bowler may bowl in an innings; 0 or missing means no limit. */
  maxOversPerBowler?: number;
  /** How many bowlers may bowl one over more than that limit (e.g. two bowl 3, the rest 2). */
  extraOverBowlers?: number;
  /** The ball after a no-ball is a free hit: only a run out counts. */
  freeHit?: boolean;
  /**
   * Bounces: up to `fair` an over are the umpire's call (fair, or a wide); after that every bounce is called
   * as `calledAs` (usually a no-ball). Without the rule: one an over, then no-balls.
   */
  bouncer?: { fair: number; calledAs: 'wide' | 'noball' };
};

export type Extra = 'wide' | 'noball' | 'bye' | 'legbye';

export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'runout' | 'stumped' | 'hitwicket' | 'retired' | 'retiredout';

export type BallEvent = {
  type: 'ball';
  /** Runs run or hit: off the bat, or byes/leg-byes, or runs run on a wide. Not the penalty run. */
  runs: number;
  extra?: Extra;
  wicket?: { kind: WicketKind; playerOut: string; fielder?: string };
  /** A bounce, and the umpire's call on it ('fair' or 'wide'; true is fair). Past the over's allowance it's called anyway. */
  bouncer?: boolean | 'fair' | 'wide';
  /**
   * Whether it took up a ball of the over, whatever its extra says. Only in matches fixed with an older version;
   * rewriting the over takes it away.
   */
  counts?: boolean;
};

export type InningsEvent =
  | { type: 'openers'; striker: string; nonStriker: string }
  | { type: 'bowler'; bowler: string }
  | { type: 'batter'; batter: string }
  | { type: 'swap' }
  /** Close the innings now: declared, ran out of time or light. */
  | { type: 'endInnings' }
  /**
   * A batter retires between balls. Retired hurt (the default) isn't a wicket and they can bat again later; retired out
   * (`out`) is a wicket, credited to no bowler, and they're done.
   */
  | { type: 'retire'; batter: string; out?: boolean }
  /** Penalty runs to the batting side (usually 5), awarded by the umpire. */
  | { type: 'penalty'; runs: number }
  /** The umpire called dead ball: nothing counts, kept only for the record. */
  | { type: 'deadBall' }
  | BallEvent;

export type Innings = { battingTeam: string; bowlingTeam: string; events: InningsEvent[] };

export type Match = {
  id: string;
  createdAt: number;
  teams: [Team, Team];
  rules: Rules;
  toss: { winner: string; choice: 'bat' | 'bowl' };
  innings: Innings[];
  /** Part of a series: which one, how long it is, and which match of it this is. */
  series?: SeriesInfo;
  /** Captain and wicketkeeper for this match, by team id. */
  captains?: Record<string, string>;
  keepers?: Record<string, string>;
  /** A target agreed for the chase after overs were lost (rain, light). */
  revisedTarget?: number;
  /** The overs the match started with, kept when overs are cut. */
  originalOvers?: number;
  /** Each time the overs were cut: where the innings stood. Drives the DLS target. */
  interruptions?: Interruption[];
  /** Average full first-innings score at this length, for DLS when the chase gets more resources. */
  dlsG?: number;
  /**
   * How a match ended early decides it, in place of the score: a draw, or one side forfeits (`team`, a team id) and
   * the other wins. Only counts once the chase is over.
   */
  outcome?: { kind: 'draw' } | { kind: 'forfeit'; team: string };
  /** Man of the Match picked by hand (a player id); without it Crease picks. */
  mom?: string;
  /** When this phone last saved it: an imported copy only replaces it if it's newer. */
  updatedAt?: number;
  /**
   * False while a result waits for the scorer to confirm it (a wrong tap on the last ball can still be undone); missing
   * on matches from before, which count as confirmed.
   */
  confirmed?: boolean;
  /** Who last saved a ball, for one scorer at a time on a match. */
  scoringBy?: { email: string; name: string; at: number };
};

import type { Interruption } from './dls.ts';

/** `endedAt`: when the sides agreed to stop the series early; it goes to whoever leads then. */
export type SeriesInfo = { id: string; name: string; of: number; number: number; endedAt?: number };
