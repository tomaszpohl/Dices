/* Ogólne 4–8: każdy test nie przechodzi na v1.3.1 i przechodzi po poprawce. */
'use strict';
const { test, describe, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let server, browser, context, page, overrides;
before(async () => { browser = await h.launch(); });
after(async () => { await browser.close(); });
beforeEach(async () => {
  overrides = {};
  server = await h.startServer(overrides);
  context = await browser.newContext();
  context.setDefaultTimeout(5000);
  page = await context.newPage();
});
afterEach(async () => { await context.close(); server.close(); });

const swReady = (p) => p.waitForFunction(() => navigator.serviceWorker.controller);

test('4: porzucona gra zostaje, dopóki nie rozpocznie się nowa', async () => {
  await page.goto(server.url);
  await h.seed(page, { players: h.PLAYERS, games: [h.activeGame()], lastBackup: null });
  await page.click('#btn-new');
  await page.click('.dialog [data-r="1"]');
  await page.waitForSelector('#start');
  assert.equal((await h.readDb(page)).games.length, 1, 'gra zniknęła przed „Rozpocznij grę”');
  await page.goBack();
  await page.waitForSelector('.continue');
  await page.click('#btn-new');
  await page.click('.dialog [data-r="1"]');
  await h.typeNames(page, ['Ola', 'Ela']);
  await page.click('#start');
  await page.waitForSelector('#game-screen');
  const db = await h.readDb(page);
  assert.equal(db.games.length, 1);
  assert.notEqual(db.games[0].id, 'gra1');
});

test('5: aktualizacja nie zapisuje starych plików z pamięci przeglądarki', async () => {
  await page.goto(server.url);
  await swReady(page);
  await page.reload();
  const sw = h.readApp('sw.js');
  overrides['/sw.js'] = sw.replace(/kosci-v\d+/, 'kosci-v999');
  overrides['/app.js'] = h.readApp('app.js') + '\nwindow.NOWA_WERSJA = true;\n';
  // czekamy, aż nowy service worker się uaktywni, i dopiero wtedy czytamy jego pamięć
  const cached = await page.evaluate(async () => {
    const changed = new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    await (await navigator.serviceWorker.getRegistration()).update();
    await changed;
    const hit = await (await caches.open('kosci-v999')).match('./app.js');
    return hit.text();
  });
  assert.match(cached, /NOWA_WERSJA/);
});

test('6: pamięć podręczna innej aplikacji pod tym samym adresem zostaje', async () => {
  await page.goto(server.url + 'pusta.html');
  await page.evaluate(async () => { await caches.open('inna-aplikacja-v1'); await caches.open('kosci-v1'); });
  await page.goto(server.url);
  await swReady(page);
  const keys = await page.evaluate(() => caches.keys());
  assert.ok(keys.includes('inna-aplikacja-v1'), 'skasowana cudza pamięć: ' + keys);
  assert.ok(!keys.includes('kosci-v1'), 'stara pamięć Kości została');
});

describe('7: dwa otwarte okna', () => {
  test('drugie okno nie kasuje gry rozpoczętej w pierwszym', async () => {
    await page.goto(server.url);
    const other = await context.newPage();
    await other.goto(server.url);
    await page.click('#btn-new');
    await h.typeNames(page, ['Ala', 'Bartek']);
    await page.click('#start');
    await page.waitForSelector('#game-screen');
    const first = (await h.readDb(page)).games[0].id;
    await other.click('#btn-new');
    assert.equal(await other.locator('.dialog').count(), 1, 'drugie okno nie wie o grze');
    assert.equal((await h.readDb(page)).games[0].id, first);
  });

  test('wpisy z obu okien nie nadpisują się', async () => {
    await page.goto(server.url);
    await h.seed(page, { players: h.PLAYERS, games: [h.activeGame()], lastBackup: null });
    const other = await context.newPage();
    await other.goto(server.url + '#/gra');
    await page.goto(server.url + '#/gra');
    await h.enter(page, 0, 0, 3);
    await h.enter(other, 1, 0, 4);
    const s = (await h.readDb(page)).games[0].scores;
    assert.deepEqual([s.gracz1[0], s.gracz2[0]], [3, 4]);
  });

  test('okno bez powiadomienia o zmianie też nie zapisuje na starych danych', async () => {
    await page.goto(server.url);
    await h.seed(page, { players: h.PLAYERS, games: [h.activeGame()], lastBackup: null });
    await page.goto(server.url + '#/gra');
    await page.click('.tcell[data-p="1"][data-f="0"]');
    await page.click('.sheet [data-k="4"]');
    // zmiana w tym samym oknie nie wysyła zdarzenia „storage” (jak okno uśpione przez przeglądarkę)
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('kosci.v1'));
      d.games[0].scores.gracz1[0] = 3;
      localStorage.setItem('kosci.v1', JSON.stringify(d));
    });
    await page.click('[data-act="save"]');
    const s = (await h.readDb(page)).games[0].scores;
    assert.equal(s.gracz1[0], 3, 'cudzy wpis został nadpisany');
  });
});

describe('8: spreparowany plik kopii', () => {
  const evil = '"><img src=x onerror="window.__obcy=1">';
  const load = async (data) => {
    await page.goto(server.url + '#/ustawienia');
    await page.setInputFiles('#backup-file', { name: 'kopia.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await page.waitForSelector('.dialog, .toast');
    if (await page.locator('.dialog').count()) await page.click('.dialog [data-r="1"]');
  };
  const visit = async (hash) => { await page.goto(server.url + hash); await page.waitForTimeout(300); };
  const injected = () => page.evaluate(() => window.__obcy === 1);

  test('identyfikator gracza nie uruchamia kodu', async () => {
    const game = h.finishedGame('gra1', '2026-12-01T10:00:00.000Z');
    game.playerIds = [evil, 'gracz2'];
    game.scores = { [evil]: Array(15).fill(2), gracz2: Array(15).fill(1) };
    await load({ app: 'kosci', format: 1, players: [{ id: evil, name: 'Ala' }, h.PLAYERS[1]], games: [game] });
    await visit('#/statystyki');
    assert.equal(await injected(), false);
  });

  test('identyfikator gry nie uruchamia kodu', async () => {
    await load({ app: 'kosci', format: 1, players: h.PLAYERS, games: [h.finishedGame(evil, '2026-12-01T10:00:00.000Z')] });
    await visit('#/historia');
    assert.equal(await injected(), false);
  });
});
