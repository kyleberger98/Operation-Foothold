# Gridline Command

A turn-based tactics game for the browser where you capture every enemy HQ. Low-poly 3D, seven factions, a 23-tech research tree, solo games against the AI and live online matches for up to four players.

**Play:** https://kyleberger98.github.io/Operation-Foothold/

The whole game is one file, `gridline-command.html`, built from the sources in `src/`. It also runs offline if you download it and open it in any modern browser.

## What's in it

- **Seven factions**, each with its own perk and a once-per-game commander power.
- **Zone of control:** a land unit that moves next to an enemy it can see must stop there, so a line of troops can screen the units behind it. Aircraft ignore it, and ships only stop next to enemy ships.
- Coastal cities build a **navy** of Patrol Boats, Landing Craft, Destroyers and Battleships. Landing Craft ferry land units across water.
- Seven **map types** (Classic, Highlands with mountain ridges and passes, Woodland with forest groves, River, Lakes, Inland Sea and Mirrored) and seven optional **modifiers** (No fog, Double income, No powers, Scarce stars, Fortress world, Barren land and Turn limit, which ends the game on score after 40 turns). Players start in a random corner, and skirmish maps are chosen so villages and resources split evenly between HQs.
- Contested **airdrops** land near the middle of the map from turn 10.
- A **campaign** where you conquer a random map of regions one battle at a time against three rival factions. Battles have their own objectives (conquest, raids, holding out, two-front fights and capital assaults), and a capital can only be attacked once you hold two regions next to it and it holds none of them. Rivals attack you at most once every four campaign turns, a won defence pushes on into the attacker's land, and a region surrounded by yours surrenders.
- **Buildings** on your own territory grow your economy. Farms, Lumber Camps and Quarries grow cities, and Ports, Factories and Markets pay stars every turn (Factories and Markets get more from neighbouring buildings).
- **Diplomacy** with every faction covers war, 10-turn peace treaties and alliances (shared sight, shared victory), plus star gifts and tribute. Computer rivals weigh offers by strength, threats and trust. A much stronger computer rival may mass troops on your border and then break a peace, and computer allies may leave an alliance. A shared victory counts as a full win only if you hold a third of the allies' cities or score. Online, other players answer your proposals.
- Every finished game earns XP toward 30 **Commander ranks**, which unlock board themes (Autumn, Desert, Winter, Tropical, Dusk, Ashlands), unit finishes and city flag emblems. They change looks only, never gameplay.
- **Two modes:** Conquest (capture every HQ) and Score attack (30 turns, highest score wins). Stalled conquest games end on score after a 10-turn warning.
- Five **difficulty levels** (Easy, Normal, Hard, Brutal, Crazy). Computer rivals play under the same fog of war as you.
- Every solo win is rated one to three **stars**, and each faction keeps its best **medal** per difficulty.
- **Pass & play** lets two to four people share one phone or computer, each with their own fog of war.
- Live **online** matches for up to four players, joined with an invite link. Dropped players keep their seat (the AI fills in until they rejoin), the host can resume a room after a reload, and players can send quick preset messages. Each player's rank and flag show in the lobby.
- A **guided first game:** your first Quick play is a short tutorial on a small map against one easy rival, and the first few games point out buildings, diplomacy and your commander power. The Field Manual (the ? button) is split into sections.
- **Settings** on the title screen for sound, music and effects levels, graphics (High or Low), camera follow and text size, kept on each device. Esc closes the open panel.
- **Accessibility:** a Text size setting (Normal, Large, Larger), faction symbols on unit and city labels so sides don't rely on colour alone, and support for the system reduce-motion setting (no camera follow, no pulsing).

## Install it on your phone

Gridline Command installs like an app, with its own home-screen icon, full-screen play and offline single-player:

