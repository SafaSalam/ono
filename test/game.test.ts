import { describe, expect, it } from 'vitest';
import { type Card, COLORS, fullDeck, matches } from '../src/shared/cards.ts';
import {
  deal, draw, type Game, pass, play, playing, type Random, removePlayer, sayOno,
} from '../src/server/game.ts';

function seeded(seed: number): Random {
  let s = seed >>> 0;
  return (n) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}
const zero: Random = () => 0;

/** Builds a game from card codes such as "R7" or "wild"; seat 0 is on turn. */
function setup(hands: Record<number, string>, top: string): Game {
  const deck = fullDeck();
  const grab = (code: string): Card => {
    const i = deck.findIndex((k) => (k.c === 'W' ? k.v : k.c + k.v) === code);
    if (i < 0) throw new Error(`No ${code} left`);
    return deck.splice(i, 1)[0]!;
  };
  const topCard = grab(top);
  const g: Game = {
    hands: Array(6).fill(null), turn: 0, dir: 1, top: topCard, color: topCard.c as Game['color'],
    deck, pile: [], drawn: false, winner: null,
  };
  for (const [seat, codes] of Object.entries(hands)) {
    g.hands[Number(seat)] = { cards: codes.split(' ').map(grab), saidOno: false };
  }
  return g;
}
const id = (g: Game, seat: number, i = 0) => g.hands[seat]!.cards[i]!.id;
const size = (g: Game, seat: number) => g.hands[seat]!.cards.length;

describe('deck and deal', () => {
  it('has 108 cards with one 0 per colour and four of each wild', () => {
    const deck = fullDeck();
    expect(deck).toHaveLength(108);
    expect(deck.filter((k) => k.v === '0')).toHaveLength(4);
    expect(deck.filter((k) => k.v === 'wild')).toHaveLength(4);
    expect(new Set(deck.map((k) => k.id)).size).toBe(108);
  });

  it('deals 7 cards each and never starts on a wild', () => {
    for (let s = 0; s < 200; s++) {
      const g = deal([0, 2, 5], seeded(s));
      expect(playing(g).map((seat) => size(g, seat))).toEqual([7, 7, 7]);
      expect(g.top.c).not.toBe('W');
      expect([0, 2, 5]).toContain(g.turn);
    }
  });

  it('needs two players', () => {
    expect(() => deal([3], zero)).toThrow('at least 2 players');
  });
});

describe('playing a card', () => {
  it('accepts a matching colour, number, symbol or wild', () => {
    const [r7, r2, b7, g3, wild] = [['R', '7'], ['R', '2'], ['B', '7'], ['G', '3'], ['W', 'wild']]
      .map(([c, v]) => ({ id: 0, c, v }) as Card) as [Card, Card, Card, Card, Card];
    expect(matches(r2, r7, 'R')).toBe(true);
    expect(matches(b7, r7, 'R')).toBe(true);
    expect(matches(g3, r7, 'R')).toBe(false);
    expect(matches(wild, r7, 'R')).toBe(true);
    expect(matches(g3, wild, 'G')).toBe(true);
    expect(matches(r2, wild, 'G')).toBe(false);
  });

  it('rejects cards that do not match, are not held or are out of turn', () => {
    const g = setup({ 0: 'G3 G4 G5', 1: 'R1 R2 R3' }, 'R7');
    expect(() => play(g, 0, id(g, 0), null, zero)).toThrow("Your green 3 doesn't match. You need red or 7.");
    expect(() => play(g, 0, id(g, 1), null, zero)).toThrow('do not have');
    expect(() => play(g, 1, id(g, 1), null, zero)).toThrow('Wait for your turn');
    expect(size(g, 0)).toBe(3);
  });

  it('does not let you play a card you do not hold after a wild', () => {
    const g = setup({ 0: 'wild G4 G5', 1: 'B1 B2 B3' }, 'R7');
    play(g, 0, id(g, 0), 'R', zero);
    const red = g.deck.find((k) => k.c === 'R')!;
    expect(() => play(g, 1, red.id, null, zero)).toThrow('do not have');
  });

  it('needs a colour for a wild card', () => {
    const g = setup({ 0: 'wild G4 G5', 1: 'B1 B2 B3' }, 'R7');
    expect(() => play(g, 0, id(g, 0), null, zero)).toThrow('Pick a colour');
    play(g, 0, id(g, 0), 'B', zero);
    expect(g.color).toBe('B');
    expect(g.turn).toBe(1);
  });
});

