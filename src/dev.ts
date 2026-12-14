import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { Readable } from 'node:stream';
import { GET } from '../api/health.js';
import { POST } from '../api/agent/evaluate.js';
import { POST as explain } from '../api/nexus/explain.js';
import { POST as mcp } from '../api/nexus/mcp.js';
const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
function serve(port: number, directory: string, api = false) {
  const root = resolve(directory);
  const server = createServer(async (incoming, outgoing) => {
    const url = new URL(incoming.url ?? '/', `http://127.0.0.1:${port}`);
    try {
      if (incoming.method === 'OPTIONS') { outgoing.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' }).end(); return; }
      const handler = api && url.pathname === '/api/agent/evaluate' ? POST : api && url.pathname === '/api/nexus/explain' ? explain : api && url.pathname === '/api/nexus/mcp' ? mcp : null;
      if (handler && incoming.method === 'POST') {
        const controller = new AbortController(); outgoing.once('close', () => { if (!outgoing.writableFinished) controller.abort(); });
        const response = await handler(new Request(url, { method: 'POST', headers: incoming.headers as Record<string, string>, body: Readable.toWeb(incoming) as ReadableStream, duplex: 'half', signal: controller.signal } as RequestInit & { duplex: 'half' }));
        outgoing.writeHead(response.status, Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer())); return;
      }
      if (api && url.pathname === '/api/health') { const response = GET(); outgoing.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text()); return; }
      if (incoming.method !== 'GET') { outgoing.writeHead(405).end(); return; }
      const pathname = decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
      const path = resolve(root, '.' + pathname);
      if (!path.startsWith(root + sep)) { outgoing.writeHead(403).end(); return; }
      const data = await readFile(path);
      const headers: Record<string, string> = { 'Content-Type': types[extname(path)] ?? 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
      if (url.pathname.endsWith('/sandbox-worker.js')) headers['Content-Security-Policy'] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
      outgoing.writeHead(200, headers).end(data);
    } catch { outgoing.writeHead(404, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }).end(JSON.stringify({ error: 'Not found' })); }
  });
  server.requestTimeout = 30000;
  server.listen(port, '127.0.0.1', () => console.log(`Listening at http://127.0.0.1:${port}`));
}
serve(Number(process.env.PORT ?? 3000), 'public', true);
if (process.argv.includes('--nexus')) for (const [i, site] of ['accounting', 'invoices', 'cashflow'].entries()) serve(3101 + i, `agent-sites/${site}/public`);
