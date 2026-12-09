import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { request } from 'node:http';
import { build } from '../scripts/build.mjs';
import { serve } from '../scripts/serve.mjs';

async function tree(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fct-v2-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'src', 'game'), { recursive: true });
  await mkdir(join(dir, 'src', 'levels'), { recursive: true });
  const files = {
    'index.html': '<script type="module" src="src/game/main.js"></script>',
    'src/game/main.js': 'import {\n  content as value\n} from "../levels/index.js";\nimport "./dev.js";\nconsole.log(value);',
    'src/game/dev.js': 'export const debug = true;',
    'src/levels/index.js': 'export const content = [];',
  };
  await Promise.all(Object.entries(files).map(([file, content]) => writeFile(join(dir, file), content)));
  return { dir, files };
}

test('copy the entire source, validate relative imports and replace stale output', async t => {
  const { dir, files } = await tree(t);
  await mkdir(join(dir, 'dist'));
  await writeFile(join(dir, 'dist', 'stale.js'), '');
  assert.equal((await build(dir)).files, 4);
  for (const [path, content] of Object.entries(files)) assert.equal(await readFile(join(dir, 'dist', path), 'utf8'), content);
  await assert.rejects(readFile(join(dir, 'dist', 'stale.js')), { code: 'ENOENT' });
  const info = JSON.parse(await readFile(join(dir, 'dist', 'build-info.json'), 'utf8'));
  assert.equal(info.files, 4);
  assert.ok(Number.isFinite(Date.parse(info.timestamp)));
  await writeFile(join(dir, 'src', 'game', 'main.js'), 'import { value } from "./missing.js"');
  await assert.rejects(build(dir), /missing build file .\/missing\.js/);
  await rm(join(dir, 'src', 'levels', 'index.js'));
  await assert.rejects(build(dir), /Missing src\/levels\/index\.js/);
});

function get(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', data => { body += data; });
      response.on('end', () => resolve({ body, status: response.statusCode, mime: response.headers['content-type'] }));
      response.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

test('serve loopback HTML, JavaScript and other MIME types; reject traversal', async t => {
  const { dir, files } = await tree(t);
  for (const name of ['sample.json', 'sample.svg', 'sample.ico']) await writeFile(join(dir, name), 'fixture');
  const server = await serve(dir, 0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  const { address, port } = server.address();
  assert.equal(address, '127.0.0.1');
  assert.deepEqual(await get(port, '/'), { status: 200, mime: 'text/html', body: files['index.html'] });
  assert.equal((await get(port, '/src/game/main.js')).mime, 'text/javascript');
  assert.equal((await get(port, '/sample.json')).mime, 'application/json');
  assert.equal((await get(port, '/sample.svg')).mime, 'image/svg+xml');
  assert.equal((await get(port, '/sample.ico')).mime, 'image/x-icon');
  for (const path of ['/../index.html', '/%2E%2E/index.html', '/..%5Cindex.html']) assert.equal((await get(port, path)).status, 403);
  assert.equal((await get(port, '/missing')).status, 404);
  assert.equal((await get(port, '/', 'HEAD')).body, '');
});
