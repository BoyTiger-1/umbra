# Run Umbra locally

Static site, no build step, nothing to install for the app itself.

    cd /Users/ronit/Documents/Hackathons/genhacks/app
    python3 -m http.server 5107 --bind 127.0.0.1

Open http://localhost:5107

## Routes (all state lives in the URL)

- `#/` landing page: one real Austin block, plant trees, then the city and the plan
- `#/city/austin?b=20000&l=2` workspace (b = budget in trees, l = equity weight, g = canopy goal, ex = excluded blocks, mu = committed trees, sites = an uploaded site file)
- `#/city/atlanta?b=30000&l=2` then pick "1930s redlining" on the map for the HOLC gap
- `#/plans` saved plans; tick two and press Compare
- `#/compare/<idA>/<idB>`, `#/report/<id>` comparison and council report (Print saves a PDF)
- `#/import` upload planting sites or a whole city; "try a sample file" loads 400 made-up sites
- `#/method`, `#/method#validation`, `#/settings`

Saved plans, uploads and settings stay in the browser (IndexedDB and localStorage). Settings has a wipe-all button. The three-step workspace walkthrough shows once on first visit, and Settings can show it again.

## Tests

    cd /Users/ronit/Documents/Hackathons/genhacks/app && node --test tests/
    cd /Users/ronit/Documents/Hackathons/genhacks/tools && npm install && node e2e.mjs            # server must be running
    cd /Users/ronit/Documents/Hackathons/genhacks/tools && node e2e.mjs --shots                    # also re-takes docs/ screenshots and the sample PDF

## Rebuild the data (only if you change the pipeline)

    cd /Users/ronit/Documents/Hackathons/genhacks
    python3 -m venv .venv && .venv/bin/pip install rasterio shapely pyproj numpy requests
    .venv/bin/python -W ignore pipeline/national.py austin      # or phoenix, houston, atlanta, philadelphia
    .venv/bin/python -W ignore pipeline/national.py --index      # refresh app/data/cities/index.json
    .venv/bin/python -W ignore pipeline/hero.py                  # landing-page block
    .venv/bin/python -W ignore pipeline/validate_austin.py       # fetches Tree Equity Score live, writes the validation file

On the shared Mac, wrap each heavy run in `/Users/ronit/Documents/Kaggle/tools/memcap.sh 1` and keep threads at 2 or fewer. Downloads cache in `pipeline/cache/` (gitignored). A new city is one entry in `CITIES` at the top of `national.py`.

## Deploy

The `app/` folder works as-is on GitHub Pages: every path is relative and there is no server code.
