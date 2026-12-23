# Run Umbra

A static site with no build step. Every path is relative, so `app/` works on GitHub Pages or any sub-path.

    cd app && python3 -m http.server 5121 --bind 127.0.0.1

Open http://localhost:5121. It needs a browser with WebGL2.

## Routes

- `#/` search and the flight
- `#/austin` a whole city (also `phoenix`, `houston`, `atlanta`, `philadelphia`, `seattle`)
- `#/austin/street/305`, `#/austin/block/<GEOID>` one street or block
- `#/p/<id>/area`, then `plan`, `trees`, `dates`, `crew`, `case`, `care` the steps of a project
- `#/p/<id>/case/petition`, `letter`, `full` the other papers
- `#/projects` saved projects, `#/own` your own city, `#/about` method, `#/settings` costs
- `#/open/<data>` a shared project. Plan links from the first version still open.

Projects are kept in IndexedDB in the browser.

## Tests

    cd app && node --test tests/          # 35 tests: model, plans, dates, survival, files, links
    cd tools && npm install && node e2e.mjs   # 230 browser checks

`e2e.mjs` starts its own server on a `/umbra/` sub-path. Run one part with `first`, `project`, `areas`, `data` or `looks`. The last checks for overlapping text and sideways scroll at 1200x750, 1440x900, 1920x1080, 390x844 and 360x740. Set `CHROME` if Chrome is not found.

    node tools/gallery.mjs    # re-takes every picture and sample PDF in docs/ (server must be on 5121)
    node tools/still.mjs      # re-takes app/img/first.webp, shown while the map loads

## Rebuild the data

    python3 -m venv .venv && .venv/bin/pip install rasterio shapely pyproj numpy requests
    .venv/bin/python -W ignore pipeline/national.py austin     # blocks: people, heat, tree cover
    .venv/bin/python -W ignore pipeline/national.py --index
    .venv/bin/python -W ignore pipeline/ground.py austin       # street-level heat, trees, streets, water
    .venv/bin/python pipeline/buildings.py austin              # building outlines near the opening view
    .venv/bin/python pipeline/names.py seattle                 # fills missing neighbourhood names
    python3 pipeline/climate.py > app/data/climate.json        # NOAA normals
    python3 pipeline/species.py <unpacked USDA traits> > app/data/species.json
    .venv/bin/python -W ignore pipeline/hero.py                # the block used in the flight
    .venv/bin/python -W ignore pipeline/validate_austin.py     # check against Tree Equity Score

Downloads are cached in `pipeline/cache/`, which git ignores. A new city is one entry in `CITIES` at the top of `national.py`.
