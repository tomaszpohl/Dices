/* Ogólne 15–17, 19 i 20. Testy 15, 17 i 20 nie przechodzą na v1.4 (poza oznaczonymi „kontrolny”). */
'use strict';
const { test, describe, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const h = require('./helpers');

let server, browser, context, page, errors;
before(async () => { browser = await h.launch(); server = await h.startServer(); });
after(async () => { await browser.close(); server.close(); });
beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  context.setDefaultTimeout(3000);
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
});
afterEach(async () => { await context.close(); assert.deepEqual(errors, []); });

const day = (d) => `2026-12-${String(d).padStart(2, '0')}T12:00:00.000Z`;
const hash = () => page.evaluate(() => location.hash);
const gone = (sel) => page.waitForSelector(sel, { state: 'detached' });
const goHash = async (to, sel) => { await page.evaluate((x) => { location.hash = x; }, to); await page.waitForSelector(sel); };

describe('20: uszkodzone dane', () => {
  const setRaw = async (raw) => { await page.evaluate((r) => localStorage.setItem('kosci.v1', r), raw); await page.reload(); };
  const kept = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kosci.uszkodzone.')).sort().map((k) => localStorage.getItem(k)));
  const raw = () => page.evaluate(() => localStorage.getItem('kosci.v1'));
  const startNewGame = async () => {
    await page.click('#btn-new');
    await h.typeNames(page, ['Ola', 'Ela']);
    await page.click('#start');
    await page.waitForSelector('#game-screen');
  };
  const { scores, ...noScores } = h.activeGame();
  const cases = {
    'ucięty JSON': '{"players":[{"id":"gracz1","na',
    'brak listy gier': '{"players":[]}',
    'pusty tekst': '',
    'gra bez tabeli wyników': JSON.stringify({ players: h.PLAYERS, games: [noScores], lastBackup: null }),
    'pusta pozycja na liście gier': JSON.stringify({ players: h.PLAYERS, games: [null], lastBackup: null }),
    'niepełna tabela wyników': JSON.stringify({ players: h.PLAYERS, games: [{ ...h.activeGame(), scores: { gracz1: [1, 2], gracz2: [] } }], lastBackup: null })
  };
  for (const [name, bad] of Object.entries(cases)) {
    test(`${name}: komunikat, a zapis zostaje także po nowej grze`, async () => {
      await setRaw(bad);
      assert.match(await page.textContent('.damage'), /Nie udało się odczytać danych/);
      assert.deepEqual(await kept(), [bad]);
      await startNewGame();
      assert.equal((await h.readDb(page)).games.length, 1);
      assert.deepEqual(await kept(), [bad]);
    });
  }

  test('kolejny błąd odczytu nie kasuje wcześniej zachowanego zapisu', async () => {
    await setRaw('{pierwszy');
    await startNewGame();
    await setRaw('{drugi');
    await page.reload();   // ten sam błąd przy kolejnym otwarciu nie tworzy kopii zapisu
    assert.deepEqual(await kept(), ['{pierwszy', '{drugi']);
    await goHash('#/ustawienia', '.damage-card');
    assert.equal(await page.locator('.damage-card').count(), 2);
  });

  test('„×” ukrywa komunikat na stałe, ale nie usuwa zapisu', async () => {
    await setRaw('{zle');
    await page.click('#damage-hide');
    await gone('.damage');
    await page.reload();
    await page.waitForSelector('#btn-new');
    assert.equal(await page.locator('.damage').count(), 0);
    assert.deepEqual(await kept(), ['{zle']);
  });

  test('zapis do pliku zawiera dokładnie uszkodzone dane', async () => {
    await setRaw('{"players":["ż');
    await page.click('.damage a');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-dmg="file"]')]);
    assert.match(download.suggestedFilename(), /^kosci-uszkodzone-.*\.txt$/);
    assert.equal(fs.readFileSync(await download.path(), 'utf8'), '{"players":["ż');
    assert.deepEqual(await kept(), ['{"players":["ż']);
  });

  test('usunięcie pyta; po zgodzie znika tylko wskazany zapis i nie wraca', async () => {
    await setRaw('{pierwszy');
    await startNewGame();
    await setRaw('{drugi');
    await goHash('#/ustawienia', '.damage-card');
    await page.click('.damage-card >> nth=0 >> [data-dmg="del"]');
    await h.answer(page, false);
    assert.equal((await kept()).length, 2);
    await page.click('.damage-card >> nth=0 >> [data-dmg="del"]');   // najnowszy jest pierwszy
    await h.answer(page, true);
    assert.deepEqual(await kept(), ['{pierwszy']);
    await page.reload();
    assert.deepEqual(await kept(), ['{pierwszy']);
    assert.equal(await page.locator('.damage-card').count(), 1);
  });

  test('po wczytaniu kopii komunikat znika, a zapis zostaje', async () => {
    await setRaw('{zle');
    await goHash('#/ustawienia', '.damage-card');
    await h.chooseBackup(page, { app: 'kosci', format: 1, createdAt: day(5), players: h.PLAYERS, games: [h.finishedGame('g1', day(1))] });
    await h.answer(page, true);
    await goHash('#/', '#btn-new');
    assert.equal(await page.locator('.damage').count(), 0);
    assert.deepEqual(await kept(), ['{zle']);
  });

  test('brak miejsca: aplikacja nie nadpisuje danych, dopóki ich nie usuniesz', async () => {
    const big = '{"players":[' + 'x'.repeat(3e6);
    await setRaw(big);
    assert.match(await page.textContent('.damage'), /Brak miejsca/);
    assert.equal(await page.locator('#damage-hide').count(), 0);
    await startNewGame();
    assert.ok(await raw() === big, 'uszkodzone dane zostały nadpisane');
    await goHash('#/ustawienia', '.damage-card');
    await h.chooseBackup(page, { app: 'kosci', format: 1, players: h.PLAYERS, games: [] });
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.dialog').count(), 0, 'wczytanie kopii nadpisałoby dane');
    await page.click('[data-dmg="del"]');
    await h.answer(page, true);
    assert.equal(JSON.parse(await raw()).games.length, 1, 'gra rozpoczęta w międzyczasie zapisuje się po usunięciu');
    assert.equal(await page.locator('.damage-card').count(), 0);
  });

  test('kontrolny: pierwsze uruchomienie bez danych nie pokazuje komunikatu', async () => {
    assert.equal(await page.locator('.damage').count(), 0);
    assert.deepEqual(await kept(), []);
  });
});

