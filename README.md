# Market Analysis

A map of venues with heat map layers for rating, number of ratings and a combined popularity score, plus pins for
individual venues. It is a static web page: the browser loads a data file and draws everything itself.

## Quick start

**Two files must exist in the project root before the service starts:** the data file `venues.jsonl`, and
`carto.key`, a text file holding only the API key for the map tiles. The key is free and requested by e-mail at
<https://carto.com/basemaps/apikey/>. To try the service with the bundled test data, copy the sample:

```sh
cp venues.sample.jsonl venues.jsonl
echo YOUR_KEY > carto.key
docker compose up
```

Then open <http://localhost:8080>. Docker refuses to start the service if either file is missing. With a wrong
key every map tile reads "API key required". Both files are git-ignored.

The service listens on `127.0.0.1` only. To open it from another device on the same network (a phone, for
example), start it with `BIND_ADDR=0.0.0.0` and browse to `http://<this computer's IP>:8080`. Note that the
browser downloads the whole data file and the key, so anyone who can open the service can read both.

## Data format

`venues.jsonl` is [JSON Lines](https://jsonlines.org): one JSON object per line, UTF-8. Each line must match the
JSON Schema in [venues.schema.json](venues.schema.json) (draft 2020-12).

| Field | Type | Notes |
|---|---|---|
| `name` | string | |
| `rating` | number or null | 0–5; null when the venue has no rating |
| `rating_count` | integer or null | null together with `rating` |
| `address` | string | |
| `coordinates` | `[number, number]` | **`[longitude, latitude]`**, WGS84 degrees |
| `categories` | string[] | at least one |
| `awards` | string[] | may be empty |

No other fields are allowed. Example line:

```json
{"name": "Test Coffee 009", "rating": 4.7, "rating_count": 90, "address": "Demo Ln., 20", "coordinates": [30.316044, 59.932348], "categories": ["Coffee shop", "confectionery"], "awards": ["Test award 2026"]}
```

`venues.sample.jsonl` holds 200 invented venues in this format. `venues.jsonl` itself is git-ignored, so real data
never gets into the repository.

## Heat map layers

Color shows the value (red = low, yellow = middle, green = high), averaged over nearby venues. The two ends of
the scale are the 5th and 95th percentile of the loaded file and are printed on the legend. Opacity shows how
many venues are nearby: `0.85 × n / (n + 1)`, where `n` is the venue count weighted by distance. A lone venue
is drawn at half strength at its centre and opacity levels off toward 0.85, so sparse areas stay readable. The
constants are `ALPHA_MAX` and `HALF` in [web/js/heat.js](web/js/heat.js).

- **Rating** — the venue's rating. Venues without a rating are left out.
- **Number of ratings** — `rating_count`; null counts as 0.
- **Popularity** — a 0–100 score combining both, with `R` = rating and `n` = number of ratings:
  1. Trusted rating `B = (n·R + m·C) / (n + m)`, where `C` is the mean rating of the file and `m = 50`. Ratings
     backed by few votes are pulled toward the mean.
  2. Quality `Q` is `B` scaled to 0–1 between its 5th and 95th percentile; volume `V` is `log10(1 + n)` scaled
     the same way.
  3. `popularity = 100 × (Q + V) / 2`.

  A venue without a rating counts as `n = 0`. `m` and the 50/50 split are the constants `PRIOR_VOTES` and
  `QUALITY_WEIGHT` in [web/js/app.js](web/js/app.js).

## Configuration

[config.json](config.json) holds two settings:

```json
{
  "name": "Market Analysis",
  "market": { "en": "Coffeeshops", "ru": "Кофейни" }
}
```

- `name` — the name shown under the icon when the service is added to a phone's home screen.
- `market` — the word in parentheses in the page title, per language (falls back to `en`).

The file doubles as the page's [web app manifest](https://developer.mozilla.org/docs/Web/Manifest), which is why
it also lists `display`, `start_url` and `icons`; leave those as they are.

Restart is not needed after editing it or replacing the data file; reload the page.

## Adding to a phone's home screen

Open the service on the phone (see Quick start for `BIND_ADDR`), then use "Add to Home Screen" in the browser's
share menu (Safari) or three-dot menu (Chrome). The shortcut gets the icon from `web/icon-*.png` and the `name`
from `config.json`. Change `name` before adding; an existing shortcut keeps the name it was created with.

## Adding a language

1. Copy `web/i18n/en.json` to `web/i18n/<code>.json` and translate the values.
2. Add the language to `LANGS` in [web/js/i18n.js](web/js/i18n.js).
3. Optionally add the market word for it in `config.json`.

## Layout of the repository

```
docker-compose.yml, nginx.conf   web server for local use
config.json                      app name and title word per language
venues.schema.json               JSON Schema of one data line
venues.sample.jsonl              test data
web/                             the page: index.html, style.css, icons, js/, i18n/
```

Map tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ©
[CARTO](https://carto.com/attributions/) (Positron style, with place names drawn above the heat layer so they
stay readable); the map is drawn with [Leaflet](https://leafletjs.com).
