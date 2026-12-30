# Ono

[![CI](https://github.com/SafaSalam/ono/actions/workflows/ci.yml/badge.svg)](https://github.com/SafaSalam/ono/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![WebSocket](https://img.shields.io/badge/WebSocket-010101)

An online card game for 2 to 6 players around one table. Open a table, share the link, take a seat and play. It works on computers and phones.

![A game of Ono in progress](docs/table.jpg)

Ono began as a two-player terminal game in C++. This version keeps its rules and moves them to the web.

## Run it

You need [Node.js](https://nodejs.org) 22.18 to 24.

```bash
npm install
npm run dev
```

Open http://localhost:5173. To try it alone, open the table link in a second tab: each tab is its own player.

## Rules

- Everyone starts with 7 cards. Match the top card by colour, number or symbol.
- **Skip**: the next player misses a turn.
- **Reverse**: play goes the other way. With two players, you go again.
- **Draw two**: the next player picks up 2 cards, then takes their turn.
- **Wild**: play it any time and pick the colour.
- **Wild draw four**: pick the colour, and the next player picks up 4 cards.
- No match? Draw one card. Then play or pass.
- You have 30 seconds a turn. Run out, and you draw a card and pass.
- Say ONO before you play your second-last card, or pick up 2 cards.

## How it works

| Folder | What is in it |
| --- | --- |
| `src/shared` | Cards, and the messages the browser and server exchange |
| `src/server` | `game.ts` has the rules, `room.ts` a table and its seats, `socket.ts` the WebSocket server |
| `src/client` | The React interface |
| `test` | Tests for the rules, tables, connections and wording |

The server deals the cards and checks every move. Each player is only sent their own hand.

If you refresh or lose connection, you keep your seat. After a minute away, your turns are skipped straight away until you come back. An empty table closes after 5 minutes.

## Check it

```bash
npm run typecheck
npm test
```

## Put it online

It is one Node server that also serves the page:

```bash
npm run build
npm start
```

It listens on `PORT`, or 3000. The host must support WebSockets.

`render.yaml` sets it up on [Render](https://render.com): choose New, then Blueprint, and pick this repository.

Tables live in memory, so run a single copy of the server. Restarting it ends any games in progress.
