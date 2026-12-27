import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const distDir = resolve(import.meta.dirname, '../../dist-pages');
const playwrightEntry = process.env.PLAYWRIGHT_ENTRY
  ?? resolve(import.meta.dirname, '../../../neural-field-notes/node_modules/playwright/index.mjs');
const browserBin = process.env.BROWSER_BIN ?? '/usr/bin/chromium';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const withTimeout = (promise, ms, label) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error(`TIMEOUT: ${label}`)), ms)),
]);

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const rel = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = resolve(distDir, '.' + rel);
  if (!file.startsWith(distDir + '/') || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});

await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;
const origin = `http://127.0.0.1:${port}`;

const { chromium } = await import(pathToFileURL(playwrightEntry).href);
const browser = await withTimeout(
  chromium.launch({ executablePath: browserBin, headless: true, args: ['--no-sandbox'] }),
  10000,
  'chromium.launch',
);

const logs = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const editorPage = await ctx.newPage();
  editorPage.on('console', m => logs.push(`editor.console.${m.type()}: ${m.text()}`));
  editorPage.on('pageerror', e => logs.push(`editor.pageerror: ${e.message}`));

  await withTimeout(
    editorPage.goto(`${origin}/mod-board-editor.html`, { waitUntil: 'domcontentloaded', timeout: 8000 }),
    9000,
    'editor.goto',
  );
  assert.equal((await editorPage.textContent('#mb-status-pill'))?.trim(), 'Not connected');

  await editorPage.click('#host-start');
  await withTimeout(
    editorPage.waitForFunction(() => document.getElementById('mb-status-pill')?.dataset.state === 'connected', { timeout: 6000 }),
    7000,
    'editor.connected',
  );

  const obsHref = await editorPage.getAttribute('#open-obs-url', 'href');
  const modCode = (await editorPage.textContent('#host-mod-code'))?.trim();
  assert.ok(obsHref && modCode);
  const obsHash = new URL(obsHref, origin).hash;

  const obsPage = await ctx.newPage();
  obsPage.on('console', m => logs.push(`obs.console.${m.type()}: ${m.text()}`));
  obsPage.on('pageerror', e => logs.push(`obs.pageerror: ${e.message}`));

  await withTimeout(
    obsPage.goto(`${origin}/mod-board.html${obsHash}`, { waitUntil: 'domcontentloaded', timeout: 8000 }),
    9000,
    'obs.goto',
  );
  await withTimeout(
    obsPage.waitForFunction(() => document.getElementById('mod-board-root')?.dataset.boardStatus === 'connected', { timeout: 6000 }),
    7000,
    'obs.connected',
  );

  await editorPage.fill('#add-text-input', 'Smoke <test>');
  await editorPage.click('#btn-add-text');
  await withTimeout(obsPage.waitForSelector('.overlay-mod-board-text', { timeout: 5000 }), 6000, 'obs.text');
  assert.equal(await obsPage.textContent('.overlay-mod-board-text'), 'Smoke <test>');

  const item = editorPage.locator('.overlay-mod-board-item').first();
  const box = await item.boundingBox();
  assert.ok(box, 'Missing editor item boundingBox');
  await editorPage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await editorPage.mouse.down();
  await editorPage.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 60, { steps: 5 });
  await editorPage.mouse.up();
  await obsPage.waitForTimeout(200);
  const leftAfter = await obsPage.locator('.overlay-mod-board-item').first().evaluate(el => parseFloat(el.style.left));
  assert.ok(leftAfter > 35, `Expected dragged left% > 35, got ${leftAfter}`);

  await editorPage.click('#rotate-mod-code');
  await withTimeout(
    editorPage.waitForFunction(prev => document.getElementById('host-mod-code')?.textContent?.trim() !== prev, modCode, { timeout: 5000 }),
    6000,
    'rotate',
  );

  const badObs = await ctx.newPage();
  badObs.on('pageerror', e => logs.push(`badObs.pageerror: ${e.message}`));
  await badObs.goto(`${origin}/mod-board.html#board=invalid`, { waitUntil: 'domcontentloaded', timeout: 8000 });
  assert.equal(await badObs.getAttribute('#mod-board-root', 'data-board-status'), 'invalid');

  assert.deepEqual(logs, []);
  console.log('PASS: mod-board smoke', { leftAfter, modCodeRotated: true });
} finally {
  await browser.close().catch(() => {});
  server.closeAllConnections?.();
  server.close();
}
