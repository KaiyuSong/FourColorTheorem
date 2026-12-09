import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';

const preview = process.argv[2] === 'preview';
const cmd = preview ? 'npm.cmd run preview' : 'node scripts/serve.mjs . --port 5173';
const hook = new URL('./preview-timeout.cjs', import.meta.url);
if (preview) await writeFile(hook, "if (process.argv[1]?.endsWith('serve.mjs')) setTimeout(() => process.exit(0), 5000);");
if (preview) process.env.NODE_OPTIONS = '--require "' + (await import('node:url')).fileURLToPath(hook).replaceAll(String.fromCharCode(92), '/') + '"';
const subprocess = preview
  ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', cmd], { stdio: ['ignore', 'pipe', 'inherit'] })
  : spawn(process.execPath, ['scripts/serve.mjs', '.', '--port', '0'], { stdio: ['ignore', 'pipe', 'inherit'] });

try {
  const root = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No listening URL')), 6000);
    subprocess.on('error', reject);
    subprocess.on('exit', code => { clearTimeout(timer); reject(new Error('Server exited ' + code)); });
    subprocess.stdout.on('data', chunk => {
      const found = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (found) { clearTimeout(timer); resolve(found[0]); }
    });
  });
  async function get(url, mime) {
    const res = await fetch(url, { redirect: 'error' });
    console.log(res.status, res.headers.get('content-type'), new URL(url).pathname + new URL(url).search);
    assert.equal(res.status, 200, url);
    assert.equal(res.headers.get('content-type')?.split(';')[0], mime, url);
    return res.text();
  }
  const html = await get(root, 'text/html');
  const seen = new Set();
  let edges = 0;
  async function visit(spec, from) {
    assert.match(spec, /^(?:\.{1,2}\/|src\/)/, spec);
    const url = new URL(spec, from).href;
    if (seen.has(url)) return;
    seen.add(url);
    const js = await get(url, 'text/javascript');
    for (const match of js.matchAll(/(?:\b(?:import|export)\s+(?:(?:[\w*$,{}\s]+?)\s+from\s*)?|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)) {
      edges++;
      await visit(match[1], url);
    }
    assert.equal([...js.matchAll(/\bimport\s*\(/g)].length,
      [...js.matchAll(/\bimport\s*\(\s*['"]/g)].length, url);
  }
  const entry = [...html.matchAll(/<script\b[^>]*\bsrc=['"]([^'"]+)['"]/g)];
  assert.equal(entry.length, 1);
  await visit(entry[0][1], root);
  console.log('reachable modules:', seen.size, 'import/re-export edges:', edges);
  const modules = (await readdir(preview ? 'dist/src' : 'src', { recursive: true })).filter(path => path.endsWith('.js'));
  for (const name of modules) await visit('src/' + name.replaceAll('\\', '/'), root);
  assert.equal(seen.size, modules.length);
  console.log('all source JS files checked:', seen.size);
  if (preview) {
    const info = JSON.parse(await get(root + 'build-info.json', 'application/json'));
    assert.equal(info.files, seen.size + 1);
  } else {
    await get(root + '?replay=level1', 'text/html');
    const data = JSON.parse(await get(root + 'tests/replays/level1.json', 'application/json'));
    assert.equal(data.level, 1);
  }
} finally {
  if (!preview) subprocess.kill();
}
