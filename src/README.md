# Game sources

The published game is one file, `gridline-command.html` at the top of the repository. It is generated from the files in this folder by `tools/build.js`. Do not edit `gridline-command.html` by hand: edit the files here, run `npm run build`, and commit both.

```sh
npm run build              # rebuild gridline-command.html from src/
npm run build -- --check   # fail if gridline-command.html is out of date (CI runs this)
```

The build only pastes files together. In `src/index.html`, a line that holds only `<!-- @include path -->` is replaced by that file (a path relative to `src/`), or by every matching file in name order for a `*`. Nothing is minified, wrapped or rewritten, and nothing in `src/` is loaded at runtime.

## What lives where

| Path | What it is |
|---|---|
| `index.html` | The page: head, the HTML of every screen and panel, the include markers, and the small error-notice script at the end |
| `style/*.css` | The stylesheet, in one `<style>`: `01-hud` (board, top bar, dock, cards, coach), `02-menus` (title screen, profile, campaign map, tech panel, rewards), `03-overlays-online` (end screen, Field Manual, text size, multiplayer) |
| `vendor/three.r128.min.js` | three.js r128, inlined untouched |
| `vendor/peerjs.min.js` | PeerJS 1.5.5, inlined untouched |
| `game/*.js` | The game script, in load order |

The game script files, all pasted into one classic `<script>`:

| File | What it holds |
|---|---|
| `01-state-data.js` | Start-up check, board state, factions, commander powers, AI levels, map types, unit stats, cities |
| `02-techs-ranks.js` | Tech tree, medals, Commander ranks, unit finishes, end-screen result panel |
| `03-mapgen.js` | Map generation and fairness checks, income |
| `04-buildings-turns.js` | Buildings, navy launch and boarding, turn notices, pass-and-play hand-off, airdrops |
| `05-sound-combat.js` | Synthesized sound effects, city rewards, veterans, combat, forecasts, zone of control, capture, surrender |
| `06-diplomacy.js` | Treaties, offers and the computer's diplomacy |
| `07-ai.js` | Enemy turn speed and the computer player |
| `08-scene.js` | three.js scene, sea, camera, materials, weather, board themes, fog of war |
| `09-env-models.js` | Blender scenery and building models (data written by `art/env/integrate_env.py`) |
| `10-board.js` | Resource and building meshes, city labels, the static board, flags |
| `11-unit-models.js` | Blender unit models (data written by `art/units/integrate.py`) |
| `12-units-fx.js` | Unit labels, unit mesh sync, highlights, combat effects |
| `13-render-picking.js` | Render loop and picking what is under the pointer |
| `14-hud-tech.js` | HUD refresh and the tech panel |
| `15-saves.js` | Save, load, export and import |
| `16-setup-campaign.js` | Title screen and Custom setup, the campaign, launching games, pass-and-play setup |
| `17-toasts-coach.js` | Toasts, one-time tips, the first-game coach and coach hints, icons |
| `18-panels.js` | City reward choice, profile thumbnails, the selection card, the army list |
| `19-dipscreen-settings.js` | Diplomacy screen, sound and music, text size, keyboard shortcuts, end of game |
| `20-manual.js` | Field Manual |
| `21-actions.js` | Overview of online play, room codes, the single entry point for actions, undo, executing actions |
| `22-online.js` | Online play: the `NET` object, state sync to guests, emotes, lobby, invites, rejoin |
| `23-boot.js` | Starting a new game, the offline cache and install button, first frame |

The files share top-level names, exactly as in one script, so order matters: a file can use what earlier files define at load time, and anything at all from inside functions that run later. Keep each file boundary between complete top-level statements, and number a new file to sit where its code should run. Every `.js` and `.css` file under `src/` must be included, or the build stops with an error.
