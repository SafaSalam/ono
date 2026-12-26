import { randomUUID } from 'node:crypto';
import type { Color } from '../shared/cards.ts';
import {
  COIN_MS, type Result, type ServerMessage, type TableEvent, TURN_MS, type View, type Who,
} from '../shared/protocol.ts';
import {
  deal, draw, type Game, pass, play, type Random, removePlayer, RuleError, sayOno, SEATS, skipAway,
} from './game.ts';

/** How long someone who lost connection keeps their place. */
export const GRACE_MS = 60_000;
const MAX_PEOPLE = 24;

export type Send = (message: ServerMessage) => void;

export interface Person {
  token: string;
  name: string;
  seat: number;
  /** Null while they are disconnected. */
  send: Send | null;
  lostAt: number;
}

/** One table: the people at it, who sits where, and the game being played. */
export class Room {
  readonly code: string;
  readonly people = new Map<string, Person>();
  emptySince: number | null = null;
  private readonly random: Random;
  private readonly clock: () => number;
  private game: Game | null = null;
  private result: Result | null = null;
  private eventId = 0;
  private event: TableEvent = { kind: 'opened' };
  private turnId = 0;
  private deadline = 0;

  constructor(code: string, random: Random, clock: () => number = Date.now) {
    this.code = code;
    this.random = random;
    this.clock = clock;
  }

  join(name: string, send: Send): Person {
    if (this.people.size >= MAX_PEOPLE) throw new RuleError('This table is full. Open another one.');
    const taken = [...this.people.values()].some((p) => p.name.toLowerCase() === name.toLowerCase());
    if (taken) throw new RuleError(`Someone at this table is already called ${name}. Use another name.`);
    const person: Person = { token: randomUUID(), name, seat: -1, send, lostAt: 0 };
    this.people.set(person.token, person);
    this.emptySince = null;
    send({ t: 'joined', code: this.code, token: person.token });
    this.update();
    return person;
  }

  /** Brings back someone who refreshed or lost connection. */
  rejoin(token: string, send: Send): Person | null {
    const person = this.people.get(token);
    if (!person) return null;
    person.send?.({ t: 'closed', message: 'You opened this table in another tab.' });
    person.send = send;
    this.emptySince = null;
    send({ t: 'joined', code: this.code, token });
    this.update();
    return person;
  }

  disconnect(person: Person): void {
    person.send = null;
    person.lostAt = this.clock();
    if (![...this.people.values()].some((p) => p.send)) this.emptySince = this.clock();
    this.update();
  }

  leave(person: Person): void {
    this.remove(person);
    if (![...this.people.values()].some((p) => p.send)) this.emptySince = this.clock();
    this.update();
  }

  private remove(person: Person): void {
    this.people.delete(person.token);
    if (person.seat < 0) return;
    this.log({ kind: 'left', who: who(person) });
    if (this.game && !this.result) {
      const name = this.namer();
      const turn = this.game.turn;
      removePlayer(this.game, person.seat);
      if (this.game.turn !== turn) this.newTurn();
      this.finish(name, true);
    }
  }

  sit(person: Person, seat: number): void {
    if (this.game) throw new RuleError('Wait for this game to finish, then take a seat.');
    if (!Number.isInteger(seat) || seat < 0 || seat >= SEATS) throw new RuleError('There is no such chair.');
    if (this.at(seat)) throw new RuleError('Someone just took that chair. Pick another one.');
    person.seat = seat;
    this.log({ kind: 'sat', who: who(person) });
    this.update();
  }

  start(person: Person): void {
    if (person.seat < 0) throw new RuleError('Take a seat first.');
    if (this.game && !this.result) throw new RuleError('A game is already running.');
    const seats = [...this.people.values()].filter((p) => p.seat >= 0).map((p) => p.seat);
    this.game = deal(seats.sort((a, b) => a - b), this.random);
    this.result = null;
    this.newTurn(COIN_MS);
    this.log({ kind: 'started', who: who(this.at(this.game.turn)!), card: this.game.top });
    this.update();
  }

  play(person: Person, card: number, color: Color | null): void {
    const game = this.current(person);
    const done = play(game, person.seat, card, color, this.random);
    const name = this.namer();
    this.newTurn();
    this.log({
      kind: 'played',
      who: who(person),
      card: done.card,
      color: done.color,
      pickedUp: done.pickedUp && { who: name(done.pickedUp.seat), count: done.pickedUp.count },
      skipped: done.skipped === null ? null : name(done.skipped),
      reversed: done.reversed,
      forgotOno: done.forgotOno,
    });
    this.finish(name, false);
    this.update();
  }