describe('15: kontrola wczytywanej kopii', () => {
  const good = () => ({
    app: 'kosci', format: 1, version: '1.4', createdAt: day(5), players: structuredClone(h.PLAYERS),
    games: [h.finishedGame('g1', day(1)), h.finishedGame('g2', day(2))]
  });
  const load = async (data) => {
    await goHash('#/ustawienia', '#backup-load');
    await h.chooseBackup(page, data);
    await page.waitForSelector('.dialog, .toast');
    return await page.locator('.dialog').count() === 1;
  };
  const bad = {
    'finishedAt jako liczba': (d) => { d.games[0].finishedAt = 1764583200000; },
    'finishedAt niebędące datą': (d) => { d.games[0].finishedAt = 'wczoraj'; },
    'data gry niebędąca datą': (d) => { d.games[0].date = 'abc'; },
    'data gry, która nie istnieje': (d) => { d.games[0].date = '2026-02-30T10:00:00.000Z'; },
    'data gry jako sama liczba w tekście': (d) => { d.games[0].date = '5'; },
    'ułamek': (d) => { d.games[0].scores.gracz1[0] = 2.5; },
    '4 cyfry': (d) => { d.games[0].scores.gracz1[7] = 1000; },
    '4 cyfry na minusie': (d) => { d.games[0].scores.gracz1[0] = -1000; },
    'wynik ujemny na dole': (d) => { d.games[0].scores.gracz1[6] = -1; },
    'ten sam gracz dwa razy w grze': (d) => { d.games[0].playerIds = ['gracz1', 'gracz1']; },
    'dwóch graczy o tej samej nazwie': (d) => { d.players[1].name = ' ala '; },
    'dwóch graczy o tym samym identyfikatorze': (d) => { d.players.push({ id: 'gracz1', name: 'Celina' }); },
    'nazwa dłuższa niż 30 znaków': (d) => { d.players[0].name = 'a'.repeat(31); },
    'dwie gry o tym samym identyfikatorze': (d) => { d.games[1].id = 'g1'; },
    'nieznany format': (d) => { d.format = 2; },
    'brak formatu': (d) => { delete d.format; }
  };
  for (const [name, spoil] of Object.entries(bad)) {
    test(`odrzuca: ${name}`, async () => {
      const data = good();
      spoil(data);
      assert.equal(await load(data), false, 'plik został przyjęty');
      assert.match(await page.textContent('.toast'), /nie jest kopią danych/);
    });
  }
  test('kontrolny: przyjmuje wartości na granicy', async () => {
    const data = good();
    data.players[0].name = 'a'.repeat(30);
    data.games[0].scores.gracz1 = [-999, 999, 0, 1, 2, 3, 0, 999, 1, 2, 3, 4, 5, 6, 7];
    assert.equal(await load(data), true);
  });
});

