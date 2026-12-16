# nunocgoncalves.com

Nuno Gonçalves's personal site, as a small first-person game. You wake by a lake at dawn beside a
Cessna that cannot fly yet, find the things that matter to him standing in the water, and fly out.

Built with Vite, TypeScript and Three.js. Every model is built in code and every sound is
synthesised, so the site ships no model, texture or audio files.

```sh
pnpm install
pnpm dev      # local dev server
pnpm build    # typecheck, then build the static site into dist/
```

- `src/models/` holds the models. `api.ts` is the contract between each model and the game, and
  `/viewer.html?model=piano` shows one model on its own in the dev server.
- `src/places/` holds what you can do at each one.
- `src/world/` holds the sky, the water, the land and the circuit.

## Track data

The circuit is Spa-Francorchamps. `src/data/spa.csv` is the centre line and track widths from the
[TUMFTM racetrack-database](https://github.com/TUMFTM/racetrack-database), which is licensed under
LGPL-3.0 and derived from OpenStreetMap data (© OpenStreetMap contributors, ODbL).
