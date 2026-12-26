export type Color = 'R' | 'Y' | 'G' | 'B';
export type Value =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'rev' | 'draw2' | 'wild' | 'wildD4';

export interface Card {
  id: number;
  c: Color | 'W';
  v: Value;
}

export const COLORS: readonly Color[] = ['R', 'Y', 'G', 'B'];
export const COLOR_NAME: Record<Color, string> = { R: 'red', Y: 'yellow', G: 'green', B: 'blue' };

const VALUE_NAME: Partial<Record<Value, string>> = {
  skip: 'skip',
  rev: 'reverse',
  draw2: 'draw two',
  wild: 'wild',
  wildD4: 'wild draw four',
};

export const valueName = (v: Value): string => VALUE_NAME[v] ?? v;
export const cardName = (k: Pick<Card, 'c' | 'v'>): string =>
  k.c === 'W' ? valueName(k.v) : `${COLOR_NAME[k.c]} ${valueName(k.v)}`;

export const isColor = (x: unknown): x is Color => COLORS.includes(x as Color);

/** A card matches by colour, number or symbol. Wild cards always match. */
export const matches = (card: Card, top: Card, color: Color): boolean =>
  card.c === 'W' || card.c === color || (top.c !== 'W' && card.v === top.v);

/** What the next player needs, e.g. "red or 7". */
export const needed = (top: Card, color: Color): string =>
  top.c === 'W' ? `any ${COLOR_NAME[color]}` : `${COLOR_NAME[color]} or ${valueName(top.v)}`;

/** The 108-card deck: one 0 and two of everything else per colour, plus four of each wild. */
export function fullDeck(): Card[] {
  const values: Value[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'draw2'];
  const deck: Omit<Card, 'id'>[] = [];
  for (const c of COLORS) {
    for (const v of values) {
      deck.push({ c, v });
      if (v !== '0') deck.push({ c, v });
    }
    deck.push({ c: 'W', v: 'wild' }, { c: 'W', v: 'wildD4' });
  }
  return deck.map((card, id) => ({ id, ...card }));
}