- **Android (Chrome):** open the game and tap **Install app** on the title screen (or *Install app* in Chrome's menu).
- **iPhone / iPad (Safari):** open the game, tap **Share**, then **Add to Home Screen**.

Once installed it opens straight into the game and works without a connection (online matches still need the internet). Updates arrive automatically the next time you open it online. On a slow connection the installed game opens from its saved copy after 3 seconds and picks up the update the next time.

Phones with 2 GB of memory or less, or that draw the first game slowly, start on Low graphics (fewer trees, no shadows, 30 fps). Change it in the menu. If the browser limits the game to 30 fps (for example in low power mode), the game does not decide and checks again the next time it opens.

## Playing with friends

1. On the title screen tap **Online**, then **Host Operation**.
2. Tap **Copy invite link** (or **Share invite** on a phone) and send it to up to three friends.
3. The link opens the game with your room code filled in. They tap **Join**, you tap **Launch Operation**.

Everyone plays live, and the host's device runs the match, so the host keeps the game open until the end. Friends can also join by typing the 5-letter room code on the **Online** screen and tapping **Join**. If the host's game closes, the host taps **Resume room** on the title screen and guests reconnect on their own.

Tap **Alert me on my turn** in the lobby (or Turn alerts in Settings) to get a notification when your turn starts while the game is in the background. The game has no server, so an alert can only arrive while the game is still open; once the phone closes it, none can. On iPhone, add the game to your Home Screen first.

## Repository

| Path | What it is |
|---|---|
| `gridline-command.html` | The game, generated from `src/` by `npm run build`; do not edit it by hand |
| `src/` | The game's source: page, styles, inlined libraries and the game script in numbered files; see `src/README.md` |
| `tools/build.js` | Stitches `src/` into `gridline-command.html` (Node.js only, no dependencies) |
| `operation-foothold-final.html` | The old file name (the game used to be called Operation Foothold); forwards to the game so old links keep working |
| `index.html` | Forwards the short address (and invite links) to the game |
| `manifest.webmanifest`, `sw.js`, `icons/` | Make the game installable on phones and playable offline. Bump `VERSION` in `sw.js` with each release so the icons and manifest refresh |
| `icons/social-preview.jpg` | Board screenshot used in link previews for the game and multiplayer invites |
| `art/units/`, `art/env/` | Blender sources for the unit models and the terrain, resource and building models; see their READMEs |
| `tests/`, `package.json`, `.github/workflows/test.yml` | Automated tests, the build check and the balance simulator (not part of the published site) |

## Development / tests

The game's code lives in `src/` (see `src/README.md` for what is where). `gridline-command.html` is generated from it and committed, so GitHub Pages and downloaded copies need no build step. Edit `src/`, run `npm run build`, and commit both. `npm run build -- --check` fails if the committed file is out of date.

The tests drive the real game file in headless Chromium with [Playwright](https://playwright.dev). You need Node.js 20 or newer. The suite serves the game from a small local web server (`tests/tools/serve.js`), as the live site does, so reloads keep the browser's saved data.

```sh
npm install
npx playwright install chromium   # once; add --with-deps on a fresh Linux machine
npm test
```

`npm test` runs the whole suite in about two to three minutes and exits non-zero if anything fails. Run one file with `npm test -- rules`, or test another copy of the game with `GAME=/path/to/gridline-command.html npm test`. Traces and screenshots of failed tests go to `test-results/`.

| File | What it covers |
|---|---|
| `tests/smoke.spec.js` | Every board theme, a few AI turns, save and restore, Quick play, Low graphics, no page errors |
| `tests/saves.spec.js` | Loading a save from the current game and two older formats, an old save with Titans and missiles, Import Save, broken saves, guest saves |
| `tests/rules.spec.js` | Combat forecasts and counters, the tribute cooldown, undo, treaty borders, movement |
| `tests/multiplayer.spec.js` | Online play through a mock PeerJS relay: joining, moves syncing, the turn timer, quick messages, rejoining with a seat key, turn alerts |
| `tests/onboarding.spec.js` | The guided tutorial and the Field Manual |
| `tests/campaign.spec.js` | Campaign map generator invariants and starting a campaign battle |
| `tests/release.spec.js` | Invite previews and redirect links, app cache isolation, offline Quick play |
| `tests/layout.spec.js` | Phone layout at 360x740: no overlapping controls or clipped text |

The tests check rules rather than tuned numbers, so balance changes should not break them. When the save format changes on purpose, regenerate the current save fixture with `node tests/tools/make-save.js gridline-command.html tests/fixtures/save-current.json`, and keep the older fixtures.

GitHub Actions runs `npm run build -- --check` and `npm test` on every pull request and every push to `main`.

The balance simulator is separate and slow (a few minutes). It plays every faction against every other with the computer on both sides and prints each faction's win rate:

```sh
npm run sim -- 42          # 42 is the random seed
npm run sim -- 42 --games 6   # a quick partial run
```
