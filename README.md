# New Year Map

A live world map of New Year's Eve. The black line is midnight: everything behind it is already in the new year. The page counts down to the next midnight and to your own, wherever you are.

![New Year Map](preview.png)

## Use it

Open the page on New Year's Eve. It reads the time zone of your device and picks the biggest city in it. Choose another one under **My city**. **Preview the next countdown** shows what will happen without waiting.

For a party: connect a big screen, turn the sound on, go full screen and keep the tab open.

## Music

Nothing to download. The countdown and Auld Lang Syne are synthesised in the browser, with the words to sing along.

If you own a song you love, choose the file under **Sound** and enter the second that should land on midnight. The file stays in your browser and is never uploaded. After midnight a YouTube video can play instead, in the visible YouTube player. No copyrighted music is part of this repository.

## Webcams

The menu **Webcams** lists live streams from Auckland to Bangkok. Add your own with a link to any YouTube live stream that allows embedding. Your list stays in your browser. Streams can go offline at any time.

## Privacy

This page itself does not track you or set cookies. Your city, settings, webcams and music files are kept in your browser only. If you open a webcam or choose a YouTube video, YouTube (Google) receives your IP address and may store data.

## Run it yourself

It is a static page without a build step. Any web server will do:

    python -m http.server

Add `?t=2026-12-31T22:59:30Z` to see any moment (UTC).

## Data

The data covers the turn of the year 2026/27. For another year, set `YEAR` in `tools/build_data.py` and run it.

| What | Source | Terms |
|---|---|---|
| Time zone areas | [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder), OpenStreetMap contributors | ODbL |
| Offsets | [IANA tzdata](https://www.iana.org/time-zones) 2026f | public domain |
| Land, borders | [Natural Earth](https://www.naturalearthdata.com/) | public domain |
| Cities | [GeoNames](https://www.geonames.org/) | CC BY 4.0 |
| Population | [World Bank](https://data.worldbank.org/indicator/SP.POP.TOTL) | CC BY 4.0 |

On land the line follows the time zones, near the coast the nearest land, on the high seas 15 degrees per hour. The share of humanity is an estimate: countries with several time zones are split by city population. Borders follow Natural Earth and take no position on disputed areas.

`data/map.json` is a derived database under the [ODbL](https://opendatacommons.org/licenses/odbl/). The code is under the MIT licence.

## How it was made

Built by Manuel Kraus together with Claude Code.
