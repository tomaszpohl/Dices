/* Ogólne 9–12 */
'use strict';
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let server, browser, context, page;
before(async () => { browser = await h.launch(); server = await h.startServer(); });
after(async () => { await browser.close(); server.close(); });
beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  context.setDefaultTimeout(5000);
  page = await context.newPage();
  await page.goto(server.url);
});
afterEach(async () => { await context.close(); });

const day = (d) => `2026-12-${String(d).padStart(2, '0')}T12:00:00.000Z`;
const games = (...days) => days.map((d, i) => h.finishedGame('g' + i, day(d)));
const rule = (db, now) => page.evaluate(([d, n]) => backupReminder(d, Date.parse(n)), [db, now]);

test('9: „Zagraj jeszcze raz” – ten sam skład i kolejność, od razu tabela', async () => {
  const g = h.finishedGame('g1', day(1));
  g.playerIds = ['gracz2', 'gracz1'];
  await h.seed(page, { players: h.PLAYERS, games: [g], lastBackup: null });
  await page.goto(server.url + '#/wyniki/g1');
  await page.click('#rematch');
  await page.waitForSelector('#game-screen');
  const db = await h.readDb(page);
  assert.equal(db.games.length, 2);
  assert.deepEqual(db.games[1].playerIds, ['gracz2', 'gracz1']);
  assert.equal(db.games[1].status, 'active');
  assert.ok(db.games[1].scores.gracz1.every((v) => v === null));
});

test('9: przy niedokończonej grze rewanż pyta o porzucenie', async () => {
  await h.seed(page, { players: h.PLAYERS, games: [h.finishedGame('g1', day(1)), h.activeGame()], lastBackup: null });
  await page.goto(server.url + '#/wyniki/g1');
  await page.click('#rematch');
  await page.click('.dialog [data-r="0"]');
  assert.equal((await h.readDb(page)).games[1].id, 'gra1');
});

test('11: 3 gry spoza kopii', async () => {
  const db = { players: h.PLAYERS, games: games(2, 3), lastBackup: day(1) };
  assert.equal(await rule(db, day(4)), null);
  db.games = games(2, 3, 4);
  assert.deepEqual(await rule(db, day(4)), { count: 3 });
});

test('11: 30 dni od ostatniej kopii, tylko gdy jest gra spoza kopii', async () => {
  const lastBackup = '2026-11-01T12:00:00.000Z';
  assert.equal(await rule({ games: games(2), lastBackup }, '2026-11-30T12:00:00.000Z'), null);
  assert.deepEqual(await rule({ games: games(2), lastBackup }, day(2)), { count: 1 });
  assert.equal(await rule({ games: [], lastBackup }, day(30)), null);
});

test('11: bez żadnej kopii 30 dni liczy się od najstarszej gry', async () => {
  const db = { games: games(1), lastBackup: null };
  assert.equal(await rule(db, day(30)), null);
  assert.deepEqual(await rule(db, '2026-12-31T12:00:00.000Z'), { count: 1 });
});

test('11: „×” ukrywa do następnej zakończonej gry', async () => {
  const hidden = { games: games(1, 2, 3), lastBackup: null, reminderHiddenAt: day(4) };
  assert.equal(await rule(hidden, day(5)), null);
  hidden.games = games(1, 2, 3, 5);
  assert.deepEqual(await rule(hidden, day(5)), { count: 4 });

  await h.seed(page, { players: h.PLAYERS, games: games(1, 2, 3), lastBackup: null });
  await page.click('#remind-hide');
  assert.equal(await page.locator('.remind').count(), 0);
  await page.reload();
  assert.equal(await page.locator('.remind').count(), 0);
});

test('11: „Zapisz” pobiera plik i chowa przypomnienie', async () => {
  await h.seed(page, { players: h.PLAYERS, games: games(1, 2, 3), lastBackup: null });
  assert.match(await page.textContent('.remind'), /3 gry bez kopii/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#remind-save')]);
  assert.match(download.suggestedFilename(), /^kosci-kopia-.*\.json$/);
  assert.equal(await page.locator('.remind').count(), 0);
});

test('11: po wczytaniu kopii przypomnienie nie liczy gier z pliku', async () => {
  const data = { app: 'kosci', format: 1, createdAt: day(5), players: h.PLAYERS, games: games(1, 2, 3) };
  await page.goto(server.url + '#/ustawienia');
  await page.setInputFiles('#backup-file', { name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await page.click('.dialog [data-r="1"]');
  await page.goto(server.url + '#/');
  await page.waitForSelector('#btn-new');
  assert.equal(await page.locator('.remind').count(), 0);
});

test('11: przyciski mieszczą się na małym ekranie', async () => {
  await page.setViewportSize({ width: 360, height: 640 });
  await h.seed(page, { players: h.PLAYERS, games: [...games(1, 2, 3), h.activeGame()], lastBackup: null });
  const bottom = async () => { const box = await page.getByRole('link', { name: 'Historia gier' }).boundingBox(); return box.y + box.height; };
  assert.ok(await bottom() <= 640, 'przycisk poza ekranem bez przewijania');
  // na jeszcze niższym ekranie da się przewinąć w dół, ale nie w bok
  await page.setViewportSize({ width: 360, height: 520 });
  await page.mouse.move(180, 300);
  await page.mouse.wheel(500, 500);
  await page.waitForTimeout(300);
  assert.ok(await bottom() <= 520, 'nie da się przewinąć do przycisku');
  assert.equal(await page.evaluate(() => document.querySelector('.home').scrollLeft), 0);
});

test('12: „wstecz” zamyka panel wpisu i zostaje w tabeli', async () => {
  await h.seed(page, { players: h.PLAYERS, games: [h.activeGame()], lastBackup: null });
  await page.click('.continue');
  await page.click('.tcell[data-p="0"][data-f="0"]');
  await page.goBack();
  await page.waitForSelector('.sheet', { state: 'detached' });
  assert.equal(await page.evaluate(() => location.hash), '#/gra');
  // po zwykłym zamknięciu i zapisie nie zostają puste wpisy w historii
  await page.click('.tcell[data-p="0"][data-f="0"]');
  await page.click('[data-act="close"]');
  await page.waitForSelector('.sheet', { state: 'detached' });
  await h.enter(page, 0, 0, 3);
  await page.goBack();
  await page.waitForSelector('#btn-new');
});

test('10: blokada wygaszania działa tylko na tabeli gry', async () => {
  // Chromium bez ekranu nie ma prawdziwej blokady, więc podstawiamy własną
  await page.addInitScript(() => {
    window.wakeLog = [];
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => {
      window.wakeLog.push('on');
      return { addEventListener() {}, release: async () => { window.wakeLog.push('off'); } };
    } } });
  });
  await h.seed(page, { players: h.PLAYERS, games: [h.activeGame()], lastBackup: null });
  assert.deepEqual(await page.evaluate(() => window.wakeLog), []);
  await page.click('.continue');
  await page.waitForSelector('#game-screen');
  await page.click('.topbar a');
  await page.waitForSelector('#btn-new');
  assert.deepEqual(await page.evaluate(() => window.wakeLog), ['on', 'off']);
});

test('10: odmowa telefonu nie przeszkadza w grze', async () => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'wakeLock', { value: { request: () => Promise.reject(new Error('nie')) } }));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e));
  await h.seed(page, { players: h.PLAYERS, games: [h.activeGame()], lastBackup: null });
  await page.click('.continue');
  await h.enter(page, 0, 0, 3);
  assert.deepEqual(errors, []);
});
