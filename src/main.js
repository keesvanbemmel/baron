// Baron — interactive 3D model of house nr. 14 (type C3, Willemsbuiten Tilburg) and its plot.
// All units are metres. World X = plan x (left→right on the drawings), world Z = plan y (top→bottom),
// world Y = up. Origin = inside corner of the top-left exterior wall on the ground floor.
// Dimensions come from drawing VK-16 (scale 1:50, inside 600 x 1022 cm) and the plot from MMW-14e (1:100).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { createRealism } from './realism.js';
import { createMii } from './car.js';
import { createGardenHouse } from './gardenhouse.js';
import { createPatio } from './patio.js';
import { sunAt, sunTimes, NORTH_OFFSET } from './sun.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------- constants
const L0 = 0, L1 = 2.9, L2 = 5.8;            // finished floor levels
const CEIL = 2.6;                              // clear ceiling height
const SIDE_TOP = 5.55;                         // top of long walls (eaves)
const IN_W = 6.0, IN_L = 10.2;                 // inside dimensions
const XO0 = -0.42, XO1 = 6.42, ZO0 = -0.45, ZO1 = 10.65; // outside of walls
const SLOPE = 1.28;                            // main roof pitch (~52°)
const roofUnder = x => 6.9 + SLOPE * (Math.min(x, IN_W - x) - 0.62); // underside of main roof
const RIDGE = roofUnder(3.0);
const EYE = 1.65, RADIUS = 0.19, STEP = 0.45;

// ---------------------------------------------------------------- renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const SMALL = Math.min(innerWidth, innerHeight) < 700;
if (IS_TOUCH) document.body.classList.add('touch');
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_TOUCH ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfd8ee);
scene.fog = new THREE.Fog(0xbfd8ee, 60, 160);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.05, 400);
camera.rotation.order = 'YXZ';

// ---------------------------------------------------------------- textures (procedural, so the file works offline)
function canvasTex(size, draw, repeatMetres) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.userData.metres = repeatMetres;
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
// red-brown facing brick, running bond (21 x 5 cm + 1 cm joints) as on the street photos
const texCladding = canvasTex(512, (g, s) => {
  g.fillStyle = '#d6d0c4'; g.fillRect(0, 0, s, s);
  const rows = 14, cols = 4, rh = s / rows, cw = s / cols;
  for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
    const x = c * cw + (r % 2) * cw / 2, k = rnd(-14, 14);
    g.fillStyle = `rgb(${172 + k + rnd(-6, 6)},${86 + k * 0.5 + rnd(-5, 5)},${60 + k * 0.4})`;
    g.fillRect(x + 2, r * rh + 2, cw - 4, rh - 4);
    g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x + 2, r * rh + rh - 5, cw - 4, 3);
  }
}, 0.88);
// anthracite ceramic roof tiles
const texRoof = canvasTex(256, (g, s) => {
  g.fillStyle = '#1f2225'; g.fillRect(0, 0, s, s);
  const rows = 8, cols = 7;
  for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
    const x = c * s / cols + (r % 2) * s / cols / 2, y = r * s / rows, v = rnd(-6, 6);
    const grd = g.createLinearGradient(0, y, 0, y + s / rows);
    grd.addColorStop(0, `rgb(${58 + v},${62 + v},${67 + v})`); grd.addColorStop(1, `rgb(${40 + v},${43 + v},${47 + v})`);
    g.fillStyle = grd; g.fillRect(x + 1, y + 1, s / cols - 2, s / rows - 3);
  }
}, 2.2);
const texBoards = (base, horizontal, n, m) => canvasTex(256, (g, s) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const o = i * s / n, v = rnd(-12, 12);
    g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 200})`;
    if (horizontal) g.fillRect(0, o, s, s / n); else g.fillRect(o, 0, s / n, s);
    g.fillStyle = 'rgba(0,0,0,0.45)'; if (horizontal) g.fillRect(0, o + s / n - 3, s, 3); else g.fillRect(o + s / n - 2, 0, 2, s);
    for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(0,0,0,${rnd(0.04, 0.1)})`; g.beginPath();
      if (horizontal) { const y = o + rnd(2, s / n - 4); g.moveTo(0, y); g.lineTo(s, y + rnd(-2, 2)); } else { const x = o + rnd(2, s / n - 3); g.moveTo(x, 0); g.lineTo(x + rnd(-2, 2), s); } g.stroke(); }
  }
}, m);
const texGarageWood = texBoards('#5b4a3c', true, 8, 1.6);   // horizontal lap boards (potdeksel)
const texFence = texBoards('#7b6a55', false, 10, 1.4);       // vertical garden-fence boards
const texGarageDoor = canvasTex(128, (g, s) => {
  g.fillStyle = '#3a3e42'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, i * s / 4, s, 2); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, i * s / 4 + 2, s, 2); }
}, 0.55);
const texGravel = canvasTex(256, (g, s) => {
  g.fillStyle = '#8d8a84'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = rnd(90, 200); g.fillStyle = `rgb(${v},${v * 0.98},${v * 0.94})`; g.fillRect(rnd(0, s), rnd(0, s), rnd(1, 3), rnd(1, 3)); }
}, 1.2);
const texRedBrickRoad = canvasTex(256, (g, s) => {
  g.fillStyle = '#6a3a30'; g.fillRect(0, 0, s, s);
  for (let r = 0; r < 12; r++) for (let c = -1; c < 7; c++) { const x = c * s / 6 + (r % 2) * s / 12, v = rnd(-14, 14);
    g.fillStyle = `rgb(${150 + v},${80 + v * 0.6},${66 + v * 0.5})`; g.fillRect(x + 1, r * s / 12 + 1, s / 6 - 2, s / 12 - 2); }
}, 1.2);
const texAsphalt = canvasTex(256, (g, s) => {
  g.fillStyle = '#4b4d50'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 6000; i++) { const v = rnd(55, 110); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd(0, s), rnd(0, s), 1, 1); }
}, 3);
const texSolar = canvasTex(128, (g, s) => {
  g.fillStyle = '#10151d'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#2b3442'; g.lineWidth = 1;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * s / 6, 0); g.lineTo(i * s / 6, s); g.stroke(); }
  for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo(0, i * s / 10); g.lineTo(s, i * s / 10); g.stroke(); }
  g.strokeStyle = '#9aa3ad'; g.lineWidth = 3; g.strokeRect(1, 1, s - 2, s - 2);
}, 1);
const texOak = canvasTex(512, (g, s) => {
  for (let i = 0; i < 8; i++) {
    const x = i * s / 8;
    g.fillStyle = `rgb(${190 + rnd(-15, 10)},${150 + rnd(-15, 10)},${105 + rnd(-12, 8)})`; g.fillRect(x, 0, s / 8, s);
    for (let k = 0; k < 30; k++) { g.strokeStyle = `rgba(110,75,40,${rnd(0.05, 0.15)})`; g.beginPath(); const xx = x + rnd(2, s / 8 - 2); g.moveTo(xx, 0); g.lineTo(xx + rnd(-3, 3), s); g.stroke(); }
    g.fillStyle = 'rgba(80,55,30,0.5)'; g.fillRect(x, 0, 1.5, s);
    const cut = rnd(0, s); g.fillRect(x, cut, s / 8, 1.5);
  }
}, 1.6);
const texTile = (base, line, m) => canvasTex(256, (g, s) => {
  g.fillStyle = line; g.fillRect(0, 0, s, s);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    g.fillStyle = base(); g.fillRect(c * s / 4 + 2, r * s / 4 + 2, s / 4 - 4, s / 4 - 4);
  }
}, m);
const texTileWarm = texTile(() => `rgb(${222 + rnd(-6, 6)},${196 + rnd(-6, 6)},${160 + rnd(-6, 6)})`, '#b9a58b', 1.2);
const texTileGrey = texTile(() => `rgb(${150 + rnd(-6, 6)},${150 + rnd(-6, 6)},${148 + rnd(-6, 6)})`, '#8a8a88', 1.8);
const texRect = (base, line, cols, rows, m, joint = 2) => canvasTex(256, (g, s) => {
  g.fillStyle = line; g.fillRect(0, 0, s, s);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { g.fillStyle = base(); g.fillRect(c * s / cols + joint, r * s / rows + joint, s / cols - 2 * joint, s / rows - 2 * joint); }
}, m);
const texFloorGrey = texRect(() => `rgb(${92 + rnd(-4, 4)},${94 + rnd(-4, 4)},${92 + rnd(-4, 4)})`, '#6f706d', 2, 2, 1.2, 1);
const texWallWhite = texRect(() => `rgb(${238 + rnd(-3, 3)},${238 + rnd(-3, 3)},${235 + rnd(-3, 3)})`, '#cfcfcb', 2, 4, 1.2, 1);
const texWallDark = texRect(() => `rgb(${98 + rnd(-4, 4)},${100 + rnd(-4, 4)},${97 + rnd(-4, 4)})`, '#7c7d7a', 2, 4, 1.2, 1);
// back garden: grey concrete tiles 60x60 (2 x 2 per 1.2 m texture)
const texPatio = texRect(() => { const v = rnd(-9, 9); return `rgb(${122 + v},${123 + v},${120 + v})`; }, '#5f605d', 2, 2, 1.2, 1);
// upstairs floor: wide smoked-oak planks in mixed browns, laid lengthwise
const texPlanks = canvasTex(1536, (g, s) => {
  for (let i = 0; i < 13; i++) { const x = i * s / 13, cut = [0, ((i * 0.38) % 0.8 + 0.1) * s, s];
    for (let k = 0; k < 2; k++) { const v = rnd(-14, 14), w = rnd(-4, 6); g.fillStyle = `rgb(${150 + v + w},${120 + v},${92 + v - w})`; g.fillRect(x, cut[k], s / 13, cut[k + 1] - cut[k]);
      for (let q = 0; q < 26; q++) { g.strokeStyle = `rgba(60,36,18,${rnd(0.04, 0.16)})`; g.lineWidth = rnd(0.6, 2); const a = x + rnd(2, s / 13 - 2); g.beginPath(); g.moveTo(a, cut[k]); g.bezierCurveTo(a + rnd(-7, 7), cut[k] + 90, a + rnd(-7, 7), cut[k + 1] - 90, a + rnd(-3, 3), cut[k + 1]); g.stroke(); }
      g.fillStyle = 'rgba(35,22,12,0.7)'; g.fillRect(x, cut[k], s / 13, 1.5); }
    g.fillRect(x, 0, 1.8, s); }
}, 2.4);
const texPaver = texTile(() => `rgb(${168 + rnd(-10, 10)},${160 + rnd(-10, 10)},${150 + rnd(-10, 10)})`, '#77736c', 1.2);
const texGrass = canvasTex(256, (g, s) => {
  g.fillStyle = '#5d8a3a'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${rnd(60, 120)},${rnd(110, 160)},${rnd(40, 70)},0.5)`; g.fillRect(rnd(0, s), rnd(0, s), 2, rnd(2, 5)); }
}, 3);
const texCarpet = canvasTex(128, (g, s) => {
  g.fillStyle = '#9c9488'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${rnd(120, 170)},${rnd(115, 160)},${rnd(105, 150)},0.35)`; g.fillRect(rnd(0, s), rnd(0, s), 1, 1); }
}, 1);
const texPly = canvasTex(256, (g, s) => {
  g.fillStyle = '#c9b08a'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 60; k++) { g.strokeStyle = `rgba(140,105,60,${rnd(0.05, 0.2)})`; g.beginPath(); const y = rnd(0, s); g.moveTo(0, y); g.bezierCurveTo(s / 3, y + rnd(-8, 8), s * 2 / 3, y + rnd(-8, 8), s, y); g.stroke(); }
  g.fillStyle = 'rgba(90,70,40,0.6)'; g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s);
}, 1.22);

// ---------------------------------------------------------------- materials
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85 }, o));
const M = {
  cladding: std({ map: texCladding, roughness: 0.9 }),
  plaster: std({ color: 0xe7e7e5 }),
  pour: std({ color: 0x9a9188, roughness: 0.28 }),     // seamless poured floor, Senso Fusion Earth (colour taken from photos)
  greenFloor: std({ color: 0xb4c6a6, roughness: 0.5 }),  // attic: cement screed in light green concrete paint (shade estimated)
  turf: std({ color: 0x6b5344, roughness: 0.8 }),      // bathroom walls, Senso Wall Covering 'Turf': brown (exact shade estimated)
  ceiling: std({ color: 0xfafaf8 }),
  roof: std({ map: texRoof, roughness: 0.8 }),
  roofUnder: std({ color: 0xcdb08a, map: texPly }),
  trim: std({ color: 0xf4f4f2, roughness: 0.5 }),
  frame: std({ color: 0xf2f2ef, roughness: 0.45 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x9fbccb, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
  oak: std({ map: texOak, roughness: 0.6 }),
  tileWarm: std({ map: texTileWarm, roughness: 0.4 }),
  tileGrey: std({ map: texTileGrey, roughness: 0.5 }),
  carpet: std({ map: texCarpet, roughness: 1 }),
  ply: std({ map: texPly }),
  paver: std({ map: texPaver }),
  grass: std({ map: texGrass, roughness: 1 }),
  soil: std({ color: 0x8c8574 }),
  slabEdge: std({ color: 0xdad6cf }),
  plinth: std({ color: 0x55585a }),
  doorWood: std({ color: 0x2c3033, roughness: 0.45 }),   // anthracite front door
  doorWhite: std({ color: 0xf1efe9, roughness: 0.5 }),
  stairWood: std({ color: 0xb98c5c, map: texOak, roughness: 0.6 }),
  rail: std({ color: 0xd8b35a, roughness: 0.6 }),
  hedge: std({ color: 0x33522e, roughness: 1 }),
  chimney: std({ color: 0x2a2d30 }),
  garageWood: std({ map: texGarageWood, roughness: 0.9 }),
  garageDoor: std({ map: texGarageDoor, roughness: 0.5, metalness: 0.2 }),
  shedDoor: std({ color: 0x6d4f3a, roughness: 0.7 }),
  fence: std({ map: texFence, roughness: 0.95 }),
  bitumen: std({ color: 0x2d2f31, roughness: 1 }),
  gravel: std({ map: texGravel, roughness: 1 }),
  redRoad: std({ map: texRedBrickRoad, roughness: 0.95 }),
  asphalt: std({ map: texAsphalt, roughness: 0.95 }),
  beech: std({ color: 0x8f8650, roughness: 1 }),
  solar: std({ map: texSolar, roughness: 0.25, metalness: 0.4 }),
  concrete: std({ color: 0xa7a49d, roughness: 0.95 }),
  patio: std({ map: texPatio, roughness: 0.9 }),
  planks: std({ map: texPlanks, roughness: 0.55 }),
  terracotta: std({ color: 0xad7b66, roughness: 0.95 }),
  frosted: new THREE.MeshPhysicalMaterial({ color: 0xe8eef0, roughness: 0.6, transparent: true, opacity: 0.85 }),
  satin: new THREE.MeshPhysicalMaterial({ color: 0xbfcaca, roughness: 0.55, transparent: true, opacity: 0.85 }),   // satin door glass
  floorGrey: std({ map: texFloorGrey, roughness: 0.6 }),
  wallTileW: std({ map: texWallWhite, roughness: 0.55 }),
  wallTileD: std({ map: texWallDark, roughness: 0.5 }),
  metal: std({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.35 }),
  black: std({ color: 0x1d1f22, roughness: 0.5 }),
  white: std({ color: 0xf7f7f5, roughness: 0.35 }),
  porcelain: std({ color: 0xffffff, roughness: 0.15 }),
};
const col = {}; // cache of plain-colour materials
const C = (hex, rough = 0.8, metal = 0) => (col[hex + ':' + rough + metal] ||= std({ color: hex, roughness: rough, metalness: metal }));

// world-space box UVs so textures keep their real-world size on every box
function worldUV(geo, metres) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u / metres, v / metres);
  }
  uv.needsUpdate = true;
}

// ---------------------------------------------------------------- scene bookkeeping
// level tags: 0 ground floor, 1 first floor, 2 attic, 3 roof, -1 site (always visible)
const levelGroups = { '-1': new THREE.Group(), 0: new THREE.Group(), 1: new THREE.Group(), 2: new THREE.Group(), 3: new THREE.Group() };
Object.values(levelGroups).forEach(g => scene.add(g));
const colliders = [];   // {x0,x1,z0,z1,y0,y1,lvl}
const segColliders = []; // {ax,az,bx,bz,y0,y1}
const walkRects = [];   // {x0,x1,z0,z1,y}
const rooms = [];       // {name,lvl,rects:[[x0,x1,z0,z1]]}

// "extras" = everything that is not the building or the plot (furniture, car, planters...).
const ghClears = { meshes: [], extras: [], colliders: [] };   // what makes way for the garden house: fence, patio furniture
const ghShows = { extras: [], colliders: [] };                // furniture that stands in the garden house
// Objects and colliders created between beginExtra() and endExtra() are tagged so they can be toggled.
function beginExtra() { const seen = new Set(); scene.traverse(o => seen.add(o)); return { seen, c: colliders.length }; }
function endExtra(t) { scene.traverse(o => { if (!t.seen.has(o)) o.userData.extra = true; }); for (let i = t.c; i < colliders.length; i++) colliders[i].extra = true; }
let showExtras = true;
function setExtras(v) { showExtras = v; scene.traverse(o => { if (o.userData.extra) o.visible = v; }); clearForGardenHouse(); }
function clearForGardenHouse() {
  const v = !gardenHouse.state.visible;
  const turn = (list, on) => list.forEach(c => { c.h ??= c.y1 - c.y0; c.y0 = on ? GROUND : -99; c.y1 = c.y0 + c.h; });
  ghClears.meshes.forEach(m => { m.visible = v; }); ghClears.extras.forEach(m => { m.visible = v && showExtras; }); turn(ghClears.colliders, v);
  ghShows.extras.forEach(m => { m.visible = !v && showExtras; }); turn(ghShows.colliders, !v);
}

function box(x0, x1, y0, y1, z0, z1, mat, lvl, opt = {}) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const m0 = Array.isArray(mat) ? mat[0] : mat;
  if (m0.map && m0.map.userData.metres) worldUV(g, m0.map.userData.metres);
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = opt.cast !== false; mesh.receiveShadow = true;
  (opt.parent || levelGroups[lvl]).add(mesh);
  if (opt.collide) colliders.push({ x0, x1, z0, z1, y0, y1, lvl });
  return mesh;
}

// Wall along an axis with rectangular openings.
// axis 'z': the wall runs along Z, thickness spans x in [f0,f1]. axis 'x': runs along X, thickness z in [f0,f1].
// openings: [{a,b,lo,hi}] a..b along the run, lo..hi relative to base.
function wall(axis, f0, f1, s0, s1, base, h, openings, mat, lvl, collide = true) {
  const mk = (a, b, y0, y1) => {
    if (b - a < 1e-3 || y1 - y0 < 1e-3) return;
    if (axis === 'z') box(f0, f1, y0, y1, a, b, mat, lvl, { collide });
    else box(a, b, y0, y1, f0, f1, mat, lvl, { collide });
  };
  const ops = (openings || []).filter(o => o.b > s0 && o.a < s1).sort((p, q) => p.a - q.a);
  let cur = s0;
  for (const o of ops) {
    const a = Math.max(o.a, s0), b = Math.min(o.b, s1);
    mk(cur, a, base, base + h);
    mk(a, b, base, base + Math.min(o.lo, h));
    mk(a, b, base + Math.min(o.hi, h), base + h);
    cur = b;
  }
  mk(cur, s1, base, base + h);
}

// Window frame + glass inside an opening. plane = coordinate of the glass (x for axis 'z', z for axis 'x').
function windowFill(axis, plane, a, b, y0, y1, lvl, opt = {}) {
  const t = 0.07, d = opt.depth || 0.12, mat = opt.mat || M.frame;
  const P = (p0, p1, q0, q1, yy0, yy1, m, collide) => axis === 'z'
    ? box(plane - p0, plane + p1, yy0, yy1, q0, q1, m, lvl, { collide, cast: m !== M.glass })
    : box(q0, q1, yy0, yy1, plane - p0, plane + p1, m, lvl, { collide, cast: m !== M.glass });
  P(d / 2, d / 2, a, a + t, y0, y1, mat); P(d / 2, d / 2, b - t, b, y0, y1, mat);
  P(d / 2, d / 2, a, b, y0, y0 + t, mat); P(d / 2, d / 2, a, b, y1 - t, y1, mat);
  const mull = opt.mullions ?? Math.max(0, Math.round((b - a) / 0.9) - 1);
  for (let i = 1; i <= mull; i++) { const m = a + (b - a) * i / (mull + 1); P(d / 2, d / 2, m - 0.03, m + 0.03, y0, y1, mat); }
  const tr = opt.transom === undefined ? (y1 - y0 > 1.3 ? y1 - 0.5 : 0) : opt.transom;
  if (tr) P(d / 2, d / 2, a, b, tr - 0.03, tr + 0.03, mat);
  if (!opt.noGlass) P(0.008, 0.008, a + t, b - t, y0 + t, y1 - t, opt.glass || M.glass, true);
  if (opt.sill !== false && y0 > 0.05 + (opt.base || 0)) {   // outside sill
    const out = opt.outside ?? -1;
    if (axis === 'z') box(Math.min(plane, plane + out * 0.28), Math.max(plane, plane + out * 0.28), y0 - 0.04, y0, a - 0.04, b + 0.04, M.trim, lvl);
    else box(a - 0.04, b + 0.04, y0 - 0.04, y0, Math.min(plane, plane + out * 0.28), Math.max(plane, plane + out * 0.28), M.trim, lvl);
  }
}

