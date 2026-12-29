# XC Sky Race - test version

A modified version of the Hang Glider browser game, for review. Not final. `CHANGES.md` explains what is different and why.

## How to try it

The game has to be served by a small web server. Opening `index.html` by double-clicking will not work, because browsers block JavaScript modules loaded straight from disk.

1. Click **Code > Download ZIP** and unzip it (or clone the repository).
2. Open a terminal in the folder that contains `index.html`.
3. With Python installed, run `python -m http.server 8000` (`python3` on a Mac).
4. Open http://localhost:8000 in a browser.
5. If you tried an earlier version, press Ctrl+Shift+R (Cmd+Shift+R on a Mac) so the browser loads the new files. Do the same on the Workshop page.

## What is new

- **Two wings:** hang glider or paraglider, each with its own flight physics.
- **Five courses:** the original desert series plus Desert Distance, Lake Crossing, Alpine Ridge and Alpine Grand Tour.
- **Virtual pilot:** race a computer pilot at Club, Sport or Comp level (1P VS PILOT on the menu).
- **Workshop:** a separate page for creating gliders and courses, and sharing them as small files.
- **Set Speed controls**, **MPH or KM/H**, a bigger picture and a **FULL SCREEN** button.

## Files

- `index.html`, `style.css` - the game page
- `workshop.html`, `workshop.css` - the Workshop page
- `src/game.js` - main game
- `src/levels.js` - courses, wind and the wing settings (`WINGS`)
- `src/pilot.js` - the virtual pilot
- `src/gliders.js`, `src/courses.js` - custom glider and course files, with their limits
- `src/workshop.js` - glider editor
- `src/course-editor.js`, `src/course-check.js` - course editor and Check Course
- `src/sprites.js` - drawing
- `src/net.js` - network races
- `src/relay-settings.js` - the relay server used when two computers cannot reach each other directly
- `src/audio.js`, `src/palette.js`, `src/peerjs.min.js` - unchanged from the original
