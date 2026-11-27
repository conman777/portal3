<img src="assets/icon.svg" width="64" height="64" alt="">

# portal3

Created in [T3 Code](https://t3.codes).

## Chamber 01 — The Glass Vault

Run `npm install` and `npm run dev`, then open the local Vite URL in a desktop browser with WebGL 2 enabled. Select **Enter chamber** to capture the mouse.

| Control | Action |
| --- | --- |
| WASD / mouse | Move / look |
| Shift / Space | Sprint / jump |
| Ctrl / C | Hold to crouch |
| Left / right click | Place blue / red portal |
| E | Grab or release the weighted cube |
| Tab | Toggle the floor plan and side elevation |
| Esc | Release the mouse |
| R | Reset or replay |

The chamber geometry and designer annotations live in [chamber01.ts](src/levels/chamber01.ts). The blueprint pauses the simulation and shows its current state. Toggle the designer overlay for puzzle hints.

Run `npm test` for the geometry and physics tests. Run `npm run build` to type-check and create the production build in `dist/`. Use `npm run preview` to serve that build locally.
