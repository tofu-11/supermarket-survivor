# Supermarket Survivor

Brotato-style 2D pixel top-down survivor, set in a supermarket. You are the night guard; the produce comes alive.

- Stack: Phaser 4 (4.2.1) + TypeScript + Vite. All art is drawn procedurally on canvases (no asset files).
- Live: https://tofu-11.github.io/supermarket-survivor/
- Run locally: `npm i && npm run dev`. Build for Pages: `npm run build` (outputs to `docs/`, Pages serves main:/docs).
- Profiles (gender, uniform color, hat) are static seeds plus browser localStorage for now (`src/profiles.ts`). MS SQL Server integration comes later and will replace that module.
- Test shortcuts: `?start=6` (start at minute 6), `?buffs=2` (queue buff choices), `?heal=1` (early health pickup), `?give=grenade,molotov` (start with weapons: baton, shotgun, knives, sword, grenade, molotov, pan).

## Mechanics
Auto-fire at nearest enemy, WASD/arrows to move, SPACE dash, P or Esc to pause, M to mute. 8 weapons (pistol, baton, shotgun, knives, sword, grenades, molotovs, frying pans), buffs per weapon. Procedural WebAudio sound and music, no audio files.
