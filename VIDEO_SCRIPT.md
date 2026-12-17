# Umbra demo video script (target 2:40, hard limit 3:00)

**Setup before recording**
- Run `cd app && python3 -m http.server 5107`, then open http://localhost:5107 in a clean browser window at about 1440×900. Hide bookmarks and zoom to 100%.
- Have these tabs ready: `/?layer=holc` and `/?layer=heat&select=484530023152`.
- Reload the main tab so it starts at the default (20,000 trees, equity 2.0, "The plan" layer).

---

### 0:00–0:15 · The problem (one line, then the stakes)
**Screen:** Main page, map on "The plan." Don't touch anything yet.
**Say:** "Heat kills more Americans than any other weather, and it hits the neighborhoods with the least shade. Cities have tree budgets, but nobody tells them where the trees should go. Umbra does."

### 0:15–0:35 · Why it matters (redlining)
**Screen:** Click the **1930s redlining** layer. Point the cursor at the legend fact.
**Say:** "This is Austin's 1930s redlining map. Neighborhoods graded A back then run 5 degrees cooler today than D neighborhoods and have far more trees. Umbra computes that straight from the data."

### 0:35–1:10 · Live demo: the plan
**Screen:** Click **The plan**. Then click **Replay the plan** and let it run (about 4 s).
**Say:** "Here's a 20,000-tree budget. Umbra looked at all 641 block groups, about a million people, and these are the blocks it funds, in the order it funds them."
**Screen:** Drag the **budget** slider slowly from 20k down to about 5k, then up to about 100k.
**Say:** "Shrink the budget and it concentrates on the blocks where each tree does the most. Grow it and it spreads out."
Point at the big number. "This is the total cooling, in people times degrees."

### 1:10–1:35 · It beats what cities do now
**Screen:** Scroll the rail to **Against the usual ways to spend it**.
**Say:** "Same trees, spent two common ways: the same share everywhere, or hottest blocks first. Umbra gets about four times the relief of the better one."
Point at **Of the proven optimum**. "And this isn't a guess. Umbra computes a mathematical upper bound that no plan can beat, and its plan is within a fraction of a percent of it."

### 1:35–1:55 · The equity dial
**Screen:** Drag **Equity weight** to 0, pause, then back to about 2. Point at **Where the equity weight sends the trees**.
**Say:** "At zero, every person counts the same. Turn it up and trees move toward low-income neighborhoods, places with lots of kids and seniors, and environmental-justice areas. At this budget, 19 points more of the trees go to environmental-justice blocks."

### 1:55–2:15 · One block up close
**Screen:** Click the first item in **Top of the plan** (Riverside). The map zooms and the card opens.
**Say:** "Riverside: almost 11 degrees hotter than the city average, 12% canopy. The plan puts 660 trees here and cools it about 5 degrees for 1,800 people."
Optional: click **Export plan CSV**. "A forestry office can drop this ranked list straight into their GIS."

### 2:15–2:40 · How it works
**Screen:** Click **method** in the footer to open the dialog.
**Say:** "Under the hood: the real Tree Equity Score data, with satellite surface temperature, census demographics and redlining grades. Each block gets a cooling curve with diminishing returns. A greedy optimizer buys the most relief per tree, and because the curves are concave we can prove how close it is to the best possible plan. It runs entirely in the browser."

### 2:40–2:50 · Close
**Screen:** Close the dialog and go back to the full map on "The plan."
**Say:** "Umbra: plant where heat hurts most."

---

**Backup if something breaks:** every view has a URL in RUN.md. Reloading `/?budget=20000&lambda=2` restores the default.
