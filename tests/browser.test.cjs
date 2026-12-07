const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium, devices } = require('playwright');

const publicFiles = new Map([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/game.js', 'text/javascript; charset=utf-8'],
  ['/world.js', 'text/javascript; charset=utf-8'],
  ...['dejavu-sans-bold', 'manrope-cyrillic', 'manrope-latin'].map(
    name => ['/fonts/' + name + '.woff2', 'font/woff2']
  ),
]);

test('mobile browser: enter White, pause, resume, return to menu and restart', { timeout: 30_000 }, async () => {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    if (!publicFiles.has(path)) { res.writeHead(404).end(); return; }
    try {
      const file = await readFile(join(__dirname, '..', path.slice(1)));
      res.writeHead(200, { 'Content-Type': publicFiles.get(path) }).end(file);
    } catch {
      res.writeHead(500).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const page = await browser.newPage({ ...devices['iPhone 13'] });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
      if (r.status() >= 400 && new URL(r.url()).hostname === '127.0.0.1') {
        errors.push(r.status() + ' ' + new URL(r.url()).pathname);
      }
    });
    // This verifies the standalone browser entry point, not the Telegram SDK or WebView.
    await page.route('https://telegram.org/js/telegram-web-app.js', route =>
      route.fulfill({ contentType: 'text/javascript', body: '' })
    );
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
    await page.locator('#btnPlay').tap();
    await page.locator('#world.active').waitFor();
    assert.match(await page.locator('#hudHint').textContent(), /собрано 0 из 150/);
    await page.locator('#btnPause').tap();
    await page.locator('#btnResume').waitFor();
    await page.locator('#btnResume').tap();
    await page.locator('#btnResume').waitFor({ state: 'hidden' });
    await page.locator('#btnPause').tap();
    await page.locator('#btnToMenu').tap();
    await page.locator('#menu.active').waitFor();
    await page.locator('#btnPlay').tap();
    await page.locator('#world.active').waitFor();
    assert.equal(await page.locator('#hudEnergy').textContent(), '0 / 100');
    assert.deepEqual(errors, []);
  } finally {
    try {
      await browser?.close();
    } finally {
      await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    }
  }
});
