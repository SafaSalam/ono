import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from '../src/shared/protocol.ts';
import { attachTables } from '../src/server/socket.ts';

let server: Server;
let stop: () => void;
beforeEach(async () => {
  server = createServer();
  stop = attachTables(server);
  await new Promise<void>((done) => server.listen(0, done));
});
afterEach(() => new Promise<void>((done) => {
  stop();
  server.close(() => done());
}));

async function connect() {
  const ws = new WebSocket(`ws://localhost:${(server.address() as AddressInfo).port}/ws`);
  const inbox: ServerMessage[] = [];
  let wake = () => {};
  ws.on('message', (data) => {
    inbox.push(JSON.parse(String(data)));
    wake();
  });
  await new Promise((done) => ws.once('open', done));
  return {
    ws,
    say: (m: ClientMessage) => ws.send(JSON.stringify(m)),
    async until<T extends ServerMessage['t']>(t: T, ok: (m: Extract<ServerMessage, { t: T }>) => boolean = () => true) {
      for (;;) {
        const i = inbox.findIndex((m) => m.t === t && ok(m as never));
        if (i >= 0) return inbox.splice(0, i + 1).at(-1) as Extract<ServerMessage, { t: T }>;
        await new Promise<void>((done) => { wake = done; });
      }
    },
  };
}

it('plays the first move of a game between two browsers', async () => {
  const [a, b] = [await connect(), await connect()];
  a.say({ t: 'create', name: '  Zara  ' });
  const { code } = await a.until('joined');
  a.say({ t: 'sit', seat: 1 });
  b.say({ t: 'join', code: code.toLowerCase(), name: 'Bilal' });
  b.say({ t: 'sit', seat: 3 });
  await a.until('state', (m) => m.view.seats[3]?.name === 'Bilal');
  a.say({ t: 'start' });
  const { view } = await b.until('state', (m) => m.view.phase === 'playing');
  expect(view.seats[1]!.name).toBe('Zara');
  const [on, off] = view.game!.turn === 3 ? [b, a] : [a, b];
  off.say({ t: 'draw' });
  expect((await off.until('error')).message).toBe('Wait for your turn.');
  on.say({ t: 'draw' });
  expect((await off.until('state', (m) => m.view.event.kind === 'drew')).view.game!.hand).toHaveLength(7);
});

it('lets a dropped player come back with their token', async () => {
  const [a, b] = [await connect(), await connect()];
  a.say({ t: 'create', name: 'Zara' });
  const { code, token } = await a.until('joined');
  a.say({ t: 'sit', seat: 0 });
  b.say({ t: 'join', code, name: 'Bilal' });
  await b.until('state', (m) => m.view.seats[0]?.name === 'Zara');
  a.ws.close();
  await b.until('state', (m) => m.view.seats[0]?.away === true);
  const again = await connect();
  again.say({ t: 'join', code, name: 'Zara', token });
  expect((await again.until('state')).view.me).toBe(0);
});

it('answers bad requests without falling over', async () => {
  const a = await connect();
  a.say({ t: 'start' });
  expect((await a.until('error')).message).toBe('Join a table first.');
  a.say({ t: 'create', name: '   ' });
  expect((await a.until('error')).message).toBe('Enter your name first.');
  a.say({ t: 'join', code: 'ZZZZ', name: 'Zara' });
  expect((await a.until('error')).message).toContain('No open table');
  const closed = new Promise((done) => a.ws.once('close', done));
  a.ws.send('not json');
  expect(await closed).toBe(1003);
});

it('cuts off a page that floods the server', async () => {
  const a = await connect();
  const closed = new Promise((done) => a.ws.once('close', done));
  for (let i = 0; i < 60; i++) a.say({ t: 'draw' });
  expect(await closed).toBe(1008);
});
