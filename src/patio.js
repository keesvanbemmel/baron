// The patio behind the garage as it is now: outdoor kitchen under a pergola, long table, two planters on wheels.
// Positions and sizes measured on a garden photo (60 cm tiles as scale), accurate to about 10-15 cm. Metres, same axes as main.js.
import * as THREE from 'three';

export function createPatio({ box, M, C, colliders, group, ground }) {
  const root = new THREE.Group(); group.add(root);
  const g = ground + 0.04, b = (x0, x1, y0, y1, z0, z1, mat, opt = {}) => box(x0, x1, g + y0, g + y1, z0, z1, mat, -1, { parent: root, ...opt });
  const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, g + y, z); m.castShadow = m.receiveShadow = true; root.add(m); return m; };
  const block = (x0, x1, z0, z1, h) => colliders.push({ x0, x1, z0, z1, y0: ground, y1: ground + h, lvl: -1 });
  const wood = C(0x8b7d6c, 0.9), post = C(0x83786a, 0.9), plaster = C(0xb7b7b2, 0.9), dark = C(0x24272a, 0.8), rust = C(0x6e3a28, 0.9), leaf = C(0x3d5c35, 1);

  // outdoor kitchen: plastered blocks with open shelves, covered barbecue
  const k0 = 16.95, k1 = 17.68, kz0 = -5.6, kz1 = -1.38;
  b(k0, k1, 0.87, 0.95, kz0, kz1, plaster); b(k1 - 0.06, k1, 0, 0.87, kz0, kz1, plaster);
  for (let i = 0; i < 8; i++) { const z = kz0 + (kz1 - kz0 - 0.08) * i / 7; b(k0, k1 - 0.06, 0, 0.87, z, z + 0.08, plaster); }
  b(k0 + 0.02, k1 - 0.06, 0.42, 0.48, kz0 + 0.08, -3.3, plaster);
  b(k0 - 0.02, k1 - 0.04, 0.6, 1.0, -3.55, -2.0, dark); b(k0 + 0.18, k1 - 0.04, 1.0, 1.24, -3.45, -2.1, dark);
  block(k0, k1, kz0, kz1, 1.1);

  // pergola above it: three posts along the ivy and a thin sloping roof
  for (const [z, h] of [[-5.72, 2.3], [-3.6, 2.34], [-1.5, 2.4]]) { b(17.82, 17.94, 0, h, z - 0.06, z + 0.06, post); block(17.82, 17.94, z - 0.06, z + 0.06, h); }
  const roof = put(new THREE.BoxGeometry(1.0, 0.05, 4.75), wood, 17.5, 2.41, -3.6); roof.rotation.x = -0.024;

  // table of 3 m with a bench on the garden side and wire chairs
  b(12.7, 15.7, 0.7, 0.76, -2.95, -1.88, wood); b(12.8, 15.7, 0.41, 0.46, -1.6, -1.22, wood);
  for (const x of [13.0, 15.3]) {
    b(x, x + 0.1, 0, 0.7, -2.85, -2.72, dark); b(x, x + 0.1, 0, 0.7, -2.11, -1.98, dark); b(x, x + 0.1, 0.1, 0.2, -2.72, -2.11, dark);
    b(x, x + 0.09, 0, 0.41, -1.58, -1.49, dark); b(x, x + 0.09, 0, 0.41, -1.33, -1.24, dark);
  }
  block(12.7, 15.7, -2.95, -1.88, 0.8); block(12.8, 15.7, -1.6, -1.22, 0.5);
  const chair = (x, z, a) => { const c = new THREE.Group(), q = (x0, x1, y0, y1, z0, z1) => box(x0, x1, y0, y1, z0, z1, dark, -1, { parent: c });
    q(-0.22, 0.22, 0.42, 0.45, -0.21, 0.21); q(-0.22, 0.22, 0.45, 0.82, -0.23, -0.2); for (const sx of [-0.2, 0.2]) for (const sz of [-0.19, 0.19]) q(sx - 0.01, sx + 0.01, 0, 0.42, sz - 0.01, sz + 0.01);
    c.position.set(x, g, z); c.rotation.y = a; root.add(c); };
  for (const x of [13.35, 13.95, 14.55, 15.1]) chair(x, -3.12, 0);
  chair(12.5, -2.4, Math.PI / 2); chair(15.95, -2.4, -Math.PI / 2);

  // two wooden planters on wheels
  for (const [x0, x1, plants] of [[13.05, 14.05, [[0.25, 0.3, 0.55], [0.72, 0.32, 0.6]]], [14.22, 15.24, [[0.25, 0.14, 0.2], [0.6, 0.12, 0.12], [0.85, 0.12, 0.14]]]]) {
    b(x0, x1, 0.12, 0.6, -0.98, -0.46, M.garageWood); block(x0, x1, -0.98, -0.46, 0.7);
    for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [-0.9, -0.54]) { const w = put(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), dark, x, 0.055, z); w.rotation.z = Math.PI / 2; }
    for (const [dx, r, h] of plants) { const p = put(new THREE.IcosahedronGeometry(r, 1), leaf, x0 + dx, 0.6 + h / 2, -0.72); p.scale.set(0.75, h / 2 / r + 0.25, 0.75); }
  }

  // closed parasol and the garden stove
  put(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 10), dark, 14.0, 0.45, -3.9); put(new THREE.CylinderGeometry(0.06, 0.16, 1.65, 14), dark, 14.0, 1.7, -3.9); b(13.72, 14.28, 0, 0.07, -4.18, -3.62, dark);
  put(new THREE.CylinderGeometry(0.19, 0.17, 0.42, 18), rust, 17.25, 0.52, -0.85); put(new THREE.CylinderGeometry(0.065, 0.075, 0.75, 14), rust, 17.25, 1.1, -0.85);
  for (const a of [0.5, 2.6, 4.7]) { const l = put(new THREE.CylinderGeometry(0.015, 0.02, 0.34, 8), rust, 17.25 + 0.15 * Math.cos(a), 0.16, -0.85 + 0.15 * Math.sin(a)); l.rotation.set(-0.2 * Math.sin(a), 0, 0.2 * Math.cos(a)); }
  block(17.05, 17.45, -1.05, -0.65, 1.4);
  return root;
}
