# What changed, and why

This compares the test version with the game at hangglide.jameskeller.ca, as saved in December 2026. The README explains how to run it.

## Since the first test version

If you have already read about the paraglider, stall, units and Set Speed changes (sections 1 to 4), these are new:

- The name is now **XC Sky Race**, the picture fills the window and there is a **FULL SCREEN** button (or press **F**).
- Four new courses: section 5.
- A virtual pilot to race against: section 6.
- Custom gliders and custom courses, made on a separate Workshop page: sections 7 and 8.

## In short

1. You can fly a paraglider as well as a hang glider.
2. Each wing has its own flight physics. **The hang glider's stall has changed too.**
3. Speeds can be shown in MPH or KM/H.
4. There is an optional Set Speed control mode, where the speed holds when you let go of the key.
5. There are four longer courses besides the original desert series.
6. You can race a virtual pilot.
7. You can create gliders and courses, and share them as files.

The original desert series, difficulty levels and sounds are the same as before.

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

## 5. New courses

Choose **COURSE** on the main menu, or use the **COURSES** button. The original series is still there as Desert Race. The others are single courses:

| Course | Route | What it is like |
|---|---|---|
| Desert Distance | 9000 straight out to goal | Four ridges, with thermals further apart |
| Lake Crossing | 8000 straight out to goal | A lake 800 wide, with no lift over the water |
| Alpine Ridge | About 4000 out and back | High launch, two ridges taller than usual, plenty of thermals |
| Alpine Grand Tour | 10000 straight out to goal | High launch, five ridges and a lake 900 wide |

- Ridges appear at a random place within a set range, so no two flights are the same.
- "LAKE AHEAD" appears before the water, and there is always one dependable thermal in the last 500 or so before it.
- Landing in the lake ends the flight.
- Wind is limited on these courses, so the lakes can always be crossed.

## 6. Virtual pilot

Choose **1P VS PILOT** on the menu, and Club, Sport or Comp on the **PILOT** row.

- It flies the same wing as you, under the same physics.
- It knows no more about thermals than you do. It goes by what can be seen on screen, and has to find the lift by flying into it.
- It is not perfect. On Lake Crossing at Medium difficulty the three levels finish roughly 30%, 50% and 55% of the time.
- The first across the line wins. If nobody finishes, the longest distance wins.
- If you land first, SPACE skips to the result.

## 7. Custom gliders

The **GLIDERS** button lists every glider and links to the Workshop. There you enter a glider's real figures: stall, trim, best glide and top speed, best glide ratio, and sink at top speed. The page draws its speed polar beside a built-in wing. **Add to Game** puts it in your own game, and **Save File** makes a small file other pilots can import.

The full polar applies with Set Speed controls. Classic controls use a simpler rule for sink in a dive.

## 8. Custom courses

The **COURSES** button works the same way. The course editor in the Workshop has:

- A side view of the whole course, where ridges, lakes, towns and the goal can be dragged about, and a preview drawn as in the game
- Settings for scenery, route, distance, launch height, wind, thermals, storms and dust devils
- Checks for things that would not work, such as a lake too wide to glide across
- **Check Course**, where the three virtual pilots each fly the course 100 times and you see how many finish and where the others came down

Thermals stay random on purpose, so a course cannot be learned by heart.

Custom gliders and courses are stored in the browser that made them. Nothing is sent anywhere unless you save a file and share it, or host a network race on a custom course.

## 9. Two-player races

- Every race between two players now has a winner, and the result stays on screen until the next race. Before, nobody was named if neither player finished.
- First across the line wins. If nobody finishes, the longest distance wins, as against the virtual pilot.
- In a network race each player sees YOU WIN or YOU LOSE. In a series, the races won are counted.
- In a network race, both players press **SPACE** when they are ready: before each launch, and to move on from each result. When one is ready, the other hears a chime and sees OTHER PILOT IS READY. Before, only the host could start, and the joining player had no way to say they were ready.
- While the players wait there is a message window at the bottom of the screen. **ENTER** starts and sends a message, and **ESC** leaves the window. Starting to write takes back your READY, so nobody is launched halfway through a sentence. Messages go straight to the other player and are not kept.
- Pausing a network race now pauses it for both players, and either can resume. Before, only your own game stopped while the other player flew on.
- Results of a network series no longer move on by themselves after 8 seconds.
- Thermals are sent 5 times a second instead of 15, to save data on the relay. The other player's game moves them in between.
- The host's course, difficulty and vario setting apply to both players. Each player chooses their own glider and control mode.

## Where to look in the code

| File | What changed |
|---|---|
| `src/levels.js` | `WINGS` table, `getPolarSink`, the new `COURSES` list, lakes and wind limits |
| `src/game.js` | Wing, units and control settings; `updateSetSpeed`; flight code in `updateHumanRacer`; lakes; racing the pilot; glider and course lists (`createLibrary`); `flyCourse`, used by Check Course; READY and messages in network races (`setReady`, `receiveChat`) |
| `src/pilot.js` | New: the virtual pilot |
| `src/gliders.js`, `src/courses.js` | New: file formats, limits and storage for custom gliders and courses |
| `src/workshop.js`, `src/course-editor.js`, `src/course-check.js` | New: the Workshop page |
| `src/sprites.js` | Paraglider drawings, valley and alpine scenery, lakes and towns |
| `index.html`, `style.css` | New buttons, dialogs and guide sections; bigger picture |
| `workshop.html`, `workshop.css` | New: the Workshop page |
| `src/net.js`, `src/relay-settings.js` | A relay server of your own can be set, and a failed connection now says why |
| `src/audio.js`, `src/palette.js`, `src/peerjs.min.js` | Nothing |

Network messages now include each player's wing and the course. If the host picks a custom course, it is sent to the other player. A custom glider is not sent: the other player sees it as an ordinary hang glider or paraglider. Both players must run this same version: with an older one on either side, the race cannot start.

## Not tested yet

- Touch controls on a phone or tablet

Network races have worked between two homes, using a relay server. The new race results, READY, message window and shared pause have only been tested on one computer, over a simulated link.

The two-player modes on one computer have only been checked for errors, not played properly.

## Feedback wanted

- Does each wing feel right to fly?
- Is the hang glider's higher stall speed an improvement?
- Is Set Speed worth keeping, and should Classic stay the default?
- Is the virtual pilot a good match at each level?
- Are the longer courses fun, or too long?
- What do you think of the name?
