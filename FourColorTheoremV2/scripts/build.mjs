import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

async function filesIn(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesIn(path);
    if (entry.isFile()) return [path];
    throw new Error('Expected a regular source file: ' + path);
  }));
  return files.flat();
}

async function ensureFile(path, message) {
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) throw new Error(message);
}

export async function build(root = fileURLToPath(new URL('../', import.meta.url))) {
  root = resolve(root);
  const sources = join(root, 'src'), html = join(root, 'index.html'), dist = join(root, 'dist');
  await ensureFile(join(sources, 'levels', 'index.js'), 'Missing src/levels/index.js. Add the level definitions before building.');
  await ensureFile(html, 'Missing index.html. Add the application entry point before building.');
  const files = [html, ...await filesIn(sources)];
  const mapped = new Set(files);
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const refs = file === html
      ? [...source.matchAll(/<script\b[^>]*\bsrc\s*=\s*['"]([^'"]+)['"]/gi)].map(match => match[1])
      : /\.(?:m?js)$/.test(file)
        ? [...source.matchAll(/(?:\b(?:import|export)\s+(?:(?:[\w*$,{}\s]+?)\s+from\s*)?|\bimport\s*\(\s*)['"](\.\.?\/[^'"]+)['"]/g)].map(match => match[1])
        : [];
    for (const ref of refs) {
      if (/^(?:[a-z]+:|\/\/)/i.test(ref)) continue;
      const target = new URL(ref, pathToFileURL(file));
      const path = ref.startsWith('/') ? resolve(root, '.' + target.pathname) : fileURLToPath(target);
      if (!mapped.has(path)) throw new Error(relative(root, file) + ' references missing build file ' + ref);
    }
  }
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist);
  await cp(html, join(dist, 'index.html'));
  await cp(sources, join(dist, 'src'), { recursive: true });
  const info = { files: files.length, timestamp: new Date().toISOString() };
  await writeFile(join(dist, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
  return info;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  build().then(info => console.log('Built dist/ (' + info.files + ' files)'))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
