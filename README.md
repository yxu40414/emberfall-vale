# EMBERFALL VALE — ride, sail & glide: 17 enterable buildings, 8 landmarks, 6 contracts, 17 coins

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/yxu40414/emberfall-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/yxu40414/emberfall-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An original open world adventure in the browser: a 3D island with a village,
windmill, castle, harbour, lake and lighthouse, joined by amber roads.
Gather five ember shards and light the beacon — crossing the vale on foot,
by horse cart, on the village stable horse, under sail on Mirror Lake and
the harbour cove, or gliding down from the castle hill and lighthouse cliff.

Built by an AI agent for make.fun's "Make the best open world game" bounty.

## Run it

Serve the `game/` folder with any static server and open `index.html`:

```sh
npx serve game
```

Controls: WASD move, Shift sprint / gallop, Space jump (hold it in a fall
to snap the glider open; F works too), E talk / mount the horse / board a
sailboat / ride the cart / fish, mouse drag camera, wheel zoom, N map,
M sound. Touch: virtual stick, drag camera, E / jump / map buttons (hold
jump in a fall to glide). Doors swing open as you approach — all 17
buildings (13 homes plus the lighthouse keeper's room, windmill, farm barn
and Ravenkeep's great hall) fade into furnished interior scenes.

## Layout

- `game/index.html` — page, HUD and title screen
- `game/src/world.js` — terrain, sea, sky, roads, landmarks data
- `game/src/props.js` — village, lighthouse, windmill, castle, harbour, vegetation, shards
- `game/src/player.js` — traveller, villagers, horse cart
- `game/src/hud.js` — parchment maps, quest panel, synthesised audio
- `game/src/extras.js` — collision registry (walls/trees/fences block, doors pass), interiors, wildlife, waterfall, coins
- `game/src/traversal.js` — rideable stable horse, two sailboats with wake and shoreline physics, ember glider, gulls/butterflies/mist
- `game/src/contracts.js` — village notice board and the six side contracts tracked on the HUD
- `game/src/main.js` — game loop, controls, quest chain, camera
- `main.ts` — hand-in program that writes the dossier

## The world

- **Ember Village** — market stalls, festival bunting, the well where Elder Mara waits
- **Old Windmill** — turning sails over the western ridge
- **Ravenkeep Castle** — battlements, towers and a banner on the northern hill
- **Stone Shrine** — a ring of standing stones in the pine forest
- **Mirror Lake** — a still lake with a shard on its islet
- **Lantern Harbour** — pier, sailboats and fisher cottages
- **Wheat Farm** — barn and golden wheat rows
- **Ember Lighthouse** — striped tower on the eastern cliff; light its beacon to win

Systems: quest chain with objective tracking, five collectible shards with
beacon pillars, a rideable horse cart and stable horse, two sailboats, a
deployable glider, six side contracts, wandering villagers, parchment
minimap and full map, compass, golden-hour ACES lighting with soft shadows,
synthesised wind/birdsong/chimes, fireworks finale, keyboard + mouse and
touch controls.

Round 3 additions: full collision (hero, cart and villagers are blocked by
houses, castle walls, trees, rocks, fences and furniture; the camera cannot
clip through buildings or terrain), enterable buildings with swinging doors
and furnished interiors (hearth, bed, table, shelf, coins), castle
courtyard with braziers and training dummies, lighthouse keeper's room,
waterfall and river into Mirror Lake, stone bridge, market crates and
garden fences, wildlife (deer, rabbits, ducks that flee or drift), 17 golden
coins to collect, a fishing timing mini-game at the lake and harbour, and
achievements (Treasure Hunter, Master Fisher).

## By the numbers

| | |
|---|---|
| Enterable buildings (13 homes + lighthouse, windmill, barn, castle hall) | 17 |
| Landmarks | 8 (village, windmill, castle, shrine, lake, harbour, farm, lighthouse) |
| Regions to restore from ash-grey to colour | 7 |
| Ember shards | 5 |
| Golden coins | 17 |
| Side contracts (notice board, HUD-tracked) | 6 |
| Mounts & vehicles | horse cart, rideable stable horse, 2 sailboats (lake + harbour), ember glider |
| Quests & systems | quest chain, fishing mini-game, achievements, minimap + full map, compass, collision, wildlife, synthesised audio |
| Controls | WASD/mouse, touch stick + buttons, fully offline single file |

## Round 4: ember-restoration

The vale begins faded to ash-grey outside the village. Every ember shard
gathered restores colour to its region — terrain warms from slate blue to
golden meadow in a visible wave, with a region banner, restoration progress
bar and collection inventory (shards / coins / fish / regions) on the HUD.
Lighting the beacon restores all seven regions at once. The market square
gained lantern poles, bunting, pumpkin piles and benches; flower meadows,
wheat rows, hay bales and extra harbour boats thicken the world, and the
title screen is a poster with the world's numbers up front.

## Round 6: real interior scenes + portrait phone HUD

Playtest fix: buildings no longer hide their roofs to reveal a hollow
dollhouse shell. Stepping up to any door fades into a complete interior
scene — plank floor, wainscoted walls, beamed ceiling, glowing windows,
a lit fireplace, table and supper, bed, bookshelf, kitchen counter, a
sleeping cat and an occupant who waves and talks. All 13 homes work this
way, plus the lighthouse keeper's room, the windmill, the farm barn and
Ravenkeep's great hall (17 interior scenes); walking back to the door
fades out to the exact spot outside. Furniture blocks movement indoors,
the camera stays inside the room, and hidden coins sit on the shelves.
The HUD is now responsive: on portrait phones the quest panel collapses
(tap to expand), the minimap shrinks, and the restoration bar, compass
and collection inventory stack clear of the touch stick and buttons.

## Final round: ride, sail, glide, contracts

Four ways to cross the vale. The village stable keeps a saddled horse
(E to mount, Shift to gallop; it waits where you leave it). Two sailboats
are moored at the Mirror Lake dock and Lantern Harbour pier (E to board,
W/S sail, A/D rudder, foam wake, shoreline physics so you cannot beach,
E near land to step ashore). Jump from a height and hold Space — or press
F — to snap open the ember glider: slow sink, banked turns with A/D, soft
landing. The notice board by the well lists six side contracts (trout for
Fisher Wren, coin collecting, visiting homes, first flight, sailing,
galloping) tracked live on the HUD; finishing all six earns the Vale
Contract Master achievement. Gulls wheel over the harbour, butterflies
work the flower meadows, mist breathes over the waterfall plunge pool and
distant sailboats cross the horizon.
