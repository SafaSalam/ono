import type { Card as CardData } from '../shared/cards.ts';

type Face = Pick<CardData, 'c'> & { v: string };

const SHAPE = {
  R: 'M10 1A9 9 0 1 0 10 19A9 9 0 1 0 10 1Z',
  Y: 'M10 1L19.5 18H.5Z',
  G: 'M2 2H18V18H2Z',
  B: 'M10 0L20 10L10 20L0 10Z',
};
const GLYPH: Record<string, string> = { draw2: '+2', wildD4: '+4', wild: '', skip: '', rev: '' };
const CORNER: Record<string, string> = { skip: 'S', rev: 'R', draw2: '+2' };

/** A card face. It is a picture: the button or text around it carries the name. */
export function Card({ c, v }: Face) {
  const glyph = GLYPH[v] ?? v;
  const letter = v === 'O' || v === 'N';
  return (
    <span className="card" aria-hidden="true">
      <span className={`face face-${c}`}>
        {glyph && <span className={`glyph${glyph.length > 1 ? ' two' : ''}`}>{glyph}</span>}
        {v === 'skip' && (
          <svg viewBox="0 0 60 60" className="symbol">
            <circle cx="30" cy="30" r="22" fill="none" stroke="currentColor" strokeWidth="9" />
            <path d="M15 45L45 15" stroke="currentColor" strokeWidth="9" />
          </svg>
        )}
        {v === 'rev' && (
          <svg viewBox="0 0 60 60" className="symbol">
            <path d="M8 12H34V3L54 17L34 31V22H8ZM52 38H26V29L6 43L26 57V48H52Z" fill="currentColor" />
          </svg>
        )}
        {c !== 'W' && !letter && (
          <span className="corner">
            {CORNER[v] ?? v}
            <svg viewBox="0 0 20 20"><path d={SHAPE[c]} fill="currentColor" /></svg>
          </span>
        )}
      </span>
    </span>
  );
}

export function CardBack() {
  return (
    <span className="card" aria-hidden="true">
      <span className="face face-back"><span className="glyph word">ono</span></span>
    </span>
  );
}
