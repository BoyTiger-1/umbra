# Umbra demo video script (target 2:40, hard limit 3:00)

Record at 1440×900 in a fresh browser profile (or Settings → wipe all first) so the walkthrough shows. Server: `cd app && python3 -m http.server 5107`. Keep the mouse slow. Numbers below are what the app shows on 22 Dec 2026; read them off the screen if anything differs.

### 0:00–0:20 · One block, one moment
Screen: landing page, hold still on "132°F at noon."
Say: "This is one block in East Riverside, Austin, at noon on July 18th, 2023. Every square is a real 30-metre Landsat pixel. The ground here hit 132 degrees. The city averaged 120. Eighteen hundred people live here, and trees shade two percent of it."

### 0:20–0:40 · Plant a tree
Screen: hover a few pixels (readout shows measured °F), click inside the outline four or five times, then "Close the gap".
Say: "Click to plant. The estimate shows as a range, because one end is our cooling model and the other is what Austin's own blocks show. Anything modelled is labelled modelled. Closing this block's gap takes about 1,200 trees."

### 0:40–1:00 · The real problem
Screen: scroll to "Austin has 602 block groups", then to "Where do 20,000 trees go?"
Say: "Austin has 602 of these. Closing every gap would take 675,000 trees, and a good year is a few tens of thousands. So the question a forestry office faces is: which blocks first? Umbra answers that."

### 1:00–1:30 · The workspace
Screen: "Open this plan". Click through the 3-step walkthrough. Drag the budget from 20k to 50k and back. Point at the baselines panel and "of the proven optimum".
Say: "Set the budget and the plan re-solves as you drag. Against the two ways cities usually spend it, evenly or hottest-first, Umbra delivers 2.3 times the relief of the better one. And because every block has diminishing returns, it can prove this plan is within a hundredth of a percent of the best possible one."

### 1:30–1:50 · Equity and one block
Screen: drag equity weight to 0 then back to 2; watch blocks shift. Click #1 in the ranked list to open its card.
Say: "The equity weight decides whose cooling counts more: poverty, kids and seniors, redlining history. Each block shows exactly why it was picked, and you can exclude it or commit trees, and the plan works around you."

### 1:50–2:10 · Your own data
Screen: "Add your planting sites" → Import → "try a sample file" → Use these sites. Back in the workspace the site chip shows the limits.
Say: "Cities know where trees can actually go. Upload a CSV or GeoJSON of candidate sites or no-plant zones, and Umbra only plants where you have room. You can upload a whole city of your own too."

### 2:10–2:30 · Save, compare, report
Screen: Save plan, then Saved plans → tick two → Compare (difference map). Then Report → Print / Save as PDF.
Say: "Save plans, compare them side by side, share a link, and print a council-ready report with the ranked list, the method and the caveats."

### 2:30–2:45 · Five cities, and the history
Screen: Cities → Atlanta → "1930s redlining" layer; the legend shows the gap.
Say: "Five cities from national open data. In Atlanta, the blocks redlined in the 1930s still run almost ten degrees hotter today."

### 2:45–2:55 · Honest close
Screen: Method page, validation table.
Say: "We checked Austin against an independent source: canopy r 0.94, heat 0.91, and we show where they disagree. Umbra. Plant where heat hurts most."
