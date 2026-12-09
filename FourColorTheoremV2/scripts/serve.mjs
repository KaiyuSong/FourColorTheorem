import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pipeline } from 'node:stream/promises';

const mime = {
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.html': 'text/html', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.css': 'text/css',
};
const outside = path => path === '..' || path.startsWith('..' + sep) || isAbsolute(path);

export async function serve(dir = '.', port = 5173) {
  const root = await realpath(dir);
  const server = createServer(async (req, res) => {
    const reply = (code, message) => res.writeHead(code, { 'Content-Type': 'text/plain' }).end(message);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return reply(405, 'Method not allowed');
    }
    let pathname;
    try {
      pathname = decodeURIComponent(req.url.split('?')[0]);
    } catch {
      return reply(400, 'Invalid URL');
    }
    if (!pathname.startsWith('/') || pathname.includes(String.fromCharCode(0))
      || pathname.includes(':') || pathname.includes(String.fromCharCode(92))
      || pathname.split('/').some(segment => segment === '..' || segment.trimEnd() === '..')) {
      return reply(403, 'Forbidden');
    }
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (outside(relative(root, file))) return reply(403, 'Forbidden');
    try {
      const realFile = await realpath(file);
      if (outside(relative(root, realFile))) return reply(403, 'Forbidden');
      const info = await stat(realFile);
      if (!info.isFile()) return reply(404, 'Not found');
      res.writeHead(200, {
        'Content-Type': mime[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': info.size, 'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') res.end();
      else await pipeline(createReadStream(realFile), res);
    } catch (error) {
      if (!res.headersSent && !res.destroyed) reply(error.code === 'EACCES' ? 403 : 404, 'File unavailable');
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return server;
}

async function main(args) {
  let dir, port = 5173;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port') {
      port = Number(args[++i]);
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid --port');
    } else if (!dir && !args[i].startsWith('-')) dir = args[i];
    else throw new Error('Usage: node scripts/serve.mjs [dir] [--port N]');
  }
  const server = await serve(dir, port);
  console.log('http://127.0.0.1:' + server.address().port + '/');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