describe('17: „wstecz” zamyka tylko okno z pytaniem', () => {
  const full = () => { const g = h.activeGame(); g.scores = { gracz1: Array(15).fill(2), gracz2: Array(15).fill(1) }; return g; };
  const back = async () => { await page.goBack(); await gone('.dialog'); };

  test('„Zakończyć grę?”: zostaje tabela, a potem można zakończyć', async () => {
    await h.seed(page, { players: h.PLAYERS, games: [full()], lastBackup: null });
    await page.click('.continue');
    await page.click('#finish');
    await back();
    assert.equal(await hash(), '#/gra');
    assert.equal((await h.readDb(page)).games[0].status, 'active');
    await page.click('#finish');
    await h.answer(page, true);
    await page.waitForSelector('#rematch');
    await page.goBack();   // w historii nie zostaje pusty wpis
    await page.waitForSelector('#btn-new');
  });

  test('„Wczytać kopię danych?”: zostają Ustawienia i stare dane', async () => {
    await h.seed(page, { players: h.PLAYERS, games: [h.finishedGame('g1', day(1))], lastBackup: null });
    await page.click('.gear');
    await h.chooseBackup(page, { app: 'kosci', format: 1, players: [], games: [] });
    await page.waitForSelector('.dialog');
    await back();
    assert.equal(await hash(), '#/ustawienia');
    assert.equal((await h.readDb(page)).games.length, 1);
  });

  test('„Niedokończona gra” w „Nowa gra”: wpisane nazwy zostają', async () => {
    await page.click('#btn-new');
    await h.typeNames(page, ['Ola', 'Ela']);
    await page.evaluate((g) => localStorage.setItem('kosci.v1', JSON.stringify(g)), { players: h.PLAYERS, games: [h.activeGame()], lastBackup: null });
    await page.click('#start');
    await page.waitForSelector('.dialog');
    await back();
    assert.equal(await hash(), '#/nowa');
    assert.equal(await page.inputValue('input[data-i="0"]'), 'Ola');
    await page.click('#start');
    await h.answer(page, true);
    await page.waitForSelector('#game-screen');
    assert.notEqual((await h.readDb(page)).games[0].id, 'gra1');
  });

  test('„Niedokończona gra” na ekranie głównym i w wynikach', async () => {
    await h.seed(page, { players: h.PLAYERS, games: [h.finishedGame('g1', day(1)), h.activeGame()], lastBackup: day(2) });
    await page.click('#btn-new');
    await back();
    assert.equal(await page.locator('.continue').count(), 1);
    await goHash('#/wyniki/g1', '#rematch');
    await page.click('#rematch');
    await back();
    assert.equal(await hash(), '#/wyniki/g1');
  });

  test('kontrolny: Escape, „Anuluj” i dotknięcie tła nie zostawiają wpisu w historii', async () => {
    await h.seed(page, { players: h.PLAYERS, games: [full()], lastBackup: null });
    await page.click('.continue');
    await page.click('#finish');
    await page.keyboard.press('Escape');
    await gone('.dialog');
    await page.click('#finish');
    await h.answer(page, false);
    await page.click('#finish');
    await page.mouse.click(10, 10);
    await gone('.dialog');
    await page.goBack();
    await page.waitForSelector('.continue');
  });

  test('kontrolny: zmiana w drugim oknie i odświeżenie zamykają pytanie bez zmiany danych', async () => {
    await h.seed(page, { players: h.PLAYERS, games: [full()], lastBackup: null });
    await page.click('.continue');
    await page.click('#finish');
    const other = await context.newPage();
    await other.goto(server.url + '#/gra');
    await h.enter(other, 0, 6, 5);   // „Góra” jest zwinięta, bo wszystko wpisane
    await gone('.dialog');
    assert.equal(await page.textContent('.tcell[data-p="0"][data-f="6"]'), '5');
    await page.click('#finish');
    await page.reload();
    await page.waitForSelector('#finish');
    assert.equal(await page.locator('.dialog').count(), 0);
    await page.goBack();
    await page.waitForSelector('.continue');
    assert.equal((await h.readDb(page)).games[0].status, 'active');
  });
});

