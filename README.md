# Umbra

**Live:** https://boytiger-1.github.io/umbra/

Umbra helps a city forester, a neighbourhood tree group or one resident decide where the next trees go, and then see the job through: which street, how many, which kinds, on what day, with which crew sheet, what to show the council, and whether the trees lived.

The map is the whole window. You search a street, and everything else slides over the map. It covers Austin, Phoenix, Houston, Atlanta, Philadelphia and Seattle: 7.6 million people in 5,429 census block groups. It runs entirely in the browser, with no account and no key.

![Umbra's first screen: a tilted map of Austin, hot ground in red, trees in green, and one search box](docs/1-start.png)

## What you can do with it

1. **Look up a street.** See how hot its ground runs against the city, how much tree cover it has, and who lives beside it. A drawing shows the street from end to end.
2. **Choose an area.** One street, a shape you draw, chosen census blocks, or the whole city. You can also bring a list of planting spots.
3. **Compare plans.** Most relief, even share and hottest first, for the same number of trees. Look ahead 25 years to see how many may still be standing.
4. **Choose kinds.** Trees native to the state from USDA PLANTS, drawn to one scale, with water needs and where each fails.
5. **Set dates.** A calendar file with planting, watering and check-ups for three years, fitted to local climate normals.
6. **Send a crew.** Stops, counts, notes, water to bring and a printable map for each day.
7. **Make the case.** A one-page case, a street petition, a letter, or the full numbers with a CSV.
8. **Record check-ups.** Tap each tree as healthy, weak or dead. After 30 tree-years of records, the project uses its own survival rate in place of the published one.
9. **Keep and share.** Projects save in the browser, with undo, duplicate, share by link, and import or export as a file.
10. **Bring another city.** Load a file of areas with people, tree cover and temperature.

| | |
|---|---|
| ![One street: heat, shade and a tree slider](docs/3-street.png) | ![Three ways to spend the same trees](docs/4-plan.png) |
| ![Tree kinds drawn to one scale](docs/5-trees.png) | ![Three years of planting and watering dates](docs/6-dates.png) |
| ![Crew stops for one day](docs/7-crew.png) | ![A one-page case with sources](docs/8-case.png) |
| ![Check-ups, tree by tree. These entries are examples](docs/9-care.png) | ![A plan for 20,000 trees across Austin](docs/11-city-plan.png) |

The check-ups shown in the Care picture are example entries, not real trees. Printed samples: [one-page case](docs/sample-case.pdf), [crew sheet](docs/sample-crew-sheet.pdf).

More about [who it is for](docs/PRODUCT.md), [whether it could pay its way](docs/BUSINESS.md) and [what a newcomer trips on](docs/FIRST_RUN.md).

## Why

In Atlanta, blocks graded "A" on 1930s redlining maps run 9.7°F cooler at midday than blocks graded "D", with 76% tree cover against 35%. The gap is 6.8°F in Philadelphia and 3.6°F in Austin.

Shade is a fix that works street by street, but no city can plant every street at once. Tree Equity Score, from American Forests, shows where trees are missing. Umbra starts from the next question: with this many trees, which places first, and will they live?

## How it works

**Cooling.** Adding tree cover *x* to a block cools its ground by `Cmax · (1 − e^(−x/0.12))`, where `Cmax = min(6°F, 1 + 0.42 · max(heat, 0))` and heat is measured against the city average. The first trees on a bare block do the most. A second estimate comes from the city's own blocks: in Austin, 10 more points of tree cover go with ground 1.3°F cooler. The app always shows the range between the two. Neither proves cause.

**Choosing places.** Relief is people × degrees, with more weight where people are poorer, very young, 65 or older, people of color, or on land graded low in the 1930s. You can change that weight or turn it off. Each tree goes where it adds the most relief. Because each extra tree helps a little less than the one before, Umbra can also work out a ceiling no plan could beat. With 20,000 trees, its plan reaches at least 99.99% of that ceiling in all six cities.

Against the better of the two common approaches, the same 20,000 trees give 2.3 times the relief in Austin, 2.4 in Phoenix, 2.3 in Houston, 1.8 in Atlanta, 2.1 in Philadelphia and 2.5 in Seattle. This compares plans inside the same model. It is not a field result.

**Survival.** Street trees survive 94.9% to 96.5% of years ([Roman and Scatena 2011](https://doi.org/10.1016/j.ufug.2011.05.008)). Of 20,000 trees planted in Austin over five years, 11,849 to 14,006 would still stand at year 10 if none were replaced.

**Checked in Austin only.** Across 598 blocks, tree cover agrees with Tree Equity Score at r = 0.94 and heat at r = 0.91. Umbra's tree cover reads about 5 points higher. The other five cities have not been checked against a second source.

## Limits

- Heat is the temperature of the **ground** at about midday, not the air. Air cools much less.
- Cooling is a planning estimate for a whole census block. It does not know species, watering, wind or street direction. On one street it is often a few tenths of a degree, and the app says so.
- Suggested tree places come from satellite and street maps. They do not know about pipes, driveways or who owns the strip. Walk the street and call 811 first.
- Houston has two clear satellite scenes. The other cities have up to four.
- The species list holds only trees with full USDA records: 32 kinds for Austin and Houston, 31 for Atlanta, 26 for Philadelphia, 11 for Seattle and 7 for Phoenix. Crown widths in the drawings are not measured.
- 3D buildings appear only around each city's opening view. Where OpenStreetMap has no height, a building is drawn 4 m tall.
- Search finds streets, not house numbers.
- A city you load yourself has block plans, but no street search, tree places or local watering dates.
- Everything is stored in one browser. A share link leaves out check-ups when it would be too long, so use the file export to keep them.
- Tested in Chromium at desktop and phone sizes. Not yet tested in Safari, Firefox or on a real phone.

## Run it

```
cd app && python3 -m http.server 5121 --bind 127.0.0.1
```

Then open http://localhost:5121. There is no build step. [RUN.md](RUN.md) covers tests, routes and rebuilding the data.

## Data and credits

| What | Source | Terms |
|---|---|---|
| Ground heat | Landsat 8/9 Collection 2, USGS, through Microsoft Planetary Computer | Public domain |
| Tree cover | ESA WorldCover 2021 | CC BY 4.0 |
| Streets, water, block groups | US Census Bureau, TIGER | Public domain |
| People | US Census Bureau, ACS 2023 five-year | Public domain |
| Buildings, neighbourhood names | OpenStreetMap contributors | ODbL |
| 1930s grades | Mapping Inequality, University of Richmond | CC BY-NC-SA 4.0 |
| Tree kinds | USDA PLANTS | Public domain |
| Climate normals | NOAA, 1991 to 2020 | Public domain |
| Survival | Roman and Scatena 2011 | Cited |
| Watering and care | Colorado State, Penn State and Texas A&M Forest Service guides | Cited in the app |
| Austin check | Tree Equity Score, American Forests | Used for the check only, not redistributed |

Map drawing by MapLibre GL JS (BSD-3-Clause). Type is Alegreya and Alegreya Sans (SIL Open Font License), served from this site.
