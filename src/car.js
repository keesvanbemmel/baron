// Red SEAT Mii, 3-door: length 3.56 m and wheelbase 2.41 m (RDW vehicle register), 1.64 m wide, 1.48 m high.
// Built nose towards -x, wheels on y = 0. The licence plates are blank on purpose: this site is public.
import * as THREE from 'three';

const L = 3.56, AXLE_F = -1.195, AXLE_R = 1.215, TYRE = 0.29, WIDTH = 0.82;
// centre-line outline from under the front bumper, over the roof, to under the rear bumper
const OUTLINE = [[-1.62, 0.17], [-1.74, 0.24], [-1.78, 0.42], [-1.765, 0.6], [-1.68, 0.75], [-1.45, 0.86], [-1.02, 0.97], [-0.62, 1.225], [-0.3, 1.405], [0.05, 1.467], [0.5, 1.478], [1.0, 1.458], [1.38, 1.405],
  [1.53, 1.24], [1.655, 1.0], [1.7, 0.8], [1.77, 0.68], [1.78, 0.45], [1.73, 0.26], [1.62, 0.18]];

function smooth(pts, n) {
  for (let k = 0; k < n; k++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(pts[pts.length - 1]); pts = o; }
  return pts;
}
// half width of the body at a point of the side view: rounded nose and tail, tucked sills, cabin leaning inwards
function halfWidth(x, y) {
  let w = WIDTH;
  if (x < -1.1) w *= 1 - 0.2 * ((-1.1 - x) / 0.68) ** 2.2;
  if (x > 1.2) w *= 1 - 0.1 * ((x - 1.2) / 0.58) ** 2;
  if (y > 0.95) w -= 0.36 * (y - 0.95) ** 1.12; else w -= 0.03 * ((0.95 - y) / 0.78) ** 2 + 0.05 * Math.max(0, 0.32 - y) / 0.15 * 0.5;
  return w;
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const RED = '#c4101a', GLASS = '#11171c', DARK = '#17191b';

function sideTexture() {                          // u = x, v = height
  const S = 560, [c, g] = canvas(Math.round(3.6 * S), Math.round(1.5 * S)), X = x => (x + 1.8) * S, Y = y => (1.5 - y) * S;
  const poly = (pts, fill, r = 0) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); g.closePath(); g.fillStyle = fill; g.fill(); if (r) { g.strokeStyle = fill; g.lineWidth = r * 2 * S; g.lineJoin = 'round'; g.stroke(); } };
  const line = (pts, w = 0.007, s = 'rgba(25,0,2,0.85)') => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); g.strokeStyle = s; g.lineWidth = w * S; g.lineJoin = g.lineCap = 'round'; g.stroke(); };
  g.fillStyle = RED; g.fillRect(0, 0, c.width, c.height);
  const gr = g.createLinearGradient(0, Y(0.55), 0, Y(0.15)); gr.addColorStop(0, 'rgba(40,0,0,0)'); gr.addColorStop(1, 'rgba(40,0,0,0.45)'); g.fillStyle = gr; g.fillRect(0, Y(0.55), c.width, c.height);
  // windows: door glass and rear side glass that sweeps up towards the back
  poly([[-0.78, 1.02], [-0.25, 1.345], [0.12, 1.395], [0.4, 1.4], [0.4, 0.99]], GLASS, 0.025);
  poly([[0.51, 0.995], [0.51, 1.395], [0.98, 1.36], [1.1, 1.23], [1.02, 1.04]], GLASS, 0.025);
  poly([[0.41, 0.98], [0.5, 0.98], [0.5, 1.41], [0.41, 1.41]], DARK);
  poly([[-0.74, 1.03], [-0.5, 1.17], [-0.2, 1.03]], 'rgba(150,175,190,0.25)'); poly([[0.6, 1.02], [0.75, 1.35], [0.88, 1.34], [0.75, 1.02]], 'rgba(150,175,190,0.18)');
  // one long door per side, handle, crease lines, tank cap
  line([[-0.86, 0.98], [-0.84, 0.62], [-0.77, 0.33], [0.42, 0.3], [0.52, 0.42], [0.47, 0.98]]);
  line([[-1.4, 0.8], [-0.5, 0.86], [0.6, 0.9], [1.5, 0.93]], 0.012, 'rgba(255,150,140,0.35)'); line([[-1.4, 0.785], [-0.5, 0.845], [0.6, 0.885], [1.5, 0.915]], 0.012, 'rgba(60,0,0,0.35)');
  poly([[0.24, 0.86], [0.42, 0.87], [0.42, 0.835], [0.24, 0.825]], '#8d0a12', 0.008); line([[0.24, 0.848], [0.42, 0.858]], 0.016, '#d92530');
  line([[-0.75, 0.28], [0.75, 0.28]], 0.02, 'rgba(50,0,0,0.5)');
  // light clusters wrapping round the corners, bumper joints
  poly([[-1.8, 0.62], [-1.8, 0.8], [-1.42, 0.83], [-1.5, 0.7]], '#dfe6ea', 0.015); poly([[-1.8, 0.65], [-1.66, 0.77], [-1.56, 0.74], [-1.7, 0.64]], '#7d878d');
  poly([[1.5, 0.99], [1.8, 1.0], [1.8, 0.7], [1.6, 0.72]], '#7d070d', 0.015); poly([[1.6, 0.87], [1.8, 0.87], [1.8, 0.8], [1.62, 0.8]], '#eee4dc');
  line([[-1.5, 0.66], [-1.42, 0.56]]); line([[1.6, 0.68], [1.5, 0.58]]);
  return texture(c);
}