// Door leaf, open. hinge (hx,hz), dir angle of the leaf from the hinge (radians, 0 = +x), width w.
function doorLeaf(hx, hz, angle, w, base, lvl, mat = M.doorWhite, h = 2.3) {
  const g = new THREE.Group();
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), mat);
  leaf.position.set(w / 2, h / 2, 0); leaf.castShadow = true; g.add(leaf);
  const knob = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.1), M.metal);
  knob.position.set(w - 0.08, 1.02, 0); g.add(knob);
  g.position.set(hx, base, hz); g.rotation.y = -angle;
  levelGroups[lvl].add(g);
}

// Svedex interior doors (door order), proportions measured from the pictures in the order. AE = four panels above
// each other, CA = one panel on top and two tall ones below. AE34 clear glass, AE48 and CA15 satin glass on top.
function panelDoor(hx, hz, angle, w, base, lvl, type, opt = {}) {
  const g = new THREE.Group(), h = 2.3, W = M.doorWhite, ae = type.startsWith('AE');
  const b = (x0, x1, y0, y1, t, m = W) => { const q = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, t), m); q.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); q.castShadow = !m.transparent; q.receiveShadow = true; g.add(q); };
  const e = 0.022, st = (ae ? 0.2 : 0.183) * w, fill = (x0, x1, y0, y1, kind) => {     // moulded edge, then glass or a recessed panel
    const i = 0.016, a = [x0 - e, x1 + e, y0 - e, y1 + e], c = [x0, x1, y0, y1], v = [];
    for (const z of [1, -1]) for (const [p, q] of [[[0, 2], [1, 2]], [[1, 2], [1, 3]], [[1, 3], [0, 3]], [[0, 3], [0, 2]]]) {
      const A = [a[p[0]], a[p[1]], z * 0.02], B2 = [a[q[0]], a[q[1]], z * 0.02], D = [c[q[0]], c[q[1]], z * 0.006], E = [c[p[0]], c[p[1]], z * 0.006];
      v.push(...(z > 0 ? [A, B2, D, A, D, E] : [A, D, B2, A, E, D]).flat());
    }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); mg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); mg.computeVertexNormals();
    const mm = new THREE.Mesh(mg, W); mm.receiveShadow = true; g.add(mm);
    if (kind) return b(x0, x1, y0, y1, 0.008, kind);
    b(x0, x1, y0, y1, 0.012); if (!ae) b(x0 + i, x1 - i, y0 + i, y1 - i, 0.02);
  };
  const ys = [], cells = [];                                      // ys: panel rows [bottom, top]
  if (ae) { for (let i = 0; i < 4; i++) { const y0 = h * (0.087 + i * 0.2157); ys.push([y0, y0 + h * 0.173]); cells.push([st, w - st, ...ys[i], type === 'AE34' ? M.glass : type === 'AE48' && i === 3 ? M.satin : null]); } }
  else {
    ys.push([h * 0.075, h * 0.68], [h * 0.751, h * 0.935]); const m = w / 2, c = 0.075 * w;
    cells.push([st, m - c, ...ys[0]], [m + c, w - st, ...ys[0]]); b(m - c + e, m + c - e, ys[0][0] - e, ys[0][1] + e, 0.04);
    if (type === 'CA15') { const u = w - 2 * st, bar = 0.05 * u, s1 = st + 0.368 * u, s2 = w - st - 0.368 * u; cells.push([st, w - st, ...ys[1], M.satin]); for (const x of [s1, s2 - bar]) b(x, x + bar, ...ys[1], 0.03); }
    else cells.push([st, w - st, ...ys[1]]);
  }
  for (const c of cells) fill(...c);
  b(0, st - e, 0, h, 0.04); b(w - st + e, w, 0, h, 0.04);                    // stiles and rails
  [0, ...ys.flat(), h].forEach((y, i, a) => { if (i % 2 === 0) b(st - e, w - st + e, y + (i ? e : 0), a[i + 1] - (i + 1 < a.length - 1 ? e : 0), 0.04); });
  const cyl = (r0, r1, len, m, x, y, z, ax) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 20), m); if (ax === 'z') q.rotation.x = Math.PI / 2; if (ax === 'x') q.rotation.z = Math.PI / 2; q.position.set(x, y, z); g.add(q); };
  const hxx = w - 0.06, hy = 1.05;
  if (opt.handle) for (const s of opt.sides || [1, -1]) {                    // Mood: round steel bar; Enzi: black grip with steel collar and tip
    cyl(0.026, 0.026, 0.01, M.metal, hxx, hy, s * 0.025, 'z'); cyl(0.0095, 0.0095, 0.045, M.metal, hxx, hy, s * 0.047, 'z');
    if (opt.handle === 'mood') cyl(0.0095, 0.0095, 0.14, M.metal, hxx - 0.0605, hy, s * 0.066, 'x');
    else { cyl(0.009, 0.009, 0.03, M.metal, hxx - 0.008, hy, s * 0.066, 'x'); cyl(0.013, 0.010, 0.05, M.black, hxx - 0.048, hy, s * 0.066, 'x'); cyl(0.009, 0.013, 0.035, M.black, hxx - 0.0905, hy, s * 0.066, 'x'); cyl(0.006, 0.009, 0.014, M.metal, hxx - 0.115, hy, s * 0.066, 'x'); }
    if (opt.lock) { cyl(0.026, 0.026, 0.01, M.metal, hxx, hy - 0.08, s * 0.025, 'z'); cyl(0.008, 0.008, 0.02, M.metal, hxx, hy - 0.08, s * 0.035, 'z'); }
  }
  g.position.set(hx, base, hz); g.rotation.y = -angle; levelGroups[lvl].add(g);
}
// White door frame around an opening a..b (5 cm wide, door height 2.30) in a wall f0..f1.
const DOOR_HI = 2.35;
function doorFrame(axis, f0, f1, a, b, base, lvl) {
  const o = 0.012, t = 0.05, P = (p0, p1, y0, y1) => axis === 'x' ? box(p0, p1, base + y0, base + y1, f0 - o, f1 + o, M.trim, lvl) : box(f0 - o, f1 + o, base + y0, base + y1, p0, p1, M.trim, lvl);
  { const m = lvl ? M.planks : M.pour, n = { cast: false }; if (axis === 'x') box(a, b, base - 0.02, base + 0.001, f0 - 0.005, f1 + 0.005, m, lvl, n); else box(f0 - 0.005, f1 + 0.005, base - 0.02, base + 0.001, a, b, m, lvl, n); }
  P(a - o, a + t, 0, DOOR_HI + o); P(b - t, b + o, 0, DOOR_HI + o); P(a + t, b - t, DOOR_HI - t + 0.004, DOOR_HI + o);
}

// ---------------------------------------------------------------- room floors & labels
function floorRect(x0, x1, z0, z1, y, mat, lvl, walk = true) {
  box(x0, x1, y - 0.02, y, z0, z1, mat, lvl, { cast: false });
  if (walk) walkRects.push({ x0, x1, z0, z1, y });
}
function label(text, x, z, y, lvl, size = 1) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.font = '600 54px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(40,40,40,0.55)'; g.fillText(text, 256, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * size, 0.5 * size), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.025, z); m.renderOrder = 2;
  m.userData.isLabel = true;
  levelGroups[lvl].add(m);
  return m;
}
function room(name, lvl, rects, labelAt) {
  rooms.push({ name, lvl, rects });
  if (labelAt) label(name, labelAt[0], labelAt[1], [L0, L1, L2][lvl], lvl, labelAt[2] || 1);
}

// ================================================================= SITE (plot MMW-14e)
// Plot corners from the vector drawing (points, 1:100 → 1 pt = 0.03528 m), shifted so the house sits
// centred on the footprint drawn on the site plan.
const PT = 0.03528, SHIFT_X = 291.5 * PT - (XO0 + XO1) / 2, SHIFT_Z = 565.5 * PT - (ZO0 + ZO1) / 2;
const plotPts = [[131, 835], [151, 844], [502, 846], [741, 399], [735, 248], [122, 269], [123, 815]]
  .map(([x, y]) => [x * PT - SHIFT_X, y * PT - SHIFT_Z]);
const GROUND = -0.15;
{
  const site = levelGroups[-1];
  // surroundings
  const far = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), C(0x8f9a7a, 1));
  far.rotation.x = -Math.PI / 2; far.position.set(8, GROUND - 0.03, 5); far.receiveShadow = true; site.add(far);
  // plot lawn
  const shape = new THREE.Shape(plotPts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const lawnGeo = new THREE.ShapeGeometry(shape);
  lawnGeo.rotateX(-Math.PI / 2);
  { const p = lawnGeo.attributes.position, uv = lawnGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3, p.getZ(i) / 3); }
  const lawn = new THREE.Mesh(lawnGeo, M.grass); lawn.position.y = GROUND - 0.005; lawn.receiveShadow = true; site.add(lawn);
  // boundary line
  const n = plotPts.length;
  const lineGeo = new THREE.BufferGeometry().setFromPoints([...plotPts, plotPts[0]].map(([x, z]) => new THREE.Vector3(x, GROUND + 0.02, z)));
  site.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xd2402e })));
  // Orientation from the street photos: the front (entrance) faces east onto Marie Baronstraat (-x),
  // the bay window gable faces north onto Bernard Leenestraat (+z), the garage joins no. 3 to the south (-z).
  const hedgeSeg = (ax, az, bx, bz, h, mat = M.hedge, thick = 0.6) => {
    const len = Math.hypot(bx - ax, bz - az); if (len < 0.05) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, thick), mat);
    m.position.set((ax + bx) / 2, GROUND + h / 2, (az + bz) / 2); m.rotation.y = -Math.atan2(bz - az, bx - ax);
    m.castShadow = m.receiveShadow = true; site.add(m);
    const c = { ax, az, bx, bz, y0: GROUND, y1: GROUND + h, pad: thick / 2 }; segColliders.push(c); return [m, c];
  };
  const pcx = plotPts.reduce((s, p) => s + p[0], 0) / n, pcz = plotPts.reduce((s, p) => s + p[1], 0) / n;
  const insetEdge = (i, o = 0.35) => {
    const [ax, az] = plotPts[i], [bx, bz] = plotPts[(i + 1) % n];
    const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
    const sg = ((pcx - ax) * nx + (pcz - az) * nz) > 0 ? 1 : -1;
    return [[ax + nx * o * sg, az + nz * o * sg], [bx + nx * o * sg, bz + nz * o * sg]];
  };
  const edge = (i, t0, t1, h, mat, thick) => {
    const [A, B] = insetEdge(i), P = t => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
    return hedgeSeg(...P(t0), ...P(t1), h, mat, thick);
  };
  const tOnEdge = (i, coord, v) => { const [A, B] = insetEdge(i); const k = coord === 'x' ? 0 : 1; return (v - A[k]) / (B[k] - A[k]); };
  // low beech hedge along the streets in front, tall green hedge around the back garden
  edge(0, 0, 1, 0.75, M.beech, 0.45);
  edge(1, 0, tOnEdge(1, 'x', 6.45), 0.75, M.beech, 0.45);                           // north front garden
  edge(1, tOnEdge(1, 'x', 7.7), 1, 1.7);                                             // along Bernard Leenestraat
  edge(2, 0, 1, 1.7); edge(3, 0, 1, 1.7);
  { const [m, c] = hedgeSeg(11.06, -5.87, 18.25, -5.87, 1.72, M.fence, 0.06); ghClears.meshes.push(m); ghClears.colliders.push(c); }                             // south: wooden fence, in line with the garage side wall (photos)
  edge(5, tOnEdge(5, 'z', -0.3), tOnEdge(5, 'z', 3.95), 0.75, M.beech, 0.45);       // street side (gaps: driveway, path)
  edge(5, tOnEdge(5, 'z', 5.25), 1, 0.75, M.beech, 0.45);
  edge(6, 0, 1, 0.75, M.beech, 0.45);
  // plot dimension labels along each edge
  for (let i = 0; i < n; i++) {
    const [ax, az] = plotPts[i], [bx, bz] = plotPts[(i + 1) % n];
    const len = Math.hypot(bx - ax, bz - az); if (len < 2) continue;
    const m = label(`${len.toFixed(2).replace('.', ',')} m`, (ax + bx) / 2, (az + bz) / 2, GROUND + 0.02, -1, 1.4);
    let th = -Math.atan2(bz - az, bx - ax); if (th > Math.PI / 2) th -= Math.PI; if (th < -Math.PI / 2) th += Math.PI; m.rotation.z = th;
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    m.position.x -= nx * 1.1; m.position.z -= nz * 1.1;
  }
  const flat = (x0, x1, z0, z1, mat, top = GROUND + 0.01, walk = false) => {
    box(x0, x1, top - 0.03, top, z0, z1, mat, -1, { cast: false });
    if (walk) walkRects.push({ x0, x1, z0, z1, y: top });
  };
  // front gardens in grey gravel (east and north of the house)
  const leftEdgeX = plotPts[6][0];
  flat(leftEdgeX + 0.3, -0.42, -0.45, 14.4, M.gravel);
  flat(-0.42, 6.45, ZO1, 14.6, M.gravel);
  // front path, porch and canopy
  flat(leftEdgeX - 1.6, -0.42, 4.0, 5.2, M.paver, GROUND + 0.04);
  box(-1.23, -0.58, GROUND, -0.02, 3.82, 6.36, M.tileGrey, -1, { cast: false });
  walkRects.push({ x0: -1.23, x1: -0.58, z0: 3.82, z1: 6.36, y: -0.02 });
  box(-1.05, -0.58, 2.55, 2.65, 3.95, 6.25, M.trim, 0);                 // canopy over the front door
  // house number "1" (blue sign left of the door)
  {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#1f4f9a'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.font = 'bold 46px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', 32, 35);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshStandardMaterial({ map: t }));
    m.position.set(-0.6, 1.55, 3.92); m.rotation.y = -Math.PI / 2; levelGroups[0].add(m);
  }
const _ex_pl = beginExtra();
  // white square planters in the gravel (as on the photos) and a flag pole at the corner
  const planter = (x, z, w = 0.75) => {
    box(x - w / 2, x + w / 2, GROUND, GROUND + 0.55, z - w / 2, z + w / 2, M.white, -1, { collide: true });
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(0.18, 0.26), 0), C(i ? 0x5f7a3c : 0x8a6a45, 1));
      b.position.set(x + rnd(-0.15, 0.15), GROUND + 0.7 + rnd(0, 0.1), z + rnd(-0.15, 0.15)); b.castShadow = true; site.add(b); }
  };
  planter(-1.45, 3.4, 0.55); planter(-1.45, 6.6, 0.55); planter(-1.55, 9.6); planter(-1.4, 12.2); planter(1.4, 12.9); planter(4.8, 13.3);
  { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 7, 10), M.white); pole.position.set(-2.1, GROUND + 3.5, 13.4); pole.castShadow = true; site.add(pole);
    colliders.push({ x0: -2.2, x1: -2.0, z0: 13.3, z1: 13.5, y0: GROUND, y1: 7, lvl: -1 }); }
endExtra(_ex_pl);
  // wooden fence with gate in line with the north gable, closing off the back garden
  {
    const fz = ZO1 + 0.05, x0 = XO1, gate0 = 6.6, gate1 = 7.55;
    const [A, B] = insetEdge(2); const tz = (fz - A[1]) / (B[1] - A[1]); const x1 = A[0] + (B[0] - A[0]) * tz;
    const run = (a, b) => { box(a, b, GROUND, GROUND + 1.8, fz - 0.03, fz + 0.03, M.fence, -1, { collide: true });
      for (let x = a; x <= b + 0.01; x += 1.8) box(x - 0.045, x + 0.045, GROUND, GROUND + 1.85, fz - 0.06, fz + 0.06, C(0x5d5043), -1); };
    run(x0, gate0); run(gate1, x1);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(gate1 - gate0, 1.8, 0.04), M.fence);
    const hinge = new THREE.Group(); leaf.position.set(-(gate1 - gate0) / 2, 0.9, 0); leaf.castShadow = true; hinge.add(leaf);
    hinge.position.set(gate1, GROUND, fz); hinge.rotation.y = -1.25; site.add(hinge);       // gate standing open
    flat(gate0, gate1, fz, plotPts[1][1] + 0.2, M.paver, GROUND + 0.04);                     // tile path from the street to the gate
  }
  // terrace behind the house (garden doors on the rear wall)
  flat(6.42, 8.22, -0.45, 3.6, M.patio, GROUND + 0.04, true);                          // three tiles deep by the kitchen...
  flat(6.42, 10.0, 3.6, ZO1, M.patio, GROUND + 0.04, true);                            // ...six tiles deep by the living room
  flat(10.0, 12.9, 6.9, 10.1, M.patio, GROUND + 0.035, true);                          // around the trampoline
  flat(11.03, 18.25, -5.9, -0.45, M.patio, GROUND + 0.04, true);                      // patio west of the garage, to the back boundary
  // plinth around the house
  box(XO0 - 0.02, XO1 + 0.02, GROUND, -0.03, ZO0 - 0.02, ZO1 + 0.02, M.plinth, -1, { cast: false });
const _ex_tr = beginExtra();
  // back garden after the photo: no trees; in-ground trampoline and two tall pots
  { const tx = 11.35, tz = 8.45, put = (geo, mat, y, x = tx, z = tz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; site.add(m); return m; };
    put(new THREE.CylinderGeometry(1.5, 1.5, 0.05, 40), C(0x3c4043, 0.8), GROUND + 0.08);
    put(new THREE.CylinderGeometry(1.22, 1.22, 0.055, 40), C(0x15171a, 0.95), GROUND + 0.085);
    const profile = [[0, 0], [0.2, 0], [0.29, 0.2], [0.31, 0.45], [0.26, 0.85], [0.22, 0.85], [0.22, 0.78], [0, 0.78]].map(([x, y]) => new THREE.Vector2(x, y));
    for (const [x, z, twigs] of [[9.6, 4.0, 1], [9.5, 7.6, 0]]) {
      put(new THREE.LatheGeometry(profile, 28), C(0xc9c6c1, 0.85), GROUND + 0.04, x, z);
      if (twigs) { put(new THREE.CylinderGeometry(0.015, 0.02, 0.6, 6), C(0x6b5b48, 0.9), GROUND + 1.1, x, z);
        for (let k = 0; k < 16; k++) { const a = k * 2.4, t = 0.2 + 0.5 * ((k * 7) % 16) / 16, b = put(new THREE.CylinderGeometry(0.003, 0.007, 0.85, 5), C(0x6b5b48, 0.9), GROUND + 1.36 + 0.42 * Math.cos(t), x + 0.42 * Math.sin(t) * Math.sin(a), z + 0.42 * Math.sin(t) * Math.cos(a)); b.rotation.order = 'YXZ'; b.rotation.set(t, a, 0); } }
      colliders.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3, y0: GROUND, y1: GROUND + 0.9, lvl: -1 });
    }
  }
  // ornamental cherry by the bay (pink blossom in the photos)
  { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.6, 8), C(0x4d3a2c)); t.position.set(6.0, GROUND + 0.8, 13.8); t.castShadow = true; site.add(t);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(0.5, 0.75), 1), C(i % 2 ? 0x8c5a68 : 0x6e4a52, 1)); b.position.set(6.0 + rnd(-0.4, 0.4), GROUND + 2.0 + rnd(0, 0.6), 13.8 + rnd(-0.4, 0.4)); b.castShadow = true; site.add(b); }
    colliders.push({ x0: 5.85, x1: 6.15, z0: 13.65, z1: 13.95, y0: GROUND, y1: 3, lvl: -1 }); }
  // the patio behind the garage as it is now
  { const from = colliders.length; ghClears.extras.push(createPatio({ box, M, C, colliders, group: site, ground: GROUND })); ghClears.colliders.push(...colliders.slice(from)); }
  // dining table in the garden house
  const tf = new THREE.Group();
  box(-0.8, 0.8, 0.7, 0.74, -0.45, 0.45, C(0x7a6a58), -1, { parent: tf });
  for (const [x, z] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) box(x - 0.03, x + 0.03, 0, 0.7, z - 0.03, z + 0.03, M.black, -1, { parent: tf });
  for (const s of [-1, 1]) for (const x of [-0.45, 0.45]) {
    box(x - 0.22, x + 0.22, 0.44, 0.48, s * 0.75 - 0.2, s * 0.75 + 0.2, M.black, -1, { parent: tf });
    box(x - 0.22, x + 0.22, 0.48, 0.9, s * 0.95 - 0.02, s * 0.95 + 0.02, M.black, -1, { parent: tf });
  }
  tf.position.set(13.3, GROUND + 0.04, -3.6); site.add(tf);
  colliders.push({ x0: 12.4, x1: 14.2, z0: -4.7, z1: -2.5, y0: GROUND, y1: 1, lvl: -1 });
  ghShows.extras.push(tf); ghShows.colliders.push(colliders.at(-1));
endExtra(_ex_tr);

  // ---------------- surroundings: streets, lamp post
  // Marie Baronstraat (east): pavement + brick-paved parking + asphalt road; Bernard Leenestraat (north): red brick road
  flat(-4.6, leftEdgeX, -40, 15.3, M.tileGrey, GROUND - 0.005);
  flat(-9.3, -4.6, -40, 15.3, M.paver, GROUND - 0.005);
  flat(-15.3, -9.3, -40, 22.5, M.asphalt, GROUND - 0.005);
  flat(-20.5, -15.3, -40, 40, M.paver, GROUND - 0.005);
  flat(-9.3, 40, 17.0, 22.5, M.redRoad, GROUND - 0.005);
  flat(-4.6, 40, 15.3, 17.0, M.tileGrey, GROUND - 0.005);
  for (let z = -36; z < 14; z += 2.5) box(-9.3, -4.6, GROUND - 0.004, GROUND - 0.0035, z - 0.04, z + 0.04, M.white, -1, { cast: false }); // parking bay lines
