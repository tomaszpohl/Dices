/* Ogólne 25: statystyki, porównanie, filtr historii i remisy. Testy przechodzą także na v1.4. */
'use strict';
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let server, browser, context, page, errors;
before(async () => { browser = await h.launch(); server = await h.startServer(); });
after(async () => { await browser.close(); server.close(); });
beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  context.setDefaultTimeout(5000);
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
});
afterEach(async () => { await context.close(); assert.deepEqual(errors, []); });

/* Wyniki gracza: ta sama wartość we wszystkich polach góry i ta sama we wszystkich polach dołu */
const vals = (top, low) => [...Array(6).fill(top), ...Array(9).fill(low)];
const game = (id, day, scores, order, date = day) => ({
  id, date: `2026-12-${date}T10:00:00.000Z`, finishedAt: `2026-12-${day}T12:00:00.000Z`, status: 'finished',
  playerIds: order || Object.keys(scores), scores
});
const A = 'ala', B = 'bartek', C = 'celina', D = 'darek';
const PLAYERS = [{ id: A, name: 'Ala' }, { id: B, name: 'Bartek' }, { id: C, name: 'Celina' }, { id: D, name: 'Darek' }];
const db = () => ({
  players: PLAYERS, lastBackup: '2026-12-20T10:00:00.000Z',
  games: [
    game('g1', '01', { [A]: vals(2, 10), [B]: vals(0, 9) }),                        // 152 : 81, wygrywa Ala
    game('g2', '02', { [A]: vals(2, 10), [B]: vals(2, 10) }),                       // 152 : 152, remis
    game('g3', '03', { [A]: vals(-1, 5), [B]: vals(0, 1), [C]: vals(2, 20) }),      // −11 : 9 : 242, wygrywa Celina
    game('g4', '09', { [A]: vals(1, 10), [B]: vals(2, 10) }, [B, A], '01'),         // 96 : 152, wygrywa Bartek
    game('g5', '05', { [A]: vals(2, 10), [B]: vals(0, 1) }),                        // 152 : 9, wygrywa Ala
    // gra w toku nie może wpływać na statystyki
    { id: 'g6', date: '2026-12-10T10:00:00.000Z', status: 'active', playerIds: [A, B], scores: { [A]: vals(99, 99), [B]: vals(1, 1) } }
  ]
});
const texts = (sel) => page.locator(sel).allTextContents();
const open = async (hash, data = db()) => { await h.seed(page, data); await page.goto(server.url + hash); };

test('statystyki gracza: liczba gier, średnie, min i max', async () => {
  await open('#/statystyki');
  // góra (62 + 62 − 56 + 6 + 62) / 5, dół (90 + 90 + 45 + 90 + 90) / 5, gra (152 + 152 − 11 + 96 + 152) / 5
  assert.deepEqual(await texts('.tile-val'), ['5', '27,2', '81,0', '108,2']);
  const row = (i) => texts(`.srow:not(.head) >> nth=${i} >> span`);
  assert.deepEqual(await row(0), ['1', '−1', '2', '1,2']);
  assert.deepEqual(await row(6), ['1P', '5', '10', '9,0']);
  assert.equal(await page.locator('.srow:not(.head)').count(), 15);
  await page.selectOption('#gracz', C);
  assert.deepEqual(await texts('.tile-val'), ['1', '62,0', '180,0', '242,0']);
});

test('statystyki: gracz bez zakończonych gier i brak graczy', async () => {
  await open('#/statystyki');
  await page.selectOption('#gracz', D);
  assert.deepEqual(await texts('.tile-val'), ['0']);
  await h.seed(page, { players: [], games: [], lastBackup: null });
  assert.match(await page.textContent('.empty-state'), /Nie ma jeszcze żadnych graczy/);
});

