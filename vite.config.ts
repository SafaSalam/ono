import react from '@vitejs/plugin-react';
import type { Server } from 'node:http';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { attachTables } from './src/server/socket.ts';

/** Runs the game server inside the dev server, so `npm run dev` is all you need. */
const tables: Plugin = {
  name: 'ono-tables',
  apply: 'serve',
  configureServer(server) {
    if (server.httpServer && !process.env.VITEST) attachTables(server.httpServer as Server);
  },
};

export default defineConfig({
  plugins: [react(), tables],
  test: { include: ['test/**/*.test.ts'] },
});
