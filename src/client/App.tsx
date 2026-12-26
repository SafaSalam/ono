import { useEffect, useSyncExternalStore } from 'react';
import type { Connection } from './connection.ts';
import { Start } from './Start.tsx';
import { Table } from './Table.tsx';
import { Win } from './Win.tsx';

/** Shading shared by every chair. */
const Shading = () => (
  <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
    <defs>
      <radialGradient id="gloss" cx=".35" cy=".28" r=".85">
        <stop offset="0" stopColor="#fff" stopOpacity=".38" />
        <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#1e0c02" stopOpacity=".45" />
      </radialGradient>
      <linearGradient id="chairwood" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#b9783f" />
        <stop offset="1" stopColor="#7a4520" />
      </linearGradient>
    </defs>
  </svg>
);

export function App({ connection }: { connection: Connection }) {
  const { status, view, problem } = useSyncExternalStore(connection.subscribe, connection.snapshot);
  const myTurn = !!view?.game && view.game.turn === view.me;
  useEffect(() => {
    document.title = myTurn ? 'Your turn - Ono' : view ? `Table ${view.code} - Ono` : 'Ono';
  }, [myTurn, view?.code]);

  if (!view) return <Start connection={connection} problem={problem} busy={status === 'entering'} />;
  return (
    <>
      <Shading />
      {status === 'lost' && <p className="lost" role="status">Connection lost. Getting you back to your seat.</p>}
      {view.result
        ? <Win connection={connection} view={view} result={view.result} />
        : <Table connection={connection} view={view} problem={problem} />}
    </>
  );
}
