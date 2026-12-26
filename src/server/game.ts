import { type Card, type Color, fullDeck, matches, needed, cardName } from '../shared/cards.ts';

export const SEATS = 6;
export const HAND_SIZE = 7;

/** Returns a whole number from 0 up to, not including, n. */
export type Random = (n: number) => number;

/** A move the rules do not allow. The message is shown to the player. */
export class RuleError extends Error {}

export interface Hand {
  cards: Card[];
  saidOno: boolean;
}

export interface Game {
  hands: (Hand | null)[];
  turn: number;
  dir: 1 | -1;
  top: Card;
  color: Color;
  deck: Card[];
  pile: Card[];
  /** The current player has already drawn this turn. */
  drawn: boolean;
  winner: number | null;
}

export interface Played {
  card: Card;
  color: Color | null;
  pickedUp: { seat: number; count: number } | null;
  skipped: number | null;
  reversed: boolean;
  forgotOno: boolean;
}

export function shuffle<T>(items: T[], random: Random): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

export function deal(seats: number[], random: Random): Game {
  if (seats.length < 2) throw new RuleError('You need at least 2 players to start.');
  const deck = shuffle(fullDeck(), random);
  const hands: (Hand | null)[] = Array(SEATS).fill(null);
  for (const seat of seats) hands[seat] = { cards: deck.splice(-HAND_SIZE), saidOno: false };
  const [top] = deck.splice(deck.findIndex((k) => k.c !== 'W'), 1) as [Card];
  return {
    hands,
    turn: seats[random(seats.length)]!,
    dir: 1,
    top,
    color: top.c as Color,
    deck,
    pile: [],
    drawn: false,
    winner: null,
  };
}

export const playing = (g: Game): number[] => g.hands.flatMap((h, seat) => (h ? [seat] : []));

export function nextSeat(g: Game, from: number): number {
  let seat = from;
  do seat = (seat + g.dir + SEATS) % SEATS;
  while (!g.hands[seat]);
  return seat;
}

/** Moves cards from the deck to a hand, reshuffling the pile when needed. Returns how many it moved. */
function pickUp(g: Game, seat: number, count: number, random: Random): number {
  const hand = g.hands[seat]!;
  let moved = 0;
  for (; moved < count; moved++) {
    if (!g.deck.length) {
      g.deck = shuffle(g.pile, random);
      g.pile = [];
    }
    const card = g.deck.pop();
    if (!card) break;
    hand.cards.push(card);
  }
  if (moved) hand.saidOno = false;
  return moved;
}

function handOnTurn(g: Game, seat: number): Hand {
  if (g.winner !== null) throw new RuleError('This game is over.');
  if (g.turn !== seat) throw new RuleError('Wait for your turn.');
  return g.hands[seat]!;
}

function endTurn(g: Game, next: number): void {
  g.turn = next;
  g.drawn = false;
}

export function play(g: Game, seat: number, cardId: number, color: Color | null, random: Random): Played {
  const hand = handOnTurn(g, seat);
  const index = hand.cards.findIndex((k) => k.id === cardId);
  const card = hand.cards[index];
  if (!card) throw new RuleError('You do not have this card.');
  if (!matches(card, g.top, g.color)) {
    throw new RuleError(`Your ${cardName(card)} doesn't match. You need ${needed(g.top, g.color)}.`);
  }
  if (card.c === 'W' && !color) throw new RuleError('Pick a colour for your wild card.');

  const forgotOno = hand.cards.length === 2 && !hand.saidOno;
  hand.cards.splice(index, 1);
  g.pile.push(g.top);
  g.top = card;
  g.color = card.c === 'W' ? color! : card.c;

  const played: Played = {
    card,
    color: card.c === 'W' ? color : null,
    pickedUp: null,
    skipped: null,
    reversed: card.v === 'rev',
    forgotOno,
  };
  if (forgotOno) pickUp(g, seat, 2, random);
  if (!hand.cards.length) {
    g.winner = seat;
    return played;
  }
  if (hand.cards.length > 1) hand.saidOno = false;

  if (played.reversed) g.dir = g.dir === 1 ? -1 : 1;
  let next = nextSeat(g, seat);
  const count = card.v === 'draw2' ? 2 : card.v === 'wildD4' ? 4 : 0;
  if (count) played.pickedUp = { seat: next, count: pickUp(g, next, count, random) };
  if (card.v === 'skip') {
    played.skipped = next;
    next = nextSeat(g, next);
  }
  // With two players, reversing brings the turn straight back.
  if (played.reversed && playing(g).length === 2) next = seat;
  endTurn(g, next);
  return played;
}

export function draw(g: Game, seat: number, random: Random): void {
  handOnTurn(g, seat);
  if (g.drawn) throw new RuleError('You can only draw once. Play a card or pass.');
  pickUp(g, seat, 1, random);
  g.drawn = true;
}

export function pass(g: Game, seat: number): void {
  handOnTurn(g, seat);
  if (!g.drawn) throw new RuleError('Draw a card before you pass.');
  endTurn(g, nextSeat(g, seat));
}

export function sayOno(g: Game, seat: number): void {
  const hand = handOnTurn(g, seat);
  if (hand.cards.length !== 2) throw new RuleError('Say ONO when you have 2 cards left.');
  hand.saidOno = true;
}

/** Moves on from a player who is away, without drawing for them. */
export function skipAway(g: Game): void {
  endTurn(g, nextSeat(g, g.turn));
}

/** Takes a player out of the game. The last one left wins. */
export function removePlayer(g: Game, seat: number): void {
  const hand = g.hands[seat];
  if (!hand || g.winner !== null) return;
  if (g.turn === seat) endTurn(g, nextSeat(g, seat));
  g.hands[seat] = null;
  g.pile.push(...hand.cards);
  const left = playing(g);
  if (left.length === 1) g.winner = left[0]!;
}