const _ex_lamp = beginExtra();
  { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6, 10), C(0x5c6166, 0.5, 0.5)); pole.position.set(-3.6, GROUND + 3, 2.4); pole.castShadow = true; site.add(pole);
    box(-3.85, -3.25, GROUND + 5.9, GROUND + 6.0, 2.3, 2.5, C(0x5c6166, 0.5, 0.5), -1); }
endExtra(_ex_lamp);
}

// ================================================================= GROUND FLOOR (level 0)
{
  const lv = 0, B = L0, H = L1; // walls from 0 to 2.9 (incl. floor package above)
  // floor slab & finishes
  box(XO0, XO1, -0.15, -0.02, ZO0, ZO1, M.slabEdge, lv, { cast: false });
  floorRect(0, IN_W, 0, 2.67, B, M.pour, lv);                 // kitchen
  floorRect(2.77, IN_W, 2.67, 6.54, B, M.pour, lv);           // living (middle)
  floorRect(0, IN_W, 6.54, IN_L, B, M.pour, lv);              // living (front)
  floorRect(0, 2.67, 3.83, 6.41, B, M.pour, lv);         // hall + stair foot
  floorRect(1.44, 2.67, 3.24, 3.83, B, M.pour, lv);
  walkRects.push({ x0: 0, x1: IN_W, z0: 0, z1: IN_L, y: 0 });   // thresholds (walls still block)
  floorRect(0, 1.10, 2.79, 3.70, B, M.pour, lv);        // toilet
  floorRect(1.83, 2.67, 2.79, 3.19, B, M.pour, lv);      // meter cupboard
  floorRect(2.34, 5.63, IN_L, 11.63, B, M.pour, lv);          // bay window
  walkRects.push({ x0: -0.42, x1: 0.02, z0: 4.13, z1: 5.07, y: 0 }); // front door threshold
  walkRects.push({ x0: 5.98, x1: 6.45, z0: 1.35, z1: 2.20, y: 0 });  // garden door thresholds
  walkRects.push({ x0: 5.98, x1: 6.45, z0: 8.00, z1: 8.85, y: 0 });
  walkRects.push({ x0: 2.59, x1: 5.37, z0: 10.15, z1: 10.7, y: 0 });

  // exterior wall openings
  const oL = [{ a: 0.46, b: 1.33, lo: 1.05, hi: 2.4 }, { a: 4.13, b: 5.07, lo: 0, hi: 2.4 }, { a: 5.08, b: 6.07, lo: 0.1, hi: 2.4 }, { a: 8.86, b: 9.75, lo: 0.6, hi: 2.4 }];
  const oR = [{ a: 0.50, b: 2.20, lo: 0, hi: 2.4 }, { a: 4.66, b: 5.54, lo: 0.6, hi: 2.4 }, { a: 8.00, b: 9.70, lo: 0, hi: 2.4 }];
  const oT = [{ a: 1.13, b: 2.01, lo: 0.6, hi: 2.4 }];
  const oB = [{ a: 0.69, b: 1.57, lo: 0.6, hi: 2.4 }, { a: 2.59, b: 5.37, lo: 0, hi: 2.6 }];
  exteriorShell(lv, B, H, oL, oR, oT, oB);
  // fills
  windowFill('z', -0.3, 0.46, 1.33, 1.05, 2.4, lv);
  windowFill('z', -0.5, 5.08, 6.07, 0.1, 2.4, lv, { mullions: 1 });                // side light next to front door
  box(-0.56, -0.44, 0, 2.4, 4.07, 4.13, M.frame, lv); box(-0.56, -0.44, 2.33, 2.4, 4.07, 5.08, M.frame, lv);
  doorLeaf(-0.44, 4.13, 0.25, 0.94, B, lv, M.doorWood, 2.33);                    // front door, open inwards
  windowFill('z', -0.3, 8.86, 9.75, 0.6, 2.4, lv);
  windowFill('z', 6.3, 4.66, 5.54, 0.6, 2.4, lv, { outside: 1 });
  windowFill('x', -0.3, 1.13, 2.01, 0.6, 2.4, lv);
  windowFill('x', 10.5, 0.69, 1.57, 0.6, 2.4, lv, { outside: 1 });
  // garden doors: fixed half (glass) + opening half (leaf open outwards)
  windowFill('z', 6.3, 0.50, 1.35, 0.0, 2.4, lv, { mullions: 0, sill: false });
  box(6.25, 6.35, 0, 2.4, 1.35, 1.40, M.frame, lv); box(6.25, 6.35, 2.33, 2.4, 1.35, 2.20, M.frame, lv);
  doorLeaf(6.42, 2.20, Math.PI / 2 - 1.75, 0.85, B, lv, glassDoorMat(), 2.33);
  windowFill('z', 6.3, 8.85, 9.70, 0.0, 2.4, lv, { mullions: 0, sill: false });
  box(6.25, 6.35, 0, 2.4, 8.80, 8.85, M.frame, lv); box(6.25, 6.35, 2.33, 2.4, 8.0, 8.85, M.frame, lv);
  doorLeaf(6.42, 8.0, -Math.PI / 2 + 1.75, 0.85, B, lv, glassDoorMat(), 2.33);

  // bay window (erker) on the bottom facade
  const bx0 = 2.13, bx1 = 5.83, bz1 = 11.84, bs = 0.53;   // bs = window sill height (measured)
  box(bx0, bx1, 0, bs, bz1 - 0.21, bz1, M.cladding, lv, { collide: true });
  box(bx0, bx0 + 0.21, 0, bs, ZO1, bz1, M.cladding, lv, { collide: true });
  box(bx1 - 0.21, bx1, 0, bs, ZO1, bz1, M.cladding, lv, { collide: true });
  windowFill('x', bz1 - 0.1, bx0 + 0.05, bx1 - 0.05, bs, 2.55, lv, { mullions: 2, transom: 2.1, outside: 1 });
  windowFill('z', bx0 + 0.1, ZO1, bz1 - 0.05, bs, 2.55, lv, { mullions: 0, transom: 2.1, sill: false });
  windowFill('z', bx1 - 0.1, ZO1, bz1 - 0.05, bs, 2.55, lv, { mullions: 0, transom: 2.1, sill: false });
  box(bx0 - 0.1, bx1 + 0.1, 2.55, 2.85, ZO1 - 0.02, bz1 + 0.1, M.trim, 1);
  box(bx0, bx1, 2.55, 2.6, ZO1 - 0.45, bz1 - 0.21, M.ceiling, 1, { cast: false });

  // inside of the bay: plastered like the living room, white skirting, dark sill
  { const t = 0.012, x0 = bx0 + 0.21, x1 = bx1 - 0.21, z1 = bz1 - 0.21, p = M.plaster, sill = C(0x1e2224, 0.25), nc = { cast: false };
    box(x0, x1, 0, bs, z1 - t, z1, p, lv, nc); box(x0, x0 + t, 0, bs, ZO1, z1, p, lv, nc); box(x1 - t, x1, 0, bs, ZO1, z1, p, lv, nc);
    box(x0, 2.59 + t, 0, 2.55, ZO1, ZO1 + t, p, lv, nc); box(5.37 - t, x1, 0, 2.55, ZO1, ZO1 + t, p, lv, nc);
    box(2.59, 2.59 + t, 0, 2.55, IN_L, ZO1, p, lv, nc); box(5.37 - t, 5.37, 0, 2.55, IN_L, ZO1, p, lv, nc);
    box(x0, x1, bs - 0.018, bs + 0.002, z1 - 0.04, z1 + 0.07, sill, lv, nc); box(x0 - 0.07, x0 + 0.04, bs - 0.018, bs + 0.002, ZO1 + t, z1 - 0.04, sill, lv, nc); box(x1 - 0.04, x1 + 0.07, bs - 0.018, bs + 0.002, ZO1 + t, z1 - 0.04, sill, lv, nc);
    box(x0 + t, x1 - t, 0, 0.09, z1 - t - 0.012, z1 - t, M.trim, lv, nc); box(x0 + t, x0 + t + 0.012, 0, 0.09, ZO1 + t, z1 - t, M.trim, lv, nc); box(x1 - t - 0.012, x1 - t, 0, 0.09, ZO1 + t, z1 - t, M.trim, lv, nc); }

  // interior walls (10 cm stud / brick)
  const W = (axis, f0, f1, s0, s1, ops) => wall(axis, f0, f1, s0, s1, B, CEIL, ops, M.plaster, lv);
  W('x', 2.67, 2.79, 0, 2.77);                                          // kitchen | toilet & meter cupboard
  box(1.10, 1.83, B, B + CEIL, 2.79, 3.83, M.plaster, lv, { collide: true }); // shaft
  W('x', 3.70, 3.83, 0, 1.10, [{ a: 0.04, b: 1.02, lo: 0, hi: DOOR_HI }]);    // toilet door wall
  W('x', 3.19, 3.24, 1.83, 2.67, [{ a: 1.85, b: 2.66, lo: 0, hi: DOOR_HI }]);   // meter cupboard front
  W('z', 2.67, 2.77, 2.67, 6.54, [{ a: 3.95, b: 4.90, lo: 0, hi: 2.3 }]); // hall | living
  W('x', 4.93, 5.04, 1.60, 2.67, [{ a: 1.73, b: 2.645, lo: 0, hi: DOOR_HI }]);                                       // under-stairs cupboard
  W('x', 6.41, 6.54, 0, 2.77);                                          // stairs | living
  // doors: hinge sides from the drawing, types from the door order
  doorFrame('x', 3.70, 3.83, 0.04, 1.02, B, lv); doorFrame('x', 3.19, 3.24, 1.85, 2.66, B, lv); doorFrame('x', 4.93, 5.04, 1.73, 2.645, B, lv);
  panelDoor(0.09, 3.83, 0.45, 0.88, B, lv, 'AE48', { handle: 'mood', lock: true });                     // toilet, ajar
  panelDoor(2.61, 3.222, Math.PI, 0.71, B, lv, 'AE44', { handle: 'mood', sides: [-1] });                // meter cupboard, closed
  panelDoor(2.595, 4.948, Math.PI, 0.815, B, lv, 'AE44', { handle: 'mood', sides: [1] });               // under-stairs cupboard, closed
  colliders.push({ x0: 1.85, x1: 2.66, z0: 3.19, z1: 3.24, y0: 0, y1: 2.3, lvl: lv }, { x0: 1.73, x1: 2.645, z0: 4.93, z1: 5.04, y0: 0, y1: 2.3, lvl: lv });

  // ceiling (bottom of first floor package) — with stair hole
  ceilingWithHole(lv, B + CEIL, L1 - 0.02);

  room('Kitchen', lv, [[0, 6, 0, 2.67]], [4.2, 2.4]);
  room('Toilet', lv, [[0, 1.1, 2.79, 3.7]], [0.55, 3.55, 0.45]);
  room('Meter cupboard', lv, [[1.83, 2.67, 2.79, 3.19]]);
  room('Hall', lv, [[0, 2.67, 3.24, 6.41]], [1.4, 4.35, 0.8]);
  room('Living room', lv, [[2.77, 6, 2.67, 6.54], [0, 6, 6.54, 10.2], [2.34, 5.63, 10.2, 11.63]], [3.0, 9.5]);
}

function glassDoorMat() { return M.glass; }

// exterior wall shell for one storey: dark cladding outside (5 cm) + plastered inner leaf
function exteriorShell(lv, B, top, oL, oR, oT, oB, opt = {}) {
  const h = top - B;
  // long walls (along Z)
  const cl = (f0, f1, s0, s1, o) => wall('z', f0, f1, s0, s1, B, h, o, M.cladding, lv);
  if (opt.crossGable !== false) {
    cl(XO0, XO0 + 0.05, ZO0, 3.0, oL); cl(-0.58, XO0 + 0.05, 3.0, 7.15, oL); cl(XO0, XO0 + 0.05, 7.15, ZO1, oL);
  } else cl(XO0, XO0 + 0.05, ZO0, ZO1, oL);
  wall('z', XO0 + 0.05, 0, ZO0 + 0.05, ZO1 - 0.05, B, h, oL, M.plaster, lv);
  cl(XO1 - 0.05, XO1, ZO0, ZO1, oR);
  wall('z', IN_W, XO1 - 0.05, ZO0 + 0.05, ZO1 - 0.05, B, h, oR, M.plaster, lv);
  // end walls (along X)
  wall('x', ZO0, ZO0 + 0.05, XO0 + 0.05, XO1 - 0.05, B, h, oT, M.cladding, lv);
  wall('x', ZO0 + 0.05, 0, 0, IN_W, B, h, oT, M.plaster, lv);
  wall('x', ZO1 - 0.05, ZO1, XO0 + 0.05, XO1 - 0.05, B, h, oB, M.cladding, lv);
  wall('x', IN_L, ZO1 - 0.05, 0, IN_W, B, h, oB, M.plaster, lv);
  // white corner boards & storey band (as on the elevations)
  if (opt.band) {
    box(XO0 - 0.05, XO0, top - 0.25, top - 0.1, ZO0, ZO1, M.trim, lv); box(XO1, XO1 + 0.05, top - 0.25, top - 0.1, ZO0, ZO1, M.trim, lv);
  }
}

// floor/ceiling package with the stair hole (x 0..2.65, z 5.30..6.40)
function ceilingWithHole(lv, y0, y1, extra = []) {
  const lvlAbove = lv + 1;
  const parts = [[0, IN_W, 0, 5.30], [2.65, IN_W, 5.30, 6.40], [0, IN_W, 6.40, IN_L], ...extra];
  for (const [x0, x1, z0, z1] of parts) {
    box(x0, x1, y0, y1, z0, z1, [M.slabEdge, M.slabEdge, M.slabEdge, M.ceiling, M.slabEdge, M.slabEdge], lvlAbove, { collide: true, cast: true });
  }
}

// ================================================================= FIRST FLOOR (level 1)
{
  const lv = 1, B = L1;
  floorRect(0, 2.72, 0, 2.67, B, M.planks, lv);                 // bedroom 3
  floorRect(1.70, 2.72, 2.67, 3.70, B, M.planks, lv);
  floorRect(2.84, IN_W, 0, 3.70, B, M.planks, lv);              // bedroom 2
  floorRect(0, 1.05, 2.79, 3.70, B, M.floorGrey, lv);        // toilet
  floorRect(0, 3.87, 3.83, 5.30, B, M.planks, lv);              // landing
  floorRect(2.65, 3.87, 5.30, 6.40, B, M.planks, lv);
  floorRect(3.98, IN_W, 3.83, 7.55, B, M.pour, lv);          // bathroom
  floorRect(0, IN_W, 6.54, IN_L, B, M.carpet, lv);           // bedroom 1
  floorRect(0, 3.87, 6.40, 6.54, B, M.planks, lv);
  floorRect(3.87, IN_W, 7.55, 7.66, B, M.carpet, lv, false);
  walkRects.push({ x0: 0, x1: 6, z0: 3.6, z1: 3.9, y: B }, { x0: 3.8, x1: 4.05, z0: 4.85, z1: 5.83, y: B }, { x0: 2.9, x1: 3.85, z0: 6.35, z1: 6.6, y: B });

  const oL = [{ a: 0.47, b: 1.32, lo: 0.85, hi: 2.45 }, { a: 3.90, b: 4.37, lo: 0.5, hi: 2.55 }, { a: 4.87, b: 5.34, lo: 0.5, hi: 2.55 }, { a: 5.84, b: 6.31, lo: 0.5, hi: 2.55 }, { a: 8.73, b: 9.58, lo: 0.85, hi: 2.45 }];
  const oR = [{ a: 0.46, b: 1.33, lo: 0.85, hi: 2.45 }, { a: 4.66, b: 5.54, lo: 1.1, hi: 2.45 }, { a: 8.72, b: 9.59, lo: 0.85, hi: 2.45 }];
  const oT = [{ a: 1.09, b: 1.96, lo: 0.85, hi: 2.45 }, { a: 3.94, b: 4.81, lo: 0.85, hi: 2.45 }];
  const oB = [{ a: 0.65, b: 1.52, lo: 0.85, hi: 2.45 }, { a: 2.84, b: 5.25, lo: 0.85, hi: 2.45 }];
  exteriorShell(lv, B, SIDE_TOP, oL, oR, oT, oB);
  box(XO0 - 0.06, XO1 + 0.06, B - 0.12, B + 0.02, ZO0 - 0.06, ZO0, M.trim, lv); // storey bands
  box(XO0 - 0.06, XO1 + 0.06, B - 0.12, B + 0.02, ZO1, ZO1 + 0.06, M.trim, lv);
  box(XO0 - 0.06, XO0, B - 0.12, B + 0.02, ZO0, 3.0, M.trim, lv); box(XO0 - 0.06, XO0, B - 0.12, B + 0.02, 7.15, ZO1, M.trim, lv);
  box(XO1, XO1 + 0.06, B - 0.12, B + 0.02, ZO0, ZO1, M.trim, lv);
  for (const o of oL) windowFill('z', -0.3, o.a, o.b, B + o.lo, B + o.hi, lv, { mullions: o.b - o.a < 0.6 ? 0 : undefined, base: B });
  for (const o of oR) windowFill('z', 6.3, o.a, o.b, B + o.lo, B + o.hi, lv, { outside: 1, base: B });
  for (const o of oT) windowFill('x', -0.3, o.a, o.b, B + o.lo, B + o.hi, lv, { base: B });
  for (const o of oB) windowFill('x', 10.5, o.a, o.b, B + o.lo, B + o.hi, lv, { outside: 1, base: B, mullions: o.b - o.a > 2 ? 2 : undefined });

  const W = (axis, f0, f1, s0, s1, ops) => wall(axis, f0, f1, s0, s1, B, CEIL, ops, M.plaster, lv);
  W('x', 2.67, 2.79, 0, 1.70);                                           // bedroom 3 | toilet
  W('z', 1.05, 1.30, 2.79, 3.70); box(1.30, 1.70, B, B + CEIL, 2.67, 3.70, M.plaster, lv, { collide: true }); // shaft
  W('z', 2.72, 2.84, 0, 3.83);                                           // bedroom 3 | bedroom 2
  W('x', 3.70, 3.83, 0, IN_W, [{ a: 0.04, b: 1.02, lo: 0, hi: DOOR_HI }, { a: 1.73, b: 2.71, lo: 0, hi: DOOR_HI }, { a: 2.86, b: 3.84, lo: 0, hi: DOOR_HI }]);
  W('z', 3.87, 3.98, 3.83, 7.66, [{ a: 4.85, b: 5.83, lo: 0, hi: DOOR_HI }]); // landing | bathroom
  W('x', 7.55, 7.66, 3.98, IN_W);                                        // bathroom | bedroom 1
  W('x', 6.40, 6.54, 0, 3.87, [{ a: 2.87, b: 3.85, lo: 0, hi: DOOR_HI }]);   // landing | bedroom 1
  for (const [a, b] of [[0.04, 1.02], [1.73, 2.71], [2.86, 3.84]]) doorFrame('x', 3.70, 3.83, a, b, B, lv);
  doorFrame('z', 3.87, 3.98, 4.85, 5.83, B, lv); doorFrame('x', 6.40, 6.54, 2.87, 3.85, B, lv);
  panelDoor(0.09, 3.83, 0.45, 0.88, B, lv, 'CA15', { handle: 'enzi', lock: true });                     // toilet, ajar
  panelDoor(2.66, 3.69, -Math.PI / 2, 0.88, B, lv, 'CA08', { handle: 'enzi' });                         // bedroom 3
  panelDoor(2.91, 3.69, -Math.PI / 2, 0.88, B, lv, 'CA08', { handle: 'enzi' });                         // bedroom 2, opens against the wardrobe wall (photo)
  panelDoor(3.86, 4.90, Math.PI - 0.35, 0.88, B, lv, 'CA15', { handle: 'enzi', lock: true });           // bathroom, opens onto the landing
  panelDoor(3.80, 6.55, Math.PI / 2, 0.88, B, lv, 'CA08', { handle: 'enzi' });                          // bedroom 1
  // railings around the stair hole
  railing(lv, B, [[0.85, 5.30], [1.81, 5.30]]);
  railing(lv, B, [[2.65, 5.30], [2.65, 6.40]]);
  ceilingWithHole(lv, L1 + CEIL, L2 - 0.02, [[-0.37, 0, 3.0, 7.15]]);

  room('Bedroom 3', lv, [[0, 2.72, 0, 2.67], [1.7, 2.72, 2.67, 3.7]], [1.35, 1.8]);
  room('Bedroom 2', lv, [[2.84, 6, 0, 3.7]], [4.4, 3.1]);
  room('Toilet', lv, [[0, 1.05, 2.79, 3.7]], [0.52, 3.55, 0.45]);
  room('Landing', lv, [[0, 3.87, 3.83, 5.3], [2.65, 3.87, 5.3, 6.4]], [1.5, 4.3, 0.8]);
  room('Bathroom', lv, [[3.98, 6, 3.83, 7.55]], [5.0, 5.4, 0.8]);
  room('Bedroom 1', lv, [[0, 6, 6.54, 10.2], [0, 3.87, 6.4, 6.54]], [2.4, 9.6]);
}

