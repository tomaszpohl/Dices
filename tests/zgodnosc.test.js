/* Zgodność: dane i kopie ze starszych wersji muszą się nadal wczytywać. Testy przechodzą także na v1.4. */
'use strict';
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const KOPIE = require('./stare-kopie');

let server, browser, context, page, errors;
before(async () => { browser = await h.launch(); server = await h.startServer(); });
after(async () => { await browser.close(); server.close(); });
beforeEach(async () => {
  context = await browser.newContext();
  context.setDefaultTimeout(5000);
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + '#/ustawienia');
});
afterEach(async () => { await context.close(); assert.deepEqual(errors, []); });

const copy = (x) => JSON.parse(JSON.stringify(x));

for (const version of Object.keys(KOPIE)) {
  for (const old of [false, true]) {
    test(`kopia z v${version}${old ? ' bez finishedAt i createdAt' : ''} wczytuje się cała`, async () => {
      const data = copy(KOPIE[version]);
      if (old) { delete data.createdAt; data.games.forEach((g) => delete g.finishedAt); }
      await h.chooseBackup(page, data);
      await h.answer(page, true);
      const db = await h.readDb(page);
      assert.deepEqual(db.players, data.players);
      assert.deepEqual(db.games, data.games.map((g) => ({ ...g, finishedAt: g.finishedAt || g.date })));
      await page.goto(server.url + '#/historia');
      await page.waitForSelector('.hist-card');
      assert.equal(await page.locator('.hist-card').count(), 2);
    });
  }

  test(`dane zapisane w telefonie przez v${version} otwierają się`, async () => {
    const { players, games } = copy(KOPIE[version]);
    const [ala, bartek] = players;
    // ułamek i 4 cyfry: takich wyników nie przyjmie kopia, ale danych w telefonie to nie dotyczy
    games[0].scores[ala.id][0] = 2.5;
    games[0].scores[ala.id][1] = 1000;
    delete games[0].finishedAt;
    const active = { id: 'wtoku', date: '2026-12-01T10:00:00.000Z', status: 'active', playerIds: [ala.id, bartek.id], scores: { [ala.id]: [3, ...Array(14).fill(null)], [bartek.id]: Array(15).fill(null) } };
    await h.seed(page, { players, games: [...games, active], lastBackup: null });
    await page.goto(server.url + '#/historia');
    await page.waitForSelector('.hist-card');
    assert.equal(await page.locator('.hist-card').count(), 2);
    await page.goto(server.url + '#/gra');
    assert.equal(await page.textContent('.tcell[data-p="0"][data-f="0"]'), '3');
  });
}
