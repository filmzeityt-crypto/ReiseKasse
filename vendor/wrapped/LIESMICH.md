# Fotos fürs TripCash Wrapped

Die fotorealistischen Szenen (KI-generiert) liegen hier. Gesteuert wird alles über **`wrapped.json`**.
Fehlt eine Szene oder ein Bild, zeigt die App die gezeichnete Szene im Kino-Stil.

Pro Szene gibt es:

| Datei | Wofür |
|---|---|
| `NAME.webp` | 1080 × 1920, unter 250 KB |
| `NAME-sm.webp` | 540 × 960, unter 80 KB. Wird bei Datensparen, 2G oder kleinem Bildschirm genutzt. |
| `NAME-sky/-far/-mid/-ground.webp` | Ebenen für die Parallax-Bewegung (nur bei großem Bild) |
| `NAME-car.webp` | Auto als eigene Ebene (01, 02, 07, 08) |

Dazu kommen `kiwi.webp` (3D-Kiwi) und `estima.webp` (freigestellt).

`wrapped.json` → `scenes.NAME`:
- `layers`: Liste der Ebenen
- `car`: Position des Autos
- `sign`: Schild in Folie 6, in Pixeln bezogen auf 1080 × 1920
- `src`: Name der Roh-PNG (nur zur Nachverfolgung)

Die Werte setzt `wFitSign` in den sichtbaren Ausschnitt um.

Die Service-Worker-Cache `tripcash-wrapped-v1` speichert die Bilder nach dem ersten Laden offline (cache-first). Beim Aufräumen alter App-Caches bleibt er erhalten.

| Name | Folie |
|---|---|
| wr-00-empty | Reise noch leer |
| wr-01-intro | Intro |
| wr-02-total | Gesamtausgaben |
| wr-03-categories | Kategorien |
| wr-04-priciest-day | Teuerster Tag |
| wr-05-cheapest-week | Sparsamste Woche |
| wr-06-favourite-shop | Lieblingsladen (Schild mit Ladenname) |
| wr-07-priciest-month | Teuerster Monat |
| wr-08-on-the-road | Unterwegs (km/Route, 3D-Kartenflug) |
| wr-11-places | Teuerster/günstigster Ort (Polarsteps). Noch ohne Foto, zeigt die Zeichnung. |
| wr-09-earned | Verdient vs. ausgegeben (Kiwi-Plantage) |
| wr-09-earned-cherries | Verdient vs. ausgegeben (Kirschen, bei Deep Creek Fruits) |
| wr-10-outro | Abspann |

Neue Szene: Bilder hier ablegen und unter `scenes` in `wrapped.json` eintragen.
