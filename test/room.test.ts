import { beforeEach, describe, expect, it } from 'vitest';
import { COIN_MS, type ServerMessage, TURN_MS, type View } from '../src/shared/protocol.ts';
import { EMPTY_MS, Lounge } from '../src/server/lounge.ts';
import { GRACE_MS, type Person, Room } from '../src/server/room.ts';

class Guest {
  messages: ServerMessage[] = [];
  person!: Person;
  send = (m: ServerMessage) => void this.messages.push(structuredClone(m));
  get view(): View {
    const last = this.messages.findLast((m) => m.t === 'state');
    if (last?.t !== 'state') throw new Error('No state yet');
    return last.view;
  }
}

let now = 0;
let room: Room;
let zara: Guest, bilal: Guest, hina: Guest;
function enter(name: string, seat?: number): Guest {
  const guest = new Guest();
  guest.person = room.join(name, guest.send);
  if (seat !== undefined) room.sit(guest.person, seat);
  return guest;
}

beforeEach(() => {
  now = 0;
  room = new Room('BCDF', () => 0, () => now);
  zara = enter('Zara', 0);
  bilal = enter('Bilal', 2);
  hina = enter('Hina', 4);
});

describe('seats', () => {
  it('shows everyone who sits down', () => {
    expect(zara.view.seats.map((s) => s?.name)).toEqual(['Zara', undefined, 'Bilal', undefined, 'Hina', undefined]);
    expect([zara.view.me, hina.view.me]).toEqual([0, 4]);
  });

  it('refuses taken chairs, bad chairs and repeated names', () => {
    expect(() => room.sit(hina.person, 0)).toThrow('Someone just took that chair');
    for (const seat of [-1, 6, 1.5, NaN]) expect(() => room.sit(hina.person, seat)).toThrow('no such chair');
    expect(() => enter('zara')).toThrow('already called');
  });

  it('lets people move before the game, not during it', () => {
    room.sit(hina.person, 5);
    expect(zara.view.seats[4]).toBeNull();
    room.start(zara.person);
    expect(() => room.sit(hina.person, 1)).toThrow('Wait for this game');
  });
});

