import type { Card, Color } from './cards.ts';

/** What a browser may send. */
export type ClientMessage =
  | { t: 'create'; name: string }
  | { t: 'join'; code: string; name: string; token?: string }
  | { t: 'sit'; seat: number }
  | { t: 'start' }
  | { t: 'play'; card: number; color?: Color }
  | { t: 'draw' }
  | { t: 'pass' }
  | { t: 'ono' }
  | { t: 'lobby' }
  | { t: 'leave' };

export type ServerMessage =
  | { t: 'joined'; code: string; token: string }
  | { t: 'state'; view: View }
  | { t: 'error'; message: string }
  /** This page can no longer be at the table. */
  | { t: 'closed'; message: string };

export interface Who {
  seat: number;
  name: string;
}

export type TableEvent =
  | { kind: 'opened' }
  | { kind: 'sat' | 'left' | 'drew' | 'passed' | 'away'; who: Who }
  /** Time ran out; `drew` is false when they had already drawn this turn. */
  | { kind: 'timeout'; who: Who; drew: boolean }
  | { kind: 'started'; who: Who; card: Card }
  | {
      kind: 'played';
      who: Who;
      card: Card;
      color: Color | null;
      pickedUp: { who: Who; count: number } | null;
      skipped: Who | null;
      reversed: boolean;
      forgotOno: boolean;
    };

export interface SeatView {
  name: string;
  /** Number of cards held; null outside a game. */
  count: number | null;
  ono: boolean;
  away: boolean;
}

/** The table as one person sees it. Other players' cards are never included. */
export interface View {
  code: string;
  phase: 'lobby' | 'playing' | 'won';
  me: number;
  seats: (SeatView | null)[];
  event: { id: number } & TableEvent;
  game: GameView | null;
  result: Result | null;
}

export interface GameView {
  turn: number;
  dir: 1 | -1;
  top: Card;
  color: Color;
  drawn: boolean;
  hand: Card[];
  saidOno: boolean;
  /** Changes with every new turn, even when the same player goes again. */
  turnId: number;
  /** Time left when this was sent. A length, not a moment, so clocks need not agree. */
  msLeft: number;
}

export interface Result {
  winner: Who;
  /** Everyone else walked away. */
  byDefault: boolean;
  rest: (Who & { count: number })[];
}

export const TURN_MS = 30_000;
/** How long the coin shows who goes first. The first turn starts after it. */
export const COIN_MS = 2400;
export const MAX_NAME = 12;
export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const cleanCode = (text: string): string => text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
