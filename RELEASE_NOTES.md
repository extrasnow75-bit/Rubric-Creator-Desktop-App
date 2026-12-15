## What's new in v1.2.0

### Extract rubrics from Canvas

Pick a Canvas course and the app brings in every rubric from it and puts them in a Google Doc you can
edit. Tick the rubrics you want, then continue on the same review screen as the other routes.

- Rubrics with up to five rating levels come in. A rubric with five levels shows a yellow note first,
  because the Google Doc table is wider and may not look right. It starts unticked, and the AI change
  tool is switched off for it. Rubrics with more than five levels are listed but cannot be brought in.
- The names of the levels in Canvas (for example "Met") are not kept. The app uses its own level names.
- If you upload the rubrics back to the course they came from, the app warns you that this adds copies.

### A new home screen

The home screen is now in four groups: **Start a new rubric**, **Bring in a rubric that already exists**,
**Make changes**, and **Send to Canvas**. The screenshot route is now called **Draft rubrics from a
screenshot**. If the screenshot has more than four rating levels, the app tells you that some were left out
or merged.

### A clearer review screen

The review screen now has one **Next steps** box with three numbered steps: open and review your draft,
make any edits you want, then create your rubric(s) in Canvas.

- The **Ask Gemini** button is now blue so it is easy to find.
- "Save to this computer" is now **Download as HTML file**.
- **Choose different rubrics from my document** appears only when your document held more than one rubric.
- If you edit the HTML file yourself, the app does not read it back in. To send your edits to Canvas, click
  Start Over and use **Upload your existing draft rubrics to Canvas**.

### Warnings when the points do not add up

- If you edit the Google Doc and its **Points** column or **Total Points** row no longer matches the
  rating cells, the app tells you. Canvas uses only the points in the rating cells, so those other
  figures never reach it.
- If a criterion's ratings are not in order of points from left to right, or two ratings share the same
  points, the app shows a yellow box. Where the fix is clear, it offers **Put the ratings in order**.
- In step 3, the grey button **I made edits in the Google Doc** makes the app read your Google Doc again.
  The "ready to proceed" box clears itself whenever a new warning appears.
- The note that says your Google Doc edits were picked up is now blue. It stays yellow only when changes
  on screen that were not yet saved to the Doc were replaced.

### Choosing a course is smoother

- **Choose from my courses** is now also on the Target Canvas Course card in step 3 of the review screen.
- When you choose a course on a new Canvas site, the app asks your permission first and explains what it
  will do.
- Press **Esc** to close the course list. After you pick a course, the app says which one you picked.
- If loading your courses fails, there is a **Try again** button.
- The course list works better with screen readers and voice control, and loads faster.

### The top strip and banner

The strip under the blue banner shows a Google Doc icon in place of the Word icon, and is the same on every
screen. The banner reads just "The Canvas Rubric Creator App". Open **Help Center & More** to see which
version you have. The app still accepts Word (.docx) files as well as Google Docs.

---

## What was new in v1.1.0

### Choose your Canvas course from a list

Instead of finding a course address and pasting it, click **Choose from my courses** on the Target
Canvas Course card. The app lists the courses where you are a teacher, TA (teaching assistant) or
designer, grouped by term with the newest first. Master and template courses are at the top, and
courses that have ended are labelled. Click one and its address is filled in for you. Pasting a course
address still works, below the list.

### Fewer Google sign-ins

The Google sign-in now stays valid for longer, so you are no longer asked to sign in again every
week. The first time you sign in, Google shows a warning that the app is not verified. Click
**Advanced**, then the link at the bottom that begins "Go to…", to continue.
