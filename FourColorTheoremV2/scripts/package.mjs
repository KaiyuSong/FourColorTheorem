// Build a standalone Windows executable: release/FourColorTheoremV2.exe
// Uses Node's built-in single executable application support (node --build-sea); zero npm deps.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const outDir = path.join(root, 'release');
const work = path.join(root, 'release', '.sea');
const exeName = 'FourColorTheoremV2.exe';

const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit' });

// 1. fresh dist/
run(process.execPath, [path.join(root, 'scripts', 'lint-levels.mjs')]);
run(process.execPath, [path.join(root, 'scripts', 'build.mjs')]);

// 2. collect assets
const assets = {};
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f);
    else assets[path.relative(dist, f).split(path.sep).join('/')] = f;
  }
})(dist);
if (!assets['index.html']) throw new Error('dist/index.html missing');

// 3. SEA config + build
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
const out = path.join(outDir, exeName);
fs.rmSync(out, { force: true });
const config = {
  main: path.join(root, 'packaging', 'launcher.cjs'),
  output: out,
  disableExperimentalSEAWarning: true,
  useCodeCache: false,
  useSnapshot: false,
  assets,
};
const cfgPath = path.join(work, 'sea-config.json');
fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2));
run(process.execPath, ['--build-sea', cfgPath]);

// 4. switch PE subsystem CONSOLE(3) -> WINDOWS_GUI(2) so no console window appears
const buf = fs.readFileSync(out);
const pe = buf.readUInt32LE(0x3c);
if (buf.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('not a PE file');
const subsysOff = pe + 24 + 68; // optional header + 68 (same for PE32 and PE32+)
const before = buf.readUInt16LE(subsysOff);
if (before !== 3 && before !== 2) throw new Error('unexpected subsystem ' + before);
buf.writeUInt16LE(2, subsysOff);
fs.writeFileSync(out, buf);

fs.rmSync(work, { recursive: true, force: true });
const mb = (fs.statSync(out).size / 1048576).toFixed(1);
console.log(`\nPackaged ${Object.keys(assets).length} files -> ${path.relative(root, out)} (${mb} MB), subsystem ${before} -> 2`);

// 5. shareable zip: exe + player README (Windows built-in tar writes zip with -a)
const readme = path.join(outDir, 'README.txt');
fs.copyFileSync(path.join(root, 'packaging', 'README.txt'), readme);
const zip = path.join(outDir, 'FourColorTheoremV2-win64.zip');
fs.rmSync(zip, { force: true });
const winTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
execFileSync(winTar, ['-a','-c', '-f', zip, exeName, 'README.txt'], { cwd: outDir, stdio: 'inherit' });
console.log(`Zipped -> ${path.relative(root, zip)} (${(fs.statSync(zip).size / 1048576).toFixed(1)} MB)`);