describe('action cards', () => {
  const three = { 1: 'B1 B2 B3', 4: 'Y1 Y2 Y3' };

  it('skip passes over the next player', () => {
    const g = setup({ 0: 'Rskip G1 G2', ...three }, 'R7');
    expect(play(g, 0, id(g, 0), null, zero).skipped).toBe(1);
    expect(g.turn).toBe(4);
  });

  it('reverse changes direction', () => {
    const g = setup({ 0: 'Rrev G1 G2', ...three }, 'R7');
    play(g, 0, id(g, 0), null, zero);
    expect([g.dir, g.turn]).toEqual([-1, 4]);
  });

  it.each(['Rrev', 'Rskip'])('%s gives another turn with two players', (code) => {
    const g = setup({ 0: `${code} G1 G2`, 1: 'B1 B2 B3' }, 'R7');
    play(g, 0, id(g, 0), null, zero);
    expect(g.turn).toBe(0);
  });

  it('draw cards hit the next player in the current direction, who still plays', () => {
    const g = setup({ 0: 'Rdraw2 G1 G2', ...three }, 'R7');
    g.dir = -1;
    play(g, 0, id(g, 0), null, zero);
    expect([size(g, 4), size(g, 1), g.turn]).toEqual([5, 3, 4]);

    const w = setup({ 0: 'wildD4 G1 G2', ...three }, 'R7');
    play(w, 0, id(w, 0), 'G', zero);
    expect([size(w, 1), w.turn]).toEqual([7, 1]);
  });
});

describe('drawing and passing', () => {
  it('draws once, then plays or passes', () => {
    const g = setup({ 0: 'G1 G2', 1: 'B1 B2' }, 'R7');
    expect(() => pass(g, 0)).toThrow('Draw a card before you pass');
    draw(g, 0, zero);
    expect(size(g, 0)).toBe(3);
    expect(() => draw(g, 0, zero)).toThrow('only draw once');
    pass(g, 0);
    expect([g.turn, g.drawn]).toEqual([1, false]);
  });

  it('reshuffles the pile when the deck runs out', () => {
    const g = setup({ 0: 'G1 G2', 1: 'B1 B2' }, 'R7');
    g.pile = g.deck.splice(0);
    const before = g.pile.length;
    draw(g, 0, zero);
    expect([size(g, 0), g.deck.length, g.pile.length]).toEqual([3, before - 1, 0]);
  });

  it('copes when there is nothing left to draw', () => {
    const g = setup({ 0: 'G1 G2', 1: 'B1 B2' }, 'R7');
    g.deck = [];
    draw(g, 0, zero);
    pass(g, 0);
    expect([size(g, 0), g.turn]).toEqual([2, 1]);
  });
});

describe('ONO', () => {
  it('costs 2 cards when forgotten', () => {
    const g = setup({ 0: 'R1 G2', 1: 'B1 B2' }, 'R7');
    expect(play(g, 0, id(g, 0), null, zero).forgotOno).toBe(true);
    expect(size(g, 0)).toBe(3);
  });

  it('is free when said, and playing the last card wins', () => {
    const g = setup({ 0: 'Rrev R2', 1: 'B1 B2' }, 'R7');
    sayOno(g, 0);
    expect(play(g, 0, id(g, 0), null, zero).forgotOno).toBe(false);
    play(g, 0, id(g, 0), null, zero);
    expect(g.winner).toBe(0);
    expect(() => draw(g, 0, zero)).toThrow('over');
  });

  it('can only be said with 2 cards, and drawing cancels it', () => {
    const g = setup({ 0: 'R1 G2', 1: 'B1 B2' }, 'R7');
    sayOno(g, 0);
    draw(g, 0, zero);
    expect(g.hands[0]!.saidOno).toBe(false);
    expect(() => sayOno(g, 0)).toThrow('2 cards left');
  });
});

describe('leaving', () => {
  it('returns the cards and moves the turn on', () => {
    const g = setup({ 0: 'R1 G2', 1: 'B1 B2', 2: 'Y1 Y2' }, 'R7');
    removePlayer(g, 0);
    expect([playing(g), g.turn, g.pile.length, g.winner]).toEqual([[1, 2], 1, 2, null]);
    removePlayer(g, 2);
    expect(g.winner).toBe(1);
  });
});

it('plays whole games with 2 to 6 players without losing a card', () => {
  for (let s = 0; s < 500; s++) {
    const random = seeded(s);
    const g = deal([0, 1, 2, 3, 4, 5].slice(0, 2 + (s % 5)), random);
    let steps = 0;
    while (g.winner === null) {
      if (++steps > 20000) throw new Error(`Game ${s} never ended`);
      const hand = g.hands[g.turn]!;
      const options = hand.cards.filter((k) => matches(k, g.top, g.color));
      if (options.length) {
        if (hand.cards.length === 2 && random(4)) sayOno(g, g.turn);
        play(g, g.turn, options[random(options.length)]!.id, COLORS[random(4)]!, random);
      } else if (g.drawn) pass(g, g.turn);
      else draw(g, g.turn, random);
      const all = [g.top, ...g.deck, ...g.pile, ...g.hands.flatMap((h) => h?.cards ?? [])];
      if (new Set(all.map((k) => k.id)).size !== 108 || all.length !== 108) throw new Error(`Game ${s} lost cards`);
    }
  }
});
