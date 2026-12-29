# Kości (Dices) – zasady pracy dla modelu

Aplikacja PWA do zapisywania wyników gry w kości, na telefon, działa offline.
Właściciel pisze po polsku. Odpowiadaj po polsku; teksty w aplikacji są po polsku.

## Zanim zaczniesz
1. Pracuj na aktualnym kodzie z https://github.com/tomaszpohl/Dices, gałąź `main`.
2. Dokumenty są w projekcie Claude „Dices”, nie w repozytorium: `backlog.md` (zakres), `spec/gra.md` (obecne działanie), `decyzje.md` (gdy chcesz zaproponować inne rozwiązanie), `wydawanie.md` (gdy przygotowujesz wersję). Jeśli ich nie widzisz, poproś o wklejenie; nie zgaduj treści.
3. Uruchom `npm test`, żeby znać stan przed zmianą.

Pierwszeństwo przy sprzeczności: decyzja właściciela, potem specyfikacja, potem kod. Sprzeczność zgłoś.

## Jak pracować
- Realizuj tylko pozycje z sekcji „Zdecydowane”. Inne problemy zgłoś.
- Najpierw pytania i plan, potem czekaj na zgodę właściciela. Kod dopiero po niej.
- Jedna rozmowa to jedna wersja. Może obejmować kilka pozycji z backlogu.
- Decyzje: ponumerowane warianty i rekomendacja; nie rozstrzygaj sam.
- Zmiana wyglądu: najpierw makieta.
- Mów wprost, czego nie sprawdziłeś, np. telefonu.
- Komendy dla właściciela podawaj w rozmowie jako bloki do wklejenia w PowerShell, z folderem `C:\Users\Tomek\Projects\Dices`. Bez plików `.ps1`.

## Skille
Używaj, jeśli są dostępne. Zasady tego pliku są ważniejsze niż instrukcja skilla. Bez zgody właściciela skill niczego nie instaluje, nie zmienia konfiguracji, nie wychodzi poza zlecony zakres i nie wysyła danych na zewnątrz. Nowym plikiem może być tylko test.
- `engineering:debug`: błąd bez oczywistej przyczyny. Przyczynę wpisz do historii wersji i dodaj test. Szukanie nieznanych błędów należy do Przewodnika.
- `e2e-test-generator:e2e-test-generator`: test czynności przez interfejs, w Playwright, w układzie z `tests/helpers.js`. Pomiń skrypt mapy. Dopisanie `data-testid` najpierw uzgodnij.
- `engineering:code-review`: przed paczką, gdy zmieniły się dane, punktacja, usuwanie albo kilka plików.
- `engineering:tech-debt`: przegląd kodu na prośbę właściciela; wnioski do „Porządki w projekcie” w backlogu.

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
- Nowa funkcja ma nowy test. Naprawiony błąd ma test, który by go wykrył. Testy zapisuj w `tests/` i dołączaj do paczki.
- Gdy zmienia się format danych, przygotuj stare dane i kopie prawdziwym kodem poprzedniej wersji z historii repozytorium (wzór: `tests/stare-kopie.js`). Dane mają być zmyślone.
- Test nie może zależeć od dzisiejszej daty. Datę ustaw jawnie.
- Czerwony test to błąd do wyjaśnienia. Nie osłabiaj sprawdzeń, żeby przeszedł.

## Nowa wersja
1. Podnieś `APP_VERSION` w `app.js` i numer `CACHE` w `sw.js` (`kosci-vN`). To dwa osobne numery.
2. Nowe pliki dopisz do `ASSETS` w `sw.js`.
3. Uruchom wszystkie testy.
4. Zaktualizuj dokumenty i przygotuj paczkę oraz odpowiedź według `wydawanie.md`, krok 2.

## Nie rób
- Nie wysyłaj zmian do repozytorium bez wyraźnej prośby.
- Nie dodawaj prawdziwych danych, kopii danych, zrzutów, haseł, kluczy ani prywatnego e-maila. Repozytorium jest publiczne.
- Nie zmieniaj klucza `kosci.v1` ani adresu aplikacji.
