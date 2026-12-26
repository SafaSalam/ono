import { useEffect, useRef, useState } from 'react';
import { type Card as CardData, cardName, matches, needed } from '../shared/cards.ts';
import { COIN_MS, type GameView, type View } from '../shared/protocol.ts';
import bowl from './assets/bowl.svg';
import mug from './assets/mug.svg';
import plate from './assets/plate.svg';
import { Card, CardBack } from './Card.tsx';
import { Countdown } from './Clock.tsx';
import { type Connection, inviteLink } from './connection.ts';
import { ConfirmLeave, HowToPlay, PickColor } from './Dialogs.tsx';
import { Seats } from './Seats.tsx';
import { news } from './text.ts';

/** True for a moment after a game starts, while the coin shows who goes first. */
function useCoin(view: View): boolean {
  const seen = useRef(view.event.id);
  const [showing, setShowing] = useState(false);
  const { id, kind } = view.event;
  useEffect(() => {
    if (seen.current === id) return;
    seen.current = id;
    if (kind === 'started') setShowing(true);
  }, [id, kind]);
  useEffect(() => {
    if (!showing) return;
    const timer = setTimeout(() => setShowing(false), COIN_MS);
    return () => clearTimeout(timer);
  }, [showing]);
  return showing && view.phase === 'playing';
}

/** Four arrows on the wood that show which way play goes. */
function Direction({ dir }: { dir: 1 | -1 }) {
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => (
    <svg key={`${x}${y}`} viewBox="0 0 24 24" className="arrow" aria-hidden="true" style={{
      left: `calc(50% + ${x} * var(--arrow-x))`,
      top: `calc(50% + ${y} * var(--arrow-y))`,
      transform: `translate(-50%, -50%) rotate(calc(${(y === 1 ? 180 : 0) + (dir === 1 ? 0 : 180)}deg - ${x! * y!} * var(--arrow-tilt)))`,
    }}>
      <path d="M8 4L16 12L8 20" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ));
}

function Invite({ code }: { code: string }) {
  const [state, setState] = useState<'ready' | 'copied' | 'failed'>('ready');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink(code));
      setState('copied');
    } catch {
      setState('failed');
    }
  };
  if (state === 'failed') {
    return <input className="invite" readOnly aria-label="Invite link" value={inviteLink(code)} autoFocus onFocus={(e) => e.target.select()} />;
  }
  return <button type="button" className="button line" onClick={copy}>{state === 'copied' ? 'Link copied' : 'Copy invite link'}</button>;
}