function topTexture(outline, len) {               // u = width, v = distance along the outline: bumper, bonnet, windscreen, roof, tailgate
  const S = 420, W = 1.8, [c, g] = canvas(Math.round(W * S), Math.round(len[len.length - 1] * S)), H = c.height;
  const at = (x, y) => { let b = 9, s = 0; outline.forEach(([a, d], i) => { const e = Math.hypot(a - x, d - y); if (e < b) { b = e; s = len[i]; } }); return s; };
  const Z = z => (z + W / 2) * S, V = s => H - s * S;
  const poly = (pts, fill, r = 0) => { g.beginPath(); pts.forEach(([z, s], i) => g[i ? 'lineTo' : 'moveTo'](Z(z), V(s))); g.closePath(); g.fillStyle = fill; g.fill(); if (r) { g.strokeStyle = fill; g.lineWidth = r * 2 * S; g.lineJoin = 'round'; g.stroke(); } };
  const sym = (pts, fill, r) => { poly(pts, fill, r); poly(pts.map(([z, s]) => [-z, s]), fill, r); };
  const line = (pts, w = 0.007, s = 'rgba(25,0,2,0.85)') => { g.beginPath(); pts.forEach(([z, q], i) => g[i ? 'lineTo' : 'moveTo'](Z(z), V(q))); g.strokeStyle = s; g.lineWidth = w * S; g.lineCap = 'round'; g.stroke(); };
  g.fillStyle = RED; g.fillRect(0, 0, c.width, H);
  // front: lower intake, plate, slim grille, badge, headlights, bonnet joint
  const f0 = at(-1.74, 0.24), f1 = at(-1.78, 0.42), g0 = at(-1.765, 0.6), g1 = at(-1.7, 0.72), hood = at(-1.6, 0.8);
  poly([[-0.45, f0 + 0.02], [0.45, f0 + 0.02], [0.38, f1], [-0.38, f1]], DARK, 0.03); sym([[0.56, f0 + 0.08], [0.66, f0 + 0.1], [0.66, f0 + 0.17], [0.56, f0 + 0.17]], DARK, 0.02);
  poly([[-0.26, f1 + 0.04], [0.26, f1 + 0.04], [0.26, f1 + 0.15], [-0.26, f1 + 0.15]], '#f2c318', 0.004); poly([[-0.26, f1 + 0.04], [-0.225, f1 + 0.04], [-0.225, f1 + 0.15], [-0.26, f1 + 0.15]], '#2a4fa8');
  poly([[-0.4, g0 + 0.045], [0.4, g0 + 0.045], [0.36, g1 - 0.005], [-0.36, g1 - 0.005]], DARK, 0.015); poly([[-0.05, g0 + 0.05], [0.05, g0 + 0.05], [0.05, g1], [-0.05, g1]], '#c9ced2', 0.012);
  sym([[0.47, g0 + 0.01], [0.9, g0 + 0.03], [0.9, g1 + 0.09], [0.5, g1 + 0.03]], '#dfe6ea', 0.015); sym([[0.52, g0 + 0.04], [0.63, g0 + 0.04], [0.63, g1 + 0.01], [0.52, g1 + 0.01]], '#6f7a81', 0.015);
  line([[-0.62, at(-1.05, 0.96)], [-0.55, hood], [0.55, hood], [0.62, at(-1.05, 0.96)]]);
  // windscreen, roof joints, aerial base
  const w0 = at(-1.0, 0.98), w1 = at(-0.33, 1.39); poly([[-0.72, w0 + 0.02], [0.72, w0 + 0.02], [0.58, w1], [-0.58, w1]], GLASS, 0.03); poly([[-0.55, w0 + 0.06], [-0.15, w1 - 0.02], [0.12, w1 - 0.02], [-0.25, w0 + 0.06]], 'rgba(150,175,190,0.2)');
  sym([[0.6, w1 + 0.12], [0.61, w1 + 0.12], [0.6, at(1.3, 1.42)], [0.59, at(1.3, 1.42)]], 'rgba(60,0,0,0.6)');
  // tail: large black glass, badge, lights, plate in the bumper
  const r0 = at(1.4, 1.39), r1 = at(1.63, 1.05), t1 = at(1.7, 0.8), p0 = at(1.775, 0.63);
  poly([[-0.56, r0 + 0.03], [0.56, r0 + 0.03], [0.64, r1 - 0.09], [0.5, r1], [-0.5, r1], [-0.64, r1 - 0.09]], '#0e1317', 0.03); poly([[-0.3, r1 - 0.02], [0.18, r1 - 0.06], [0.18, r1 - 0.045], [-0.3, r1 - 0.005]], '#3a4046');
  poly([[-0.045, r1 + 0.09], [0.045, r1 + 0.09], [0.045, r1 + 0.16], [-0.045, r1 + 0.16]], '#c9ced2', 0.01);
  sym([[0.56, r1 - 0.04], [0.9, r1 - 0.06], [0.9, t1 + 0.09], [0.55, t1 + 0.07]], '#7d070d', 0.012); sym([[0.57, r1 + 0.1], [0.9, r1 + 0.1], [0.9, r1 + 0.17], [0.57, r1 + 0.17]], '#eee4dc');
  line([[-0.55, r1], [-0.54, t1 + 0.09], [0.54, t1 + 0.09], [0.55, r1]]);
  poly([[-0.36, p0 + 0.02], [0.36, p0 + 0.02], [0.44, p0 + 0.2], [-0.44, p0 + 0.2]], 'rgba(60,0,0,0.35)', 0.02);
  poly([[-0.26, p0 + 0.05], [0.26, p0 + 0.05], [0.26, p0 + 0.16], [-0.26, p0 + 0.16]], '#f2c318', 0.004); poly([[0.225, p0 + 0.05], [0.26, p0 + 0.05], [0.26, p0 + 0.16], [0.225, p0 + 0.16]], '#2a4fa8');
  return texture(c);
}

