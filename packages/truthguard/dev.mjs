import { createServer } from 'node:http';
import { GET } from '@lion/truthguard/server';

const port = Number(process.env.TRUTHGUARD_PORT ?? 43105);
const origin = `http://127.0.0.1:${port}`;
createServer(async (req, res) => {
  if (req.method !== 'GET' || !req.url.startsWith('/api/truthguard?')) {
    res.writeHead(404).end();
    return;
  }
  const reply = await GET(new Request(origin + req.url));
  res.writeHead(reply.status, Object.fromEntries(reply.headers)).end(await reply.text());
}).listen(port, '127.0.0.1', () => console.log(`TruthGuard: ${origin}`));
