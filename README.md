# Snow Biz Tycoon

A first-person snow-removal tycoon for the browser, built for CrazyGames.
You start with a bent shovel in the town of Frostbrook. You clear driveways for
money, upgrade your gear, and grow into a business with a crew, a plow truck
and a snow-blower tractor.

## Run and build

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # outputs dist/ (relative paths, ready to zip and upload)
npm run preview  # serve the built dist/ locally
npm run build:artifact  # unbundled copy in artifact-dist/ (three.js + fonts from CDNs)
npm run build:crazygames  # one self-contained index.html, zipped into crazygames-upload/
```

## CrazyGames upload

`npm run build:crazygames` builds the whole game (code, CSS and fonts) into one
`index.html` and zips it to `crazygames-upload/snow-biz-tycoon.zip`. The zip
holds only that file. The only external request is the CrazyGames SDK script.

`crazygames-upload/` also holds everything else the submission form asks for:

| File | What it is |
| --- | --- |
| `snow-biz-tycoon.zip` | The game: a single `index.html` |
| `cover-landscape-1920x1080.png` | Landscape cover (16:9) |
| `cover-portrait-800x1200.png` | Portrait cover (2:3) |
| `cover-square-800x800.png` | Square cover (1:1) |
| `video-landscape-1920x1080.mp4` | Landscape preview video (16:9, about 19 s, no sound) |
| `video-portrait-1080x1620.mp4` | Portrait preview video (2:3, about 19 s, no sound) |
| `description-and-controls.md` | Description and controls text for the form |

In the submission's settings, set **Progress Save** to the **data module**.
Otherwise the SDK refuses `SDK.data` calls and the game falls back to
`localStorage`, and CrazyGames asks games not to rely on local saves.

### Covers and videos

The covers and the video footage are rendered from the running game. The page
clock is frozen and stepped exactly 1/30 s per frame, so the footage plays at
real speed (no fast-forward).

```bash
npm run dev                                          # keep it running
node scripts/capture/cover.cjs covers                # cover_landscape/portrait/square.png
node scripts/capture/render.cjs landscape frames-l   # 1920x1080 frames
node scripts/capture/render.cjs portrait frames-p    # 1080x1620 frames
scripts/capture/encode.sh covers frames-l frames-p crazygames-upload
```

`scripts/capture/director.js` stages the five scenes: shovel, blower, heat
blaster, plow truck and Snow Beast. It also stages the cover shot.

## CrazyGames SDK (v3)

`index.html` loads `https://sdk.crazygames.com/crazygames-sdk-v3.js`.
`src/sdk.js` wraps it, and the game still runs standalone when the SDK isn't
available.

- **Loading and gameplay events:** `loadingStart` and `loadingStop` run around
  boot. `gameplayStart` and `gameplayStop` follow pointer lock, pause and the
  shop.
- **`happytime`:** fires on big moments such as a new client or a rank-up.
- **Midgame ads:** only shown right after you finish a job yourself, never in
  the first 4 minutes, and at least about 3 minutes apart.
- **Rewarded ads:** always the player's choice. They offer ×2 earnings for 3
  minutes, or double the offline crew earnings.
- **Saves:** on CrazyGames, progress lives only in the SDK's data module
  (`SDK.data`), for guests and for logged-in players. `localStorage` is used
  only when the game runs without the SDK, or when the data module isn't
  enabled for the game. When a player logs in, the page reloads so their
  account's save is loaded.
- **Device:** touch controls follow `SDK.user.systemInfo.device.type`, not touch
  detection, so touchscreen laptops keep mouse and keyboard controls.
- **Audio:** muted during ads and whenever the SDK settings ask for it.

## Controls

**Keyboard and mouse:**

| Input | Action |
| --- | --- |
| WASD | Walk |
| Shift | Sprint |
| Space | Jump |
| Hold LMB | Push snow with the shovel (release to toss), or run the current tool |
| RMB | Throw a snowball |
| 1 / 2 / 3, or the mouse wheel | Shovel / blower / heat blaster |
| 4 / 5 | Call the plow truck / snow beast |
| E | Interact, enter or exit a vehicle (hold E to build a snowman) |
| Hold F | Answer nature's call |
| Tab | Open the shop |
| V | Vehicle camera |
| H | Horn |

**Touch:** a joystick on the left and drag to look. The buttons are USE,
❄ (snowball), E, 💧 (answer nature's call) and JUMP. Tap the hotbar to switch tools.

## Code layout

| File | What it holds |
| --- | --- |
| `src/main.js` | Boot, renderer, post-processing, main loop |
| `src/game.js` | Economy, upgrades, quests, ranks, ads, saving |
| `src/world.js` | Town layout |
| `src/snow.js` | Deformable snow heightfields |
| `src/sky.js` | Day/night sky and snowfall |
| `src/player.js` | First-person rig and tools |
| `src/vehicles.js` | Truck and tractor |
| `src/jobs.js` | Clients and jobs |
| `src/crew.js` | Hired crew AI |
| `src/npc.js` | Snowballs and pedestrians |
| `src/events.js` | Random events |
| `src/characters.js` | Characters |
| `src/gear.js` | Tool and vehicle models |
| `src/ui.js` and `src/style.css` | HUD and menus |
| `lab/chars.html` | Dev-only turntable for checking character models |
