import type { Server } from 'node:http';
import { type RawData, type WebSocket, WebSocketServer } from 'ws';
import { isColor } from '../shared/cards.ts';
import { type ClientMessage, MAX_NAME, type ServerMessage } from '../shared/protocol.ts';
import { RuleError } from './game.ts';
import { Lounge } from './lounge.ts';
import type { Person, Room } from './room.ts';

const PING_MS = 25_000;
/** Messages a page may send in a burst, refilled at the same number per 5 seconds. */
const BURST = 40;

function cleanName(value: unknown): string {
  const name = typeof value === 'string' ? value.replace(/[\p{C}\s]+/gu, ' ').trim() : '';
  if (!name) throw new RuleError('Enter your name first.');
  return [...name].slice(0, MAX_NAME).join('').trim();
}

/** Serves the tables over WebSocket at /ws. Returns a function that stops it. */
export function attachTables(server: Server, lounge = new Lounge()): () => void {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const alive = new WeakSet<WebSocket>();

  const onUpgrade: Parameters<typeof server.on>[1] = (request, socket, head) => {
    if (request.url?.split('?')[0] !== '/ws') return;
    sockets.handleUpgrade(request, socket, head, (ws) => serve(ws));
  };
  server.on('upgrade', onUpgrade);

  function serve(ws: WebSocket): void {
    let place: { room: Room; person: Person } | null = null;
    let allowance = BURST;
    let refilled = Date.now();
    const send = (message: ServerMessage) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
    };
    const stand = (left: boolean) => {
      // Someone who reopened the table elsewhere is no longer ours to remove.
      if (place && place.person.send === send) {
        if (left) place.room.leave(place.person, Date.now());
        else place.room.disconnect(place.person, Date.now());
      }
      place = null;
    };

    function handle(m: ClientMessage): void {
      switch (m.t) {
        case 'create': {
          const name = cleanName(m.name);
          stand(true);
          const room = lounge.open();
          place = { room, person: room.join(name, send) };
          return;
        }
        case 'join': {
          const room = lounge.find(String(m.code));
          if (place?.room === room) return;
          const back = typeof m.token === 'string' ? room.rejoin(m.token, send) : null;
          const person = back ?? room.join(cleanName(m.name), send);
          stand(true);
          place = { room, person };
          return;
        }
        case 'leave':
          return stand(true);
      }
      if (!place || place.person.send !== send) throw new RuleError('Join a table first.');
      const { room, person } = place;
      switch (m.t) {
        case 'sit': return room.sit(person, m.seat);
        case 'start': return room.start(person);
        case 'play': return room.play(person, m.card, isColor(m.color) ? m.color : null);
        case 'draw': return room.draw(person);
        case 'pass': return room.pass(person);
        case 'ono': return room.sayOno(person);
        case 'lobby': return room.toLobby();
      }
    }

    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    ws.on('error', () => ws.terminate());
    ws.on('close', () => stand(false));
    ws.on('message', (data: RawData) => {
      const now = Date.now();
      allowance = Math.min(BURST, allowance + ((now - refilled) / 5000) * BURST);
      refilled = now;
      if (--allowance < 0) return ws.close(1008, 'Too many messages');
      let message: unknown;
      try {
        message = JSON.parse(String(data));
      } catch {
        return ws.close(1003, 'Not JSON');
      }
      if (typeof message !== 'object' || message === null) return ws.close(1003, 'Not a message');
      try {
        handle(message as ClientMessage);
      } catch (error) {
        if (error instanceof RuleError) return send({ t: 'error', message: error.message });
        console.error(error);
        send({ t: 'error', message: 'That did not work. Try again.' });
      }
    });
  }

  const ticking = setInterval(() => lounge.tick(Date.now()), 1000);
  const pinging = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!alive.has(ws)) ws.terminate();
      alive.delete(ws);
      ws.ping();
    }
  }, PING_MS);

  const stop = () => {
    clearInterval(ticking);
    clearInterval(pinging);
    server.off('upgrade', onUpgrade);
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
  };
  server.once('close', stop);
  return stop;
}
