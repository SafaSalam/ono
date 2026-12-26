import type { Result, View } from '../shared/protocol.ts';
import mug from './assets/mug.svg';
import plate from './assets/plate.svg';
import { Card } from './Card.tsx';
import type { Connection } from './connection.ts';
import { cardsLeft } from './text.ts';

export function Win({ connection, view, result }: { connection: Connection; view: View; result: Result }) {
  const name = (who: { seat: number; name: string }) => (who.seat === view.me ? 'You' : who.name);
  const canStart = view.me >= 0 && view.seats.filter(Boolean).length > 1;
  return (
    <main className="screen tabletop win">
      <img className="prop win-plate" src={plate} alt="" />
      <img className="prop start-mug" src={mug} alt="" />
      <div className="logo small"><Card c="R" v="rev" /><Card c="Y" v="O" /><Card c="B" v="skip" /></div>
      <h1>{name(result.winner)} won!</h1>
      {result.byDefault && <p className="default-win">Everyone else left the table.</p>}
      {result.rest.length > 0 && (
        <ol className="pad scores" aria-label="Cards left">
          {result.rest.map((r) => <li key={r.seat}><strong>{name(r)}</strong><span>{cardsLeft(r.count)}</span></li>)}
        </ol>
      )}
      <div className="buttons">
        {canStart && <button type="button" className="button ink" onClick={() => connection.send({ t: 'start' })}>Play again</button>}
        <button type="button" className="button white" onClick={() => connection.send({ t: 'lobby' })}>Back to the table</button>
      </div>
    </main>
  );
}
