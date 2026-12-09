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
```

To upload to CrazyGames, zip the **contents** of `dist/` (with `index.html` at
the root of the zip).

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
- **Saves:** written to `SDK.data` and also to `localStorage`.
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
BALL, E, PEE and JUMP. Tap the hotbar to switch tools.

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
