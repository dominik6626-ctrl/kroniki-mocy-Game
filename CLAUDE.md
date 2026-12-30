# Kroniki Mocy - notatki o projekcie

Rozmowa z właścicielem i teksty w grze: po polsku.

## Czym jest gra
Izometryczna gra na Androida wzorowana na mechanice z reklam typu "większa liczba wygrywa". Dotykasz wroga, bohater walczy i przejmuje jego moc. Grafika i nazwa są własne: nie używać nazw, logo ani postaci z Hero Wars.

## Budowa
- HTML5 Canvas w WebView, bez bibliotek, działa offline.
- `assets/levels.js`: zasady, szukanie drogi, generator i 24 misje (4 światy po 6). Misja 1 jest ułożona ręcznie i ma liczby z nagrania (1533, +35, 256, 268, 1666).
- `assets/art.js`: cała grafika rysowana w kodzie. `assets/game.js`: rozgrywka, ekrany, zapis (localStorage, klucz `kroniki-mocy-1`), dźwięk.
- `java/`: powłoka Androida. Pakiet `pl.kronikimocy.gra`, minSdk 23, targetSdk 34, wersja 1.0 (versionCode 1).
- `./build.sh` buduje APK narzędziami z paczek Ubuntu (lista na początku skryptu).

## Zasady pracy
- `klucz.jks` podpisuje APK i nie może trafić do repozytorium. Ma go właściciel (w `kroniki-mocy-zrodla.zip`). Przed budową aktualizacji poproś o niego: bez niego `build.sh` utworzy nowy klucz i APK nie zaktualizuje zainstalowanej gry.
- Przy każdym wydaniu zwiększ versionCode w `AndroidManifest.xml`.
- Po zmianach uruchom `node --test tests/levels.test.js` i `node --test tests/play.test.js` (przechodzi całą kampanię, wymaga Playwright).
- Po zmianie wyglądu odśwież `screenshots/`.

## Stan (30.12.2026)
- Wersja 1.0 gotowa, APK w repozytorium. Testy przechodzą w Chromium.
- Niesprawdzone na prawdziwym telefonie: płynność, dźwięk, wibracje.

## Do zrobienia
- Google Play: plik AAB i targetSdk 36 (wymaga Android SDK z `dl.google.com`), opis, grafiki do sklepu, polityka prywatności. Nowe konto osobiste potrzebuje 12 testerów przez 14 dni.
- Decyzja właściciela o licencji (na razie brak).
