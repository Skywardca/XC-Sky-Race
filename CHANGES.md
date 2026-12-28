# What changed, and why

This compares the test version with the game at hangglide.jameskeller.ca, as saved in December 2026. The README explains how to run it.

## In short

1. You can fly a paraglider as well as a hang glider.
2. Each wing has its own flight physics. **The hang glider's stall has changed too.**
3. Speeds can be shown in MPH or KM/H.
4. There is an optional Set Speed control mode, where the speed holds when you let go of the key.

Courses, wind, difficulty levels and sound are the same as before.

## 1. Paraglider

- The **WING** button in the top bar switches between the two wings. The choice is remembered.
- The wing locks at launch. Changing it mid-flight shows a "NEXT LAUNCH" message and takes effect on the next launch.
- There is new paraglider artwork for the modern and retro graphics, including crash wreckage.
- In a network race, each player chooses their own wing and sees the other player's. When two players fly at the same time on one computer, the WING button sets the wing for both. When they take turns, it can be changed before each launch.

## 2. Flight physics

| | Original hang glider | Hang glider now | Paraglider |
|---|---|---|---|
| Trim (hands-off) speed | 25 mph | 25 mph | 19 mph |
| Best glide in still air | 12:1 | 12:1 | 10:1 |
| Top speed | 49 mph | 49 mph | 33 mph |
| Stall speed | 11 mph | **18 mph** | 15 mph |
| Trim to stall, holding flare | about 2.5 s | about 2.5 s | about 2.5 s |
| Stall recovery | 1.0 s | 1.0 s | 1.5 s |
| Sink rate in a stall | 28 | **13.7** | 18 |
| Climb in thermals | standard | standard | 10% better |

Why these numbers:

- The stall speeds were raised to more realistic values.
- The paraglider is slower, so a headwind costs it more groundspeed. In return it sinks more gently at trim and climbs better.
- The hang glider is meant to lose about half as much height in a stall as the paraglider. In testing it lost 13.5 against 26.7 (game units).

All of these values are in `WINGS` at the top of `src/levels.js`, so they are easy to adjust. A course's `baseSink` value no longer affects flight, because each wing's sink rate now comes from its trim speed and glide ratio.

## 3. MPH or KM/H

A button in the top bar changes the units on the display. The game still calculates everything in MPH, so flight is not affected. To make room, `ELAPSED:` became `TIME:` and some display items moved.

## 4. Set Speed controls

Choose **CONTROLS** on the main menu, or press **C** there. **Classic** is the default and works as before: the speed returns to trim when you let go. Set Speed is closer to flying a real wing:

- Tap Down or Up to fly 1 mph faster or slower. Hold the key to keep changing. The speed then stays where you leave it.
- Press **T**, or Up and Down together, to return to trim. In two-player games on one computer, player 2 uses W and S together.
- Turning inside a thermal returns the wing to trim. Flying straight through one does not.
- Sink depends on airspeed, using a simple speed polar for each wing (`getPolarSink` in `src/levels.js`).
- Slowing down from a fast glide gains some height, and speeding up costs some.
- You can stall by accident if you slow down too much. That is deliberate, because real wings do it too.

## Where to look in the code

| File | What changed |
|---|---|
| `src/levels.js` | New `WINGS` table and `getPolarSink` |
| `src/game.js` | Wing, units and control settings; `updateSetSpeed`, `tapSetSpeed` and `returnToTrim`; flight code in `updateHumanRacer`; display and menu |
| `src/sprites.js` | Paraglider drawings; `drawGlider` and `drawWreckage` now take a `wing` argument |
| `index.html` | New buttons and guide sections |
| `style.css` | Smaller toolbar buttons, so they fit on one line |
| `src/net.js`, `src/audio.js`, `src/palette.js`, `src/peerjs.min.js` | Nothing |

Network messages now include each player's wing, in a field called `w`. Both players should run this version, because the original has different flight physics and does not know about the paraglider.

## Not tested yet

- Network races with these changes
- The two-player modes on one computer
- Touch controls on a phone or tablet

## Feedback wanted

- Does each wing feel right to fly?
- Is the hang glider's higher stall speed an improvement?
- Is Set Speed worth keeping, and should Classic stay the default?
- Any ideas for a new name, now that it isn't only about hang gliders?
