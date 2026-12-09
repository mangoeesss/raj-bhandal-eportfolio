# Raj Bhandal · ENGR 499 ePortfolio

Static site for GitHub Pages. Three pages:

- `index.html`: About me
- `capstone.html`: Capstone project entry (wildfire mitigation for rural BC power lines)
- `reflection.html`: Reflection

No build step. Open `index.html` in a browser, or serve the folder with `python3 -m http.server`.

## Structure

- `assets/css/site.css`: all styles (colours are CSS variables at the top)
- `assets/js/thermal.js`: the animated dusk/power-line canvas used in the heroes and footer
- `assets/js/site.js`: scroll motion, reveals, marquees, menu, page transitions, fault explorer
- `assets/img/figures/`: capstone figures
- `assets/fonts/`: Mona Sans and Instrument Serif (SIL Open Font License)

Motion is turned off automatically for visitors who set "reduce motion" in their OS.

Every page has `<meta name="robots" content="noindex, nofollow">` so search engines skip it. Delete that line from each page if you want it indexed.
