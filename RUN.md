# Run Umbra locally

Static site, no build step, no dependencies to install.

    cd /Users/ronit/Documents/Hackathons/genhacks/app
    python3 -m http.server 5107 --bind 127.0.0.1

Open **http://localhost:5107**

Useful demo links (state lives in the URL):

- http://localhost:5107/?budget=20000&lambda=2 (default plan)
- http://localhost:5107/?layer=heat&select=484530023152 (Riverside block, detail card open)
- http://localhost:5107/?layer=holc (1930s redlining layer with the heat finding)
- http://localhost:5107/?budget=50000&lambda=0 (equity weight off, for comparison)

Tests:

    cd /Users/ronit/Documents/Hackathons/genhacks/app && node --test tests/

Rebuild the data slice from the raw Tree Equity Score export (only needed if you change the pipeline):

    cd /Users/ronit/Documents/Hackathons/genhacks
    python3 pipeline/build_data.py pipeline/austin_tes_raw.geojson

Re-take the README screenshots (app must be running on 5107):

    cd /Users/ronit/Documents/Hackathons/genhacks/tools && npm install && node docshots.mjs

Deploying: the `app/` folder works as-is on GitHub Pages (all paths are relative).