function railing(lv, B, pts, h = 1.0) {
  const [[ax, az], [bx, bz]] = pts;
  const x0 = Math.min(ax, bx) - 0.025, x1 = Math.max(ax, bx) + 0.025, z0 = Math.min(az, bz) - 0.025, z1 = Math.max(az, bz) + 0.025;
  box(x0, x1, B + h - 0.05, B + h, z0, z1, M.rail, lv, { collide: false });
  box(x0, x1, B, B + 0.08, z0, z1, M.rail, lv);
  const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.11);
  for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; box(x - 0.015, x + 0.015, B, B + h, z - 0.015, z + 0.015, M.rail, lv, { cast: false }); }
  colliders.push({ x0, x1, z0, z1, y0: B, y1: B + h, lvl: lv });
}

// ================================================================= ATTIC (level 2) + ROOF (level 3)
{
  const lv = 2, B = L2;
  floorRect(0, IN_W, 0, 5.30, B, M.greenFloor, lv);
  floorRect(2.65, IN_W, 5.30, 6.40, B, M.greenFloor, lv);
  floorRect(0, IN_W, 6.40, IN_L, B, M.greenFloor, lv);
  floorRect(-0.37, 0, 3.0, 7.15, B, M.greenFloor, lv);
  // knee walls (kniescho t) at 1.0+ m line, interrupted by the front gable nook
  const KH = roofUnder(0.62) - B;
  const knee = (x0, x1, z0, z1) => box(x0, x1, B, B + KH, z0, z1, M.ply, lv, { collide: true });
  knee(0.60, 0.64, 0, 3.96); knee(0.60, 0.64, 6.40, IN_L); knee(5.36, 5.40, 0, IN_L);
  knee(-0.37, 0.64, 3.94, 3.98); knee(-0.37, 0.64, 6.40, 6.44);
  railing(lv, B, [[-0.37, 5.30], [1.81, 5.30]]);
  railing(lv, B, [[2.65, 5.30], [2.65, 6.40]]);
  railing(lv, B, [[0.64, 6.40], [2.65, 6.40]]);
  // gable end walls (triangles) with attic window
  const gable = (z0, z1) => {
    const shape = new THREE.Shape();
    shape.moveTo(XO0, SIDE_TOP); shape.lineTo(XO1, SIDE_TOP); shape.lineTo(XO1, roofUnder(XO1) + 0.02); shape.lineTo(3.0, RIDGE); shape.lineTo(XO0, roofUnder(XO0) + 0.02); shape.closePath();
    const hole = new THREE.Path(); const wy0 = B + 1.4, wy1 = B + 2.5;
    hole.moveTo(2.58, wy0); hole.lineTo(3.44, wy0); hole.lineTo(3.44, wy1); hole.lineTo(2.58, wy1); hole.closePath(); shape.holes.push(hole);
    for (const [d0, d1, m] of [[z0, z0 + 0.05, M.cladding], [z0 + 0.05, z1 - 0.05, M.ply], [z1 - 0.05, z1, M.cladding]]) {
      const g = new THREE.ExtrudeGeometry(shape, { depth: d1 - d0, bevelEnabled: false });
      g.translate(0, 0, d0);
      if (m.map) { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / m.map.userData.metres, p.getY(i) / m.map.userData.metres); }
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; levelGroups[lv].add(mesh);
    }
    const outerZ = z0 < 0 ? z0 + 0.15 : z1 - 0.15;
    windowFill('x', outerZ, 2.58, 3.44, wy0, wy1, lv, { mullions: 0, outside: z0 < 0 ? -1 : 1, base: B });
  };
  gable(ZO0, 0); gable(IN_L, ZO1);
  // white eave band continuing across both gable ends (as on the photos)
  box(XO0 - 0.1, XO1 + 0.1, SIDE_TOP - 0.06, SIDE_TOP + 0.1, ZO0 - 0.12, ZO0, M.trim, 2);
  box(XO0 - 0.1, XO1 + 0.1, SIDE_TOP - 0.06, SIDE_TOP + 0.1, ZO1, ZO1 + 0.12, M.trim, 2);
  // front cross gable (dwarskap) above the entrance: wall with tall slot window
  {
    const z0 = 3.0, z1 = 7.15, zc = (z0 + z1) / 2, peak = 9.2;
    const shape = new THREE.Shape();
    shape.moveTo(-z1, SIDE_TOP); shape.lineTo(-z0, SIDE_TOP); shape.lineTo(-zc, peak); shape.closePath();
    const hole = new THREE.Path(); hole.moveTo(-zc - 0.22, 6.1); hole.lineTo(-zc + 0.22, 6.1); hole.lineTo(-zc + 0.22, 8.0); hole.lineTo(-zc - 0.22, 8.0); hole.closePath(); shape.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.21, bevelEnabled: false });
    const m4 = new THREE.Matrix4().set(0, 0, 1, -0.58, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
    g.applyMatrix4(m4);
    { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / 0.88, p.getY(i) / 0.88); }
    const mesh = new THREE.Mesh(g, M.cladding);
    mesh.castShadow = mesh.receiveShadow = true; levelGroups[2].add(mesh);
    windowFill('z', -0.5, zc - 0.22, zc + 0.22, 6.1, 8.0, 2, { mullions: 0, sill: false });
    // white barge boards
    const k = (peak - SIDE_TOP) / ((z1 - z0) / 2);
    for (const s of [-1, 1]) {
      const len = Math.hypot((z1 - z0) / 2 + 0.3, ((z1 - z0) / 2 + 0.3) * k);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, len), M.trim);
      b.position.set(-0.63, (peak + SIDE_TOP - 0.3 * k) / 2 + 0.05, zc + s * ((z1 - z0) / 4 + 0.15));
      b.rotation.x = s * Math.atan(k); b.castShadow = true; levelGroups[3].add(b);
    }
    // cross roof — clipped by the main roof so it stops where the two meet
    const T = 0.2, cosM = 1 / Math.hypot(1, SLOPE);
    const cMain = 6.9 - SLOPE * 0.62 + T / cosM;
    const nM = new THREE.Vector3(-SLOPE, 1, 0); const lenM = nM.length(); nM.normalize();
    const clipMain = new THREE.Plane(nM, -cMain / lenM);
    const crossMat = M.roof.clone(); crossMat.clippingPlanes = [clipMain]; crossMat.clipShadows = true;
    for (const s of [-1, 1]) {
      const zEave = zc + s * ((z1 - z0) / 2 + 0.3), yEave = peak - k * Math.abs(zEave - zc);
      const zr = zc, yr = peak;
      const slopeLen = Math.hypot(zEave - zr, yEave - yr) + 0.05;
      const geo = new THREE.BoxGeometry(3.9, T, slopeLen);
      const mesh2 = new THREE.Mesh(geo, crossMat);
      const ang = Math.atan2(yr - yEave, Math.abs(zr - zEave));
      mesh2.rotation.x = s > 0 ? ang : -ang;
      const midZ = (zEave + zr) / 2, midY = (yEave + yr) / 2;
      const nZ = s * Math.sin(ang), nY = Math.cos(ang);
      mesh2.position.set(-0.85 + 3.9 / 2, midY + nY * T / 2, midZ + nZ * T / 2);
      mesh2.castShadow = mesh2.receiveShadow = true; levelGroups[3].add(mesh2);
    }
    // main roof: clipping planes = top surface of the cross roof (remove main roof inside the cross gable)
    const kCos = 1 / Math.hypot(1, k), top0 = peak + T / kCos;
    const nA = new THREE.Vector3(0, 1, -k), lA = nA.length(); nA.normalize();
    const nB = new THREE.Vector3(0, 1, k), lB = nB.length(); nB.normalize();
    const planeA = new THREE.Plane(nA, -(top0 - k * zc) / lA);
    const planeB = new THREE.Plane(nB, -(top0 + k * zc) / lB);
    buildMainRoof([planeA, planeB], z0 - 0.3, z1 + 0.3);
  }
  // chimney
  box(2.72, 3.28, RIDGE - 0.6, RIDGE + 0.9, 2.45, 2.95, M.cladding, 3);
  box(2.66, 3.34, RIDGE + 0.9, RIDGE + 1.0, 2.39, 3.01, M.chimney, 3);

  room('Attic', lv, [[0, 6, 0, 10.2], [-0.37, 0, 3, 7.15]], [3.6, 8.2]);
}

function buildMainRoof(clipPlanes, cz0, cz1) {
  const T = 0.2, over = 0.4, zA = ZO0 - 0.3, zB = ZO1 + 0.3;
  const xe = XO0 - over, ye = roofUnder(XO0) - SLOPE * over; // eave (left), roofUnder only valid inside, extend linearly
  const yR = RIDGE;
  const len = Math.hypot(3.0 - xe, yR - ye) + 0.12;
  const ang = Math.atan2(yR - ye, 3.0 - xe);
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  const mkSlab = (side, z0, z1, mat) => {
    const geo = new THREE.BoxGeometry(len, T, z1 - z0);
    // texture along the slope
    { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.2, p.getZ(i) / 2.2); }
    const mats = [mat, mat, mat, M.roofUnder, mat, mat];
    const m = new THREE.Mesh(geo, mats);
    const midX = (xe + 3.0) / 2, midY = (ye + yR) / 2;
    if (side < 0) { m.position.set(midX + nx * T / 2, midY + ny * T / 2, (z0 + z1) / 2); m.rotation.z = ang; }
    else { m.position.set(IN_W - midX - nx * T / 2, midY + ny * T / 2, (z0 + z1) / 2); m.rotation.z = -ang; }
    m.castShadow = m.receiveShadow = true; levelGroups[3].add(m);
  };
  const clipped = M.roof.clone(); clipped.clippingPlanes = clipPlanes; clipped.clipIntersection = true; clipped.clipShadows = true;
  mkSlab(-1, zA, cz0, M.roof); mkSlab(-1, cz0, cz1, clipped); mkSlab(-1, cz1, zB, M.roof);
  mkSlab(1, zA, zB, M.roof);
  // ridge cap, fascias and gutters
  box(2.9, 3.1, yR + 0.12, yR + 0.3, zA, zB, M.chimney, 3);
  for (const s of [-1, 1]) {
    const x = s < 0 ? xe - 0.05 : IN_W - xe + 0.05;
    if (s < 0) { box(x - 0.08, x + 0.08, ye - 0.12, ye + 0.1, zA, cz0 + 0.05, M.trim, 3); box(x - 0.08, x + 0.08, ye - 0.12, ye + 0.1, cz1 - 0.05, zB, M.trim, 3); }
    else box(x - 0.08, x + 0.08, ye - 0.12, ye + 0.1, zA, zB, M.trim, 3);
  }
  // solar panels: 3 x 3 on the front slope south of the cross gable, 6 x 3 on the rear slope
  const panel = (side, d, zc) => {
    const px = xe + Math.cos(ang) * d + nx * (T + 0.05), py = ye + Math.sin(ang) * d + ny * (T + 0.05);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.04, 0.99), [M.metal, M.metal, M.solar, M.metal, M.metal, M.metal]);
    m.position.set(side < 0 ? px : IN_W - px, py, zc); m.rotation.z = side < 0 ? ang : -ang;
    m.castShadow = true; levelGroups[3].add(m);
  };
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (!(r === 2 && c === 2)) panel(-1, 1.45 + r * 1.7, -0.05 + c * 1.02);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) panel(1, 1.45 + r * 1.7, 1.2 + c * 1.02);
  // barge boards along the gable ends
  for (const z of [zA - 0.03, zB + 0.03]) for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.25, 0.06), M.trim);
    const midX = (xe + 3.0) / 2, midY = (ye + yR) / 2;
    if (s < 0) { b.position.set(midX, midY + 0.05, z); b.rotation.z = ang; }
    else { b.position.set(IN_W - midX, midY + 0.05, z); b.rotation.z = -ang; }
    b.castShadow = true; levelGroups[3].add(b);
  }
}

// ================================================================= STAIRS
// Quarter-winder U stair inside the hole x 0..2.65, z 5.30..6.40 (same footprint on both floors).
// Walk line: start top-left going +z, turn, along +x, turn, arrive top-right going -z.
const stairs = [];
function buildStair(base, rise, lvl, solid) {
  const r = 0.42, pts = [];
  const push = (x, z) => pts.push(new THREE.Vector2(x, z));
  push(0.42, 5.30);
  for (let a = 180; a >= 90; a -= 7.5) push(0.84 + r * Math.cos(a * Math.PI / 180), 5.56 + r * Math.sin(a * Math.PI / 180));
  for (let a = 90; a >= 0; a -= 7.5) push(1.81 + r * Math.cos(a * Math.PI / 180), 5.56 + r * Math.sin(a * Math.PI / 180));
  push(2.23, 5.30);
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const Ltot = cum[cum.length - 1], N = 15, run = Ltot / N, rh = rise / N;
  const at = d => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1]); return { p: pts[i - 1].clone().lerp(pts[i], t), dir: pts[i].clone().sub(pts[i - 1]).normalize() }; };
  for (let i = 0; i < N - 1; i++) {
    const { p, dir } = at((i + 0.5) * run);
    const top = base + (i + 1) * rh;
    const th = solid ? top - base : 0.22;
    const g = new THREE.BoxGeometry(run * 1.5, th, 0.86);
    const m = new THREE.Mesh(g, M.stairWood);
    m.position.set(p.x, top - th / 2, p.y); m.rotation.y = -Math.atan2(dir.y, dir.x);
    m.castShadow = m.receiveShadow = true; levelGroups[lvl].add(m);
  }
  // central post / closed well between the two flights
  box(0.88, 1.77, base, base + (solid ? rise : 0.1), 5.30, 5.50, M.doorWhite, lvl, { collide: !solid ? false : true });
  stairs.push({ pts, cum, Ltot, base, rise });
}
buildStair(L0, L1 - L0, 0, true);
buildStair(L1, L2 - L1, 1, false);
// closed well wall up to the 1st-floor railing and between flights on the 1st floor
box(0.88, 1.77, L1, L1 + 1.0, 5.30, 5.34, M.doorWhite, 1, { collide: true });
colliders.push({ x0: 0.88, x1: 1.77, z0: 5.30, z1: 5.50, y0: 0, y1: L2 + 1, lvl: 1 });
colliders.push({ x0: 2.64, x1: 2.69, z0: 5.30, z1: 6.40, y0: L1, y1: L2 + 1, lvl: 1 });
box(2.64, 2.69, L1, L2 - 0.3, 6.36, 6.40, M.rail, 1);

function stairHeight(st, x, z) {
  // nearest point on the walk line
  let best = 1e9, bd = 0;
  for (let i = 1; i < st.pts.length; i++) {
    const a = st.pts[i - 1], b = st.pts[i];
    const abx = b.x - a.x, abz = b.y - a.y, l2 = abx * abx + abz * abz;
    let t = ((x - a.x) * abx + (z - a.y) * abz) / l2; t = Math.max(0, Math.min(1, t));
    const px = a.x + abx * t, pz = a.y + abz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bd = st.cum[i - 1] + t * Math.sqrt(l2); }
  }
  if (best > 0.45) return null;
  if (x < -0.02 || x > 2.67 || z < 5.2 || z > 6.42) return null;
  return st.base + st.rise * Math.min(1, Math.max(0, (bd - 0.1) / (st.Ltot - 0.45)));
}

// ================================================================= FURNITURE
// builders create a group in local coordinates: origin = centre of footprint on the floor, front faces +z.
const F = {};
const bx = (g, w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; m.userData.furniture = true; g.add(m); return m; };
const cyl = (g, r, h, x, y, z, mat, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y + h / 2, z); m.castShadow = true; g.add(m); return m; };
F.sofa = (w = 2.2, d = 0.92, c = 0x56657a, arms = 'lr') => { const g = new THREE.Group(), m = C(c, 0.95);
  bx(g, w, 0.42, d, 0, 0.0, 0, m); bx(g, w, 0.45, 0.2, 0, 0.42, -d / 2 + 0.1, m);
  if (arms.includes('l')) bx(g, 0.18, 0.22, d, -w / 2 + 0.09, 0.42, 0, m); if (arms.includes('r')) bx(g, 0.18, 0.22, d, w / 2 - 0.09, 0.42, 0, m);
  const n = Math.round((w - 0.36) / 0.65); for (let i = 0; i < n; i++) bx(g, (w - 0.36) / n - 0.02, 0.1, d - 0.25, -w / 2 + 0.18 + (i + 0.5) * (w - 0.36) / n, 0.42, 0.08, C(c + 0x080808, 1));
  bx(g, 0.4, 0.35, 0.12, -w / 2 + 0.45, 0.5, -d / 2 + 0.27, C(0xd9b26a, 1)); bx(g, 0.4, 0.35, 0.12, w / 2 - 0.45, 0.5, -d / 2 + 0.27, C(0xe0d8c6, 1));
  return g; };
F.armchair = (c = 0xb8875a) => { const g = new THREE.Group(), m = C(c, 0.9);
  bx(g, 0.8, 0.42, 0.8, 0, 0, 0, m); bx(g, 0.8, 0.45, 0.16, 0, 0.42, -0.32, m); bx(g, 0.12, 0.2, 0.8, -0.34, 0.42, 0, m); bx(g, 0.12, 0.2, 0.8, 0.34, 0.42, 0, m); return g; };
F.coffeeTable = (w = 1.1, d = 0.6) => { const g = new THREE.Group();
  bx(g, w, 0.04, d, 0, 0.36, 0, C(0x8a6a48, 0.5)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.04, 0.36, 0.04, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), M.black);
  return g; };
F.rug = (w, d, c = 0xc9bfae) => { const g = new THREE.Group(); bx(g, w, 0.012, d, 0, 0, 0, C(c, 1)).castShadow = false; return g; };
F.tvUnit = (w = 1.8) => { const g = new THREE.Group();
  bx(g, w, 0.45, 0.42, 0, 0.0, 0, C(0x3c3a37, 0.6)); bx(g, 1.45, 0.84, 0.05, 0, 0.62, -0.05, M.black);
  bx(g, 0.3, 0.17, 0.25, 0, 0.45, -0.05, M.black); return g; };
F.chair = (c = 0x2f2f2f) => { const g = new THREE.Group(), m = C(c, 0.6);
  bx(g, 0.45, 0.05, 0.45, 0, 0.44, 0, m); bx(g, 0.45, 0.42, 0.04, 0, 0.49, -0.2, m);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.03, 0.44, 0.03, sx * 0.2, 0, sz * 0.2, m); return g; };
F.diningTable = (w = 1.8, d = 0.9, perSide = 3, ends = 0) => { const g = new THREE.Group();
  bx(g, w, 0.05, d, 0, 0.72, 0, C(0x9a7350, 0.5)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.06, 0.72, 0.06, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), C(0x9a7350, 0.5));
  for (let i = 0; i < perSide; i++) { const x = -w / 2 + (i + 0.5) * w / perSide;
    const a = F.chair(); a.position.set(x, 0, -d / 2 - 0.05); g.add(a);
    const b = F.chair(); b.position.set(x, 0, d / 2 + 0.05); b.rotation.y = Math.PI; g.add(b); }
  if (ends) for (const s of [-1, 1]) { const c = F.chair(); c.position.set(s * (w / 2 + 0.1), 0, 0); c.rotation.y = s * Math.PI / 2; g.add(c); }
  bx(g, 0.18, 0.25, 0.18, 0, 0.77, 0, C(0x7a9a6a)); return g; };
F.bed = (w = 1.6, l = 2.1, c = 0xe8e4dc) => { const g = new THREE.Group();
  bx(g, w + 0.06, 0.3, l, 0, 0, 0, C(0x8c7a66)); bx(g, w, 0.22, l - 0.08, 0, 0.3, 0.02, C(0xf5f3ef, 1));
  bx(g, w + 0.06, 1.0, 0.08, 0, 0, -l / 2 - 0.02, C(0x6e6a64, 0.9));
  bx(g, w + 0.02, 0.06, l * 0.62, 0, 0.52, l * 0.18, C(c, 1)); bx(g, w + 0.04, 0.3, 0.04, 0, 0.28, l / 2 - 0.0, C(c, 1));
  const np = w > 1.2 ? 2 : 1; for (let i = 0; i < np; i++) bx(g, w / np - 0.12, 0.12, 0.4, -w / 2 + (i + 0.5) * w / np, 0.52, -l / 2 + 0.3, C(0xffffff, 1));
  return g; };
