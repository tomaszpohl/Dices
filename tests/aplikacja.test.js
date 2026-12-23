/* Punktacja, format danych, cała gra i praca bez sieci */
'use strict';
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const h = require('./helpers');

let server, browser, context, page, errors;
before(async () => { browser = await h.launch(); });
after(async () => { await browser.close(); });
beforeEach(async () => {
  server = await h.startServer();
  context = await browser.newContext();
  context.setDefaultTimeout(5000);
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
});
afterEach(async () => { await context.close(); server.close(); assert.deepEqual(errors, []); });

const score = (top, low = []) => page.evaluate((v) => score(v),
  [...Array.from({ length: 6 }, (_, i) => top[i] ?? null), ...Array.from({ length: 9 }, (_, i) => low[i] ?? null)]);

test('punktacja: bonus z góry na progach', async () => {
  for (const [top, up] of [[[9, 0, 0, 0, 0, 0], 59], [[8, 0, 0, 0, 0, 0], 8], [[0, 0, 0, 0, 0, 0], 0], [[-1, 0, 0, 0, 0, 0], -51]]) {
    assert.equal((await score(top)).up, up, String(top));
  }
  assert.equal((await score([9, 9, 9, 9, 9])).bonus, 0, 'bonus przed wypełnieniem góry');
});

test('punktacja: suma całkowita', async () => {
  assert.equal((await score([2, 2, 2, 2, 2, 2], [10, 0, 5])).all, 77);
});

test('dane z v1.3.1 bez lastBackup i ui otwierają się', async () => {
  const g = h.activeGame();
  g.scores.gracz1[0] = 3;
  await h.seed(page, { players: h.PLAYERS, games: [g, h.finishedGame('g1', '2026-11-01T10:00:00.000Z')] });
  await page.click('.continue');
  assert.equal(await page.textContent('.tcell[data-p="0"][data-f="0"]'), '3');
});

test('kopia w formacie 1 bez createdAt i finishedAt wczytuje się', async () => {
  const g = h.finishedGame('g1', '2026-11-01T10:00:00.000Z');
  delete g.finishedAt;
  await page.goto(server.url + '#/ustawienia');
  await page.setInputFiles('#backup-file', { name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'kosci', format: 1, players: h.PLAYERS, games: [g] })) });
  await page.click('.dialog [data-r="1"]');
  assert.equal((await h.readDb(page)).games[0].finishedAt, g.date);
});

test('cała gra, odświeżenie, zapis i wczytanie kopii', async () => {
  await page.click('#btn-new');
  await h.typeNames(page, ['Ala', 'Bartek']);
  await page.click('#start');
  await page.waitForSelector('#game-screen');
  for (let f = 0; f < 15; f++) {
    if (f === 6) await page.waitForSelector('.tcell[data-f="6"]');
    await h.enter(page, 0, f, 2);
    await h.enter(page, 1, f, 1);
    if (f === 2) await page.reload();
  }
  await page.click('#finish');
  await page.click('.dialog [data-r="1"]');
  await page.waitForSelector('#rematch');
  assert.deepEqual(await page.locator('.rank-total').allTextContents(), ['80', '15']);
  await page.goto(server.url + '#/ustawienia');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#backup-save')]);
  const file = fs.readFileSync(await download.path());
  const saved = await h.readDb(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.setInputFiles('#backup-file', { name: 'k.json', mimeType: 'application/json', buffer: file });
  await page.click('.dialog [data-r="1"]');
  const loaded = await h.readDb(page);
  assert.deepEqual(loaded.games, saved.games);
  assert.deepEqual(loaded.players, saved.players);
});

test('po pierwszym otwarciu działa bez sieci', async () => {
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  server.close();
  await page.reload();
  await page.waitForSelector('#btn-new');
});
