# Kości (Dices) – zasady pracy dla modelu

Aplikacja PWA do zapisywania wyników gry w kości, na telefon, działa offline.
Właściciel pisze po polsku. Odpowiadaj po polsku; teksty w aplikacji są po polsku.

## Zanim zaczniesz
1. Pracuj na aktualnym kodzie z https://github.com/tomaszpohl/Dices, gałąź `main`.
2. Dokumenty są w projekcie Claude „Dices”, nie w repozytorium: `backlog.md` (zakres), `spec/gra.md` (obecne działanie). Jeśli ich nie widzisz, poproś o wklejenie.

Pierwszeństwo przy sprzeczności: decyzja właściciela, potem specyfikacja, potem kod. Sprzeczność zgłoś.

## Jak pracować
- Realizuj tylko pozycje z sekcji „Zdecydowane”.
- Decyzje: ponumerowane warianty i rekomendacja; nie rozstrzygaj sam.
- Zmiana wyglądu: najpierw makieta.
- Mów wprost, czego nie sprawdziłeś.

## Technika
- Czysty HTML, CSS i JavaScript, bez kompilacji. Nowe zależności tylko za zgodą (jest jedna: Playwright, tylko do testów).
- Dane w `localStorage`, klucz `kosci.v1`. Zmiana formatu wymaga zgodności ze starymi danymi i kopiami JSON.
- Aplikacja działa offline; nie ładuj nic z zewnętrznych serwerów.
- Publikacja: GitHub Pages z gałęzi `main`.

## Mapa plików
| Obszar | Pliki |
| --- | --- |
| Logika i ekrany | `app.js` |
| Wygląd | `app.css`, `fonts/`, `icons/` |
| Strona i instalacja | `index.html`, `manifest.webmanifest` |
| Offline | `sw.js` |
| Opis | `README.md` |
| Testy | `tests/`, `package.json` |

## Testy
- Testy automatyczne: `npm test` (przed pierwszym razem `npm install` i `npx playwright install chromium`).
- Minimum przed oddaniem zmiany: `node --check app.js`, potem `python3 -m http.server 8000` i rozegranie krótkiej gry w przeglądarce. Sprawdź punktację, zapis po odświeżeniu oraz zapis i wczytanie kopii.
- Zmiana punktacji lub formatu danych powinna dodać test.

## Nowa wersja
1. Podnieś `APP_VERSION` w `app.js` i numer `CACHE` w `sw.js` (`kosci-vN`). To dwa osobne numery.
2. Nowe pliki dopisz do `ASSETS` w `sw.js`.
3. Zaktualizuj `spec/gra.md`.
4. Oddaj zmienione pliki i napisz, co sprawdzić na telefonie.

## Nie rób
- Nie wysyłaj zmian do repozytorium bez wyraźnej prośby.
- Nie dodawaj prawdziwych danych, kopii danych, zrzutów, haseł ani kluczy.
- Nie zmieniaj klucza `kosci.v1` ani adresu aplikacji.
