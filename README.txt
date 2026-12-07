eMANDEVAL Future, version 5.1.0 (7 December 2026)
Vaccine mandate decision aid for Australia, France and Italy.
Developed by Mesfin Genie, Newcastle Business School, The University of Newcastle.

----------------------------------------------------------------------
FILES
----------------------------------------------------------------------
index.html         The tool
methodology.html   Formulas, model estimates, default values and references
styles.css         Layout and colours (change colours in :root only)
app.js             Calculations and interface
docx.js            Writes the Word brief in the browser (no library)
assistant.js       Policy Assistant (front end)
vendor/            Chart.js 4.4.1 (MIT licence)
fonts/             Public Sans (SIL Open Font Licence)
worker/            Policy Assistant back end (Cloudflare Worker)
README.txt         This file

The tool is static. It needs no build step and no server code. All files
except worker/ go on the web server. Fonts and the chart library are
served with the tool, so the page makes no third party requests, except
the Policy Assistant when a user opens it.

----------------------------------------------------------------------
DEPLOYING
----------------------------------------------------------------------
GitHub Pages: upload everything except worker/ to the folder
eMANDEVA-DecisionAid-V19 in the DrGenie.github.io repository, replacing
the files there. The tool is at https://mesfingenie.com/eMANDEVA-DecisionAid-V19/

University website: give the web team the same files. Two options:
  1. Host the folder as is.
  2. Embed it in an existing page with an iframe and ?embed=1, which hides
     the tool's own header and footer:
     <iframe src="https://HOST/PATH/index.html?embed=1" title="eMANDEVAL
     Future vaccine mandate decision aid" style="width:100%;height:1600px;
     border:0"></iframe>
To match university colours, edit the values under :root at the top of
styles.css.

Policy Assistant on a new web address: the Worker only answers requests
from addresses listed in ALLOWED_ORIGINS in worker/wrangler.toml. Add the
university address (for example https://www.newcastle.edu.au), then run
"wrangler deploy" in the worker folder. Without this step the assistant
shows a connection message and the rest of the tool works normally.

Version 5.0.0 also updated the Worker's guidance text (valuation methods
and the new featureChanges values). Run "wrangler deploy" once to use it.
The assistant works with the old Worker, but the new guidance is better.

----------------------------------------------------------------------
WHAT CHANGED IN 5.1.0
----------------------------------------------------------------------
- Government-style design: Public Sans type, navy and gold palette,
  vaccine policy emblem, square controls and a strong focus outline.
- Tabs: Overview, Design and results, Compare options, Method and
  sources, About. Result views are sub-tabs.
- Changes are applied with Update results (or automatically, under
  Advanced). Each update shows a notice listing what changed and how
  support moved. Undo changes returns to the last applied design.
- Indicative implementation costs with documented sources, in seven
  items. See methodology.html, section 6a.
- New outputs: lives saved needed for 50 to 80 percent support,
  break-even lives saved, costs by item, chart of saved options.
- Charts download as 1600 by 1000 pixel PNG files with title, design
  and source printed on the image.
- Back to top button and footer link.

----------------------------------------------------------------------
WHAT CHANGED IN 5.0.0
----------------------------------------------------------------------
Layout
- Three steps: design, results, compare and export. Results update as
  you change anything; there is no Apply button.
- Segmented buttons for every design feature; detail sections fold away.
- One Display menu for text size and high contrast.
- Short how-to line replaces the six step tour.
- Mobile bar keeps the support figure visible while editing.

New outputs
- What drives support: change in support from switching each feature.
- Trade-off in lives saved: lives per 100,000 that keep support unchanged
  after each switch.
- All 18 designs ranked by support, with one click to use any of them.
- Support across the lives saved range.
- The same design in each country and outbreak situation.

Comparison and export
- Up to four saved options side by side, with differences from the first
  option, editable names, load and delete.
- Word brief (.docx) and printable brief (PDF), written by the tool from
  its own figures, with sources. Notes and assistant text can be added;
  assistant text is labelled as AI-generated.
- CSV of all options, share link for all saved options, save and load
  options as a file.

Corrections
- Life years valuation now multiplies life years per death by the value
  of a life year. Before, the value of one life year was used per death.
- Removed the time period input. It multiplied costs but not benefits.
- Valuation defaults now have sources (see methodology.html).
- Hospital and intensive care ratios now have a source; working days and
  typical costs were removed because they had none.
- Lives saved is limited to the survey range (10 to 40) unless the user
  switches on extrapolation under Advanced.
- Removed the buttons that sent report prompts to ChatGPT, Copilot and
  Gemini. The Policy Assistant is kept.

Unchanged
- The latent class coefficients and class shares, and the support formula.

----------------------------------------------------------------------
PRIVACY
----------------------------------------------------------------------
Calculations run in the browser. The current design and saved options are
kept in the browser's local storage. The Policy Assistant sends the
question and current tool values to the Cloudflare Worker, which calls the
Google Gemini API. The Worker does not store them.
