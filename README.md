# Ruchowe gry

Gry sterowane ruchem, 1–4 graczy, zwykła kamera. Model YOLO11n-pose działa lokalnie w przeglądarce na GPU (WebGPU).

## Start

    python3 serve.py

Otworzy się http://localhost:8765. Zalecany Chrome. Potrzebny jest tylko Python 3 (sam serwer plików, bez pip).
Port: `python3 serve.py 9000`. Plik index.html otwarty bez serwera nie zadziała.

## Sterowanie

| Ruch | Lobby | Bieg po sali | Żabi staw |
|---|---|---|---|
| Ręka w górze (dowolna, 0,8 s) | dołącz do gry | | |
| Lewa / prawa ręka (gracz już w grze) | wybór gry | tor w lewo / prawo | skok na liść |
| Krok albo skok w bok | | tor w lewo / prawo | skok na liść |
| Podskok | | niska poprzeczka | złap muchę |
| Przysiad | | wysoka poprzeczka | schowaj się przed bocianem |
| Obrót bokiem | | wąska brama | |

Klawisze: `1`/`2` gra, `Esc` lobby, `R` powtórka, `D` diagnostyka, `K` podgląd kamery, `F` pełny ekran.
Wybór kamery: najedź na lewy dolny róg.

Parametry URL: `?demo=4&game=runner` (sztuczni gracze, bez kamery), `?backend=wasm` (CPU, do porównania z GPU), `?diag`.

## Budowa

    kamera → js/pose-worker.js (ONNX Runtime Web) → js/decode.js → js/tracker.js → js/gestures.js → js/runner.js | js/pond.js

- Nowa klatka trafia do modelu dopiero, gdy poprzednia jest policzona. Nie ma kolejki starych klatek.
- Progi gestów: obiekt `TH` w js/gestures.js, w długościach tułowia gracza. Gdy skoki nie łapią, zmniejsz `jumpOn`. Gdy krok w bok nie zmienia toru, zmniejsz `stepOn`.
- Tempo i trudność: `travel`, `nextWave` i `duration` w js/runner.js.
- Nowa gra: klasa z `update(dt, players)`, `draw(c, tracks)`, `scores()`, `done`, dopisana do `GAMES` w js/main.js.
- Testy (Node 20+): `npm test`.

## Ograniczenia

- Jedna kamera RGB nie zna głębi. Gracze stoją obok siebie, nie jeden za drugim.
- Gracz, który zniknie na dłużej, jest dopasowywany po położeniu, nie po wyglądzie. Zamiana miejsc poza kadrem zamieni też graczy.
- Przeglądarka nie daje dostępu do Neural Engine.

## Licencje

YOLO11 (models/): AGPL-3.0, użycie komercyjne wymaga udostępnienia kodu na AGPL albo licencji Ultralytics.
ONNX Runtime Web (vendor/): MIT.

Model wyeksportowano poleceniem: `yolo export model=yolo11n-pose.pt format=onnx imgsz=384,640 opset=17 simplify=True`
