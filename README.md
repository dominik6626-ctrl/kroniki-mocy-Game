# Kroniki Mocy

Gra na Androida (6.0+), po polsku, działa offline i bez reklam. Dotknij wroga: wygrywa większa liczba, a moc pokonanego przechodzi na Ciebie.

**Pobierz: [KronikiMocy.apk](KronikiMocy.apk)** (trzeba zezwolić na instalację z nieznanych źródeł)

## Tak wygląda gra

| Menu | Misja 1 | Zbieranie mocy | Walka |
|:-:|:-:|:-:|:-:|
| <img src="screenshots/menu.jpg" width="200" alt="Menu główne"> | <img src="screenshots/misja-1.jpg" width="200" alt="Pierwsza misja"> | <img src="screenshots/moc.jpg" width="200" alt="Słup światła po zebraniu przedmiotu"> | <img src="screenshots/walka.jpg" width="200" alt="Walka z orkiem"> |

| Boss | Pustynia | Lód | Lawa |
|:-:|:-:|:-:|:-:|
| <img src="screenshots/boss.jpg" width="200" alt="Boss pierwszej misji"> | <img src="screenshots/pustynia.jpg" width="200" alt="Świat pustynny"> | <img src="screenshots/lod.jpg" width="200" alt="Świat lodowy"> | <img src="screenshots/lawa.jpg" width="200" alt="Świat lawy"> |

| Kampania | Kuźnia | Zadania |
|:-:|:-:|:-:|
| <img src="screenshots/kampania.jpg" width="200" alt="Mapa kampanii"> | <img src="screenshots/kuznia.jpg" width="200" alt="Ulepszenia bohatera"> | <img src="screenshots/zadania.jpg" width="200" alt="Zadania z nagrodami"> |

Zrzuty pochodzą z silnika gry uruchomionego w przeglądarce Chromium w rozmiarze ekranu telefonu.

## Co jest w grze

- 24 misje w 4 światach
- 5 rodzajów celów: boss, jeniec, kryształy, wszyscy wrogowie, klucz i brama
- gwiazdki, złoto, ulepszenia bohatera i zadania z nagrodami
- automatyczny zapis postępu

## Dla programistów

- `assets/levels.js` - misje, generator plansz i zasady
- `assets/art.js` - grafika rysowana w kodzie
- `assets/game.js` - rozgrywka, menu, zapis i dźwięk
- `./build.sh` - budowa APK na Ubuntu. Bez pliku `klucz.jks` skrypt tworzy nowy klucz, a takiego APK nie da się wgrać jako aktualizacji oryginalnego.
- `node --test tests/levels.test.js` oraz `node --test tests/play.test.js` (drugi wymaga Playwright)

Grafika jest własna. Font: Titan One (OFL, `assets/FONT-LICENSE.txt`).
