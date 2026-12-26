import type { CSSProperties } from 'react';
import type { SeatView, View } from '../shared/protocol.ts';
import { TimeRing } from './Clock.tsx';
import { cardsLeft } from './text.ts';

const CUSHIONS = ['#c8553d', '#3f7f82', '#d99a2b', '#6c4a8f', '#6f8a4a', '#355c8c'];

function Chair({ seat, turn }: { seat: number; turn: number }) {
  return (
    <svg viewBox="0 0 84 84" className="chair" aria-hidden="true" style={{ transform: `rotate(${turn}deg)` }}>
      <rect x="9" y="6" width="66" height="64" rx="15" fill="url(#chairwood)" />
      <rect x="14" y="9" width="56" height="54" rx="17" fill={CUSHIONS[seat]} />
      <rect x="14" y="9" width="56" height="54" rx="17" fill="url(#gloss)" />
      <rect x="18" y="13" width="48" height="46" rx="14" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="4 3" />
      <circle cx="42" cy="36" r="3" fill="#1e0c02" fillOpacity=".45" />
      <path d="M7 60C10 86 74 86 77 60" fill="none" stroke="#4e2a12" strokeWidth="13" strokeLinecap="round" />
      <path d="M7 58C10 83 74 83 77 58" fill="none" stroke="#b9783f" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

function Sitter({ who, name }: { who: SeatView; name: string }) {
  return (
    <>
      <span className="person">{[...who.name][0]!.toUpperCase()}</span>
      {who.ono && <span className="ono-bubble">ONO!</span>}
      <span className="plate">
        <span className="plate-name">{name}</span>
        {who.away && <span className="away">away</span>}
        {who.count !== null && <span className="count" aria-label={cardsLeft(who.count)}>{who.count}</span>}
      </span>
    </>
  );
}

/** The six chairs, turned so that yours is always at the bottom. */
export function Seats({ view, onSit }: { view: View; onSit: (seat: number) => void }) {
  const base = Math.max(view.me, 0);
  return view.seats.map((who, seat) => {
    const turn = 60 * ((seat - base + 6) % 6);
    const angle = ((90 + turn) * Math.PI) / 180;
    const place: CSSProperties = { left: `${50 + 41 * Math.cos(angle)}%`, top: `${50 + 39 * Math.sin(angle)}%` };
    const chair = <Chair seat={seat} turn={turn} />;
    if (who) {
      const active = view.game?.turn === seat;
      return (
        <div key={seat} className={`seat${active ? ' active' : ''}${who.away ? ' is-away' : ''}`} style={place}>
          {chair}{active && <TimeRing key={view.game!.turnId} game={view.game!} />}<Sitter who={who} name={seat === view.me ? 'You' : who.name} />
        </div>
      );
    }
    if (view.phase !== 'lobby') return <div key={seat} className="seat" style={place}>{chair}</div>;
    return (
      <button key={seat} type="button" className="seat empty" style={place} aria-label={`Sit in chair ${seat + 1}`} onClick={() => onSit(seat)}>
        {chair}<span className="plate">Sit here</span>
      </button>
    );
  });
}