// IKEA BJORKSNAS 180x200, birch: 214 long, 201 wide at the headboard (188 at the foot), 109 high, foot 55, 25 cm free below
F.bjorksnas = () => { const g = new THREE.Group(), w = C(0xd9b98f, 0.5), lin = C(0xb5a999, 1), lea = C(0xa9693f, 0.7), top = 0.67;
  const rod = (a, b, r0, r1 = r0, m = w) => { const A = new THREE.Vector3(...a), B2 = new THREE.Vector3(...b), d = B2.clone().sub(A), q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 16), m); q.position.copy(A).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); q.castShadow = q.receiveShadow = true; g.add(q); };
  for (const s of [-1, 1]) {
    rod([s * 0.915, 0, -0.97], [s * 0.915, 0.44, -0.97], 0.021, 0.025); rod([s * 0.915, 0.43, -0.97], [s * 0.98, 1.09, -1.045], 0.025, 0.021);   // head posts lean back
    rod([s * 0.915, 0, 1.045], [s * 0.915, 0.55, 1.045], 0.021, 0.025); bx(g, 0.025, 0.19, 1.98, s * 0.915, 0.25, 0.037, w);
  }
  bx(g, 1.80, 0.19, 0.025, 0, 0.25, 1.045, w); bx(g, 1.80, 0.19, 0.025, 0, 0.25, -0.97, w); bx(g, 1.79, 0.02, 1.96, 0, 0.31, 0.037, w);
  rod([-0.915, 0.525, 1.045], [0.915, 0.525, 1.045], 0.014); for (const x of [-0.45, 0, 0.45]) rod([x, 0.44, 1.045], [x, 0.525, 1.045], 0.009);
  const at = y => -0.97 - 0.075 * (y - 0.43) / 0.66; rod([-0.975, 1.05, at(1.05)], [0.975, 1.05, at(1.05)], 0.016); rod([-0.925, 0.52, at(0.52)], [0.925, 0.52, at(0.52)], 0.016);
  for (let i = 0; i < 17; i++) { const x = -0.8 + i * 0.1; rod([x, 0.52, at(0.52)], [x * 1.02, 1.05, at(1.05)], 0.007); }
  bx(g, 1.80, 0.27, 1.98, 0, 0.33, 0.035, C(0xf5f3ef, 1)); bx(g, 1.80, 0.07, 1.98, 0, 0.60, 0.035, C(0xffffff, 1));                                  // mattress and topper
  for (const s of [-1, 1]) {                                                 // linen back cushions on leather straps
    const c = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.50, 0.13, 4, 0.05), lin); c.position.set(s * 0.42, 0.79, -0.90); c.rotation.x = -0.12; c.castShadow = true; g.add(c);
    for (const t of [-0.3, 0.3]) { bx(g, 0.03, 0.06, 0.006, s * 0.42 + t, 1.02, at(1.05) + 0.02, lea); bx(g, 0.03, 0.006, 0.045, s * 0.42 + t, 1.066, at(1.05), lea); }
    const k = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.15, 0.46, 4, 0.06), C(0xffffff, 1)); k.position.set(s * 0.43, top + 0.09, -0.58); k.rotation.x = 0.22; k.castShadow = true; g.add(k);
  }
  const dv = new THREE.Mesh(new RoundedBoxGeometry(1.94, 0.24, 1.42, 4, 0.07), C(0xf0ece4, 1)); dv.position.set(0, top - 0.04, 0.30); dv.castShadow = dv.receiveShadow = true; g.add(dv);
  return g; };
// IKEA BJORKSNAS bedside table, birch: 48 x 38 x 69 cm, drawer with leather pull, slatted shelf
F.bjorksnasTable = () => { const g = new THREE.Group(), w = C(0xd9b98f, 0.5); bx(g, 0.48, 0.022, 0.38, 0, 0.668, 0, w); bx(g, 0.40, 0.12, 0.30, 0, 0.548, 0, w);
  for (const x of [-0.20, 0.20]) for (const z of [-0.15, 0.15]) cyl(g, 0.016, 0.668, x, 0, z, w, 14);
  for (const z of [-0.15, 0.15]) bx(g, 0.40, 0.02, 0.02, 0, 0.20, z, w); for (let i = 0; i < 7; i++) bx(g, 0.014, 0.014, 0.30, -0.165 + i * 0.055, 0.205, 0, w);
  bx(g, 0.022, 0.065, 0.014, 0, 0.58, 0.158, C(0xa9693f, 0.7)); return g; };
F.wardrobe = (w = 1.5, d = 0.6, h = 2.2, c = 0xeeeae2) => { const g = new THREE.Group(); bx(g, w, h, d, 0, 0, 0, C(c, 0.5));
  const n = Math.max(2, Math.round(w / 0.5)); for (let i = 1; i < n; i++) bx(g, 0.01, h - 0.1, 0.01, -w / 2 + i * w / n, 0.05, d / 2, C(0xa9a49b));
  for (let i = 0; i < n; i++) bx(g, 0.02, 0.25, 0.03, -w / 2 + (i + (i % 2 ? 0.12 : 0.88)) * w / n, 1.0, d / 2 + 0.01, M.metal); return g; };
F.desk = (w = 1.2, d = 0.6) => { const g = new THREE.Group(); bx(g, w, 0.03, d, 0, 0.72, 0, C(0xe9e5dd, 0.5));
  bx(g, 0.03, 0.72, d, -w / 2 + 0.02, 0, 0, M.black); bx(g, 0.03, 0.72, d, w / 2 - 0.02, 0, 0, M.black);
  bx(g, 0.55, 0.33, 0.03, 0, 0.8, -d / 2 + 0.12, M.black); bx(g, 0.45, 0.02, 0.15, 0, 0.75, 0.05, C(0x444444));
  const c = F.officeChair(); c.position.set(0, 0, d / 2 + 0.25); c.rotation.y = Math.PI; g.add(c); return g; };
F.officeChair = () => { const g = new THREE.Group(); cyl(g, 0.28, 0.04, 0, 0.02, 0, M.black, 5); cyl(g, 0.03, 0.4, 0, 0.05, 0, M.metal, 8);
  bx(g, 0.48, 0.07, 0.46, 0, 0.45, 0, C(0x2c3e50)); bx(g, 0.46, 0.5, 0.05, 0, 0.55, -0.22, C(0x2c3e50)); return g; };
F.bookcase = (w = 0.9, d = 0.32, h = 2.0) => { const g = new THREE.Group(), m = C(0xf0ede6, 0.5);
  bx(g, 0.02, h, d, -w / 2 + 0.01, 0, 0, m); bx(g, 0.02, h, d, w / 2 - 0.01, 0, 0, m); bx(g, w, 0.02, d, 0, h - 0.02, 0, m); bx(g, w, 0.01, 0.01, 0, 0, -d / 2, m);
  const pal = [0xa0392f, 0x2d5d7b, 0xd9a441, 0x4a7a4f, 0x6b4f7a, 0x333333, 0xcfc3a8];
  for (let s = 0; s < 5; s++) { const y = s * h / 5; bx(g, w, 0.02, d, 0, y, 0, m); let x = -w / 2 + 0.03;
    while (x < w / 2 - 0.08) { const bw = rnd(0.02, 0.05), bh = rnd(0.2, 0.3); bx(g, bw, bh, d * 0.8, x + bw / 2, y + 0.02, 0, C(pal[(Math.random() * pal.length) | 0])); x += bw + 0.003; if (Math.random() < 0.08) x += 0.12; } }
  return g; };
F.sideboard = (w = 1.8, d = 0.45, h = 0.8) => { const g = new THREE.Group(); bx(g, w, h - 0.12, d, 0, 0.12, 0, C(0x7b5a3e, 0.6));
  for (const s of [-1, 1]) bx(g, 0.04, 0.12, 0.04, s * (w / 2 - 0.08), 0, 0, M.black);
  const v = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.3, 12), C(0x3b6a8c, 0.3)); v.position.set(-w / 3, h + 0.15, 0); g.add(v); return g; };
F.plant = (h = 1.2) => { const g = new THREE.Group(); const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.35, 14), C(0xd6d1c7)); pot.position.y = 0.175; pot.castShadow = true; g.add(pot);
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(0.16, 0.26), 0), C(0x3f7a3a, 1)); s.position.set(rnd(-0.12, 0.12), 0.35 + rnd(0.15, h - 0.35), rnd(-0.12, 0.12)); s.castShadow = true; g.add(s); } return g; };
F.kitchenRun = (len) => { const g = new THREE.Group(); // along x, back at -z, depth 0.62
  bx(g, len, 0.86, 0.6, 0, 0.0, 0.01, C(0x2f3a40, 0.5)); bx(g, len, 0.04, 0.64, 0, 0.86, 0, C(0xe8e6e1, 0.3));
  for (let x = -len / 2 + 0.3; x < len / 2; x += 0.6) bx(g, 0.003, 0.8, 0.003, x + 0.3, 0.04, 0.32, M.black);
  bx(g, 0.5, 0.02, 0.4, len / 2 - 0.8, 0.9, 0, M.metal); // sink (under the window)
  cyl(g, 0.012, 0.3, len / 2 - 0.8, 0.9, -0.22, M.metal, 8);
  bx(g, 0.6, 0.01, 0.52, -len / 2 + 0.7, 0.9, 0, M.black); // hob
  bx(g, len / 2 - 0.05, 0.7, 0.35, (-len / 2 - 0.05) / 2, 1.5, -0.13, C(0x2f3a40, 0.5)); // wall units
  bx(g, 0.62, 2.2, 0.64, len / 2 - 0.31, 0, 0, C(0x2f3a40, 0.5)); // tall unit / fridge
  bx(g, 0.02, 0.6, 0.02, len / 2 - 0.55, 1.0, 0.33, M.metal); return g; };
F.island = (w, d) => { const g = new THREE.Group(); bx(g, w, 0.88, d - 0.2, 0, 0, -0.1, C(0x2f3a40, 0.5)); bx(g, w + 0.05, 0.04, d + 0.05, 0, 0.88, 0, C(0xe8e6e1, 0.3));
  for (let i = 0; i < 2; i++) { const s = new THREE.Group(); cyl(s, 0.17, 0.05, 0, 0.62, 0, C(0x9a7350)); cyl(s, 0.02, 0.62, 0, 0, 0, M.black, 6); s.position.set(-w / 4 + i * w / 2, 0, d / 2 + 0.3); g.add(s); }
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), C(0xffffff, 0.3)); bowl.rotation.x = Math.PI; bowl.position.set(0, 1.04, -0.05); g.add(bowl);
  return g; };
F.toilet = () => { const g = new THREE.Group();   // wall-hung, flush plate on the wall
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.26, 18), M.porcelain); bowl.scale.z = 1.45; bowl.position.set(0, 0.29, 0.0); bowl.castShadow = true; g.add(bowl);
  bx(g, 0.36, 0.06, 0.2, 0, 0.16, -0.2, M.porcelain); bx(g, 0.37, 0.03, 0.52, 0, 0.42, 0.0, M.porcelain);
  bx(g, 0.16, 0.24, 0.01, 0, 1.0, -0.3, C(0xc9ccd0, 0.3, 0.7)); return g; };
F.basin = (w = 0.45, d = 0.3) => { const g = new THREE.Group(); bx(g, w, 0.14, d, 0, 0.72, 0, M.porcelain); cyl(g, 0.012, 0.14, 0, 0.86, -d / 2 + 0.05, M.metal, 8);
  bx(g, w, 0.6, 0.02, 0, 1.05, -d / 2, C(0xdde7ea, 0.05, 0.5)); return g; };
F.vanity = (w) => { const g = new THREE.Group(), oak = C(0x9b7451, 0.6);
  bx(g, w, 0.5, 0.45, 0, 0.35, 0.0, oak); bx(g, w - 0.02, 0.004, 0.004, 0, 0.6, 0.226, C(0x5d4632)); bx(g, 0.004, 0.5, 0.004, 0, 0.35, 0.226, C(0x5d4632));
  for (const sx of [-1, 1]) bx(g, 0.18, 0.012, 0.012, sx * w / 4, 0.75, 0.232, M.metal), bx(g, 0.18, 0.012, 0.012, sx * w / 4, 0.5, 0.232, M.metal);
  bx(g, w, 0.12, 0.47, 0, 0.85, 0.0, M.porcelain);
  for (const sx of w > 1 ? [-1, 1] : [0]) { bx(g, 0.42, 0.01, 0.3, sx * w / 4, 0.965, 0.04, C(0xe9eef0, 0.15)); cyl(g, 0.014, 0.2, sx * w / 4, 0.97, -0.17, M.metal, 10); bx(g, 0.02, 0.02, 0.12, sx * w / 4, 1.15, -0.12, M.metal); }
  bx(g, w, 0.6, 0.02, 0, 1.2, -0.24, C(0xdde7ea, 0.05, 0.7)); return g; };
F.bath = (w = 1.8, d = 0.8) => { const g = new THREE.Group(); bx(g, w, 0.55, d, 0, 0, 0, M.porcelain);
  bx(g, w - 0.16, 0.02, d - 0.16, 0, 0.54, 0, C(0xcfe3ea, 0.1)); cyl(g, 0.015, 0.2, w / 2 - 0.15, 0.55, 0, M.metal, 8); return g; };
F.shower = (w, d) => { const g = new THREE.Group(); bx(g, w, 0.03, d, 0, 0, 0, C(0xe6e6e6, 0.3));
  const gl = new THREE.Mesh(new THREE.BoxGeometry(0.01, 2.0, d * 0.8), M.glass); gl.position.set(-w / 2, 1.03, -d * 0.1); g.add(gl);
  cyl(g, 0.015, 2.0, w / 2 - 0.05, 0, -d / 2 + 0.05, M.metal, 8); cyl(g, 0.12, 0.02, w / 2 - 0.25, 2.0, -d / 2 + 0.25, M.metal); return g; };
F.towelRad = (h = 1.2) => { const g = new THREE.Group(); for (let i = 0; i < 10; i++) bx(g, 0.5, 0.025, 0.03, 0, 0.3 + i * (h - 0.1) / 10, 0, M.white);
  bx(g, 0.03, h, 0.03, -0.25, 0.25, 0, M.white); bx(g, 0.03, h, 0.03, 0.25, 0.25, 0, M.white); return g; };
F.washer = (c = 0xf2f2f2) => { const g = new THREE.Group(); bx(g, 0.6, 0.85, 0.6, 0, 0, 0, C(c, 0.3));
  const d = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 24), C(0x9fb6bf, 0.1, 0.3)); d.rotation.x = Math.PI / 2; d.position.set(0, 0.42, 0.31); g.add(d); return g; };
F.installations = () => { const g = new THREE.Group(); bx(g, 0.6, 1.8, 0.5, -0.4, 0, 0, C(0xf2f2f2, 0.4)); bx(g, 0.8, 0.6, 0.6, 0.45, 0, 0, C(0xd9d9d9, 0.5));
  bx(g, 0.75, 0.5, 0.55, 0.45, 0.6, 0, C(0xf2f2f2, 0.4)); cyl(g, 0.08, 0.6, 0.45, 1.1, 0, M.metal); cyl(g, 0.08, 0.6, 0.2, 1.1, 0, M.metal); return g; };
F.storage = (w = 1.8) => { const g = new THREE.Group(); for (let s = 0; s < 4; s++) bx(g, w, 0.03, 0.45, 0, s * 0.45, 0, M.metal);
  for (const sx of [-1, 1]) bx(g, 0.03, 1.4, 0.03, sx * w / 2, 0, -0.2, M.metal), bx(g, 0.03, 1.4, 0.03, sx * w / 2, 0, 0.2, M.metal);
  for (let s = 0; s < 3; s++) for (let i = 0; i < 3; i++) bx(g, 0.5, 0.3, 0.4, -w / 2 + 0.35 + i * 0.55, s * 0.45 + 0.03, 0, C([0xc9a36b, 0x5a7d9a, 0xb0b0b0][(s + i) % 3])); return g; };
F.dresser = (w = 1.2, mirror = true) => { const g = new THREE.Group(); bx(g, w, 0.85, 0.45, 0, 0, 0, C(0xe9e3d8, 0.5));
  for (let i = 0; i < 3; i++) bx(g, w - 0.06, 0.005, 0.005, 0, 0.27 * (i + 1), 0.226, C(0x9a958c));
  if (mirror) bx(g, 0.6, 0.8, 0.02, 0, 1.2, -0.2, C(0xdde7ea, 0.05, 0.6)); return g; };
F.barStool = () => { const g = new THREE.Group(); cyl(g, 0.2, 0.02, 0, 0, 0, M.metal, 16); cyl(g, 0.025, 0.62, 0, 0.02, 0, M.metal, 8);
  cyl(g, 0.19, 0.06, 0, 0.64, 0, C(0x4a4a4a, 0.6), 18); bx(g, 0.34, 0.25, 0.04, 0, 0.7, -0.17, C(0x4a4a4a, 0.6)); return g; };
// BePureHome Rodeo: straight leather seats on black steel legs; seat 45 cm, arms 68 cm high and 12 cm thick
F.rodeo = (w, d, n, c) => { const g = new THREE.Group(), m = C(c, 0.95), mc = C(c + 0x080808, 1), a = 0.12, sw = (w - 2 * a) / n;
  bx(g, w - 2 * a, 0.16, d, 0, 0.13, 0, m); bx(g, w - 2 * a, 0.62, 0.1, 0, 0.13, -d / 2 + 0.05, m);
  for (const sx of [-1, 1]) { bx(g, a, 0.55, d, sx * (w / 2 - a / 2), 0.13, 0, m); for (const sz of [-1, 1]) bx(g, 0.03, 0.13, 0.03, sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.08), M.black); }
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * sw; bx(g, sw - 0.01, 0.16, d - 0.11, x, 0.29, 0.05, mc); const k = bx(g, sw - 0.015, 0.42, 0.15, x, 0.43, -d / 2 + 0.2, mc); k.rotation.x = -0.12; }
  return g; };
F.pouf = (w, d, h, c) => { const g = new THREE.Group(); bx(g, w, h - 0.05, d, 0, 0.05, 0, C(c, 0.95)); bx(g, w - 0.1, 0.05, d - 0.1, 0, 0, 0, M.black); return g; };
// IKEA JÄTTEBO chaise longue module, arm on the local -x side: 95 x 160 x 71 cm, seat 46 cm, arm and back 25 cm thick
F.jattebo = (c) => { const g = new THREE.Group(), m = C(c, 1), mc = C(c + 0x060606, 1), w = 0.95, d = 1.60, t = 0.25;
  bx(g, w, 0.2, d, 0, 0.02, 0, m); bx(g, w - t - 0.005, 0.49, t, t / 2, 0.22, -d / 2 + t / 2, m);
  bx(g, t, 0.49, 0.95, -w / 2 + t / 2, 0.22, -d / 2 + 0.475, m);
  bx(g, w - t, 0.235, 0.70, t / 2, 0.225, -d / 2 + t + 0.35, mc); bx(g, w, 0.235, d - 0.95, 0, 0.225, d / 2 - (d - 0.95) / 2, mc);
  const k = bx(g, 0.5, 0.45, 0.14, 0.1, 0.46, -d / 2 + t + 0.09, C(0xece6da, 1)); k.rotation.x = -0.25;
  return g; };
// vtwonen Slide barn cabinet, concrete grey, 122 x 37 x 230 cm: sliding plank door on a black rail, open shelves and two drawers
F.slideCabinet = () => { const g = new THREE.Group(), m = C(0x8d9292, 0.65), e = C(0x7d8282, 0.7), k = M.black, w = 1.22, h = 2.30, d = 0.35, f = d / 2 - 0.01;
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) bx(g, 0.04, h, d, x, 0, -0.01, m);
  bx(g, w - 0.08, h - 0.02, 0.015, 0, 0.01, -d / 2, e); bx(g, w - 0.08, 0.06, d, 0, 0, -0.01, m); bx(g, w - 0.08, 0.10, d, 0, h - 0.10, -0.01, m);
  bx(g, 0.04, h - 0.16, d - 0.02, 0, 0.06, -0.015, m); bx(g, 0.05, h - 0.16, 0.02, w / 2 - 0.065, 0.06, f - 0.01, m);
  for (const y of [0.73, 1.22, 1.71]) bx(g, w / 2 - 0.06, 0.035, d - 0.03, w / 4 - 0.01, y, -0.015, m);
  for (const y of [0.07, 0.40]) { bx(g, 0.49, 0.32, 0.02, 0.27, y, f - 0.01, m); bx(g, 0.10, 0.035, 0.008, 0.27, y + 0.22, f + 0.001, k); }
  for (let i = 0; i < 3; i++) bx(g, 0.197, h - 0.14, 0.02, -w / 2 + 0.10 + i * 0.2, 0.03, f + 0.02, m);
  for (const x of [-w / 2 + 0.06, -0.07]) { bx(g, 0.03, 0.10, 0.008, x, 1.02, f + 0.032, k); bx(g, 0.025, 0.26, 0.01, x, 2.02, f + 0.032, k); }
  bx(g, w + 0.02, 0.04, 0.012, 0, 2.17, f + 0.036, k); return g; };
// tripod floor lamp in rust-brown metal with a hanging wire cage (size estimated from photos)
F.tripodLamp = () => { const g = new THREE.Group(), m = C(0x4a3a33, 0.6, 0.4);
  const rod = (a, b, r = 0.009) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, p.distanceTo(q), 6), m); o.position.copy(p).lerp(q, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()); o.castShadow = true; g.add(o); };
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.5; rod([0.03 * Math.cos(a), 1.0, 0.03 * Math.sin(a)], [0.25 * Math.cos(a), 0, 0.25 * Math.sin(a)]); }
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.075, 0.13, 20), m); cone.position.y = 1.03; cone.castShadow = true; g.add(cone);
  rod([0, 1.08, 0], [0, 1.36, 0]); rod([0, 1.36, 0], [0.16, 1.5, 0]);
  const top = [0.17, 1.49], ring = (k, r) => { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4; rod(at(k, r, a), at(k, r, b), 0.003); } }, tilt = 0.45;
  const at = (k, r, a) => [top[0] + k * Math.sin(tilt) + r * Math.cos(a) * Math.cos(tilt), top[1] - k * Math.cos(tilt) + r * Math.cos(a) * Math.sin(tilt), r * Math.sin(a)];
  rod(at(0, 0, 0), at(0.09, 0, 0), 0.028); ring(0.07, 0.05); ring(0.15, 0.1); ring(0.32, 0.085);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; rod(at(0.07, 0.05, a), at(0.15, 0.1, a), 0.003); rod(at(0.15, 0.1, a), at(0.32, 0.085, a), 0.003); }
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb050, emissiveIntensity: 0.6, roughness: 0.3 })); bulb.position.set(...at(0.16, 0, 0)); g.add(bulb);
  return g; };
