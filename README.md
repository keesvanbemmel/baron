# Baron — 3D model of bouwnr. 14 (type C3, Willemsbuiten Tilburg)

**Live:** https://keesvanbemmel.github.io/baron/ (works on phones too)

Or open `index.html` locally in Chrome, Edge, Firefox or Safari. It is one self-contained file and works offline.

- **Overview**: drag to rotate, right-drag to pan, scroll to zoom. Use Ground / First / Attic to cut the house open per floor.
- **Walk through**: W A S D to walk, mouse to look, Shift to walk faster, Esc to release the mouse. Walk into the stairs to go up or down. Click the minimap to jump somewhere.
- **On a phone/tablet**: one finger rotates and two fingers zoom in the overview. In walk-through, use the stick bottom-left to walk (push it far to go faster) and drag anywhere else to look around.

- **Time of day**: the slider and date move the sun to its real position for Tilburg (Dutch clock time, summer time included); see `src/sun.js`. The house points 10° east of north, measured from the satellite view.
- **Realistic graphics** (checkbox, off by default, remembered per browser): surface relief, HDR sky, ambient occlusion, soft shadows, floor reflections, fire, smoke, dust, sun shafts, motion blur and colour grading. Phones get a lighter version. The code is in `src/realism.js`.

Sources: drawing VK-16 (floor plans and elevations, scale 1:50) and MMW-14e (plot, 1:100). 1 unit = 1 m.

To rebuild after editing `src/main.js`: `npm install`, then `node build.mjs`.
