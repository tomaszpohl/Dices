# Kości – zapis wyników gry w kości

Aplikacja PWA (działa na telefonie, także offline) do zapisywania wyników gry w kości. Czysty HTML/CSS/JavaScript: nie trzeba niczego budować ani instalować.

## Publikacja na GitHub Pages (krok po kroku)

1. Zaloguj się na https://github.com i kliknij **+ → New repository**.
2. Nazwa, np. `kosci`. Widoczność: **Public** (na darmowym koncie GitHub Pages działa tylko dla publicznych repozytoriów). Kliknij **Create repository**.
3. Na stronie nowego repozytorium kliknij link **uploading an existing file**.
4. Przeciągnij **całą zawartość** folderu `kosci` (pliki i foldery `fonts`, `icons`, nie sam folder `kosci`) i kliknij **Commit changes**.
5. Wejdź w **Settings → Pages**. W „Build and deployment” wybierz **Source: Deploy from a branch**, gałąź **main**, folder **/ (root)** i kliknij **Save**.
6. Po 1–2 minutach na górze tej strony pojawi się adres aplikacji, np. `https://<twój-login>.github.io/kosci/`.

Sprawdź, czy pliki leżą w głównym katalogu repozytorium: na stronie repo musisz od razu widzieć `index.html`, a nie folder `kosci`.

## Instalacja na telefonie

- **Android (Chrome):** otwórz adres → menu ⋮ → „Zainstaluj aplikację” / „Dodaj do ekranu głównego”.
- **iPhone (Safari):** otwórz adres → przycisk Udostępnij → „Do ekranu początkowego”.

Po pierwszym otwarciu aplikacja działa bez internetu.

## Aktualizacja aplikacji

1. Zmień pliki i podnieś **oba numery** (są niezależne):
   ```js
   const CACHE = 'kosci-v10';      // sw.js, było kosci-v9
   const APP_VERSION = '1.6';      // app.js, było 1.5 (widać go w Ustawieniach)
   ```
   Bez zmiany `CACHE` zainstalowane telefony zostaną przy starej wersji.
2. Uruchom `npm test`. Jeśli testy przejdą, zapisz zmiany w git i wyślij je na gałąź `main` (`git push`). GitHub Pages opublikuje je w kilka minut. Pełna procedura wydania jest w dokumentach projektu, poza repozytorium.
3. Na telefonie zamknij i otwórz aplikację (czasem dwa razy), żeby wczytała nową wersję.

## Zawartość

| Plik | Do czego służy |
|---|---|
| `index.html` | strona startowa aplikacji |
| `app.js` | cała logika: ekrany, punktacja, zapis danych, statystyki |
| `app.css` | wygląd (kolory i czcionki z makiety „Dices”) |
| `sw.js` | service worker: działanie offline |
| `manifest.webmanifest` | opis aplikacji do instalacji (nazwa, ikony, kolory) |
| `icons/` | ikony aplikacji |
| `fonts/` | czcionki Sora i Inter (licencja OFL w `OFL-*.txt`) |
| `tests/`, `package.json` | testy automatyczne (aplikacja ich nie potrzebuje) |

## Test na komputerze

W folderze aplikacji uruchom `python3 -m http.server 8000` i otwórz http://localhost:8000. Samo dwukrotne kliknięcie w `index.html` nie wystarczy.

## Testy automatyczne

Wymagają Node.js. Jednorazowo: `npm install` i `npx playwright install chromium`, potem `npm test`. Testy używają tylko zmyślonych danych.

## Dane

- Wszystko zapisuje się lokalnie na urządzeniu (localStorage przeglądarki), pod kluczem `kosci.v1`. Nic nie trafia na GitHub ani do internetu.
- **Wyczyszczenie danych przeglądarki / odinstalowanie aplikacji usuwa wszystkie gry i statystyki.**
- Dane nie synchronizują się między urządzeniami. Żeby przenieść je na inny telefon, zapisz kopię w Ustawieniach i wczytaj ją na drugim urządzeniu.
- Regularnie zapisuj kopię danych do pliku – to jedyne zabezpieczenie przed utratą gier.

## Jak działa aplikacja

- **Gracze i punkty:** od 2 do 99 graczy; punkty wpisuje się ręcznie, a bonus z góry, sumy i miejsca liczy aplikacja.
- **Jedna gra w toku:** zapisuje się sama i można do niej wrócić z ekranu głównego.
- **Historia i statystyki:** tylko zakończone gry; zakończonej gry nie można poprawić.
- **Kopia danych:** plik `.json` z graczami i zakończonymi grami. Wczytanie kopii **zastępuje** wszystkie dane, także grę w toku.