// dining chair "Tone": upholstered bucket on thin black legs
{ const U = 7, V = 24, pos = [0, 0.455, 0], idx = [];
  for (let u = 1; u <= U; u++) for (let v = 0; v < V; v++) { const a = 2 * Math.PI * v / V, t = u / U, b = (1 - Math.sin(a)) / 2, h = 0.40 * b ** 1.6 + 0.015, q = (0.25 + 0.035 * b) * t ** 0.62; pos.push(q * Math.cos(a), 0.455 + h * t ** 3.4, q * Math.sin(a) - 0.07 * b * t ** 3); }
  for (let v = 0; v < V; v++) { const n = (v + 1) % V; idx.push(0, 1 + n, 1 + v); for (let u = 0; u < U - 1; u++) { const a = 1 + u * V + v, b = 1 + u * V + n; idx.push(a, b, b + V, a, b + V, a + V); } }
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); shell.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => i % 3 ? [] : [pos[i], pos[i + 2]]), 2)); shell.setIndex(idx); shell.computeVertexNormals();
  const skin = new THREE.MeshStandardMaterial({ color: 0x6b4c38, roughness: 0.9, side: THREE.DoubleSide });
  F.diningChair = () => { const g = new THREE.Group(), m = new THREE.Mesh(shell, skin); m.castShadow = m.receiveShadow = true; m.userData.furniture = true; g.add(m);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = cyl(g, 0.009, 0.48, sx * 0.15, -0.02, sz * 0.14, M.black, 6); l.rotation.set(-sz * 0.38, 0, sx * 0.4); }
    return g; }; }
F.diningTable2 = (w, d) => { const g = new THREE.Group();   // 78 cm high
  bx(g, w, 0.06, d, 0, 0.72, 0, C(0x7a5536, 0.6));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, 0.09, 0.72, 0.09, sx * (w / 2 - 0.15), 0, sz * (d / 2 - 0.12), C(0x2a2c2e, 0.5));
  for (const x of [-0.76, 0, 0.76]) { const a = F.diningChair(); a.position.set(x, 0, -d / 2 - 0.12); g.add(a); const b = F.diningChair(); b.position.set(x, 0, d / 2 + 0.12); b.rotation.y = Math.PI; g.add(b); }
  return g; };
F.radiator = (w = 1.0) => { const g = new THREE.Group(); bx(g, w, 0.5, 0.08, 0, 0.15, 0, M.white); return g; };

function place(obj, x, z, rot, lvl, collide = true, yOff = 0) {
  obj.position.set(x, [L0, L1, L2][lvl] + yOff, z); obj.rotation.y = rot;
  obj.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow !== false; o.receiveShadow = true; } });
  levelGroups[lvl].add(obj);
  if (collide) {
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj);
    colliders.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, y0: b.min.y, y1: b.max.y, lvl });
  }
  return obj;
}
const R = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }; // facing +z, -z, +x, -x

const _ex_fur = beginExtra();
// ---- ground floor
// Kitchen — Van Wanrooij order 77568 (Huyscollectie X-BU): white high-gloss handleless fronts,
// ceramic worktop 'Ombra' 6 cm, worktop height 95 cm, plinth 12.2 cm stainless look.
{
  const kW = C(0xf3f3f0, 0.15), kTop = C(0x3e3b38, 0.4), steel = C(0xb9bdc1, 0.3, 0.7), blackGlass = C(0x0f1113, 0.08, 0.3), gap = C(0x8d8d8a, 0.5);
  const K = (x0, x1, y0, y1, z0, z1, m, collide = true) => box(x0, x1, y0, y1, z0, z1, m, 0, { collide });
  // ---- island 3076 x 976, 1422 from the garden-door wall, cabinets on the gable side, seating overhang towards the hall
  const ix0 = 1.502, ix1 = 4.578, iz0 = 0.87, iz1 = 1.846, cz = 1.47, P = 0.038;
  K(ix0 + P, ix1 - P, 0, 0.122, iz0 + 0.06, iz1 - 0.06, steel, false);               // plinth
  K(ix0 + P, ix1 - P, 0.122, 0.89, iz0, iz1, kW);                                   // cabinets, white gloss fronts on both sides
  for (let i = 0; i <= 5; i++) { const x = ix0 + P + i * 0.6; K(x - 0.002, x + 0.002, 0.122, 0.89, iz1, iz1 + 0.003, gap, false); }
  K(ix0, ix0 + P, 0, 0.89, iz0, iz1, kW); K(ix1 - P, ix1, 0, 0.89, iz0, iz1, kW);     // 38 mm side panels
  K(ix0, ix1, 0.89, 0.95, iz0, iz1, kTop);                                           // ceramic worktop
  const fz = iz0 - 0.003;
  for (let i = 0; i <= 5; i++) { const x = ix0 + P + i * 0.6; K(x - 0.002, x + 0.002, 0.122, 0.89, fz, iz0, gap, false); }
  // modules from the front end: 2 x hob drawers, drawers, dishwasher, sink unit (doors)
  for (const m of [0, 1, 2]) for (const y of [0.37, 0.63]) K(ix0 + P + m * 0.6, ix0 + P + (m + 1) * 0.6, y - 0.002, y + 0.002, fz, iz0, gap, false);
  // gas hob, 5 burners (90 cm), centred over the two front modules
  const hx = ix0 + P + 0.6;
  K(hx - 0.45, hx + 0.45, 0.95, 0.956, 0.95, 1.47, blackGlass, false);
  for (const [bx_, bz_, r] of [[hx + 0.3, 1.21, 0.075], [hx - 0.04, 1.08, 0.05], [hx - 0.04, 1.34, 0.05], [hx - 0.32, 1.08, 0.05], [hx - 0.32, 1.34, 0.05]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.025, 20), C(0x2a2a2a, 0.4, 0.6)); b.position.set(bx_, 0.97, bz_); levelGroups[0].add(b);
    const grate = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.006, 6, 20), C(0x222222, 0.5, 0.4)); grate.rotation.x = Math.PI / 2; grate.position.set(bx_, 0.99, bz_); levelGroups[0].add(grate);
  }
  for (let i = 0; i < 5; i++) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 12), steel); k.position.set(hx - 0.2 + i * 0.1, 0.97, 0.985); levelGroups[0].add(k); }
  // stainless inset sink + Quooker tap, at the garden end
  const sx = ix1 - P - 0.6;
  K(sx - 0.26, sx + 0.26, 0.951, 0.953, 0.96, 1.40, steel, false);
  K(sx - 0.24, sx + 0.24, 0.948, 0.952, 0.98, 1.38, C(0x7d8287, 0.25, 0.8), false);
  { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.36, 12), steel); t.position.set(sx, 1.13, 1.43); levelGroups[0].add(t);
    const sp = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 8, 16, Math.PI), steel); sp.rotation.y = Math.PI / 2; sp.position.set(sx, 1.31, 1.33); levelGroups[0].add(sp); }
  // ceiling extractor unit 100 cm (Siemens plafondunit) above the hob
  K(hx - 0.5, hx + 0.5, 2.27, 2.299, 0.96, 1.46, C(0xd9d9d6, 0.3, 0.2), false);   // in the underside of the ceiling box
  // ---- run along the street-side wall (from the gable): filler 158, low unit 1200 under the window, oven column 600,
  //      filler 32, fridge-freezer column 600, filler 100. Tall units 2.09 m.
  const d = 0.6, fx = d + 0.003, z = [0, 0.158, 1.358, 1.958, 1.99, 2.59, 2.67];
  K(0, d, 0, 0.89, z[0], z[1], kW);
  K(0.02, d - 0.04, 0, 0.122, z[1], z[2], steel, false); K(0, d, 0.122, 0.89, z[1], z[2], kW);
  K(0, d + 0.02, 0.89, 0.95, z[0], z[2], kTop);
  for (const zz of [z[1], z[1] + 0.6, z[2]]) K(d, fx, 0.122, 0.89, zz - 0.002, zz + 0.002, gap, false);
  K(d, fx, 0.505, 0.509, z[1], z[2], gap, false);
  // oven column: drawer, oven (60), combi-oven (45), top door
  K(0, d, 0, 2.09, z[2], z[3], kW);
  K(d, fx + 0.002, 0.65, 1.25, z[2] + 0.02, z[3] - 0.02, blackGlass, false);
  K(d, fx + 0.002, 1.27, 1.70, z[2] + 0.02, z[3] - 0.02, blackGlass, false);
  K(d + 0.002, d + 0.03, 1.19, 1.205, z[2] + 0.08, z[3] - 0.08, steel, false); K(d + 0.002, d + 0.03, 1.64, 1.655, z[2] + 0.08, z[3] - 0.08, steel, false);
  for (const y of [0.65, 1.70]) K(d, fx, y - 0.002, y + 0.002, z[2], z[3], gap, false);
  K(0, d, 0, 2.09, z[3], z[4], kW);
  // fridge-freezer column (koel/vries), split at 0.91 m
  K(0, d, 0, 2.09, z[4], z[5], kW); K(d, fx, 0.91, 0.914, z[4], z[5], gap, false);
  K(0, d, 0, 2.09, z[5], z[6], kW);
  K(d, fx, 0, 0.122, z[2], z[6], steel, false);
  for (const zz of [z[3], z[4], z[5]]) K(d, fx, 0.122, 2.09, zz - 0.002, zz + 0.002, gap, false);
}

place(F.toilet(), 0.70, 3.08, R.S, 0);
place(F.basin(0.36, 0.25), 0.16, 3.42, R.E, 0);
// ---- living and dining, after the photos: large furniture only
{
  const lv = 0;
  // TV cabinet along the stair wall: white, wooden top, TV on the wall above
  const tv = new THREE.Group();
  bx(tv, 1.81, 0.42, 0.45, 0, 0.05, 0, C(0xf2f0ea, 0.35)); bx(tv, 1.81, 0.04, 0.47, 0, 0.47, 0, C(0x6b4a30, 0.5));
  for (const sx of [-0.4525, 0, 0.4525]) bx(tv, 0.004, 0.4, 0.004, sx, 0.06, 0.226, C(0xbdbab2));
  bx(tv, 1.22, 0.70, 0.04, 0.28, 0.685, -0.2, M.black);                                 // TV: 122 x 70 cm, 17.5 cm above the 51 cm high cabinet (measured)
  place(tv, 0.965, 6.79, R.S, lv);
  // seating, sizes from the invoices and the makers' data; positions from the photos
  place(F.rug(2.5, 2.8, 0xd9d3c8), 1.75, 8.55, 0, lv, false);
  place(F.rodeo(2.77, 0.86, 3, 0x8a5634), 1.465, 9.68, R.N, lv);                        // cognac Rodeo 3-seater, 277 x 86 x 85 cm
  place(F.pouf(1.20, 0.60, 0.43, 0x8a5634), 0.34, 8.58, R.E, lv);                      // cognac Rodeo pouf, 120 x 60 x 43 cm
  place(F.jattebo(0xc9bca8), 3.345, 8.73, R.N, lv);                                     // grey-beige corduroy chaise, foot towards the fireplace
  place(F.rodeo(1.05, 0.86, 1, 0x56603f), 3.08, 10.97, R.N - 0.45, lv);                  // army green Rodeo armchair in the bay (width estimated)
  place(F.tripodLamp(), 3.30, 10.10, R.N, lv);
  // two nesting coffee tables (wood on black steel)
  place(F.coffeeTable(0.7, 0.7), 1.5, 8.15, 0, lv);
  { const t = F.coffeeTable(0.5, 0.5); t.scale.y = 1.25; place(t, 2.15, 8.75, 0, lv); }
  place(F.slideCabinet(), 5.80, 6.90, R.W, lv);                                          // against the garden wall, next to the garden doors
  // two IKEA SMASTAD benches with toy storage (90 x 52 x 48 cm): one facing the room, one behind it running into the bay
  for (const [x, z, t] of [[5.28, 9.84, R.N], [5.09, 10.55, R.W]]) {
    const ch = new THREE.Group(), m = C(0xf6f6f4, 0.35), f = 0.25;
    bx(ch, 0.9, 0.02, 0.50, 0, 0.46, -0.01, m); for (const sx of [-1, 1]) bx(ch, 0.02, 0.46, 0.50, sx * 0.44, 0, -0.01, m); bx(ch, 0.86, 0.46, 0.02, 0, 0, -0.25, m);
    bx(ch, 0.85, 0.40, 0.46, 0, 0.03, 0, C(0x26282a, 0.9));                              // inside of the pull-out box, seen through the grips
    bx(ch, 0.896, 0.375, 0.018, 0, 0.02, f, m); bx(ch, 0.896, 0.025, 0.018, 0, 0.43, f, m);                      // box front with two grip cut-outs
    for (const [x0, x1] of [[-0.448, -0.30], [-0.20, 0.20], [0.30, 0.448]]) bx(ch, x1 - x0, 0.035, 0.018, (x0 + x1) / 2, 0.395, f, m);
    place(ch, x, z, t, lv); }
  // dining: wooden table on black legs, six brown chairs, two black dome pendants 61 cm above the table top (measured)
  place(F.diningTable2(2.4, 1.0), 4.65, 4.5, R.E, lv);                                 // measured: 240 x 100 x 78 cm
  for (const z of [3.95, 5.05]) {
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.5, side: THREE.DoubleSide }));
    shade.position.set(4.65, 1.39, z); levelGroups[lv].add(shade);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 12), C(0x9b7451, 0.7)); cap.position.set(4.65, 1.70, z); levelGroups[lv].add(cap);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, CEIL - 1.74, 6), M.metal); cord.position.set(4.65, (CEIL + 1.74) / 2, z); levelGroups[lv].add(cord);
  }
  // taupe curtains beside the garden doors
  const curtain = (z0, z1) => box(IN_W - 0.14, IN_W - 0.06, 0.02, CEIL - 0.05, z0, z1, C(0x7d746b, 1), lv);
  curtain(0.06, 0.46); curtain(2.24, 2.64); curtain(7.56, 7.96); curtain(9.74, 10.14);
}

// ---- first floor
place(F.bed(0.9, 2.0, 0x7aa3c9), 0.5, 1.5, R.S, 1);               // bedroom 3: single bed along left wall
place(F.desk(1.2, 0.6), 1.6, 0.32, R.S, 1);
place(F.wardrobe(1.0, 0.6), 2.42, 1.55, R.W, 1);
place(F.rug(1.2, 0.8, 0xd5b46a), 1.4, 1.9, 0, 1, false);
// ---- bedroom 2, after the photos: large pieces only
{
  const lv = 1, green = C(0x8b9d96, 0.6), dark = C(0x59645f, 0.65), pine = C(0xb98552, 0.6), white = C(0xf1f0ec, 0.5), knob = C(0xe9e6df, 0.4);
  // pieces are given in room coordinates; every piece gets its own collider
  const piece = (fn, collide = true) => { const g = new THREE.Group(); fn((x0, x1, y0, y1, z0, z1, m) => bx(g, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, y0, (z0 + z1) / 2, m), g); return place(g, 0, 0, 0, lv, collide); };
  // low cabin bed (209 x 99 x 116 cm) along the garden-side wall: pine frame, white panels, mattress near the floor
  const bx0 = 4.98, bx1 = 5.97, bz0 = 1.58, bz1 = 3.67;
  piece((b) => {
    for (const x of [bx0, bx1 - 0.06]) for (const z of [bz0, bz1 - 0.06]) b(x, x + 0.06, 0, 1.16, z, z + 0.06, pine);
    for (const x of [bx0 + 0.01, bx1 - 0.05]) { b(x, x + 0.04, 1.09, 1.15, bz0, bz1, pine); b(x, x + 0.04, 0.02, 0.08, bz0, bz1, pine); b(x + 0.012, x + 0.028, 0.08, 0.36, bz0, bz1, white); b(x, x + 0.04, 0.36, 0.41, bz0, bz1, pine); }
    for (const z of [bz0 + 0.01, bz1 - 0.05]) { b(bx0, bx1, 1.09, 1.15, z, z + 0.04, pine); b(bx0 + 0.05, bx1 - 0.05, 0.08, 1.05, z + 0.012, z + 0.028, white); }
    b(bx0 + 0.06, bx1 - 0.06, 0.12, 0.34, bz0 + 0.06, bz1 - 0.06, C(0xf6f4ef, 1)); b(bx0 + 0.1, bx1 - 0.1, 0.34, 0.42, bz0 + 0.1, bz0 + 0.95, C(0xf0ebe2, 1));
  });
  // cloths over the bed: white and old-pink on top, a pink blanket with stars down the side
  { const cloth = (w, h, nx, ny, mat, f) => { const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = f(p.getX(i) + 0.5, p.getY(i) + 0.5); p.setXYZ(i, ...v); } g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; levelGroups[lv].add(m); };
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#d9a3a8'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#ecd3d2';
    for (let i = 0; i < 26; i++) { const x = 24 + (i * 97) % 470, y = 20 + (i * 61) % 220, r = 7 + (i * 5) % 8; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, q = k % 2 ? r * 0.45 : r; g.lineTo(x + q * Math.sin(a), y - q * Math.cos(a)); } g.fill(); }
    const stars = new THREE.CanvasTexture(c); stars.colorSpace = THREE.SRGBColorSpace;
    const fabric = (color, map) => new THREE.MeshStandardMaterial({ color, map: map ?? null, roughness: 0.95, side: THREE.DoubleSide }), top = L1 + 1.18, zm = 2.72;
    const sag = (u, v) => 0.09 * (Math.sin(Math.PI * u) * Math.sin(Math.PI * v)) ** 1.6 - 0.006 * Math.sin(u * 23 + v * 9);
    cloth(1, 1, 24, 24, fabric(0xf0efec), (u, v) => [bx0 - 0.02 + u * 1.01, top - sag(u, v), bz0 - 0.02 + v * (zm - bz0 + 0.04)]);
    cloth(1, 1, 24, 24, fabric(0xc98f84), (u, v) => [bx0 - 0.02 + u * 1.01, top + 0.004 - sag(u, v), zm + v * (bz1 - zm)]);
    cloth(1, 1, 40, 12, fabric(0xffffff, stars), (u, v) => [bx0 - 0.03 - 0.014 * (1 - v) * (1 + Math.sin(u * 38)), top + 0.006 - (1 - v) * 1.08, bz1 - 0.02 - u * 1.42]);
    cloth(1, 1, 30, 4, fabric(0xf0efec), (u, v) => [bx0 + u * 0.99, top - v * (0.14 + 0.05 * Math.sin(u * 9)), bz0 - 0.03 - 0.01 * Math.sin(u * 30)]); }
  // two storage steps at the foot of the bed
  piece(b => { b(5.46, 5.97, 0, 0.72, 0.98, 1.54, pine); b(5.0, 5.46, 0, 0.36, 0.98, 1.54, pine); for (const [x0, x1, y] of [[5.5, 5.93, 0.36], [5.5, 5.93, 0.05], [5.04, 5.42, 0.05]]) b(x0, x1, y, y + 0.27, 0.972, 0.98, C(0x6a5138, 0.8)); });
  // tall plank wardrobe beside the door, desk with drawers and leather stool, chest of drawers in the corner
  piece(b => { b(2.86, 3.44, 0.06, 1.97, 1.32, 2.76, dark); b(2.86, 3.42, 0, 0.06, 1.36, 2.72, C(0x2f3634)); b(2.85, 3.47, 1.97, 2.0, 1.3, 2.78, dark);
    for (let i = 1; i < 8; i++) b(3.44, 3.442, 0.08, 1.95, 1.32 + i * 0.18 - (i === 4 ? 0.004 : 0.0015), 1.32 + i * 0.18 + (i === 4 ? 0.004 : 0.0015), C(0x1f2423));
    for (const z of [1.78, 2.1]) b(3.445, 3.475, 0.93, 0.965, z, z + 0.2, dark); });
  piece(b => { b(2.86, 3.38, 0.73, 0.76, 0.05, 1.27, green); b(2.88, 3.36, 0, 0.73, 0.06, 0.09, green); b(2.88, 3.36, 0, 0.73, 0.84, 1.26, green);
    for (let i = 0; i < 4; i++) { b(3.36, 3.372, 0.06 + i * 0.165, 0.21 + i * 0.165, 0.86, 1.24, green); b(3.372, 3.392, 0.125 + i * 0.165, 0.145 + i * 0.165, 1.04, 1.06, knob); } });
  piece((b, g) => { cyl(g, 0.17, 0.1, 3.72, 0.4, 0.5, C(0xa8602f, 0.5), 24); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = cyl(g, 0.018, 0.42, 3.72 + x * 0.12, 0, 0.5 + z * 0.12, C(0xc79d6b, 0.6), 8); l.rotation.set(-z * 0.14, 0, x * 0.14); } });
  piece(b => { b(5.36, 5.86, 0, 1.12, 0.03, 0.45, green); for (let i = 0; i < 6; i++) { b(5.39, 5.83, 0.06 + i * 0.175, 0.22 + i * 0.175, 0.45, 0.462, green); b(5.56, 5.66, 0.13 + i * 0.175, 0.15 + i * 0.175, 0.462, 0.482, green); } });
  // radiator under the window, wall shelf, bouclé storage pouf by the door
  piece(b => { b(3.93, 4.83, 0.12, 0.78, 0.05, 0.16, white); b(3.95, 4.81, 0.775, 0.785, 0.06, 0.15, C(0xc9c9c6)); });
  piece(b => { b(4.92, 5.34, 1.24, 1.265, 0.01, 0.17, pine); for (const x of [4.98, 5.26]) b(x, x + 0.02, 1.12, 1.24, 0.01, 0.12, pine); }, false);
  piece((b, g) => { const s = new THREE.Shape(); s.absarc(0.16, 0, 0.18, -Math.PI / 2, Math.PI / 2); s.absarc(-0.16, 0, 0.18, Math.PI / 2, Math.PI * 1.5);
    for (const [y, h] of [[0, 0.32], [0.34, 0.06]]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: h - 0.03, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 20 }), C(0xece8e0, 1)); m.rotation.x = -Math.PI / 2; m.position.set(4.5, y + 0.015, 3.43); m.castShadow = m.receiveShadow = true; g.add(m); } });
  // sheepskin rug
  { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 1 + 0.05 * Math.sin(a * 3) + 0.04 * Math.sin(a * 7 + 1); s[i ? 'lineTo' : 'moveTo'](0.29 * r * Math.cos(a), 0.5 * r * Math.sin(a)); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 }), m = new THREE.Mesh(g, C(0xf2eee6, 1)); m.rotation.x = -Math.PI / 2; m.position.set(4.42, L1 + 0.02, 2.5); m.receiveShadow = true; levelGroups[lv].add(m); }
  // woven pendant lamp in tiers
  { const pts = [[0.05, 0.36], [0.09, 0.3], [0.13, 0.22], [0.1, 0.19], [0.19, 0.13], [0.14, 0.1], [0.23, 0.04], [0.17, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ color: 0xa88656, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffa850, emissiveIntensity: 0.18 })); m.position.set(4.35, L1 + 1.92, 1.75); levelGroups[lv].add(m);
    box(4.346, 4.354, L1 + 2.28, L1 + CEIL, 1.746, 1.754, M.black, lv, { cast: false }); }
}
place(F.toilet(), 0.62, 3.08, R.S, 1);
place(F.basin(0.36, 0.25), 0.16, 3.42, R.E, 1);
// Bathroom — Van Wanrooij order 77569 (drawing 'Badkamer Type C', 1990 x 3745):
// bath 180x80 against the bedroom-2 wall with a 19 cm tiled ledge, double Subway 2.0 basin 130x47 on an oak 4-drawer
// cabinet hung on a full-height dividing wall, walk-in shower (95 cm deep) behind it, towel radiator.
place(F.bath(1.8, 0.8), 5.10, 4.23, R.S, 1);
box(3.98, 4.20, L1, L1 + 0.55, 3.83, 4.63, M.turf, 1, { collide: true });          // ledge level with the bath rim
box(3.98, 6.0, L1, L1 + 0.55, 4.60, 4.63, M.turf, 1);                                // bath front
place(F.vanity(1.3), 5.35, 6.215, R.N, 1);
// shower: drain gutter along the outside wall, rail shower with the head at 2.15 m, thermostat at 1.05 m
box(5.84, 5.92, L1 + 0.001, L1 + 0.004, 6.68, 7.48, C(0x9aa0a6, 0.3, 0.8), 1, { cast: false });
{ const steel = C(0xc9ccd0, 0.25, 0.85);
  box(5.975, 5.99, L1 + 0.9, L1 + 2.2, 7.27, 7.29, steel, 1);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 24), steel); head.position.set(5.82, L1 + 2.15, 7.28); levelGroups[1].add(head);
  box(5.82, 5.99, L1 + 2.17, L1 + 2.19, 7.27, 7.29, steel, 1);
  box(5.95, 5.99, L1 + 1.0, L1 + 1.1, 6.95, 7.12, steel, 1); }
