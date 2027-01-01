// Garden house behind the garage: design study in low res. Metres; +x = away from the garage, -z = away from the garden.
// Seen from the garden (looking at the glass front) the garage is on the left.
import * as THREE from 'three';

export const GH = {
  x0: 11.03, length: 6.7,        // from the garage rear wall to the ivy (measured on a garden photo: 6.5 to 7 m); inside 6.3
  z0: -5.90, width: 4.46,        // same width as the garage rear; inside 4.06
  wall: 0.2, height: 2.95,       // insulated walls; total height above ground level
  beam: 0.28, floor: 0.05,
  blades: 15, bladeWidth: 0.228, // per half
  stripFrom: 1.75,               // optional glass strip in the rear and end wall, just above the garden fence
  panels: 6,
};

export function createGardenHouse({ box, wall, M, C, colliders, group, ground }) {
  const root = new THREE.Group(); group.add(root);
  const g = GH, t = g.wall, x0 = g.x0, x1 = x0 + g.length, z0 = g.z0, z1 = z0 + g.width;
  const ix0 = x0 + t, ix1 = x1 - t, iz0 = z0 + t, iz1 = z1 - t, mid = (ix0 + ix1) / 2, half = (ix1 - ix0) / 2;
  const top = ground + g.height, under = top - g.beam, fl = ground + g.floor;
  const dark = C(0x383e42, 0.5, 0.2), blade = C(0x454c51, 0.45, 0.25), inside = C(0xe4ded3, 0.9), floor = C(0xb9b3a8, 0.7), firstCollider = colliders.length;
  const b = (ax0, ax1, y0, y1, az0, az1, mat, opt = {}) => box(ax0, ax1, y0, y1, az0, az1, mat, -1, { parent: root, ...opt });

  // insulated shell: cladding outside, light lining inside. The double garage door stays as an inside door.
  b(x0, x1, ground, fl, z0, z1, floor, { cast: false });
  // The rear and end wall exist twice: closed to the roof, or closed to stripFrom with glass above.
  const L = 0.015, doorA = -4.73, doorB = -2.81, closed = new THREE.Group(), strip = new THREE.Group(), sill = ground + g.stripFrom; root.add(closed, strip);
  for (const [parent, y1] of [[closed, under], [strip, sill - 0.04]]) {
    b(x0, x1, fl, y1, z0, z0 + t, M.cladding, { parent, collide: parent === closed }); b(x1 - t, x1, fl, y1, z0 + t, z1, M.cladding, { parent, collide: parent === closed });
    b(ix0, ix1, fl, y1, iz0, iz0 + L, inside, { parent }); b(ix1 - L, ix1, fl, y1, iz0, iz1, inside, { parent });
  }
  const pz = z0 + t / 2, px = x1 - t / 2, post = 0.05, bars = 4;
  b(x0, x1, sill - 0.04, sill, z0, z0 + t, dark, { parent: strip }); b(x1 - t, x1, sill - 0.04, sill, z0 + t, z1, dark, { parent: strip });
  b(ix0, px, sill, under, pz - 0.01, pz + 0.01, M.glass, { parent: strip, cast: false }); b(px - 0.01, px + 0.01, sill, under, pz, z1 - t, M.glass, { parent: strip, cast: false });
  for (let i = 0; i <= bars; i++) { const x = ix0 + (px - ix0 - post) * i / bars; b(x, x + post, sill, under, pz - 0.04, pz + 0.04, dark, { parent: strip }); }
  b(px - 0.04, px + 0.04, sill, under, (pz + z1 - t) / 2 - post / 2, (pz + z1 - t) / 2 + post / 2, dark, { parent: strip }); b(x1 - t, x1, sill, under, z1 - t, z1, dark, { parent: strip });
  for (const [a, c, lo] of [[z0 + t, doorA, fl], [doorB, z1, fl], [doorA, doorB, ground + 2.3]]) b(x0, ix0, lo, under, a, c, inside, { collide: lo === fl });

  // ring beam; the front one carries the roof without a post
  for (const [a, c, d, e] of [[x0 + 0.08, x1, z0, z0 + t], [x0 + 0.08, x1, z1 - t, z1], [x0 + 0.08, ix0, iz0, iz1], [ix1, x1, iz0, iz1]]) b(a, c, under, top, d, e, dark);

  // roof 1: two halves of louvres, parallel to the garage rear wall, that tilt and then slide to the ends
  const louvres = new THREE.Group(), slide = new THREE.Group(); root.add(louvres, slide);
  const pitch = half / g.blades, sets = [[], []], bladeGeo = new THREE.BoxGeometry(g.bladeWidth, 0.04, iz1 - iz0);
  for (const s of [0, 1]) for (let i = 0; i < g.blades; i++) {
    const m = new THREE.Mesh(bladeGeo, blade); m.castShadow = m.receiveShadow = true; m.position.set(0, top - 0.14, (iz0 + iz1) / 2); louvres.add(m); sets[s].push(m);
  }
  // roof 2: two insulated panels on two tracks; one slides over the other
  const panels = [0, 1].map(s => { const m = new THREE.Mesh(new THREE.BoxGeometry(half + 0.02, 0.1, iz1 - iz0), [blade, blade, dark, inside, blade, blade]);
    m.castShadow = m.receiveShadow = true; m.position.set(0, top - (s ? 0.19 : 0.07), (iz0 + iz1) / 2); slide.add(m); return m; });

  // glass front: six panels on three tracks, three to each side
  const pw = (ix1 - ix0) / g.panels, glass = [];
  for (let i = 0; i < g.panels; i++) {
    const p = new THREE.Group(), h = under - fl, f = 0.045, put = (w, hh, x, y, mat, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat); m.position.set(x, y, 0); m.castShadow = mat !== M.glass; p.add(m); };
    put(pw, f, 0, f / 2, dark, 0.04); put(pw, f, 0, h - f / 2, dark, 0.04); put(f, h, -pw / 2 + f / 2, h / 2, dark, 0.04); put(f, h, pw / 2 - f / 2, h / 2, dark, 0.04); put(pw - 2 * f, h - 2 * f, 0, h / 2, M.glass, 0.02);
    const left = i < 3, k = left ? i : g.panels - 1 - i;    // k = 0 at the end, 2 in the middle
    p.position.set(0, fl, z1 - 0.045 - k * 0.055); root.add(p);
    const c = { x0: 0, x1: 0, z0: p.position.z - 0.02, z1: p.position.z + 0.02, y0: fl, y1: under, lvl: -1 }; colliders.push(c);
    glass.push({ p, c, left, k });
  }

  // large furniture only: an L-shaped lounge at the far end
  const seat = C(0x8b8375, 0.95), sofa = (a, c, d, e, h) => b(a, c, fl, fl + h, d, e, seat, { collide: true });
  sofa(ix1 - 0.95, ix1 - 0.05, iz0 + 0.05, iz0 + 2.9, 0.42); sofa(ix1 - 0.3, ix1 - 0.05, iz0 + 0.05, iz0 + 2.9, 0.78);
  sofa(ix1 - 2.6, ix1 - 0.95, iz0 + 0.05, iz0 + 0.95, 0.42); sofa(ix1 - 2.6, ix1 - 0.3, iz0 + 0.05, iz0 + 0.3, 0.78);

  const own = colliders.slice(firstCollider).map(c => ({ c, y0: c.y0, y1: c.y1 }));
  const state = { visible: true, strip: true, roof: 'louvres', left: 0, right: 0, glass: 0 };
  function apply() {
    root.visible = state.visible; closed.visible = !state.strip; strip.visible = state.strip;
    for (const { c, y0, y1 } of own) { c.y0 = state.visible ? y0 : -99; c.y1 = state.visible ? y1 : -98; }
    louvres.visible = state.roof === 'louvres'; slide.visible = !louvres.visible;
    sets.forEach((set, s) => { const v = s ? state.right : state.left, tilt = Math.min(1, v / 0.3) * Math.PI / 2, pack = Math.max(0, (v - 0.3) / 0.7);
      set.forEach((m, i) => { const open = 0.03 + i * 0.05, closed = (i + 0.5) * pitch, d = closed + (open - closed) * pack; m.position.x = s ? ix1 - d : ix0 + d; m.rotation.z = s ? -tilt : tilt; }); });
    const r = Math.min(state.right, 1 - state.left);        // the panels share one free half
    panels[0].position.x = ix0 + half / 2 + state.left * half; panels[1].position.x = ix1 - half / 2 - r * half;
    for (const { p, c, left, k } of glass) { const d = (k * (1 - state.glass) + 0.5) * pw; p.position.x = left ? ix0 + d : ix1 - d; c.x0 = p.position.x - pw / 2; c.x1 = p.position.x + pw / 2; }
  }
  apply();
  return { state, apply, root, centre: new THREE.Vector3(mid, ground + 1.3, (z0 + z1) / 2) };
}
