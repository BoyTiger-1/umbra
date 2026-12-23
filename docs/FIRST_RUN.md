# First run: the first 60 seconds

This is a self-review. The builder walked through the app as a newcomer in a clean Chromium profile at 1440x900 and 390x844, stopping at each point where the next step or the meaning of a number was not clear. No outside testers have done this yet, and it was not run on a real phone.

## What a newcomer meets

| Seconds | 1440x900 | 390x844 |
|---|---|---|
| 0 to 5 | A tilted map of hot ground and trees, one search box, and three ways in: a hot street, the whole city, a flight | The same, with the box in two rows |
| 5 to 20 | Types a street or taps "Try Anken Dr". The map flies there | The same. The street sits above the sheet |
| 20 to 40 | Reads one number, a drawing of the street, and moves the tree slider | The same, scrolling the sheet |
| 40 to 60 | "Plan trees here" or "Ask the city for shade" | The same |

## Hesitations and fixes

| Where | What went wrong | Fix |
|---|---|---|
| 390, start | The question and the placeholder were cut off in the search box | The box has two rows on phones |
| Both, street | "+11.6°" meant nothing alone | It now reads "against the Austin average" and "Hotter than 99 in 100 streets" |
| Both, street | The suggestion list and the street sheet gave slightly different heat | Both use the same reading along the street |
| Both, search | Typing "123 Main St" found nothing, with no reason given | It explains that Umbra knows streets, not house numbers |
| 390, street | The chosen street was hidden under the sheet | The camera now centres it in the visible part of the map |
| Both, plan | Asking for 20 trees could give 14 | Trees are handed out in smaller lots on small areas |
| Both, plan | A plan could promise more trees than the street had places for | Street plans stop at the open places Umbra finds, and say how many are to spare |
| Both, plan | The main button sat far below the cards | It stays at the bottom of the sheet |
| Both, plan | Plan colours were lost on the heat map | Heat fades when the plan is shown |
| Both, project | A stray tap on the map left the project | Map taps are off in a project, except when drawing an area or adding a tree |
| Both, case | "Ask the city for shade" opened the wrong page | It opens the petition |
| Both, start | A forester had no visible way to plan the whole city; it was only on a deeper sheet | "All of Austin" is on the first screen and in the search list |
| Both, area | A street read +11.6° on one sheet and +10.2° on the next | The second is the census blocks beside the street, and now says so |
| 1440, city | "Show it on the map" could leave the 1930s grades out of view | The map now moves to them |
| Both, sheets | Scrolled text ran under the close button | Text fades out around the button |
| Both, flight | Jumping to another part could leave the camera over the whole city | Only the part on screen can move the camera |

## Still open

- "Census block" is used for an area people do not name in daily life. The outline on the map helps, but the term remains.
- On a phone the plan's three choices sit below two sliders, so the comparison needs a scroll.
- Seven steps along the bottom may look like a lot to a resident who only wants the petition. Their shortcut skips the row, but we have not watched anyone find it.