function wheelTexture() {
  const [c, g] = canvas(256, 256); g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, 256, 256); g.translate(128, 128);
  g.fillStyle = '#23262a'; g.beginPath(); g.arc(0, 0, 90, 0, 7); g.fill(); g.strokeStyle = '#c3c8cc'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 86, 0, 7); g.stroke();
  g.fillStyle = '#c3c8cc'; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-13, 0); g.lineTo(-19, 84); g.lineTo(19, 84); g.lineTo(13, 0); g.fill(); } g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill(); g.fillStyle = '#7f868b'; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill();
  return texture(c);
}

export function createMii() {
  const car = new THREE.Group(), O = smooth(OUTLINE, 3), n = O.length, len = [0];
  for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(O[i][0] - O[i - 1][0], O[i][1] - O[i - 1][1]));
  const nrm = O.map((_, i) => { const a = O[Math.max(0, i - 1)], b = O[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; });
  const paint = (map, name) => new THREE.MeshStandardMaterial({ name, color: 0xfefefe, map, roughness: 0.24, metalness: 0.05, side: THREE.DoubleSide });
  const mesh = (pos, uv, idx, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); car.add(m); return m; };
  const R = 0.055, K = 24;                          // edge rounding, strips across the width
  // skin over bonnet, windscreen, roof and tailgate
  { const pos = [], uv = [], idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j <= K; j++) {
      const t = Math.sin((j / K - 0.5) * Math.PI), hw = halfWidth(O[i][0] - nrm[i][0] * R, O[i][1] - nrm[i][1] * R), z = t * hw, e = Math.max(0, Math.abs(z) - (hw - R)) / R, drop = R * (1 - Math.sqrt(Math.max(0, 1 - e * e))) + 0.018 * t * t;
      pos.push(O[i][0] - nrm[i][0] * drop, O[i][1] - nrm[i][1] * drop, z); uv.push((z + 0.9) / 1.8, len[i] / len[n - 1]);
      if (i && j) { const a = (i - 1) * (K + 1) + j - 1, b = a + 1, c = a + K + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    }
    mesh(pos, uv, idx, paint(topTexture(O, len), 'carTop')); }
  // sides, with real wheel arches
  { const inner = O.map(([x, y], i) => [x - nrm[i][0] * (R - 0.006), y - nrm[i][1] * (R - 0.006)]), xs = inner.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), N = 150, M = 22, side = paint(sideTexture(), 'carSide');
    const span = x => { let lo = 9, hi = -9; for (let i = 1; i < n; i++) { const [a, b] = [inner[i - 1], inner[i]]; if ((a[0] - x) * (b[0] - x) <= 0) { const t = a[0] === b[0] ? 0 : (x - a[0]) / (b[0] - a[0]), y = a[1] + t * (b[1] - a[1]); lo = Math.min(lo, y); hi = Math.max(hi, y); } } return [Math.abs(x) < 1.602 ? 0.18 + 0.04 * Math.max(0, Math.abs(x) - 1.45) / 0.15 : lo, hi]; };
    for (const s of [-1, 1]) { const pos = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) { const x = x0 + (x1 - x0) * (0.5 - 0.5 * Math.cos(Math.PI * i / N)); let [lo, hi] = span(Math.min(x1 - 1e-4, Math.max(x0 + 1e-4, x)));
        for (const a of [AXLE_F, AXLE_R]) { const d = 0.335 ** 2 - (x - a) ** 2; if (d > 0) lo = Math.max(lo, TYRE + Math.sqrt(d)); }
        for (let j = 0; j <= M; j++) { const y = lo + (hi - lo) * j / M; pos.push(x, y, s * halfWidth(x, y)); uv.push((x + 1.8) / 3.6, y / 1.5);
          if (i && j) { const a = (i - 1) * (M + 1) + j - 1, b = a + 1, c = a + M + 1, d = c + 1; if (s > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } } }
      mesh(pos, uv, idx, side); } }
  // floor and wheel housings, wheels, mirrors, aerial, wiper
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.95 }), rubber = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.9 }), hub = new THREE.MeshStandardMaterial({ map: wheelTexture(), roughness: 0.45, metalness: 0.3 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); car.add(m); return m; };
  add(new THREE.BoxGeometry(3.1, 0.5, 1.22), black, 0, 0.43, 0);
  for (const x of [AXLE_F, AXLE_R]) for (const s of [-1, 1]) { const w = add(new THREE.CylinderGeometry(TYRE, TYRE, 0.17, 36), [rubber, hub, hub], x, TYRE, s * 0.715); w.rotation.x = s * Math.PI / 2; }
  for (const s of [-1, 1]) { const m = add(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshStandardMaterial({ color: 0x191b1d, roughness: 0.5 }), -0.7, 1.05, s * 0.9); m.scale.set(0.055, 0.065, 0.1); add(new THREE.BoxGeometry(0.05, 0.03, 0.12), black, -0.7, 1.005, s * 0.82); }
  const aerial = add(new THREE.CylinderGeometry(0.004, 0.006, 0.24, 6), black, 1.24, 1.53, 0); aerial.rotation.z = -0.5;
  car.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  car.userData.size = [L, 1.48, 1.64];
  return car;
}