place(F.towelRad(1.2), 4.03, 7.2, R.E, 1);

place(F.bjorksnas(), 1.09, 8.05, R.E, 1);                          // bedroom 1: head against left wall
place(F.bjorksnasTable(), 0.21, 6.785, R.E, 1); place(F.bjorksnasTable(), 0.21, 9.32, R.E, 1);
place(F.rug(2.4, 1.6, 0x9eaeb8), 1.9, 8.05, 0, 1, false);
place(F.wardrobe(2.0, 0.6), 5.0, 7.98, R.S, 1);
place(F.dresser(1.2, false), 4.0, 9.95, R.N, 1);
place(F.armchair(0xa08c78), 5.4, 9.45, -Math.PI * 0.75, 1);
place(F.plant(1.0), 3.4, 9.9, 0, 1);

// ---- attic
place(F.installations(), 1.55, 3.3, R.S, 2);
place(F.washer(), 4.95, 3.2, R.W, 2); place(F.washer(0xe9e9e9), 4.95, 3.85, R.W, 2);
place(F.storage(1.8), 4.95, 8.6, R.W, 2);
place(F.storage(1.8), 1.05, 8.6, R.E, 2);
place(F.desk(1.4, 0.7), 3.0, 0.4, R.S, 2);
place(F.sofa(1.8, 0.85, 0x8a7a6a), 3.0, 7.0, R.N, 2);
place(F.rug(2.0, 1.4, 0xc4a77d), 3.0, 6.3, 0, 2, false);
endExtra(_ex_fur);

// ================================================================= GARAGE + DRIVEWAY (after the furniture helpers)
{
  const site = levelGroups[-1], leftEdgeX = plotPts[6][0];
  const flat = (x0, x1, z0, z1, mat, top = GROUND + 0.01) => box(x0, x1, top - 0.03, top, z0, z1, mat, -1, { cast: false });
  // ---------------- garage (drawing 1700733 E, checked against photos): brick like the house, flat roof 260 + 40 cm
  // with a white roof edge. Front part (driveway) 545 wide between our gable and no. 3, 419 deep to our rear-facade
  // line; rear part 446 wide, 461 deep. The roof runs on at 545 over the 99 cm passage beside the rear part.
  {
    const gx0 = 2.23, gx1 = 11.03, gz0 = -5.90, gzR = ZO0 - 0.99, H = 2.85, T = 0.2, lv = 0;
    const W = (axis, f0, f1, s0, s1, ops) => wall(axis, f0, f1, s0, s1, GROUND, H - 0.1, ops, M.cladding, lv);
    const doorPanel = (axis, plane, a, b) => axis === 'z'
      ? box(plane - 0.03, plane + 0.03, GROUND, GROUND + 0.42, a, b, M.frame, lv, { collide: true })
      : box(a, b, GROUND, GROUND + 0.42, plane - 0.03, plane + 0.03, M.frame, lv, { collide: true });
    W('z', gx0, gx0 + T, gz0, ZO0, [{ a: -4.60, b: -2.18, lo: 0, hi: 2.35 }]);          // front: garage door 240
    W('x', gz0, gz0 + T, gx0, gx1, []);                                                  // against no. 3
    W('z', gx1 - T, gx1, gz0, gzR, [{ a: -4.73, b: -2.81, lo: 0, hi: 2.3 }]);            // rear: frosted double door
    W('x', gzR - T, gzR, XO1, gx1, [{ a: 8.45, b: 10.37, lo: 0, hi: 2.3 }]);             // garden side: glazed double door
    W('z', XO1 - T, XO1, gzR, ZO0, [{ a: -1.36, b: -0.53, lo: 0, hi: 2.3 }]);            // end of the passage: single door
    // garage door (anthracite sectional), glazed doors with white frames and a closed bottom panel
    box(gx0 - 0.02, gx0 + 0.04, GROUND, GROUND + 2.35, -4.60, -2.18, M.garageDoor, lv, { collide: true });
    windowFill('z', gx1 - 0.1, -4.73, -2.81, GROUND, GROUND + 2.3, lv, { mullions: 1, transom: GROUND + 0.42, sill: false, glass: M.frosted, outside: 1 });
    doorPanel('z', gx1 - 0.1, -4.73, -2.81);
    windowFill('x', gzR - 0.1, 8.45, 10.37, GROUND, GROUND + 2.3, lv, { mullions: 1, transom: GROUND + 0.42, sill: false, outside: 1 });
    doorPanel('x', gzR - 0.1, 8.45, 10.37);
    box(XO1 - 0.14, XO1 - 0.06, GROUND, GROUND + 2.3, -1.36, -1.30, M.frame, lv); box(XO1 - 0.14, XO1 - 0.06, GROUND + 2.24, GROUND + 2.3, -1.36, -0.53, M.frame, lv);
    doorLeaf(XO1 - 0.1, -0.53, Math.PI + 0.35, 0.8, GROUND, lv, M.glass, 2.24);          // single glazed door, open
    // concrete floor
    box(gx0 + T, XO1, GROUND, GROUND + 0.05, gz0 + T, ZO0, M.concrete, lv, { cast: false });
    box(XO1 - 0.01, gx1 - T, GROUND, GROUND + 0.05, gz0 + T, gzR - T, M.concrete, lv, { cast: false });
    walkRects.push({ x0: gx0 + T, x1: XO1, z0: gz0 + T, z1: ZO0, y: GROUND + 0.05 }, { x0: XO1 - 0.25, x1: gx1 - T, z0: gz0 + T, z1: gzR - T, y: GROUND + 0.05 },
                   { x0: XO1 - 0.25, x1: XO1 + 0.05, z0: -1.36, z1: -0.53, y: GROUND + 0.05 });
    // passage under the roof overhang, paved
    box(XO1, gx1 + 0.3, GROUND, GROUND + 0.04, gzR, ZO0, M.patio, -1, { cast: false });
    walkRects.push({ x0: XO1, x1: gx1 + 0.3, z0: gzR, z1: ZO0, y: GROUND + 0.04 });
    // one flat roof over garage and passage: bitumen on top, white soffit underneath, 40 cm white roof edge
    const top = GROUND + 2.6 + 0.4, rl = 1;
    box(gx0 - 0.05, gx1 + 0.05, GROUND + H - 0.1, top - 0.06, gz0 - 0.05, ZO0, [M.bitumen, M.bitumen, M.bitumen, M.ceiling, M.bitumen, M.bitumen], rl);
    const trim = (x0, x1, z0, z1) => box(x0, x1, GROUND + 2.6, top, z0, z1, M.trim, rl);
    trim(gx0 - 0.08, gx0 - 0.03, gz0 - 0.08, ZO0); trim(gx1 + 0.03, gx1 + 0.08, gz0 - 0.08, ZO0 + 0.05);
    trim(gx0 - 0.08, gx1 + 0.08, gz0 - 0.08, gz0 - 0.03); trim(XO1, gx1 + 0.08, ZO0, ZO0 + 0.05);
    // heat-pump unit on the gable above the roof
    box(5.45, 6.3, top - 0.06, top + 0.7, ZO0 - 0.34, ZO0 - 0.02, C(0xdcdcd8, 0.5), rl);
    box(5.5, 6.25, top + 0.02, top + 0.62, ZO0 - 0.35, ZO0 - 0.34, C(0x6d7276, 0.6, 0.3), rl);
const _ex_gi = beginExtra();
    // inside: workbench, shelving, bikes
    const gi = new THREE.Group();
    bx(gi, 1.8, 0.05, 0.65, 0, 0.9, 0, C(0xb08a5c)); bx(gi, 1.8, 0.9, 0.05, 0, 0, -0.3, C(0x6d6d6d)); bx(gi, 1.6, 0.6, 0.02, 0, 1.1, -0.31, C(0x9d8f7e));
    gi.position.set(9.6, GROUND + 0.05, gz0 + T + 0.35); levelGroups[lv].add(gi);
    colliders.push({ x0: 8.7, x1: 10.5, z0: gz0, z1: gz0 + T + 0.7, y0: GROUND, y1: 1.5, lvl: 0 });
    const shelf = F.storage(1.8); shelf.position.set(4.6, GROUND + 0.05, gz0 + T + 0.25); levelGroups[lv].add(shelf);
    colliders.push({ x0: 3.7, x1: 5.5, z0: gz0, z1: gz0 + T + 0.5, y0: GROUND, y1: 1.5, lvl: 0 });
    const bike = (x, z, c) => { const g = new THREE.Group();
      for (const dx of [-0.52, 0.52]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 24), M.black); w.position.set(dx, 0.35, 0); g.add(w); }
      bx(g, 1.05, 0.04, 0.04, 0, 0.62, 0, C(c)); bx(g, 0.04, 0.4, 0.04, -0.15, 0.35, 0, C(c)); bx(g, 0.25, 0.05, 0.1, -0.15, 0.85, 0, M.black); bx(g, 0.04, 0.04, 0.5, 0.48, 0.95, 0, M.black);
      g.position.set(x, GROUND + 0.05, z); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); levelGroups[lv].add(g);
      colliders.push({ x0: x - 0.85, x1: x + 0.85, z0: z - 0.15, z1: z + 0.15, y0: GROUND, y1: 1, lvl: 0 }); };
    bike(4.4, -0.8, 0x2a6f97); bike(4.4, -1.25, 0xb83b3b);
endExtra(_ex_gi);
    room('Garage', 0, [[gx0, XO1, gz0, ZO0], [XO1, gx1, gz0, gzR]], [5.5, -3.6]);
  }
  // driveway to the garage with the red SEAT Mii, parked as in the street photo
  flat(leftEdgeX - 1.6, 2.23, -5.90, ZO0, M.paver, GROUND + 0.04);
const _ex_car = beginExtra();
  {
    const car = createMii(); car.rotation.y = Math.PI;                          // nose towards the garage, back to the street
    car.position.set(-0.55, GROUND + 0.04, -1.75); site.add(car);
    colliders.push({ x0: -2.33, x1: 1.23, z0: -2.6, z1: -0.9, y0: GROUND, y1: 1.4, lvl: -1 });
  }
endExtra(_ex_car);

}

// ================================================================= FIXED FINISHES: bathroom dividing wall, wall tiles
{
  const B = L1, T = 0.012;
  // full-height dividing wall (150 mm) between washbasins and walk-in shower
  box(4.60, IN_W, B, B + CEIL, 6.45, 6.60, M.turf, 1, { collide: true });
  // bathroom: seamless wall covering up to the ceiling, no tiles
  wall('z', IN_W - T, IN_W, 3.83, 6.60, B, CEIL, [{ a: 4.66, b: 5.54, lo: 1.1, hi: 2.45 }], M.turf, 1, false);
  wall('z', IN_W - T, IN_W, 6.60, 7.55, B, CEIL, [], M.turf, 1, false);
  wall('z', 3.98, 3.98 + T, 3.83, 6.60, B, CEIL, [{ a: 4.85, b: 5.83, lo: 0, hi: DOOR_HI }], M.turf, 1, false);
  wall('z', 3.98, 3.98 + T, 6.60, 7.55, B, CEIL, [], M.turf, 1, false);
  wall('x', 3.83, 3.83 + T, 3.98, IN_W, B, CEIL, [], M.turf, 1, false);
  wall('x', 7.55 - T, 7.55, 3.98, IN_W, B, CEIL, [], M.turf, 1, false);
  // bedroom 2: terracotta walls, white skirting and door frame, dark window sills, air conditioning
  { const P = 0.008, t = M.terracotta, x0 = 2.84, x1 = IN_W, z1 = 3.70, w1 = [{ a: 3.94, b: 4.81, lo: 0.85, hi: 2.45 }], w2 = [{ a: 0.46, b: 1.33, lo: 0.85, hi: 2.45 }], dr = [{ a: 2.86, b: 3.84, lo: 0, hi: DOOR_HI }];
    wall('x', 0, P, x0, x1, B, CEIL, w1, t, 1, false); wall('z', x1 - P, x1, 0, z1, B, CEIL, w2, t, 1, false); wall('z', x0, x0 + P, 0, z1, B, CEIL, [], t, 1, false); wall('x', z1 - P, z1, x0, x1, B, CEIL, dr, t, 1, false);
    const s = 0.02, h = 0.09, w = M.trim; box(x0, x1, B, B + h, 0, s, w, 1); box(x1 - s, x1, B, B + h, 0, z1, w, 1); box(x0, x0 + s, B, B + h, 0, z1, w, 1); box(3.88, x1, B, B + h, z1 - s, z1, w, 1);
    box(3.90, 4.85, B + 0.83, B + 0.855, -0.24, 0.04, C(0x1e2224, 0.25), 1); box(x1 - 0.04, x1 + 0.24, B + 0.83, B + 0.855, 0.42, 1.37, C(0x1e2224, 0.25), 1);
    box(2.92, 3.74, B + 2.2, B + 2.5, 0.01, 0.23, C(0xf4f4f2, 0.4), 1); box(2.95, 3.71, B + 2.21, B + 2.235, 0.225, 0.235, C(0x8d8f8f, 0.5), 1); }
  // toilets (both floors): white wall tiles to 1.50 m
  for (const [lv, x1, base, door] of [[0, 1.10, L0, [0.04, 1.02]], [1, 1.05, L1, [0.04, 1.02]]]) {
    wall('z', 0, T, 2.79, 3.70, base, 1.5, [], M.wallTileW, lv, false);
    wall('z', x1 - T, x1, 2.79, 3.70, base, 1.5, [], M.wallTileW, lv, false);
    wall('x', 2.79, 2.79 + T, 0, x1, base, 1.5, [], M.wallTileW, lv, false);
    wall('x', 3.70 - T, 3.70, 0, x1, base, 1.5, [{ a: door[0], b: door[1], lo: 0, hi: DOOR_HI }], M.wallTileW, lv, false);
  }
}

// ================================================================= GROUND FLOOR FIXTURES (from the photos; part of the building, not extras)
{
  const lv = 0, white = C(0xf5f5f3, 0.6);
  // chimney breast with a three-sided glass gas fire, log store below. Measured: 89.5 cm wide, 50.5 cm deep from the TV wall, glass 71 wide,
  // 59 high and 32 deep, 10.5 cm of wall behind the fire (the remaining 8 cm is taken as the dark frame at the back of the glass).
  // From photos: glass flush with the breast on the dining side; hearth 51 cm above the floor (measured).
  const fx1 = 2.77, fx0 = fx1 - 0.895, fz0 = 6.54, fz1 = fz0 + 0.505, gx1 = fx1, gx0 = gx1 - 0.71, gz0 = fz1 - 0.32, hb = 0.51, ht = hb + 0.59, dark = C(0x1c1d1f, 0.6);
  box(fx0, fx1, 0, 0.10, fz0, fz1, white, lv); box(fx0, fx1, 0.10, hb - 0.08, fz0, fz0 + 0.1, white, lv); box(fx0, fx1, hb - 0.08, hb - 0.015, fz0, fz1, white, lv);
  box(fx0, fx0 + 0.07, 0.10, hb - 0.08, fz0 + 0.1, fz1, white, lv); box(fx1 - 0.07, fx1, 0.10, hb - 0.08, fz0 + 0.1, fz1, white, lv);
  colliders.push({ x0: fx0, x1: fx1, z0: fz0, z1: fz1, y0: 0, y1: CEIL, lvl: lv });
  const logMat = C(0xb98b5a, 0.9);
  for (let i = 0; i < 15; i++) { const r = 0.048 + 0.007 * ((i * 7) % 3) / 2, lg = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.34, 9), logMat); lg.rotation.set(Math.PI / 2, i * 1.3, 0); lg.position.set(fx0 + 0.145 + (i % 5) * 0.148 + (Math.floor(i / 5) % 2) * 0.012, 0.153 + Math.floor(i / 5) * 0.104, fz1 - 0.2); lg.castShadow = true; levelGroups[lv].add(lg); }
  box(fx0, fx1, hb - 0.015, hb, fz0, fz1, dark, lv);                                     // dark hearth plate
  box(fx0, fx1, hb, ht, fz0, fz0 + 0.105, white, lv);                                   // wall behind the fire
  box(gx0, gx1, hb, ht, fz0 + 0.105, gz0, dark, lv);                                    // dark frame at the back of the glass
  for (const [x, z, r] of [[gx0 + 0.2, gz0 + 0.17, 0.3], [gx0 + 0.45, gz0 + 0.14, -0.5], [gx0 + 0.34, gz0 + 0.2, 1.1]]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.28, 8), C(0x6b5541, 0.9)); lg.rotation.set(Math.PI / 2, 0, r); lg.position.set(x, hb + 0.05, z); levelGroups[lv].add(lg); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0xffa23a, emissive: 0xff7a1a, emissiveIntensity: 1.6, transparent: true, opacity: 0.85 }));
  for (const dx of [0.2, 0.36, 0.52]) { const f = flame.clone(); f.position.set(gx0 + dx, hb + 0.17, gz0 + 0.16); levelGroups[lv].add(f); }
  box(gx0, gx1, hb, ht, fz1 - 0.006, fz1, M.glass, lv); box(gx0, gx0 + 0.006, hb, ht, gz0, fz1 - 0.006, M.glass, lv); box(gx1 - 0.006, gx1, hb, ht, gz0, fz1 - 0.006, M.glass, lv);
  box(fx0, fx1, ht, CEIL, fz0, fz1, white, lv);                                         // chimney breast up to the ceiling
  // sliding door AE34 (clear glass) in front of the wall on a round steel rail; slides open towards the kitchen (photo)
  box(2.66, 2.78, -0.02, 0.001, 3.95, 4.90, M.pour, lv, { cast: false });               // floor runs through the opening
  const dz0 = 2.96, dw = 0.98, rx = 2.83;
  panelDoor(rx, dz0, Math.PI / 2, dw, 0.01, lv, 'AE34');
  colliders.push({ x0: 2.80, x1: 2.86, z0: dz0, z1: dz0 + dw, y0: 0, y1: 2.3, lvl: lv });
  const bar = (r, len, x, y, z, ax) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), M.metal); if (ax === 'z') q.rotation.x = Math.PI / 2; else q.rotation.z = Math.PI / 2; q.position.set(x, y, z); q.castShadow = true; levelGroups[lv].add(q); };
  bar(0.0125, 2.10, rx, 2.37, 3.89, 'z');
  for (const z of [2.95, 3.75, 4.35, 4.85]) bar(0.009, 0.06, 2.80, 2.37, z, 'x');                       // wall brackets
  for (const z of [dz0 + 0.17, dz0 + dw - 0.17]) { box(rx - 0.006, rx + 0.006, 2.25, 2.41, z - 0.02, z + 0.02, M.metal, lv); bar(0.03, 0.02, rx, 2.405, z, 'x'); }   // hangers with wheels
  // kitchen: lowered ceiling box over the island (extractor in its underside), air-conditioning unit on the gable wall
  box(1.45, 4.65, 2.30, CEIL - 0.001, 0.80, 1.92, M.ceiling, lv);
  box(4.35, 5.25, 2.12, 2.42, 0.0, 0.22, C(0xf4f4f2, 0.4), lv); box(4.38, 5.22, 2.13, 2.15, 0.2, 0.225, C(0xcfcfcc, 0.5), lv);
}

