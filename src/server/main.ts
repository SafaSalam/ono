import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import { attachTables } from './socket.ts';

const dist = fileURLToPath(new URL('../../dist', import.meta.url));
if (!existsSync(dist)) {
  console.error('The page is not built yet. Run "npm run build" first.');
  process.exit(1);
}

const files = sirv(dist, {
  etag: true,
  setHeaders: (res, path) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    if (path.startsWith('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  },
});

const server = createServer((req, res) => {
  if (req.url === '/healthz') return void res.end('ok');
  files(req, res, () => {
    res.statusCode = 404;
    res.end('Not found');
  });
});
const stop = attachTables(server);

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`Ono is ready at http://localhost:${port}`));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    stop();
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}