test('16: Ustawienia pokazują osobno kopię zapisaną i wczytaną', async () => {
  await page.click('.gear');
  assert.equal(await page.locator('#loaded-backup').count(), 0, 'bez wczytania nie ma drugiego wiersza');
  await h.chooseBackup(page, { app: 'kosci', format: 1, createdAt: '2026-11-20T12:00:00.000Z', players: h.PLAYERS, games: [] });
  await h.answer(page, true);
  assert.match(await page.textContent('#loaded-backup'), /^20 listopada 2026/);
  assert.equal(await page.textContent('#last-backup'), 'brak');
  await page.click('#backup-save');
  assert.notEqual(await page.textContent('#last-backup'), 'brak');
  assert.match(await page.textContent('#loaded-backup'), /^20 listopada 2026/);
});

test('19: „Liczba” zamiast „Ilość” i równe nagłówki', async () => {
  await h.seed(page, { players: h.PLAYERS, games: [h.finishedGame('g1', day(1))], lastBackup: null });
  await goHash('#/statystyki', '.tile-games');
  assert.equal(await page.textContent('.tile-games .tile-label'), 'Liczba gier');
  const style = (sel) => page.locator(sel).evaluateAll((l) => l.map((e) => { const s = getComputedStyle(e); return [s.fontSize, s.fontWeight, s.fontFamily].join(); }));
  const [label] = await style('label.field-label');
  await goHash('#/statystyki/porownanie', '#comp-chips');
  await page.click('.chip >> nth=0');
  await page.click('.chip >> nth=1');
  assert.deepEqual(await page.locator('h2.field-label').allTextContents(), ['Skład graczy', 'Liczba zwycięstw']);
  assert.deepEqual(await style('h2.field-label'), [label, label]);
  assert.match(label, /^13px/);
});

test('19: „brakuje” – do 3 graczy wszystkie imiona, potem dwa i liczba', async () => {
  const names = ['Ala', 'Bartek', 'Celina', 'Darek', 'Ela'];
  const show = async (n) => {
    const players = names.slice(0, n).map((name, i) => ({ id: 'p' + i, name }));
    const g = { ...h.activeGame(), playerIds: players.map((p) => p.id), scores: Object.fromEntries(players.map((p) => [p.id, Array(15).fill(null)])) };
    await page.goto(server.url + '#/');
    await h.seed(page, { players, games: [g], lastBackup: null });
    await page.click('.continue');
    return page.textContent('.sec-note');
  };
  assert.match(await show(3), /\(brakuje: Ala, Bartek, Celina\)$/);
  assert.match(await show(4), /\(brakuje: Ala, Bartek i jeszcze 2\)$/);
  assert.match(await show(5), /\(brakuje: Ala, Bartek i jeszcze 3\)$/);
});
