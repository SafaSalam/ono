import { expect, it } from 'vitest';
import type { TableEvent } from '../src/shared/protocol.ts';
import { describe as say } from '../src/client/text.ts';

const zara = { seat: 0, name: 'Zara' };
const bilal = { seat: 2, name: 'Bilal' };
const played = (more: Partial<Extract<TableEvent, { kind: 'played' }>>): TableEvent => ({
  kind: 'played', who: zara, card: { id: 1, c: 'R', v: '7' }, color: null,
  pickedUp: null, skipped: null, reversed: false, forgotOno: false, ...more,
});

it('explains a turn that ran out', () => {
  expect(say({ kind: 'timeout', who: bilal, drew: true }, 0)).toBe('Bilal ran out of time, drew a card and passed.');
  expect(say({ kind: 'timeout', who: bilal, drew: false }, 2)).toBe('You ran out of time and passed.');
});

it('speaks to the person reading', () => {
  const four = played({ card: { id: 9, c: 'W', v: 'wildD4' }, color: 'G', pickedUp: { who: bilal, count: 4 } });
  expect(say(four, 2)).toBe('Zara played a wild draw four and picked green. You picked up 4 cards.');
  expect(say(four, 0)).toBe('You played a wild draw four and picked green. Bilal picked up 4 cards.');
  const skip = played({ card: { id: 2, c: 'Y', v: 'skip' }, skipped: bilal, forgotOno: true });
  expect(say(skip, 2)).toBe('Zara played yellow skip. You miss a turn. Zara forgot to say ONO and picked up 2 cards.');
  expect(say(skip, -1)).toContain('Bilal misses a turn.');
});
