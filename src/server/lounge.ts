import { randomInt } from 'node:crypto';
import { cleanCode, CODE_LETTERS } from '../shared/protocol.ts';
import { type Random, RuleError } from './game.ts';
import { Room } from './room.ts';

/** How long an empty table is kept, so people can come back to it. */
export const EMPTY_MS = 5 * 60_000;
const MAX_ROOMS = 2000;

/** All the open tables. They live in memory, so restarting the server closes them. */
export class Lounge {
  private readonly rooms = new Map<string, Room>();
  private readonly random: Random;

  constructor(random: Random = (n) => randomInt(n)) {
    this.random = random;
  }

  open(): Room {
    if (this.rooms.size >= MAX_ROOMS) throw new RuleError('Every table is in use. Try again in a few minutes.');
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_LETTERS[this.random(CODE_LETTERS.length)]).join('');
    while (this.rooms.has(code));
    const room = new Room(code, this.random);
    this.rooms.set(code, room);
    return room;
  }

  find(code: string): Room {
    const room = this.rooms.get(cleanCode(code));
    if (!room) throw new RuleError('No open table has that code. Check it, or open a new table.');
    return room;
  }

  get size(): number {
    return this.rooms.size;
  }

  tick(now: number): void {
    for (const [code, room] of this.rooms) {
      if (room.emptySince !== null && now - room.emptySince >= EMPTY_MS) this.rooms.delete(code);
      else room.tick(now);
    }
  }
}