function Hand({ game, mine, onPlay }: { game: GameView; mine: boolean; onPlay: (card: CardData) => void }) {
  return (
    <ul className="hand">
      {game.hand.map((card) => (
        <li key={card.id}>
          <button type="button" className={mine && matches(card, game.top, game.color) ? 'fits' : ''}
            aria-label={`Play ${cardName(card)}`} onClick={() => onPlay(card)}>
            <Card c={card.c} v={card.v} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Table({ connection, view, problem }: { connection: Connection; view: View; problem: string | null }) {
  const { game, me, seats } = view;
  const coin = useCoin(view);
  const [dialog, setDialog] = useState<'rules' | 'leave' | null>(null);
  // Tied to the turn, so the picker does not come back if time runs out while it is open.
  const [wild, setWild] = useState<{ card: number; turnId: number } | null>(null);
  const seated = seats.filter(Boolean).length;
  const mine = !!game && game.turn === me;
  const inGame = !!game && me >= 0;
  const pickingFor = mine && wild?.turnId === game.turnId ? wild.card : null;
  const onTurn = game && seats[game.turn];
  const note = problem ?? news(view);

  const play = (card: CardData) => {
    if (!game) return;
    if (!mine) return connection.complain('Wait for your turn.');
    if (!matches(card, game.top, game.color)) {
      return connection.complain(`Your ${cardName(card)} doesn't match. You need ${needed(game.top, game.color)}.`);
    }
    if (card.c === 'W') return setWild({ card: card.id, turnId: game.turnId });
    connection.send({ t: 'play', card: card.id });
  };
  const drawOrPass = () => connection.send({ t: game?.drawn ? 'pass' : 'draw' });
  const drawLabel = game?.drawn ? 'Pass turn' : 'Draw a card';
  const tone = game && !coin ? game.color : 'B';

  return (
    <main className="screen floor">
      <header>
        <strong>Table {view.code}</strong>
        <div>
          <button type="button" className="button line small" onClick={() => setDialog('rules')}>How to play</button>
          <button type="button" className="button line small" onClick={() => (inGame ? setDialog('leave') : connection.leave())}>Leave</button>
        </div>
      </header>

      <section className="stage" aria-label="Table">
        <div className="rug" />
        <div className="oak" />
        <img className="prop table-bowl" src={bowl} alt="" />
        <img className="prop table-mug" src={mug} alt="" />
        <img className="prop table-plate" src={plate} alt="" />
        {game && !coin && <Direction dir={game.dir} />}
        <div className={`mat mat-${tone}`}>
          {!game && <><h1>{me < 0 ? 'Take a seat' : seated < 2 ? 'Waiting for players' : 'Ready when you are'}</h1><p aria-live="polite">{note}</p></>}
          {coin && onTurn && <><div className="coin" aria-hidden="true">{[...onTurn.name][0]!.toUpperCase()}</div><h1>{mine ? 'You go first' : `${onTurn.name} goes first`}</h1></>}
          {game && !coin && (
            <>
              <div className="piles">
                <button type="button" className="deck" disabled={!mine} aria-label={drawLabel} onClick={drawOrPass}><CardBack /></button>
                <div className="top-card"><Card c={game.top.c} v={game.top.v} /></div>
              </div>
              <h1>{game.top.c === 'W' ? 'Play' : 'Match'} {needed(game.top, game.color)}</h1>
            </>
          )}
        </div>
        <Seats view={view} onSit={(seat) => connection.send({ t: 'sit', seat })} />
      </section>

      {!game && (
        <section className="lobby" aria-label="Table options">
          <strong>{seated} of 6 seated</strong>
          <Invite code={view.code} />
          {me >= 0 && seated > 1 && <button type="button" className="button white" onClick={() => connection.send({ t: 'start' })}>Start game</button>}
        </section>
      )}

      {game && !coin && (
        <section className="mine" aria-label={inGame ? 'Your cards' : 'Game news'}>
          <div className="turn">
            <div>
              <div className="whose">
                <strong>{mine ? 'Your turn' : `${onTurn?.name} is playing`}</strong>
                <Countdown key={game.turnId} game={game} />
              </div>
              <p aria-live="polite">{note}</p>
              {!inGame && <p>You're watching. You can take a seat when this game ends.</p>}
            </div>
            {mine && (
              <div className="buttons">
                {game.hand.length === 2 && (
                  <button type="button" className="button ono" aria-pressed={game.saidOno} onClick={() => connection.send({ t: 'ono' })}>
                    {game.saidOno ? 'You said ONO' : 'Say ONO'}
                  </button>
                )}
                <button type="button" className="button white" onClick={drawOrPass}>{drawLabel}</button>
              </div>
            )}
          </div>
          {inGame && <Hand game={game} mine={mine} onPlay={play} />}
        </section>
      )}

      {pickingFor !== null && (
        <PickColor onClose={() => setWild(null)} onPick={(color) => {
          setWild(null);
          connection.send({ t: 'play', card: pickingFor, color });
        }} />
      )}
      {dialog === 'rules' && <HowToPlay onClose={() => setDialog(null)} />}
      {dialog === 'leave' && <ConfirmLeave onClose={() => setDialog(null)} onLeave={() => connection.leave()} />}
    </main>
  );
}
