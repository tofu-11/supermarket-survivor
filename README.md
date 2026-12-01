# Supermarket Survivor

Brotato-style 2D pixel top-down survivor, set in a supermarket. You are the night guard; the produce comes alive.

- Stack: Phaser 4 (4.2.1) + TypeScript + Vite. All art is drawn procedurally on canvases (no asset files).
- Live: https://tofu-11.github.io/supermarket-survivor/
- Run locally: `npm i && npm run dev`. Build for Pages: `npm run build` (outputs to `docs/`, Pages serves main:/docs).
- Profiles (gender, uniform color, hat) are static seeds plus browser localStorage for now (`src/profiles.ts`). MS SQL Server integration comes later and will replace that module.
- Test shortcuts: `?start=6` starts at minute 6, `?buffs=2` queues buff choices, `?heal=1` spawns a health pickup early.

## Mechanics
Auto-fire at nearest enemy, WASD/arrows to move, SPACE dash. Enemy tiers I-V with time-based spawn weights; peso pickups (tiers 1/5/10/20) scattered around; buff choice every 10, 15, 20... pesos (new weapon or upgrade), lasting the run only.
