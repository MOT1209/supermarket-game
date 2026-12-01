# FRESH MART v2.0

A complete 3D supermarket simulator built with **Three.js + Vite**. All geometry, textures, characters and sound effects are generated procedurally — no external art or audio assets.

## Run

```bash
npm install
npm run dev
```

Open the URL printed by Vite (default `http://localhost:5173`).

Production build:

```bash
npm run build
npm run preview
```

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrows | Move |
| Shift | Sprint |
| Mouse | Look around |
| E | Interact (pick up box, stock shelf, checkout, terminal, dumpster, catch shoplifter, mop spill) |
| Q | Drop the box you are carrying |
| M | Toggle the minimap |
| Esc | Pause / settings |

On phones and tablets the game shows touch controls instead: a joystick on the left (push to the edge to run), drag on the right to look, and **E / Q / 🗺 / ⏸** buttons.

## Gameplay loop

1. Pick up delivery boxes outside (glowing beacon marks new deliveries).
2. Carry a box to a shelf with the matching product and press **E** to restock. Cold products (milk, water, cheese, juice) spoil on a regular shelf, so keep them in a fridge.
3. Empty boxes become flattened trash — carry them to the dumpster for a recycling bonus.
4. Customers take items and queue at the register. Press **E** at the register to check out before their patience bar runs out:
   - **Card:** enter the exact total.
   - **Cash:** click bill/coin denominations to give exact change.
5. Use the **Store Terminal** to order stock, set your price markup, buy licenses, build shelves/fridges, expand the store, hire staff and rename the store sign.
6. The day runs 8:00 AM → 9:00 PM. At closing, review the daily report and start the next day with fresh prices and deliveries.

### Reputation, goals and events

- **Reputation (⭐ 0–100)** goes up with happy customers, completed goals, caught shoplifters and cleaned spills, and goes down when customers leave angry. Higher reputation brings more shoppers.
- **Pricing:** a higher markup earns more per item but brings fewer shoppers (the Pricing tab shows the expected traffic).
- **Daily goals:** three goals each day (serve, earn, stock, recycle) pay a cash bonus.
- **Events:** shoplifters run for the door (catch them with **E**), wet-floor spills appear (mop with **E**), and some days the supplier runs a 30% sale.

### Settings

Progress auto-saves to `localStorage`. The pause menu lets you switch language (**English / العربية**, with right-to-left layout), adjust mouse sensitivity, music and sound-effect volume, pick a graphics quality (Low / Medium / High), show an FPS counter or the minimap, save manually, or reset progress. The language defaults to the browser's language. If the game lags, try **Low** quality first: it turns off shadows and renders at 1× pixel ratio.

## Project structure

```text
src/
  main.js                 bootstrap
  style.css               HUD + overlays
  core/                   Game loop, input, touch controls, audio/music, quality, save system
  world/                  Store world, lighting, shelf factory
  entities/               Player, customer AI/model, staff
  systems/                Interaction, delivery, checkout, economy, reputation,
                          objectives, events (spills), freshness (spoilage)
  ui/                     HUD/terminal/pause/checkout/summary UI, minimap
  i18n/                   Translation helper + English and Arabic strings
  data/                   Products, licenses, layout constants
  utils/                  Math, canvas textures, mesh helpers
```
