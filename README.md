# Hang Glider - test version

A modified version of the Hang Glider browser game, for review. Not final.

## How to try it

The game has to be served by a small web server. Opening `index.html` by double-clicking will not work, because browsers block JavaScript modules loaded straight from disk.

1. Click **Code > Download ZIP** and unzip it (or clone the repository).
2. Open a terminal in the folder that contains `index.html`.
3. With Python installed, run `python -m http.server 8000` (`python3` on a Mac).
4. Open http://localhost:8000 in a browser.

## What changed from the original

- **Wing choice:** hang glider or paraglider, from a button in the top bar. The choice locks at launch.
- **Flight physics:** each wing has its own glide ratio, speeds and stall behaviour.

| | Hang glider | Paraglider |
|---|---|---|
| Best glide | 12:1 | 10:1 |
| Top speed | 49 mph | 33 mph |
| Stall speed | 18 mph | 15 mph |
| Stall recovery | 1.0 s | 1.5 s |
| Thermal climb | standard | 10% better |

- **Speed units:** MPH or KM/H, from a button in the top bar.
- **Controls:** Classic (as before) or Set Speed, chosen in the menu or with C on the menu screen. In Set Speed, Up/Down change the speed and it holds when released; T returns to trim. Turning in a thermal also returns to trim.
- **Paraglider artwork** for both graphics styles.

Two-player modes have not been tested with these changes yet.

## Files

- `index.html`, `style.css` - the page
- `src/game.js` - main game
- `src/levels.js` - courses, wind and the wing settings (`WINGS`)
- `src/sprites.js` - drawing
- `src/audio.js`, `src/net.js`, `src/palette.js`, `src/peerjs.min.js` - unchanged