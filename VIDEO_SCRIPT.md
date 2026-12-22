# Umbra demo video script (target 2:50, hard limit 3:00)

Record at 1440×900 in a fresh browser profile (or Settings → wipe all first) so the walkthrough shows. Server: `cd app && python3 -m http.server 5107`, or use the live site. Keep the mouse slow. Numbers below are what the app showed on 22 Dec 2026; read them off the screen if anything differs.

### 0:00–0:18 · One block, one moment
Screen: landing page, hold still on "132°F at noon."
Say: "This is one block in East Riverside, Austin, at noon on July 18th, 2023. Every square is a real 30-metre Landsat pixel. The ground here hit 132 degrees while the city averaged 120. Eighteen hundred people live here, and trees shade two percent of it."

### 0:18–0:35 · Plant a tree
Screen: hover a few pixels, click inside the outline four or five times, then "Close the gap".
Say: "Click to plant. The cooling shows as a range: one end is our model, the other is what Austin's own blocks show. Anything modelled is labelled modelled."

### 0:35–0:50 · The real problem
Screen: scroll to "Austin has 602 block groups", then to "Where do 20,000 trees go?"
Say: "Austin has 602 of these. Closing every gap would take 675,000 trees, and a good year is a few tens of thousands. So a forestry office has to choose: which blocks first?"

### 0:50–1:15 · The workspace
Screen: "Open this plan". Click through the walkthrough. Drag the budget from 20k to 50k and back. Point at the baselines panel and "of the proven optimum".
Say: "Set the budget and the plan re-solves as you drag. Against the usual ways cities spend it, evenly or hottest-first, Umbra delivers 2.3 times the relief. And it can prove this plan is within a hundredth of a percent of the best one possible."

### 1:15–1:40 · Trees are infrastructure
Screen: scroll the left rail to "Over the years". Drag "Spread over" to 5. Untick then re-tick "Replant trees that die".
Say: "Trees are infrastructure, so plan them like it. Saplings take years to shade a street and some die. Planted over five years, this plan gives about a sixth to a half of its full-grown cooling by year ten. Without replanting, about half the trees are gone by year twenty. The maintenance budget matters as much as the planting budget."

### 1:40–2:00 · Your own sites, and the report
Screen: "+ Add your planting sites" → "try a sample file" → use these sites. Back in the workspace, Save plan → Council report → scroll to "Planting schedule" → Print.
Say: "Cities know where trees can actually go. Upload candidate sites or no-plant zones, and Umbra only plants where you have room. Then save it, compare plans, and print a council report with the schedule, the ranked list and the caveats."

### 2:00–2:30 · A resident's view
Screen: nav "Your block". Type "1100 Congress Avenue", Find. Then pick a hot block from the map. Scroll to the letter, press Copy letter.
Say: "Residents get their own door. Type an address and see how hot your block runs against the rest of the city, what closing its canopy gap would take, and where it sits in the plan. Then Umbra writes a letter to your council member, with every number sourced."

### 2:30–2:45 · Six cities, and the history
Screen: Cities → Atlanta → "1930s redlining" layer; the legend shows the gap.
Say: "Six cities from national open data. In Atlanta, the blocks redlined in the 1930s still run almost ten degrees hotter today."

### 2:45–2:55 · Honest close
Screen: Method page, the canopy-against-heat scatter, then the validation table.
Say: "Every dot is a real block group. We checked Austin against an independent source, canopy r 0.94, heat 0.91, and we show where they disagree. Umbra. Plant where heat hurts most."
