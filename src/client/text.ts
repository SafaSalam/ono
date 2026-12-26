import { cardName, COLOR_NAME } from '../shared/cards.ts';
import type { TableEvent, View, Who } from '../shared/protocol.ts';

const cards = (n: number): string => `${n} ${n === 1 ? 'card' : 'cards'}`;
export const cardsLeft = (n: number): string => `${cards(n)} left`;

/** Says what just happened, from the point of view of the person in chair `me`. */
export function describe(event: TableEvent, me: number): string {
  const name = (w: Who): string => (w.seat === me ? 'You' : w.name);
  switch (event.kind) {
    case 'opened': return 'Choose any empty chair.';
    case 'sat': return `${name(event.who)} took a seat.`;
    case 'left': return `${event.who.name} left the table.`;
    case 'drew': return `${name(event.who)} drew a card.`;
    case 'passed': return `${name(event.who)} passed.`;
    case 'away': return `${event.who.name} is away, so their turn was skipped.`;
    case 'timeout':
      return event.drew
        ? `${name(event.who)} ran out of time, drew a card and passed.`
        : `${name(event.who)} ran out of time and passed.`;
    case 'started': return `The first card is ${cardName(event.card)}.`;
    case 'played': {
      const { who, card, color, pickedUp, skipped, reversed, forgotOno } = event;
      const parts = [
        `${name(who)} played ${card.c === 'W' ? 'a ' : ''}${cardName(card)}${color ? ` and picked ${COLOR_NAME[color]}` : ''}.`,
      ];
      if (pickedUp) parts.push(`${name(pickedUp.who)} picked up ${cards(pickedUp.count)}.`);
      if (skipped) parts.push(`${name(skipped)} ${skipped.seat === me ? 'miss' : 'misses'} a turn.`);
      if (reversed) parts.push('Play goes the other way.');
      if (forgotOno) parts.push(`${name(who)} forgot to say ONO and picked up 2 cards.`);
      return parts.join(' ');
    }
  }
}

/** The line of news shown at the table. */
export function news(view: View): string {
  const { event, game, me, phase } = view;
  const seated = view.seats.filter(Boolean).length;
  if (phase === 'lobby') {
    if (me >= 0 && seated === 1) return `Share the code ${view.code} so friends can join.`;
    return describe(event, me);
  }
  if (game && game.turn === me) {
    if (game.saidOno) return 'ONO! Now play your card.';
    const drawn = game.hand.at(-1);
    if (game.drawn && drawn) return `You drew ${cardName(drawn)}. Play a card or pass.`;
    if (game.hand.length === 2) return `${describe(event, me)} Say ONO before you play a card.`;
  }
  return describe(event, me);
}