  draw(person: Person): void {
    draw(this.current(person), person.seat, this.random);
    this.log({ kind: 'drew', who: who(person) });
    this.update();
  }

  pass(person: Person): void {
    pass(this.current(person), person.seat);
    this.newTurn();
    this.log({ kind: 'passed', who: who(person) });
    this.update();
  }

  sayOno(person: Person): void {
    sayOno(this.current(person), person.seat);
    this.update();
  }

  /** Everyone goes back to choosing seats after a game. */
  toLobby(): void {
    if (this.game && !this.result) throw new RuleError('A game is already running.');
    this.game = null;
    this.result = null;
    this.update();
  }

  /** Frees the places of people who have been gone too long, and ends turns that run out. */
  tick(): void {
    const now = this.clock();
    const gone = (p: Person) => !p.send && now - p.lostAt >= GRACE_MS;
    const running = this.game && !this.result;
    let changed = false;
    for (const p of [...this.people.values()]) {
      if (gone(p) && !(running && p.seat >= 0)) {
        this.remove(p);
        changed = true;
      }
    }
    if (running && [...this.people.values()].some((p) => p.seat >= 0 && p.send)) {
      for (let p = this.at(this.game!.turn); p && gone(p); p = this.at(this.game!.turn)) {
        skipAway(this.game!);
        this.newTurn();
        this.log({ kind: 'away', who: who(p) });
        changed = true;
      }
      if (now >= this.deadline) {
        this.timeOut();
        changed = true;
      }
    } else if (running) {
      // Nobody is here to play, so the clock waits for someone to come back.
      this.deadline = now + TURN_MS;
    }
    if (changed) this.update();
  }

  view(person: Person): View {
    const g = this.game;
    const seats: View['seats'] = Array(SEATS).fill(null);
    for (const p of this.people.values()) {
      if (p.seat < 0) continue;
      const hand = g?.hands[p.seat];
      seats[p.seat] = {
        name: p.name,
        count: hand ? hand.cards.length : null,
        ono: !!hand && hand.saidOno && hand.cards.length === 1,
        away: !p.send,
      };
    }
    const mine = g?.hands[person.seat];
    return {
      code: this.code,
      phase: this.result ? 'won' : g ? 'playing' : 'lobby',
      me: person.seat,
      seats,
      event: { id: this.eventId, ...this.event },
      game: g && !this.result ? {
        turn: g.turn, dir: g.dir, top: g.top, color: g.color, drawn: g.drawn,
        hand: mine?.cards ?? [], saidOno: mine?.saidOno ?? false,
        turnId: this.turnId, msLeft: Math.max(0, this.deadline - this.clock()),
      } : null,
      result: this.result,
    };
  }

  /** Gives the player on turn a full clock. */
  private newTurn(wait = 0): void {
    this.turnId++;
    this.deadline = this.clock() + wait + TURN_MS;
  }

  private timeOut(): void {
    const game = this.game!;
    const person = this.at(game.turn)!;
    const drew = !game.drawn;
    if (drew) draw(game, person.seat, this.random);
    pass(game, person.seat);
    this.newTurn();
    this.log({ kind: 'timeout', who: who(person), drew });
  }

  private current(person: Person): Game {
    if (!this.game || this.result) throw new RuleError('There is no game running.');
    if (!this.game.hands[person.seat]) throw new RuleError('You are watching this game.');
    return this.game;
  }

  private at(seat: number): Person | undefined {
    return [...this.people.values()].find((p) => p.seat === seat);
  }

  private namer(): (seat: number) => Who {
    const names = new Map([...this.people.values()].map((p) => [p.seat, p.name]));
    return (seat) => ({ seat, name: names.get(seat) ?? '' });
  }

  private finish(name: (seat: number) => Who, byDefault: boolean): void {
    const g = this.game!;
    if (g.winner === null) return;
    this.result = {
      winner: name(g.winner),
      byDefault,
      rest: g.hands
        .flatMap((h, seat) => (h && seat !== g.winner ? [{ ...name(seat), count: h.cards.length }] : []))
        .sort((a, b) => a.count - b.count),
    };
  }

  private log(event: TableEvent): void {
    this.event = event;
    this.eventId++;
  }

  private update(): void {
    for (const p of this.people.values()) p.send?.({ t: 'state', view: this.view(p) });
  }
}

const who = (p: Person): Who => ({ seat: p.seat, name: p.name });