describe('a game', () => {
  beforeEach(() => room.start(zara.person));

  it('never sends anyone else’s cards', () => {
    const own = zara.view.game!.hand.map((k) => k.id);
    expect(own).toHaveLength(7);
    const seenByBilal = JSON.stringify(bilal.messages);
    const visible = new Set([...bilal.view.game!.hand.map((k) => k.id), bilal.view.game!.top.id]);
    for (const id of own) if (!visible.has(id)) expect(seenByBilal).not.toContain(`"id":${id},"c"`);
    expect(bilal.view.seats.map((s) => s?.count)).toEqual([7, undefined, 7, undefined, 7, undefined]);
    expect(seenByBilal).not.toContain(zara.person.token);
  });

  it('shows watchers the table but no hand', () => {
    const watcher = enter('Omar');
    expect(watcher.view).toMatchObject({ me: -1, phase: 'playing', game: { hand: [] } });
    expect(() => room.draw(watcher.person)).toThrow('watching');
  });

  it('keeps the seat and cards of someone who comes back', () => {
    const hand = zara.view.game!.hand;
    room.disconnect(zara.person);
    expect(bilal.view.seats[0]!.away).toBe(true);
    const again = new Guest();
    expect(room.rejoin(zara.person.token, again.send)).toBe(zara.person);
    expect(again.view.game!.hand).toEqual(hand);
    expect(room.rejoin('made-up', again.send)).toBeNull();
  });

  it('tells an old tab that the table moved to a new one', () => {
    room.rejoin(zara.person.token, new Guest().send);
    expect(zara.messages.at(-1)).toMatchObject({ t: 'closed' });
  });

  it('skips someone who has been away for a minute as soon as their turn comes', () => {
    room.disconnect(bilal.person);
    now = GRACE_MS;
    room.tick(); // Zara's time is up, so the turn reaches Bilal
    expect(zara.view.game!.turn).toBe(2);
    room.tick();
    expect(zara.view.game!.turn).toBe(4);
    expect(zara.view.event).toMatchObject({ kind: 'away', who: { name: 'Bilal' } });
    expect(zara.view.seats[2]!.count).toBe(7);
  });

  it('draws and passes for a player who runs out of time', () => {
    const { turnId, msLeft } = bilal.view.game!;
    expect(msLeft).toBe(COIN_MS + TURN_MS);
    now = COIN_MS + TURN_MS - 1;
    room.tick();
    expect(bilal.view.game!.turn).toBe(0);
    now++;
    room.tick();
    expect(bilal.view).toMatchObject({ game: { turn: 2, msLeft: TURN_MS }, event: { kind: 'timeout', drew: true } });
    expect(bilal.view.game!.turnId).not.toBe(turnId);
    expect(bilal.view.seats[0]!.count).toBe(8);
  });

  it('does not give extra time or a second card for drawing', () => {
    now = 20_000;
    room.draw(zara.person);
    expect(zara.view.game!.msLeft).toBe(COIN_MS + TURN_MS - 20_000);
    now = COIN_MS + TURN_MS;
    room.tick();
    expect(zara.view).toMatchObject({ game: { turn: 2 }, event: { kind: 'timeout', drew: false } });
    expect(zara.view.seats[0]!.count).toBe(8);
  });

  it('stops the clock while everybody is away', () => {
    for (const g of [zara, bilal, hina]) room.disconnect(g.person);
    now = GRACE_MS * 2;
    room.tick();
    const again = new Guest();
    room.rejoin(zara.person.token, again.send);
    expect(again.view.game).toMatchObject({ turn: 0, msLeft: TURN_MS });
  });

  it('gives the next player a full clock when someone leaves on their turn', () => {
    now = 25_000;
    room.leave(bilal.person);
    expect(zara.view.game!.msLeft).toBe(COIN_MS + TURN_MS - 25_000);
    room.leave(zara.person);
    expect(hina.view.phase).toBe('won');
  });

  it('goes on when someone leaves, and the last one wins', () => {
    room.leave(zara.person);
    expect(bilal.view.game!.turn).toBe(2);
    room.leave(hina.person);
    expect(bilal.view).toMatchObject({ phase: 'won', result: { winner: { name: 'Bilal' }, byDefault: true, rest: [] } });
    room.toLobby();
    expect(bilal.view.phase).toBe('lobby');
  });

  it('names the player who actually won', () => {
    let steps = 0;
    while (bilal.view.phase === 'playing' && steps++ < 5000) {
      const guest = [zara, bilal, hina].find((g) => g.view.me === g.view.game!.turn)!;
      const { hand, top, color, drawn } = guest.view.game!;
      const card = hand.find((k) => k.c === 'W' || k.c === color || (top.c !== 'W' && k.v === top.v));
      if (card) {
        if (hand.length === 2) room.sayOno(guest.person);
        room.play(guest.person, card.id, 'G');
      } else if (drawn) room.pass(guest.person);
      else room.draw(guest.person);
    }
    const { result, seats } = bilal.view;
    expect(seats[result!.winner.seat]).toMatchObject({ name: result!.winner.name, count: 0 });
    expect(result!.rest).toHaveLength(2);
    room.start(hina.person);
    expect(bilal.view.phase).toBe('playing');
  });
});

describe('the lounge', () => {
  it('finds tables by code, whatever the case', () => {
    const lounge = new Lounge();
    const opened = lounge.open();
    expect(opened.code).toMatch(/^[A-Z]{4}$/);
    expect(lounge.find(` ${opened.code.toLowerCase()} `)).toBe(opened);
    expect(() => lounge.find('AAAA')).toThrow('No open table');
  });

  it('closes tables that stay empty', () => {
    const lounge = new Lounge(undefined, () => now);
    const opened = lounge.open();
    const person = opened.join('Zara', () => {});
    now = EMPTY_MS * 3;
    lounge.tick();
    expect(lounge.size).toBe(1);
    opened.disconnect(person);
    now += EMPTY_MS - 1;
    lounge.tick();
    expect(lounge.size).toBe(1);
    now++;
    lounge.tick();
    expect(lounge.size).toBe(0);
  });
});
