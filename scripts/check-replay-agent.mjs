/** Opt-in, isolated local Chromium test. Requires Playwright and a running
 * production preview. No recording, demo playback, effects or uploads. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const route = new URL(process.argv[2] || 'http://127.0.0.1:4183/match-replay');
assert.ok(route.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(route.hostname) &&
  route.port && !route.search && !route.hash && !route.username && !route.password && route.pathname === '/match-replay',
'Provide a loopback URL ending in /match-replay');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const nativeTools = process.env.TENMULATE_TEST_WEBMCP === '1';
const browser = await chromium.launch({
  executablePath: process.env.TENNIS_CHROMIUM || undefined,
  args: ['--enable-unsafe-swiftshader', ...(nativeTools ?
    ['--enable-features=WebMCP,WebMCPTesting', '--enable-blink-features=WebMCP,WebMCPTesting'] : [])],
});
const file = path => fileURLToPath(new URL('../' + path, import.meta.url));
const analysis = file('collaboration/match/example.json');
const example = file('src/match-replay/paris.json');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const sha256 = digest(await readFile(analysis));
const options = {
  viewer: 'B', first: 1, last: 1, width: 640, fps: 30, layout: 'pov',
  guide: false, audio: false, cut: 'highlights', stroke: 'serve', actor: 'both',
  speed: 2, leadMs: 0, tailMs: 0, minShots: 1,
  camera: { height: 1.55, setback: .5, fov: 96, tracking: .65 },
};
try {
  const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: false });
  const page = await context.newPage();
  const errors = [], forbidden = [], samples = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(25_000);
  await context.route('**/*', req => {
    const url = req.request().url();
    if (new URL(url).origin !== route.origin || req.request().method() !== 'GET' ||
        /\.(mp3|ogg|wav|m4a|mp4|webm)(\?|$)/.test(url)) {
      forbidden.push(new URL(url).pathname);
      return req.abort();
    }
    if (url.includes('/sample-')) samples.push(url);
    return req.continue();
  });
  const state = () => page.evaluate(() => window.tenmulateReplay.status().state);
  const waitFor = name => page.waitForFunction(expected => window.tenmulateReplay?.status().state === expected, name);
  const button = name => page.getByRole('button', { name, exact: true }).first();
  const scratch = () => page.evaluate(async () => {
    if (!navigator.storage?.getDirectory) return [];
    const keys = [];
    for await (const k of (await navigator.storage.getDirectory()).keys()) if (k.startsWith('tenmulate-movie-')) keys.push(k);
    return keys;
  });
  const load = async (path = analysis, hash = sha256) => {
    // Use native File handles to exercise the same interface as a local client.
    const handle = await page.evaluateHandle(() => {
      const el = document.createElement('input');
      el.type = 'file';
      return el;
    });
    try {
      await handle.asElement().setInputFiles(path);
      return await handle.evaluate((el, sha256) => window.tenmulateReplay.load({ analysis: el.files[0], sha256 }), hash);
    } finally { await handle.dispose(); }
  };
  await page.goto(route.href, { waitUntil: 'domcontentloaded' });
  await waitFor('empty');
  assert.ok(await button('Upload JSON').isVisible() && await button('Open demo').isVisible());
  assert.equal(await page.locator('.replay-stage').count(), 0);
  assert.deepEqual(await scratch(), []);
  const tool = (name, args = {}) => page.evaluate(async ([name, args]) => {
    const ctx = document.modelContext;
    const current = (await ctx.getTools()).find(t => t.name === 'tenmulate_' + name);
    if (!current) throw Error('Replay tool unavailable');
    const result = await ctx.executeTool(current, args);
    return typeof result === 'string' ? JSON.parse(result) : result;
  }, [name, args]);
  if (nativeTools) {
    const status = await tool('replay_status');
    assert.equal(status.canPrepare, true);
    assert.equal(status.delivery, 'unverified');
    const staged = await tool('prepare_replay', { sha256, viewer: 'B', layout: 'pov', first: 1, last: 1,
      leadMs: 350, tailMs: 550, minShots: 1, guide: false, camera: options.camera });
    assert.deepEqual(staged, { state: 'awaiting-local-files', files: ['analysis'], opened: false, rendered: false });
    await waitFor('manual');
    assert.equal((await tool('replay_status')).canPrepare, false);
    await assert.rejects(load(), /empty/);
    const select = page.getByLabel('Choose analysis file');
    await select.setInputFiles(example);
    await button('Open match').click();
    await page.getByRole('alert').waitFor();
    assert.deepEqual(samples, []);
    assert.equal(await page.locator('.replay-stage').count(), 0);
    await select.setInputFiles(analysis);
    await button('Open match').click();
    await button('Export video').waitFor();
    assert.equal((await tool('replay_status')).state, 'manual');
    await button('Export video').click();
    const selectValue = name => page.getByRole('dialog').getByRole('combobox', { name, exact: true }).inputValue();
    assert.equal(await selectValue('Viewpoint'), 'B');
    assert.equal(await selectValue('First point'), '0');
    assert.equal(await selectValue('Last point'), '0');
    const dialog = page.getByRole('dialog');
    assert.equal(await dialog.getByRole('slider', { name: 'Before contact', exact: true }).inputValue(), '350');
    await dialog.locator('summary', { hasText: 'First-person camera' }).click();
    assert.equal(await dialog.getByRole('slider', { name: 'Field of view', exact: true }).inputValue(), '96');
    assert.equal(await dialog.getByRole('slider', { name: 'Head tracking', exact: true }).inputValue(), '0.65');
    await button('Cancel').click();
    await button('Close match').click();
    await waitFor('empty');
  }
  await assert.rejects(load(analysis, '0'.repeat(64)), /rejected|mismatch/);
  await page.getByRole('alert').waitFor();
  assert.equal(await state(), 'empty');
  await assert.rejects(load(example, digest(await readFile(example))), /Open demo/);
  const relabelled = Buffer.from((await readFile(example, 'utf8')).replace('paris-practice-demo', 'private-session'));
  await assert.rejects(load({ name: 'private.json', mimeType: 'application/json', buffer: relabelled },
    digest(relabelled)), /Open demo/);
  assert.equal(await state(), 'empty');
  await button('Upload JSON').click();
  await waitFor('manual');
  await assert.rejects(load(), /empty/);
  await button('Cancel').click();
  await waitFor('empty');

  const auth = await load();
  assert.equal(auth.sha256, sha256);
  assert.equal(auth.source, 'agent');
  assert.equal(auth.pointCount, 4);
  assert.equal(await page.locator('.replay-stage canvas').count(), 0);
  const configure = (a, o) => page.evaluate(([a, o]) => window.tenmulateReplay.configure(a, o), [a, o]);
  const inspect = (a, o) => page.evaluate(([a, o]) => window.tenmulateReplay.inspect(a, o), [a, o]);
  await assert.rejects(inspect({ ...auth, sha256: '0'.repeat(64) }, options), /matching agent/);
  const empty = await inspect(auth, { ...options, first: 4, last: 4 });
  assert.equal(empty.frames, 0);
  assert.deepEqual(empty.contactIndex.map(h => [h.point, h.shot, h.tMs, h.clip, h.frame]), [[4, 1, 14800, null, null]]);
  assert.deepEqual(empty.review, [{ point: 4, shot: 1, tMs: 14800, reason: 'noFlight', retained: false }]);
  assert.equal(await state(), 'loaded');
  await assert.rejects(page.evaluate(a => window.tenmulateReplay.render(a), auth), /Configure/);
  const inspected = await inspect(auth, options);
  assert.equal(inspected.coverage.selected, 1);
  assert.deepEqual(inspected.review.map(row => row.reason), ['filter', 'filter']);
  await assert.rejects(configure({ ...auth, sha256: '0'.repeat(64) }, options), /matching agent/);
  const timed = await configure(auth, { ...options, first: 4, last: 4, cut: 'full', stroke: 'all',
    retainTiming: true, layout: 'comparison' });
  assert.equal(timed.coverage.selected, 0);
  assert.equal(timed.coverage.timingClips, 1);
  await page.locator('.replay-diagram canvas').waitFor();
  assert.equal(await page.locator('.replay-stage canvas').count(), 1);
  const plan = await configure(auth, options);
  assert.deepEqual(plan, inspected);
  await assert.rejects(inspect(auth, options), /before configuring/);
  assert.deepEqual(plan.pointNumbers, [1]);
  assert.equal(plan.coverage.selected, 1);
  await assert.rejects(configure(auth, { ...options, last: 9 }), /options/);
  await assert.rejects(page.evaluate(a => window.tenmulateReplay.render(a), auth), /Configure/);
  await configure(auth, { ...options, layout: 'comparison' });
  await assert.rejects(page.evaluate(a => window.tenmulateReplay.open(a,
    new File([new Uint8Array(29)], 'other.mp4', { type: 'video/mp4' })), auth), /match|read/i);
  await waitFor('configured');
  await assert.rejects(page.evaluate(a => window.tenmulateReplay.render(a,
    new File([new Uint8Array(29)], 'other.mp4', { type: 'video/mp4' })), auth), /match|read/i);
  assert.deepEqual(await scratch(), []);
  await configure(auth, options);
  assert.equal(await page.evaluate(async a => {
    const api = window.tenmulateReplay;
    const attempt = api.render(a).then(() => 'unexpected', err => err.name);
    api.cancel(a);
    return attempt;
  }, auth), 'AbortError');
  await waitFor('configured');
  assert.deepEqual(await scratch(), []);
  const done = await page.evaluate(async a => {
    const { file, receipt } = await window.tenmulateReplay.render(a);
    const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return { bytes: file.size, sha256: Array.from(new Uint8Array(hash), v => v.toString(16).padStart(2, '0')).join(''), receipt };
  }, auth);
  assert.equal(done.receipt.movieSha256, done.sha256);
  assert.equal(done.receipt.frames, plan.frames);
  assert.deepEqual(done.receipt.contactIndex, plan.contactIndex);
  assert.equal(done.receipt.bytes, done.bytes);
  assert.ok(done.bytes > 1000 && !done.receipt.verifiedOriginal);
  await waitFor('ready');
  await page.evaluate(a => window.tenmulateReplay.release(a), auth);
  await waitFor('empty');
  assert.deepEqual(await scratch(), []);
  await assert.rejects(configure(auth, options), /matching agent/);
  const second = await load();
  await assert.rejects(configure(auth, options), /matching agent/);
  await configure(second, options);
  await assert.rejects(page.evaluate(a => window.tenmulateReplay.open(a, new File([], 'wrong.mp4')), second),
    /comparison/);
  const opened = await page.evaluate(a => window.tenmulateReplay.open(a), second);
  assert.deepEqual(opened, { opened: true, rendered: false, sha256, attachedSha256: null });
  await waitFor('manual');
  await page.locator('.replay-id').filter({ hasText: sha256.slice(0, 10) }).waitFor({ state: 'attached' });
  assert.equal(await button('Player B').getAttribute('aria-pressed'), 'true');
  const cursor = page.getByRole('slider', { name: 'Point time' });
  await cursor.fill('60');
  for (const choice of ['3D view', 'Player A', 'Player B']) {
    await button(choice).click();
    assert.equal(await cursor.inputValue(), '60');
  }
  assert.equal(await page.locator('.replay-stage-settings button').count(), 1);
  await button('Configuration').click();
  for (const name of ['Split step', 'Footwork']) {
    assert.equal(await page.getByRole('slider', { name, exact: true }).inputValue(), '0.25');
  }
  await button('Venue').click();
  const court = page.getByRole('combobox', { name: 'Replay court' });
  assert.deepEqual((await court.locator('option').allTextContents()).slice(0, 2), ['Practice Hall 1', 'Practice Hall 2']);
  await button('Sound').click();
  assert.ok(await page.getByRole('slider', { name: 'Ball contact' }).isVisible());
  await button('Camera and cuts').click();
  assert.equal(await button('Shot reel').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByLabel('Eye height', { exact: true }).inputValue(), '1.55');
  assert.equal(await page.getByRole('slider', { name: 'Playback speed' }).inputValue(), '2');
  await button('Done').click();
  await button('Export video').click();
  const key = page.locator('.replay-export-key');
  assert.ok((await key.innerText()).includes(sha256.slice(0, 10)));
  assert.ok((await key.innerText()).includes('example.json'));
  assert.equal(await page.getByRole('combobox', { name: 'Last point' }).inputValue(), '0');
  assert.equal(await page.getByRole('checkbox', { name: 'Show flight path' }).isChecked(), false);
  await button('Cancel').click();
  await button('Close match').click();
  await waitFor('empty');
  assert.deepEqual(samples, []);
  await button('Open demo').click();
  await waitFor('demo');
  await button('Export video').click();
  assert.equal(await button('Render video').isEnabled(), false);
  assert.ok(await page.getByLabel('Export the demo').isVisible());
  assert.match(await key.innerText(), /Demo/);
  assert.doesNotMatch(await page.locator('body').innerText(), /\bParis\b/i);
  await assert.rejects(load(), /empty/);
  assert.ok(samples.length > 0, 'Run this test against a production preview');
  await button('Cancel').click();
  await page.getByRole('link', { name: 'Drills', exact: true }).click();
  await page.waitForFunction(() => !window.tenmulateReplay);
  if (nativeTools) assert.ok(await page.evaluate(async () =>
    !(await document.modelContext.getTools()).some(t => t.name.startsWith('tenmulate_'))));
  await page.getByRole('link', { name: 'Match Replay', exact: true }).click();
  await waitFor('empty');
  assert.equal(await page.locator('.replay-stage').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(forbidden, []);
  console.log('Replay browser contract passed', { frames: plan.frames, bytes: done.bytes, codec: done.receipt.codec });
} finally {
  await browser.close();
}