// ---------------------------------------------------------------- lights
const hemi = new THREE.HemisphereLight(0xe8f1ff, 0x8a7f6a, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.position.set(13, 22, -17); sun.target.position.set(4, 0, 4); scene.add(sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(IS_TOUCH ? 2048 : 4096, IS_TOUCH ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 90 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun);
// street lamp: lights up after sunset
const lampLight = new THREE.PointLight(0xffd9a0, 0, 20, 1.5); lampLight.position.set(-3.3, GROUND + 5.7, 2.4); scene.add(lampLight);
const roomLights = [];
for (const [x, z, lvl, i] of [[3, 1.4, 0, 9], [4.4, 5, 0, 9], [2.5, 8.4, 0, 10], [1.3, 4.4, 0, 4], [1.4, 1.5, 1, 6], [4.4, 1.8, 1, 7], [1.8, 4.6, 1, 5], [5, 5.6, 1, 6], [2.6, 8.3, 1, 8], [3, 3, 2, 7], [3, 7.5, 2, 7]]) {
  const p = new THREE.PointLight(0xffe2bf, i, 7, 1.6); p.position.set(x, [L0, L1, L2][lvl] + (lvl === 2 ? 2.4 : 2.35), z);
  levelGroups[lvl].add(p); roomLights.push(p);
}

// ================================================================= CONTROLS & UI
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(3, 1.5, 5.5); orbit.enableDamping = true; orbit.maxPolarAngle = Math.PI * 0.495; orbit.minDistance = 2; orbit.maxDistance = 90;
camera.position.set(-14, 16, 24);
const gardenHouse = createGardenHouse({ box, wall, M, C, colliders, group: levelGroups[-1], ground: GROUND });
const plc = new PointerLockControls(camera, renderer.domElement);
let mode = 'orbit', showLevel = 3;
const player = { x: -2.2, z: 4.6, feet: GROUND + 0.04, vy: 0, yaw: -Math.PI / 2, pitch: 0 };
const keys = {};
const ui = {
  mode: document.getElementById('mode'), levels: [...document.querySelectorAll('[data-level]')],
  info: document.getElementById('info'), help: document.getElementById('help'), mini: document.getElementById('minimap'),
  labels: document.getElementById('labels'), extras: document.getElementById('extras'), overlay: document.getElementById('overlay'),
  panel: document.getElementById('panel'), collapse: document.getElementById('collapse'), joy: document.getElementById('joy'),
};

function setShowLevel(l) {
  showLevel = l;
  for (const [k, g] of Object.entries(levelGroups)) g.visible = +k < 0 || +k <= l;
  ui.levels.forEach(b => b.classList.toggle('on', +b.dataset.level === l));
}
function setMode(m) {
  mode = m;
  ui.mode.textContent = m === 'orbit' ? 'Walk through' : 'Overview';
  document.body.classList.toggle('walking', m === 'walk');
  if (m === 'walk') {
    setShowLevel(3); orbit.enabled = false;
    camera.rotation.set(player.pitch, player.yaw, 0);
    if (!IS_TOUCH) ui.overlay.style.display = 'flex';
    if (SMALL) { ui.panel.classList.add('collapsed'); ui.collapse.textContent = '▸'; }
  } else {
    plc.unlock(); orbit.enabled = true; ui.overlay.style.display = 'none';
    ui.panel.classList.remove('collapsed'); ui.collapse.textContent = '▾';
    camera.position.set(player.x - 10, 14, player.z + 14); orbit.target.set(3, 1.5, 5.5);
  }
}
ui.mode.onclick = () => setMode(mode === 'orbit' ? 'walk' : 'orbit');
ui.levels.forEach(b => b.onclick = () => {
  const l = +b.dataset.level;
  if (mode === 'orbit') {
    setShowLevel(l);
    const y = l < 3 ? [L0, L1, L2][l] : 1.5;
    orbit.target.set(3, y, 5.4);
    camera.position.set(l < 3 ? -3.5 : -14, y + (l < 3 ? 12 : 16), l < 3 ? 14.5 : 24);
    return;
  }
  // in walk mode: jump to that floor
  const spots = { 0: [3.5, 4.5, L0], 1: [1.5, 4.5, L1], 2: [3.0, 4.5, L2], 3: [-2.2, 4.6, GROUND + 0.04] };
  const [x, z, y] = spots[l]; Object.assign(player, { x, z, feet: y, vy: 0 });
});
ui.extras.onchange = () => setExtras(ui.extras.checked);
{ // garden house controls
  const $ = id => document.getElementById(id), s = gardenHouse.state;
  const update = () => { s.visible = $('gh').checked; s.strip = $('ghStrip').checked; s.roof = $('ghRoof').value; s.left = $('ghLeft').value / 100; s.right = $('ghRight').value / 100; s.glass = $('ghGlass').value / 100;
    $('ghBox').style.display = s.visible ? '' : 'none'; gardenHouse.apply(); clearForGardenHouse();
    document.querySelectorAll('[data-gh]').forEach(b => b.classList.toggle('on', (b.dataset.gh === '1') === s.visible)); };
  document.querySelectorAll('[data-gh]').forEach(b => { b.onclick = () => { if ($('gh').checked !== (b.dataset.gh === '1')) $('gh').click();
    if (mode === 'walk' && blocked(player.x, player.z, player.feet)) Object.assign(player, { x: 14.4, z: 0.6, feet: groundAt(14.4, 0.6, 0.1), vy: 0 }); }; });   // never end up inside a wall or table
  for (const id of ['gh', 'ghStrip', 'ghRoof', 'ghLeft', 'ghRight', 'ghGlass']) $(id).addEventListener('input', update);
  // the two roof panels share one free half: opening one closes the other
  const share = (a, b) => $(a).addEventListener('input', () => { if ($('ghRoof').value === 'panels') { $(b).value = Math.min($(b).value, 100 - $(a).value); update(); } });
  share('ghLeft', 'ghRight'); share('ghRight', 'ghLeft');
  $('ghRoof').addEventListener('input', () => { if ($('ghRoof').value === 'panels') { $('ghRight').value = Math.min($('ghRight').value, 100 - $('ghLeft').value); update(); } });
  $('ghView').onclick = e => { e.preventDefault(); if (mode !== 'orbit') setMode('orbit'); setShowLevel(3); orbit.target.copy(gardenHouse.centre); camera.position.set(16.2, 5.2, 7.6); };
  update();
}
// realistic graphics: off by default, remembered per browser
const realism = createRealism({ renderer, scene, camera, sun, hemi, roomLights, levelGroups, M, isTouch: IS_TOUCH, chimneyTop: RIDGE + 1.0,
  getState: () => ({ level: showLevel, extras: showExtras, walking: mode === 'walk', moving: Object.values(gardenHouse.state).join() }) });
const realBox = document.getElementById('realistic');
const store = { get: () => { try { return localStorage.getItem('baron-realistic') === '1'; } catch { return false; } }, set: v => { try { localStorage.setItem('baron-realistic', v ? '1' : '0'); } catch { /* private mode */ } } };
function setRealistic(v) {
  store.set(v); realBox.checked = v; document.body.classList.toggle('loading', v);
  // let the "preparing" note appear before the heavy first build
  setTimeout(() => {
    try { realism.setEnabled(v); } catch (e) { console.error('Realistic graphics failed', e); store.set(false); realBox.checked = false; try { realism.setEnabled(false); } catch { /* keep the standard view */ } }
    updateSun();
    requestAnimationFrame(() => document.body.classList.remove('loading'));
  }, v ? 60 : 0);
}
realBox.onchange = () => setRealistic(realBox.checked);

// ---------------------------------------------------------------- time of day: real sun position, daylight and dusk colours
const timeEl = document.getElementById('time'), dateEl = document.getElementById('date'), hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const ramp = (v, stops) => { let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++; const [a, ca] = stops[i], [b, cb] = stops[i + 1]; return new THREE.Color(ca).lerp(new THREE.Color(cb), THREE.MathUtils.clamp((v - a) / (b - a), 0, 1)); };
let dayInfo = {};
function updateSun() {
  const date = dateEl.value || '2026-06-21', min = +timeEl.value, s = sunAt(date, min), h = s.altitude;
  if (dayInfo.date !== date) dayInfo = { date, ...sunTimes(date) };
  const day = THREE.MathUtils.smoothstep(h, -7, 8), direct = THREE.MathUtils.smoothstep(h, -0.8, 9);
  sun.position.set(...s.dir).multiplyScalar(45).add(sun.target.position);
  sun.color.copy(ramp(h, [[0, 0xff7a35], [7, 0xffc48a], [22, 0xffeacb], [45, 0xfff1dc]]));
  lampLight.intensity = 45 * (1 - THREE.MathUtils.smoothstep(h, -5, 0));
  if (realism.enabled) realism.setSun({ dir: s.dir, altitude: h, day, direct });
  else {
    sun.intensity = 2.6 * direct; hemi.intensity = 0.12 + 0.78 * day;
    scene.background.copy(ramp(h, [[-9, 0x0c1424], [-3, 0x4a5474], [1, 0xe0ab8c], [8, 0xbfd8ee]])); scene.fog.color.copy(scene.background);
  }
  document.getElementById('clock').textContent = hhmm(min);
  const wind = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(s.azimuth / 45) % 8];
  document.getElementById('suninfo').textContent = (h > -0.83 ? `Sun ${Math.max(0, Math.round(h))}° high in the ${wind}` : 'Sun is down') + ` · up ${hhmm(dayInfo.rise)}–${hhmm(dayInfo.set)}`;
}
timeEl.oninput = dateEl.onchange = updateSun;
updateSun();
ui.labels.onchange = () => scene.traverse(o => { if (o.userData.isLabel) o.visible = ui.labels.checked; });
ui.overlay.onclick = () => plc.lock();
plc.addEventListener('lock', () => { ui.overlay.style.display = 'none'; });
plc.addEventListener('unlock', () => { if (mode === 'walk' && !IS_TOUCH) ui.overlay.style.display = 'flex'; });
ui.collapse.onclick = () => { ui.panel.classList.toggle('collapsed'); ui.collapse.textContent = ui.panel.classList.contains('collapsed') ? '▸' : '▾'; };

// ---------------------------------------------------------------- touch: joystick to walk, drag to look
const joy = { x: 0, y: 0, id: null };
{
  const knob = ui.joy.querySelector('.knob');
  const setKnob = (e) => {
    const r = ui.joy.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const l = Math.hypot(dx, dy), m = R - 10; if (l > m) { dx *= m / l; dy *= m / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`; joy.x = dx / m; joy.y = -dy / m;
  };
  ui.joy.addEventListener('pointerdown', e => { joy.id = e.pointerId; try { ui.joy.setPointerCapture(e.pointerId); } catch {} setKnob(e); e.preventDefault(); });
  ui.joy.addEventListener('pointermove', e => { if (e.pointerId === joy.id) setKnob(e); });
  const end = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  ui.joy.addEventListener('pointerup', end); ui.joy.addEventListener('pointercancel', end);
  // look around: drag on the 3D view (touch only; desktop uses pointer lock)
  const looks = new Map();
  renderer.domElement.addEventListener('pointerdown', e => { if (mode === 'walk' && e.pointerType !== 'mouse') looks.set(e.pointerId, [e.clientX, e.clientY]); });
  renderer.domElement.addEventListener('pointermove', e => {
    const p = looks.get(e.pointerId); if (!p || mode !== 'walk') return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; looks.set(e.pointerId, [e.clientX, e.clientY]);
    const eu = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    eu.y -= dx * 0.005; eu.x = Math.max(-1.45, Math.min(1.45, eu.x - dy * 0.005)); eu.z = 0;
    camera.quaternion.setFromEuler(eu);
  });
  const lend = e => looks.delete(e.pointerId);
  renderer.domElement.addEventListener('pointerup', lend); renderer.domElement.addEventListener('pointercancel', lend);
}
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyM') setMode(mode === 'orbit' ? 'walk' : 'orbit'); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); realism.resize(); });

// ---------------------------------------------------------------- physics for walking
function groundAt(x, z, feet) {
  let best = GROUND;
  const cands = [GROUND];
  for (const r of walkRects) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) cands.push(r.y);
  for (const st of stairs) { const h = stairHeight(st, x, z); if (h !== null) cands.push(h); }
  best = -1e9; for (const c of cands) if (c <= feet + STEP && c > best) best = c;
  return best === -1e9 ? GROUND : best;
}
function blocked(x, z, feet) {
  const lo = feet + 0.06, hi = feet + 1.8;
  for (const c of colliders) {
    if (c.extra && !showExtras) continue;
    if (c.y1 <= lo || c.y0 >= hi) continue;
    if (x + RADIUS > c.x0 && x - RADIUS < c.x1 && z + RADIUS > c.z0 && z - RADIUS < c.z1) return true;
  }
  for (const s of segColliders) {
    if (s.y1 <= lo || s.y0 >= hi) continue;
    const abx = s.bx - s.ax, abz = s.bz - s.az, l2 = abx * abx + abz * abz;
    let t = ((x - s.ax) * abx + (z - s.az) * abz) / l2; t = Math.max(0, Math.min(1, t));
    if (Math.hypot(x - (s.ax + abx * t), z - (s.az + abz * t)) < RADIUS + s.pad) return true;
  }
  return false;
}
function stepWalk(dt) {
  const speed = (keys.ShiftLeft || keys.ShiftRight || Math.hypot(joy.x, joy.y) > 0.92) ? 3.2 : 1.5;
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  let mx = 0, mz = 0;
  if (keys.KeyW || keys.ArrowUp) { mx += fwd.x; mz += fwd.z; }
  if (keys.KeyS || keys.ArrowDown) { mx -= fwd.x; mz -= fwd.z; }
  if (keys.KeyD || keys.ArrowRight) { mx += right.x; mz += right.z; }
  if (keys.KeyA || keys.ArrowLeft) { mx -= right.x; mz -= right.z; }
  let jl = Math.hypot(joy.x, joy.y);
  if (jl > 0.12) { mx += fwd.x * joy.y + right.x * joy.x; mz += fwd.z * joy.y + right.z * joy.x; }
  const l = Math.hypot(mx, mz);
  if (l > 0) {
    const k = Math.min(1, Math.max(l, Math.hypot(joy.x, joy.y) > 0.12 ? Math.hypot(joy.x, joy.y) : 1));
    mx = mx / l * speed * k * dt; mz = mz / l * speed * k * dt;
    const stuck = blocked(player.x, player.z, player.feet);
    const tryMove = (nx, nz) => {
      const g = groundAt(nx, nz, player.feet);
      const f = Math.max(player.feet, g);
      if (!blocked(nx, nz, Math.min(f, player.feet + STEP)) || stuck) { player.x = nx; player.z = nz; return true; }
      return false;
    };
    if (!tryMove(player.x + mx, player.z + mz)) { tryMove(player.x + mx, player.z) || tryMove(player.x, player.z + mz); }
  }
  const g = groundAt(player.x, player.z, player.feet);
  if (g >= player.feet) { player.feet += Math.min(g - player.feet, dt * 6 + 0.02); player.vy = 0; }
  else { player.vy -= 9.81 * dt; player.feet = Math.max(g, player.feet + player.vy * dt); if (player.feet === g) player.vy = 0; }
  camera.position.set(player.x, player.feet + EYE, player.z);
  const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); player.yaw = e.y; player.pitch = e.x;
}

function currentRoom(x, z, feet) {
  const lvl = feet > L2 - 0.5 ? 2 : feet > L1 - 0.5 ? 1 : 0;
  if (x < XO0 || x > XO1 || z < ZO0 || z > 11.9) return { name: 'Garden', lvl: -1 };
  for (const r of rooms) if (r.lvl === lvl && r.rects.some(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d)) return { name: r.name, lvl };
  return { name: ['Stairs', 'Stairs', 'Attic'][lvl], lvl };
}

// ---------------------------------------------------------------- minimap
const mm = ui.mini.getContext('2d');
const mmB = (() => { const xs = plotPts.map(p => p[0]), zs = plotPts.map(p => p[1]); return { x0: Math.min(...xs) - 1, x1: Math.max(...xs) + 1, z0: Math.min(...zs) - 1, z1: Math.max(...zs) + 1 }; })();
function mmTf() { const W = ui.mini.width, H = ui.mini.height, s = Math.min(W / (mmB.x1 - mmB.x0), H / (mmB.z1 - mmB.z0)); return { s, ox: (W - s * (mmB.x1 - mmB.x0)) / 2, oz: (H - s * (mmB.z1 - mmB.z0)) / 2 }; }
function drawMini(lvlShown) {
  const { s, ox, oz } = mmTf(), P = (x, z) => [ox + (x - mmB.x0) * s, oz + (z - mmB.z0) * s];
  mm.clearRect(0, 0, ui.mini.width, ui.mini.height);
  mm.fillStyle = 'rgba(93,138,58,0.85)'; mm.beginPath(); plotPts.forEach(([x, z], i) => mm[i ? 'lineTo' : 'moveTo'](...P(x, z))); mm.closePath(); mm.fill();
  mm.strokeStyle = '#d2402e'; mm.lineWidth = 1.5; mm.stroke();
  mm.fillStyle = '#efe9de'; mm.fillRect(...P(XO0, ZO0), (XO1 - XO0) * s, (ZO1 - ZO0) * s);
  mm.fillStyle = '#333';
  for (const c of colliders) if (c.lvl === lvlShown && c.y1 - c.y0 > 1.0 && (showExtras || !c.extra)) { const [a, b] = P(c.x0, c.z0); mm.fillRect(a, b, Math.max(1, (c.x1 - c.x0) * s), Math.max(1, (c.z1 - c.z0) * s)); }
  // north arrow (north = +z: the bay-window gable faces Bernard Leenestraat)
  { const cx = ui.mini.width - 26, cy = 30; mm.fillStyle = '#fff'; mm.save(); mm.translate(cx, cy + 4); mm.rotate(-NORTH_OFFSET * Math.PI / 180); mm.beginPath(); mm.moveTo(0, 10); mm.lineTo(-7, -10); mm.lineTo(7, -10); mm.closePath(); mm.fill(); mm.restore();
    mm.font = 'bold 14px system-ui'; mm.textAlign = 'center'; mm.fillText('N', cx, cy + 32); mm.textAlign = 'left'; }
  // 5 m scale bar
  mm.fillStyle = '#fff'; mm.fillRect(10, ui.mini.height - 16, 5 * s, 4); mm.font = '11px system-ui'; mm.fillText('5 m', 14 + 5 * s, ui.mini.height - 11);
  if (mode === 'walk') {
    const [px, pz] = P(player.x, player.z);
    const d = new THREE.Vector3(); camera.getWorldDirection(d);
    mm.fillStyle = '#e8402e'; mm.beginPath(); mm.arc(px, pz, 5, 0, Math.PI * 2); mm.fill();
    mm.strokeStyle = '#e8402e'; mm.lineWidth = 2; mm.beginPath(); mm.moveTo(px, pz); mm.lineTo(px + d.x * 14, pz + d.z * 14); mm.stroke();
  }
}
ui.mini.addEventListener('click', e => {
  if (mode !== 'walk') return;
  const r = ui.mini.getBoundingClientRect(), { s, ox, oz } = mmTf();
  const x = (e.clientX - r.left) * (ui.mini.width / r.width), z = (e.clientY - r.top) * (ui.mini.height / r.height);
  const wx = (x - ox) / s + mmB.x0, wz = (z - oz) / s + mmB.z0;
  const cur = currentRoom(player.x, player.z, player.feet).lvl;
  const lvlY = [L0, L1, L2][Math.max(0, cur)] ?? GROUND;
  const inside = wx > XO0 && wx < XO1 && wz > ZO0 && wz < 11.9;
  const y = inside ? lvlY : GROUND;
  if (!blocked(wx, wz, y)) Object.assign(player, { x: wx, z: wz, feet: groundAt(wx, wz, y + 0.1), vy: 0 });
});

window.__baron = { gardenHouse,  camera, orbit, player, setMode, setShowLevel, colliders, groundAt, blocked, stairs, stairHeight, stepWalk, keys, realism, setRealistic, updateSun, sun, renderer, scene };
// ---------------------------------------------------------------- loop
setShowLevel(3);
const clock = new THREE.Clock();
let mmTimer = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mode === 'walk') stepWalk(dt); else orbit.update();
  const r = mode === 'walk' ? currentRoom(player.x, player.z, player.feet) : null;
  if ((mmTimer += dt) > 0.1) {
    mmTimer = 0;
    drawMini(mode === 'walk' ? Math.max(0, r.lvl) : (showLevel === 3 ? 0 : showLevel));
    ui.info.textContent = mode === 'walk'
      ? `${r.name} · ${['', 'ground floor', 'first floor', 'attic'][r.lvl + 1] || 'outside'}`
      : `Showing: ${['ground floor', 'up to first floor', 'up to attic', 'whole house'][showLevel]}`;
  }
  if (realism.enabled) realism.render(dt); else renderer.render(scene, camera);
});
if (store.get()) setRealistic(true);
