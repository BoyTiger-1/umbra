# Devpost submission: GenHacks

**Track:** Healthcare & Environmental

**Project name:** Umbra

**Tagline (≤200 chars):**
Give Umbra a tree budget and it tells a city which blocks to plant first so the hottest, most vulnerable people get the most cooling per tree. Real Austin data, provably near-optimal.

**Links:**
- Code: _(GitHub repo link, to be added)_
- Live demo: _(GitHub Pages link, to be added)_
- Video: _(YouTube link, to be added)_

---

## Inspiration

Heat kills more people in the US than any other type of weather, and most of those deaths happen in neighborhoods with little shade. When I looked at Austin's data, the pattern was hard to miss. Blocks the government graded "A" on the 1930s redlining maps are about 5°F cooler today than "D" blocks and still have 50% tree canopy against 36%.

Cities already spend money on trees, but the budget is always limited. Closing every canopy gap in Austin would take about 1.57 million trees. Existing tools like Tree Equity Score show you where the gaps are. None of them answer the question a forestry office actually faces each year: with only 20,000 trees, where should they go?

## What it does

Umbra is a planning tool for city forestry teams and nonprofits. You set a tree budget and an equity weight. Umbra picks which of Austin's 641 populated block groups get trees, and how many each, to give the most people the most cooling. You can turn up the weight on people who struggle most with heat: low-income households, young children and elderly residents, and neighborhoods with a redlining history or an environmental-justice flag.

As you drag the budget slider, the map updates. Funded blocks turn green-teal, shaded by how many degrees of cooling they get. The side panel shows:

- total relief in person-degrees (people × °F cooled)
- how the plan compares to two common strategies, "same % everywhere" and "hottest blocks first" (Umbra delivers 3.8× the relief of the better one at 20,000 trees and 4.9× at 5,000)
- how close the plan is to a proven upper bound, so you know it isn't just a heuristic guess
- how much the equity weight shifts trees toward EJ-flagged and redlined blocks
- the top-ranked blocks by name, with trees allocated and expected cooling

Click any block for its full profile and what the plan does there. "Replay the plan" animates the blocks in the order the optimizer funds them. "Export plan CSV" gives a ranked list with Census GEOIDs that can go straight into GIS.

## How we built it

**Data.** The main dataset is American Forests' Tree Equity Score, pulled from its public ArcGIS layer for Austin. For each block group it gives population, current canopy, a canopy goal, the Landsat surface-temperature anomaly versus the city mean, ACS demographics, the federal EJ flag, and the 1930s HOLC grade. A Python pipeline compacts it to 1.7 MB and labels each block with a City of Austin neighborhood name using a point-in-polygon test.

**Model.** Adding canopy cools a block along a saturating curve, `Cmax · (1 − e^(−x/0.12))`. Hotter blocks get a higher ceiling because bare, hot ground sheds the most heat when shaded. Relief is people × degrees, multiplied by `1 + λ·vulnerability`. Tree cost per step comes from each block's land area.

**Optimizer.** Because each block's cooling curve is concave, the total benefit is a sum of concave functions. A priority-queue greedy keeps buying whichever 0.5-point canopy step gives the most relief per tree. To check it, Umbra also solves the continuous relaxation exactly: it sorts every possible step in the city by relief per tree and fills the budget fractionally. No real plan can beat that number. Across 270 budget and weight combinations, Umbra's plan never fell below 99.79% of the bound.

**Front end.** Plain JavaScript modules and Leaflet's canvas renderer, with no tile server, so it runs fully offline and deploys as a static site. Seven Node tests check the properties the method depends on. They cover concavity, never overspending, the bound holding, beating both baselines, the equity weight moving trees in the right direction, and the student-housing correction firing only where it should.

## Challenges we ran into

The first version ranked the UT Austin campus #1 at "100% poverty." The Census counts off-campus college students living on little income as being in poverty, so every block near UT and the Riverside student apartments looked like the poorest in the city. I added a rule that spots likely student housing: at least half "in poverty" but under 5% children and under 5% seniors. In those blocks poverty counts at a quarter weight, and the card explains why. Heat is still counted in full.

My first tree counts also came out about 90× too small. The `land_area` field turned out to be in km², not acres. I checked it against the shape area in square feet before trusting any number.

The last problem was proving the plan is any good. A greedy optimizer is easy to write, but "trust me" isn't convincing. Working out that the fractional relaxation gives an exact upper bound for this problem meant the app can show its own optimality gap instead of just claiming it.

## Accomplishments that we're proud of

- The plan is measurably close to optimal, and the app shows the proof on screen.
- It beats the two strategies cities commonly use by 2–5×, on the same budget.
- The redlining finding isn't hard-coded. It's computed live from the data and shown on the map.
- Everything runs in the browser with real data: no backend, no keys, no sign-up.

## What we learned

- Concave benefit curves make allocation problems much easier, and they also let you prove how good your answer is.
- Census numbers need a sanity check before you build on them. The student poverty effect would have quietly sent trees to the wrong places.
- How much 1930s lending maps still shape the temperature of a street today.

## What's next for Umbra

- More cities. Tree Equity Score covers every US urban area, and the pipeline is city-agnostic.
- Parcel-level plantable space (sidewalk strips, vacant lots) from city GIS, so the plan says where on the block as well.
- Maintenance and survival costs, so the budget can be dollars over 10 years instead of a tree count.
- Health outcomes: weighting by heat-related ER visits where public data exists.

## Built with

javascript, leaflet, python, geojson, arcgis-rest-api, node.js, playwright, html5, css3

## AI tools used (rules require listing)

Claude (Anthropic) helped write code, process data and draft this write-up. All datasets are real public data and are credited in the app and README: American Forests Tree Equity Score and City of Austin Neighborhood Planning Areas. Open-source libraries: Leaflet. Fonts: Fraunces, Archivo, JetBrains Mono (Google Fonts).

## Team

Ronit (BoyTiger-1). Add every team member on Devpost before submitting.
