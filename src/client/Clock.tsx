import { useEffect, useState } from 'react';
import { type GameView, TURN_MS } from '../shared/protocol.ts';

const HURRY_S = 10;

// Both parts are keyed by turnId where they are used, so each new turn starts them afresh.

/** Seconds left in this turn. */
export function Countdown({ game }: { game: GameView }) {
  const [end] = useState(() => performance.now() + game.msLeft);
  const [seconds, setSeconds] = useState(() => Math.ceil(game.msLeft / 1000));
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000))), 200);
    return () => clearInterval(timer);
  }, [end]);
  return (
    <span role="timer" className={`countdown${seconds <= HURRY_S ? ' hurry' : ''}`} aria-label={`${seconds} seconds left`}>
      0:{String(seconds).padStart(2, '0')}
    </span>
  );
}

/** A ring that empties around the player on turn. */
export function TimeRing({ game }: { game: GameView }) {
  const [delay] = useState(() => game.msLeft - TURN_MS);
  return (
    <svg viewBox="0 0 70 70" className="ring" aria-hidden="true">
      <circle cx="35" cy="35" r="31" />
      <circle cx="35" cy="35" r="31" pathLength="100" className="left"
        style={{ animationDuration: `${TURN_MS}ms`, animationDelay: `${delay}ms` }} />
    </svg>
  );
}
