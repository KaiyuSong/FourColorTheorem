import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const mode = process.argv[2];
const root = pathToFileURL(process.cwd() + '/');
const from = name => import(new URL(name, root));
const core = await from('src/core/index.js');
const {default: levels} = await from('src/levels/index.js');
const replay = JSON.parse(await readFile('tests/replays/level1.json', 'utf8'));
if (mode === 'static') {
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  for (const key of ['dependencies','devDependencies','optionalDependencies','peerDependencies']) assert.ok(!(key in pkg));
  const plan = await readFile('.ai-handoff/runs/20261209-2246-v2-build/plan.md', 'utf8');
  const rows = [...plan.split('### 7.2')[1].split('### 7.3')[0].matchAll(/^\| ([1-5]) \| (.*?) \/ (.*?) \| (.*?) \| (.*?) \|/gm)];
  assert.equal(rows.length, 5);
  for (const [,n,...values] of rows) {
    const level = levels[n - 1];
    assert.deepEqual([level.name,level.nameEn,level.note,level.noteEn], values);
  }
  const {ENDING} = await from('src/story/script.js');
  assert.doesNotMatch([...ENDING.lines, ENDING.en].join('\n'), /证明|证明了|\bprov(?:e[sd]?|ing)\b/i);
  const r = JSON.parse(await readFile('tests/replays/level5.json','utf8'));
  const state = core.createGame(levels,{startLevel:4});
  const driver = core.createReplayDriver(r);
  for (let i=0; i<10000 && state.phase!=='levelComplete'; i++) {
    const value = driver.nextInput(state);
    assert.ok(value, driver.error);
    core.step(state,value);
  }
  assert.equal(state.phase,'levelComplete');
  core.advanceLevel(state);
  assert.equal(state.phase,'victory');
  console.log('Zero dependency keys; 20/20 names/notes; ending copy checked; level5 levelComplete -> victory');
} else {
  const noop = () => {};
  const calls = [];
  const ctx = new Proxy({
    measureText: s => ({width: String(s).length * 10}),
    createImageData: (w,h) => ({data: new Uint8ClampedArray(w*h*4)}),
    createPattern: () => ({}),
    createLinearGradient: () => ({addColorStop: noop}),
    createRadialGradient: () => ({addColorStop: noop}),
    fillText: s => { calls.push(s); if (s === '完成') calls.push('stamp-alpha:' + ctx.globalAlpha); },
  }, {get: (o,k) => o[k] ?? noop});
  const canvas = () => ({getContext: () => ctx, style: {}, addEventListener: noop});
  let events, frames, win, surface, storage = new Map(), errors = [];
  console.error = (...args) => { errors.push(args); process.stderr.write(args.join(' ')+'\n'); };
  function key(code) {
    for (const fn of events.get('keydown') ?? []) fn({code, preventDefault: noop});
    for (const fn of events.get('keyup') ?? []) fn({code, preventDefault: noop});
  }
  async function boot(search, dir='') {
    events = new Map(); frames = []; surface = canvas();
    win = {innerWidth: 960, innerHeight: 640, devicePixelRatio: 1, addEventListener(type, fn) {
      events.set(type, [...events.get(type) ?? [], fn]);
    }, localStorage: {getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v)}};
    globalThis.window = win;
    globalThis.document = {getElementById: () => surface, createElement: canvas, body:{classList:{add:noop}},addEventListener:noop};
    globalThis.location = {search};
    globalThis.requestAnimationFrame = fn => frames.push(fn);
    await from(dir+'src/game/main.js?boot='+Math.random());
    for (let i=0;i<100 && !win.__fct2;i++) await new Promise(r=>setTimeout(r,10));
    assert.ok(win.__fct2);
    return win.__fct2;
  }
  let now = performance.now();
  function tick(count) {
    for (let i=0;i<count;i++) {
      calls.length = 0;
      const fn = frames.shift();
      assert.ok(fn);
      fn(now += 1000/60);
    }
    assert.deepEqual(errors, []);
  }
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (resource, options) => originalFetch(new URL(resource,'http://127.0.0.1:5173/'), options);
  if (mode === 'replay') {
    const app = await boot('?replay=level1');
    tick(3300);
    assert.equal(app.state.phase, 'levelComplete');
    assert.equal(app.scenes.top.name, 'results');
    assert.equal(storage.size, 0);
    console.log('Actual main.js + HTTP replay JSON reached results; replay did not write save');
  } else if (mode === 'card') {
    const app = await boot('');
    app.go.play(0);
    tick(30);
    assert.ok(calls.includes(levels[0].note));
    if (process.argv[3] === 'press') key('KeyC');
    tick(30);
    const visible = calls.includes(levels[0].note);
    assert.equal(visible, process.argv[3] !== 'press');
    assert.equal(app.state.phase,'playing');
    console.log('debug=' + app.state.debug, 'after 60 frames title card visible=' + visible);
  } else {
    const app = await boot('','dist/');
    tick(90);
    assert.equal(app.scenes.top.name,'title');
    key('Enter'); assert.equal(app.scenes.top.name,'story');
    key('Escape'); assert.equal(app.scenes.top.name,'play');
    tick(220);
    // Press C after the level card finishes, then compare core state.
    const before = [app.state.phase,app.state.levelIndex,app.state.frame];
    key('KeyC'); assert.deepEqual([app.state.phase,app.state.levelIndex,app.state.frame],before);
    key('Escape'); assert.equal(app.scenes.top.name,'pause');
    key('Escape'); assert.equal(app.scenes.top.name,'play');
    key('KeyR'); assert.equal(app.state.stats.frames,0);
    key('KeyM'); assert.equal(app.audio.muted,true);
    win.innerWidth=800; win.innerHeight=500; win.devicePixelRatio=2;
    for (const fn of events.get('resize')) fn();
    assert.ok(Math.abs(parseFloat(surface.style.width)/parseFloat(surface.style.height)-1.5)<0.01);
    assert.equal(surface.width, 1500);
    console.log('Title -> story -> play; Esc/R/M, C without debug after card, 3:2 and DPR=2');
    // Feed actual level-1 input through the live core and the app event fan-out.
    const driver=core.createReplayDriver(replay);
    for (let i=0;i<10000 && app.state.phase!=='levelComplete';i++) {
      const input=driver.nextInput(app.state);
      assert.ok(input,driver.error);
      core.step(app.state,input);
      app.flush();
    }
    assert.equal(app.state.phase,'levelComplete');
    tick(160); assert.equal(app.scenes.top.name,'results');
    assert.equal(JSON.parse(storage.get('fct2.save')).progress.unlocked,1);
    const reload=await boot('','dist/');
    tick(90); key('ArrowDown'); key('Enter');
    key('ArrowLeft'); tick(45); assert.ok(calls.includes('stamp-alpha:0.92'), JSON.stringify(calls));
    const reload2=await boot('','dist/');
    tick(90); key('Enter'); assert.equal(reload2.state.levelIndex,1);
    storage.set('fct2.save','{bad');
    const corrupt=await boot('','dist/');
    tick(2); assert.equal(corrupt.save.progress.unlocked,0);
    console.log('Level 1 results, save persisted, reload Continue opens level 2, atlas colored label, corrupt JSON defaults');
  }
}