test('porównanie: tylko dokładny skład, remis nie jest zwycięstwem', async () => {
  await open('#/statystyki/porownanie');
  assert.match(await page.textContent('#comp-body'), /co najmniej 2 graczy/);
  const pick = (id) => page.click(`#comp-chips [data-id="${id}"]`);
  await pick(A); await pick(B);
  assert.equal(await page.textContent('.ct-val'), '4');
  assert.match(await page.textContent('.ct-sub'), /Remisy: 1 /);
  assert.deepEqual(await texts('.win-name > span:first-child'), ['Ala', 'Bartek']);
  assert.deepEqual(await texts('.win-num'), ['2zwycięstwa', '1zwycięstwo']);
  assert.deepEqual(await texts('.win-card.leader .win-name > span:first-child'), ['Ala']);
  assert.deepEqual(await page.locator('.win-bar').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label'))), ['50% gier w tym składzie', '25% gier w tym składzie']);
  await pick(C);
  assert.equal(await page.textContent('.ct-val'), '1');
  assert.deepEqual(await texts('.win-num b'), ['0', '0', '1']);
  await pick(D);
  assert.match(await page.textContent('#comp-body'), /Brak zakończonych gier w tym składzie/);
});

test('porównanie: przy samych remisach nikt nie prowadzi', async () => {
  const data = db();
  data.games = data.games.filter((g) => g.id === 'g2');
  await open('#/statystyki/porownanie', data);
  await page.click(`#comp-chips [data-id="${A}"]`);
  await page.click(`#comp-chips [data-id="${B}"]`);
  assert.deepEqual(await texts('.win-num b'), ['0', '0']);
  assert.equal(await page.locator('.win-card.leader').count(), 0);
});

test('historia: kolejność od ostatnio zakończonej, filtr i zwycięstwa w składzie', async () => {
  await open('#/historia');
  const ids = () => page.locator('.hist-card').evaluateAll((l) => l.map((a) => a.getAttribute('href').split('/').pop()));
  const add = async (name) => { await page.fill('#szukaj', name); await page.press('#szukaj', 'Enter'); };
  assert.deepEqual(await ids(), ['g4', 'g5', 'g3', 'g2', 'g1']);
  await add('ala');
  assert.equal(await page.locator('.hist-wins').count(), 0, 'karta zwycięstw dopiero od 2 graczy');
  await add('bart');
  // filtr obejmuje też gry z dodatkowymi graczami
  assert.deepEqual(await ids(), ['g4', 'g5', 'g3', 'g2', 'g1']);
  assert.deepEqual(await texts('.hw-num'), ['2zwycięstwa', '1zwycięstwo']);
  assert.equal(await page.textContent('.hw-note'), 'Remisy: 1 · Wygrali inni gracze: 1');
  assert.deepEqual(await texts('.hw-row.lead .hw-name'), ['Ala']);
  await add('cel');
  assert.deepEqual(await ids(), ['g3']);
  assert.equal(await page.textContent('.hw-note'), 'Remisy: 0');
  await add('dar');
  assert.match(await page.textContent('#hist-list'), /Brak gier/);
  await page.click(`.chip-x[data-id="${D}"]`);
  assert.deepEqual(await ids(), ['g3']);
});

test('historia i podgląd: przy remisie wyróżnieni są wszyscy najlepsi', async () => {
  await open('#/historia');
  assert.equal(await page.locator('.hist-card[href$="/g2"] .hist-row.top').count(), 2);
  assert.equal(await page.locator('.hist-card[href$="/g1"] .hist-row.top').count(), 1);
  await page.click('.hist-card[href$="/g2"]');
  await page.waitForSelector('.ro-info');
  assert.equal(await page.locator('.tname.top').count(), 2);
  assert.equal(await page.locator('button.tcell').count(), 0, 'podgląd jest tylko do odczytu');
});

test('wyniki gry: remis dzieli miejsce, następny gracz ma miejsce dalsze', async () => {
  const data = db();
  data.games = [game('r1', '01', { [A]: vals(2, 10), [B]: vals(0, 1), [C]: vals(2, 10) })];
  await open('#/wyniki/r1', data);
  assert.deepEqual(await texts('.place'), ['1', '1', '3']);
  assert.deepEqual(await texts('.winner'), ['Zwycięzca (remis)', 'Zwycięzca (remis)']);
  data.games = [game('r2', '01', { [A]: vals(2, 10), [B]: vals(0, 1), [C]: vals(0, 1) })];
  await open('#/wyniki/r2', data);
  await page.waitForSelector('.rank');
  assert.deepEqual(await texts('.place'), ['1', '2', '2']);
  assert.deepEqual(await texts('.winner'), ['Zwycięzca']);
});
