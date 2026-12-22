# Run Umbra locally

Static site, no build step, nothing to install for the app itself.

    cd app
    python3 -m http.server 5107 --bind 127.0.0.1

Open http://localhost:5107

## Routes (all state lives in the URL)

- `#/` landing page: one real Austin block, plant trees, then the city and the plan
- `#/city/austin?b=20000&l=2` workspace (b = budget in trees, l = equity weight, g = canopy goal, ex = excluded blocks, mu = committed trees, sites = an uploaded site file)
- `#/city/atlanta?b=30000&l=2` then pick "1930s redlining" on the map for the HOLC gap
- `#/block`, `#/block/austin/484530023152` resident view: address search (OpenStreetMap Nominatim), heat ranking, council letter
- `#/city/austin?b=20000&l=2&y=5` add `y` (years, 1-10) and `rp=0` (don't replant losses) for the multi-year schedule
- `#/plans` saved plans; tick two and press Compare
- `#/compare/<idA>/<idB>`, `#/report/<id>` comparison and council report (Print saves a PDF)
- `#/import` upload planting sites or a whole city; "try a sample file" loads 400 made-up sites
- `#/method`, `#/method#validation`, `#/settings`

Saved plans, uploads and settings stay in the browser (IndexedDB and localStorage). Settings has a wipe-all button. The three-step workspace walkthrough shows once on first visit, and Settings can show it again.

## Tests

    cd app && node --test tests/
    cd tools && npm install && node e2e.mjs            # server must be running
    cd tools && node e2e.mjs --shots                    # also re-takes docs/ screenshots and the sample PDF

## Rebuild the data (only if you change the pipeline)

    cd genhacks
    python3 -m venv .venv && .venv/bin/pip install rasterio shapely pyproj numpy requests
    .venv/bin/python -W ignore pipeline/national.py austin      # or phoenix, houston, atlanta, philadelphia
    .venv/bin/python -W ignore pipeline/national.py --index      # refresh app/data/cities/index.json
    .venv/bin/python -W ignore pipeline/hero.py                  # landing-page block
    .venv/bin/python -W ignore pipeline/validate_austin.py       # fetches Tree Equity Score live, writes the validation file

Downloads cache in `pipeline/cache/` (gitignored). A new city is one entry in `CITIES` at the top of `national.py`.

## Deploy

The `app/` folder works as-is on GitHub Pages: every path is relative and there is no server code.
