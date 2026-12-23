/* Wspólne narzędzia testów: mały serwer i przeglądarka Chromium. Wszystkie dane są zmyślone. */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

/* APP_DIR pozwala uruchomić te same testy na starszym kodzie. */
const APP_DIR = path.resolve(process.env.APP_DIR || path.join(__dirname, '..'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff': 'font/woff' };

/* overrides: { '/app.js': 'nowa treść' } podmienia plik. Nagłówek max-age=600 jak na GitHub Pages. */
function startServer(overrides = {}) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'max-age=600' }); res.end(body); };
    if (p === '/pusta.html') return send(200, TYPES['.html'], '<!doctype html><title>pusta</title>');
    if (p in overrides) return send(200, TYPES[path.extname(p)], overrides[p]);
    const file = path.join(APP_DIR, p);
    if (!file.startsWith(APP_DIR + path.sep) || !fs.existsSync(file)) return send(404, 'text/plain', 'brak');
    send(200, TYPES[path.extname(file)] || 'application/octet-stream', fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    url: `http://localhost:${server.address().port}/`,
    close: () => { server.closeAllConnections(); server.close(); }
  })));
}

const launch = () => chromium.launch();
const readDb = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kosci.v1')));
const readApp = (name) => fs.readFileSync(path.join(APP_DIR, name), 'utf8');

/* Zapisuje dane w pamięci i przeładowuje aplikację */
async function seed(page, db) {
  await page.evaluate((d) => localStorage.setItem('kosci.v1', JSON.stringify(d)), db);
  await page.reload();
}

const PLAYERS = [{ id: 'gracz1', name: 'Ala' }, { id: 'gracz2', name: 'Bartek' }];
const empty = () => Array(15).fill(null);
const activeGame = () => ({ id: 'gra1', date: '2026-12-01T10:00:00.000Z', status: 'active', playerIds: ['gracz1', 'gracz2'], scores: { gracz1: empty(), gracz2: empty() } });
const finishedGame = (id, finishedAt) => ({ id, date: finishedAt, finishedAt, status: 'finished', playerIds: ['gracz1', 'gracz2'], scores: { gracz1: Array(15).fill(2), gracz2: Array(15).fill(1) } });

async function typeNames(page, names) {
  for (let i = 0; i < names.length; i++) await page.fill(`input[data-i="${i}"]`, names[i]);
  await page.click('h1');
}
async function enter(page, pi, f, digits) {
  await page.click(`.tcell[data-p="${pi}"][data-f="${f}"]`);
  for (const k of String(digits)) await page.click(`.sheet [data-k="${k}"]`);
  await page.click('[data-act="save"]');
  await page.waitForSelector('.sheet', { state: 'detached' });
}

/* Odpowiada w oknie z pytaniem i czeka, aż ono zniknie */
async function answer(page, yes) {
  await page.click(`.dialog [data-r="${yes ? 1 : 0}"]`);
  await page.waitForSelector('.dialog', { state: 'detached' });
}
/* Wybiera plik kopii w Ustawieniach (data: obiekt albo gotowy tekst) */
async function chooseBackup(page, data) {
  const text = typeof data === 'string' ? data : JSON.stringify(data);
  await page.setInputFiles('#backup-file', { name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(text) });
}

module.exports = { startServer, launch, readDb, readApp, seed, enter, answer, chooseBackup, typeNames, PLAYERS, activeGame, finishedGame };
