# Pralinowy Labirynt · Pijalnie Czekolady E.Wedel

Gra zręcznościowa w labiryncie (gatunek „maze chase”) dla trucka BN'26. Ekran pionowy 1080×1920 pod duży ekran dotykowy. Działa w 100% offline.

## Uruchomienie w trucku (kiosk, bez internetu)

1. Skopiuj cały folder `wedel-game` na komputer podpięty do ekranu.
2. Uruchom:
   - **macOS:** dwuklik `start-kiosk.command` (za pierwszym razem: prawy klik → Otwórz).
   - **Windows:** dwuklik `start-kiosk.bat`.
3. Chrome otworzy grę na pełnym ekranie w trybie kiosku. Wyjście: `Cmd+Q` / `Alt+F4`.

Szybki podgląd bez kiosku: otwórz `index.html` w Chrome.

## Sterowanie
- Tylko gesty: przesunięcie palca w prawo = skręt w prawo (działa na całym ekranie, bez odrywania palca można wykonywać kolejne gesty).
- Krótkie stuknięcie obok praliny też skręca w tę stronę.
- Złota strzałka przy pralinie pokazuje zapamiętany skręt, zanim pralina dojdzie do zakrętu.
- Klawiatura (do testów): strzałki / WSAD, `M` = wyciszenie.

Gra zapamiętuje kierunek wciśnięty tuż przed zakrętem, więc pralina płynnie wchodzi w korytarze.

## Rozgrywka
- **Gracz:** do wyboru 3 trufle w złotej papilotce (Karmelka, Wstążka, Paskuś); przy gryzieniu widać prawdziwe nadzienie (zdjęcia przekrojów z katalogu).
- **Punkty:** praliny z menu Pijalni w małych złotych papilotkach (10 pkt). W każdym mieście jest inna grupa smakowa.
- **Power-up:** piramida pralin (50 pkt). Trufle zastygają i można je złapać (200 / 400 / 800 / 1600).
- **Bonus:** słoik Czekoladowego Kremu (500–2000), a w Trójmieście pieczęć 170 lat (5000).
- **Przeciwnicy (4 roztapiające się trufle):** Wiśniak goni wprost, Malinka zachodzi od przodu, Porzeczka patroluje, Marakuja jest płochliwa.
- **5 poziomów-miast:** Warszawa (klasyczne trufle), Kraków (owocowe), Poznań (orzechowe), Wrocław (kremowe), Trójmiasto (edycja limitowana). Z każdym poziomem trufle są szybsze, a power-up działa krócej.
- 3 życia, dodatkowe życie za 10 000 pkt.

## Ranking
- Top 10 zapisywane lokalnie na urządzeniu (`localStorage`).
- Nick (do 12 znaków, z polskimi literami) wpisuje się na klawiaturze ekranowej.
- **Reset rankingu:** na ekranie startowym przytrzymaj pieczęć „170 lat” przez 5 sekund, potem potwierdź.

## Tryb kiosku
- Po 45 s bez dotyku ekrany końcowe wracają do startu. Wpisany nick zapisuje się wtedy automatycznie.
- Porzucona gra (90 s bez dotyku) wraca do startu.
- Zablokowane: przewijanie, powiększanie i menu kontekstowe.

## Struktura
```
index.html
css/style.css
js/mazes.js    – 5 labiryntów 17×25 (zwalidowane przez tools/mazes2.py)
js/data.js     – praliny, miasta, bohaterowie, przeciwnicy, punktacja
js/audio.js    – dźwięki z Web Audio API (bez plików mp3)
js/game.js     – silnik: ruch, AI, kolizje, efekty, rendering
js/ui.js       – ekrany, HUD, sterowanie, ranking, kiosk
assets/img     – sprite'y wycięte z katalogu pralinowego 2026 i strony menu
assets/fonts   – Halis GR, October Storm
tools/         – skrypty do przygotowania grafik i walidacji labiryntów
```

## Uwaga o fontach
Halis GR i October Storm to fonty komercyjne z materiałów agencji. Zanim gra trafi gdziekolwiek publicznie, potwierdź, że licencja obejmuje osadzenie fontów w aplikacji. Prywatne repozytorium i kiosk to bezpieczniejszy scenariusz.
