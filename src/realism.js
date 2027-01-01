// Optional "Realistic graphics" mode. Nothing here touches the standard look: materials are swapped for upgraded
// clones, and lights, sky and renderer settings are stored and put back when the mode is switched off.
// Touch devices get the light version: no ambient occlusion, reflections, light shafts or motion blur.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const SUN_DIR = new THREE.Vector3(-0.72, 0.56, -0.42).normalize(); // follows the time slider, see setSun()
const HAZE = 0xc3d3e0;

// 1 = inside the house, bay window or garage. Sky light is dimmed there, and dust makes sun shafts visible.
const GLSL_INSIDE = /* glsl */`
  float insideBox(vec3 p, vec3 a, vec3 b) { vec3 s = step(a, p) * step(p, b); return s.x * s.y * s.z; }
  float insideHouse(vec3 p) {
    float roof = 6.9 + 1.28 * (min(p.x, 6.0 - p.x) - 0.62);
    float h = insideBox(p, vec3(-0.28, -0.05, -0.28), vec3(6.28, 10.0, 10.48)) * step(p.y, roof);
    h = max(h, insideBox(p, vec3(2.3, -0.05, 10.1), vec3(5.67, 2.56, 11.68)));
    h = max(h, insideBox(p, vec3(2.4, -0.15, -5.72), vec3(6.25, 2.62, -0.44)));
    return max(h, insideBox(p, vec3(6.2, -0.15, -5.72), vec3(10.86, 2.62, -1.62)));
  }`;

const GLSL_NOISE = /* glsl */`
  float rHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float rNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rHash(i), rHash(i + vec3(1, 0, 0)), f.x), mix(rHash(i + vec3(0, 1, 0)), rHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(rHash(i + vec3(0, 0, 1)), rHash(i + vec3(1, 0, 1)), f.x), mix(rHash(i + vec3(0, 1, 1)), rHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

// ---------------------------------------------------------------- surface detail
// Normal and roughness maps from a colour canvas. sign -1: the joints are lighter than the surface (brick).
function reliefMaps(tex, sign, depth) {
  const src = tex.image, s = src.width, px = src.getContext('2d').getImageData(0, 0, s, s).data;
  const h = new Float32Array(s * s);
  for (let i = 0; i < s * s; i++) h[i] = sign * (px[i * 4] * 0.4 + px[i * 4 + 1] * 0.4 + px[i * 4 + 2] * 0.2) / 255;
  let lo = Infinity, hi = -Infinity; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const make = (fill) => {
    const c = document.createElement('canvas'); c.width = c.height = s;
    const g = c.getContext('2d'), im = g.createImageData(s, s); fill(im.data); g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  };
  const at = (x, y) => h[((y + s) % s) * s + ((x + s) % s)];
  const k = depth * s / 64;
  const normal = make(d => {
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * s + x) * 4;
      d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  });
  const rough = make(d => { for (let i = 0; i < s * s; i++) { d[i * 4] = d[i * 4 + 2] = 0; d[i * 4 + 1] = 255 * (1 - 0.35 * (h[i] - lo) / (hi - lo || 1)); d[i * 4 + 3] = 255; } });
  return { normal, rough };
}

// Per-material settings: s = noise frequency (1/m), b = bump, r = roughness variation, c = colour variation,
// grain = wood grain axis (1 x, 2 y, 3 z), rib = corduroy ribs per metre, sss = light through leaves.
const MAPPED = { cladding: [-1, 2.2], roof: [1, 3], garageWood: [1, 1.6], fence: [1, 2], paver: [1, 1.6], patio: [1, 2.2], floorGrey: [-1, 1.4],
  wallTileW: [1, 1.6], wallTileD: [-1, 1.6], tileWarm: [1, 1.4], tileGrey: [1, 1.4], oak: [1, 0.7], stairWood: [1, 0.7], ply: [1, 0.6],
  gravel: [1, 1.4], redRoad: [1, 1.6], asphalt: [1, 1.2], grass: [1, 1.6], carpet: [1, 1], planks: [1, 0.45], garageDoor: [1, 1] };
const NAMED = {
  terracotta: { s: 160, b: 0.012, c: 0.03 }, plaster: { s: 160, b: 0.012, c: 0.015 }, ceiling: { s: 160, b: 0.015, c: 0.01 }, turf: { s: 6, b: 0.03, c: 0.07 }, greenFloor: { s: 9, b: 0.03, c: 0.05 }, pour: { s: 3, b: 0.004, r: 0.35, c: 0.05 },
  hedge: { s: 26, b: 0.7, c: 0.4, sss: 0.5 }, beech: { s: 26, b: 0.7, c: 0.4, sss: 0.4 }, bitumen: { s: 90, b: 0.3, c: 0.1 }, concrete: { s: 40, b: 0.15, c: 0.12 },
};
const BY_COLOR = {
  0x8a5634: { s: 70, b: 0.22, r: 0.4, c: 0.22, rough: 0.5 }, 0x925e3c: { s: 70, b: 0.22, r: 0.4, c: 0.22, rough: 0.5 }, // cognac leather
  0x56603f: { s: 70, b: 0.2, r: 0.4, c: 0.18, rough: 0.5 }, 0x5e6847: { s: 70, b: 0.2, r: 0.4, c: 0.18, rough: 0.5 },   // green leather
  0x6b4c38: { s: 70, b: 0.2, r: 0.3, c: 0.18, rough: 0.6 },                                                          // dining chairs
  0xc9bca8: { s: 220, b: 0.12, c: 0.05, rib: 110 }, 0xcfc2ae: { s: 220, b: 0.12, c: 0.05, rib: 110 },                // corduroy
  0xd9d3c8: { s: 9, b: 0.02, c: 0.35 },                                                                              // worn rug
  0x7a5536: { s: 6, b: 0.06, c: 0.45, grain: 3, rough: 0.55 }, 0x6b4a30: { s: 6, b: 0.05, c: 0.4, grain: 1, rough: 0.45 },
  0x8a6a48: { s: 6, b: 0.06, c: 0.4, grain: 1 }, 0x9b7451: { s: 6, b: 0.05, c: 0.35, grain: 1 }, 0x7a6a58: { s: 6, b: 0.06, c: 0.35, grain: 1 }, 0xb08a5c: { s: 6, b: 0.06, c: 0.35, grain: 1 },
  0xb98b5a: { s: 8, b: 0.3, c: 0.45, grain: 1 }, 0x6b5541: { s: 14, b: 0.5, c: 0.5 },                                // logs
  0x7d746b: { s: 200, b: 0.15, c: 0.08 },                                                                            // curtains
  0x3e3b38: { s: 50, b: 0.03, r: 0.3, c: 0.2 },                                                                      // worktop
  0x8f9a7a: { s: 0.25, b: 0, c: 0.35 },                                                                              // surrounding land
  0xfefefe: { s: 2, b: 0, r: 0.1, c: 0, rough: 0.2 },                                                                // car paint
};

function patchMaterial(m, p) {
  const u = { rScale: { value: p.s ?? 60 }, rBump: { value: p.b ?? 0.05 }, rRough: { value: p.r ?? 0.2 }, rCol: { value: p.c ?? 0.06 },
    rGrain: { value: p.grain ?? 0 }, rRib: { value: p.rib ?? 0 }, rSss: { value: p.sss ?? 0 }, rIndoor: shared.rIndoor, rDay: shared.rDay };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 rp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          rp = instanceMatrix * rp;
        #endif
        vRPos = (modelMatrix * rp).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRPos;
        uniform float rScale, rBump, rRough, rCol, rGrain, rRib, rSss, rIndoor, rDay;
        ${GLSL_NOISE}
        ${GLSL_INSIDE}
        vec3 rWarp(vec3 p) { vec3 k = vec3(1.0); if (rGrain > 0.5) { k = vec3(14.0); if (rGrain < 1.5) k.x = 0.6; else if (rGrain < 2.5) k.y = 0.6; else k.z = 0.6; } return p * k * rScale; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float rPix = length(fwidth(vRPos));
        float rFine = clamp(1.0 - rPix * rScale * (rGrain > 0.5 ? 14.0 : 1.0) * 0.9, 0.0, 1.0);
        vec3 rP = rWarp(vRPos);
        float rN = mix(0.5, rNoise(rP) * 0.65 + rNoise(rP * 2.13) * 0.35, rFine);
        float rBig = rNoise(vRPos * 1.7) * 0.6 + rNoise(vRPos * 5.3) * 0.4;
        diffuseColor.rgb *= 1.0 + rCol * ((rN - 0.5) * 1.3 + (rBig - 0.5) * 0.8);
        roughnessFactor = clamp(roughnessFactor * (1.0 + rRough * ((rN - 0.5) + (rBig - 0.5) * 1.5)), 0.04, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (rBump > 0.0 && rFine > 0.0) {
          float e = 0.35, n0 = rNoise(rP);
          vec3 rG = vec3(rNoise(rP + vec3(e, 0, 0)), rNoise(rP + vec3(0, e, 0)), rNoise(rP + vec3(0, 0, e))) - n0;
          rG = (viewMatrix * vec4(rG / e, 0.0)).xyz;
          normal = normalize(normal - rBump * rFine * (rG - dot(rG, normal) * normal));
        }
        if (rRib > 0.5) {
          float rf = clamp(1.0 - rPix * rRib * 0.8, 0.0, 1.0);
          vec3 ax = (viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz; float ph = vRPos.z * rRib * 6.2832;
          normal = normalize(normal + rf * 0.45 * cos(ph) * (ax - dot(ax, normal) * normal));
          diffuseColor.rgb *= 1.0 - rf * 0.18 * (0.5 - 0.5 * sin(ph));
        }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        { vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
          float ins = insideHouse(vRPos + wn * 0.04) * rIndoor;
          #if defined( RE_IndirectDiffuse )
            irradiance = irradiance * (1.0 - 0.45 * ins) + ins * mix(vec3(0.42, 0.33, 0.24), vec3(1.2, 1.16, 1.09), rDay);   // light bounced between the walls
            #ifdef USE_ENVMAP
              iblIrradiance *= 1.0 - 0.92 * ins;
            #endif
          #endif
          #if defined( RE_IndirectSpecular )
            radiance *= 1.0 - 0.7 * ins;
          #endif
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        if (rSss > 0.0) {   // sunlight scattering through thin leaves
          vec3 sl = directionalLights[0].direction;
          float sh = 1.0;
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
            sh = receiveShadow ? getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]) : 1.0;
          #endif
          float thru = 0.35 * saturate(dot(-geometryNormal, sl)) + 0.8 * pow(saturate(dot(geometryViewDir, -sl)), 5.0);
          reflectedLight.directDiffuse += rSss * thru * mix(0.25, 1.0, sh) * directionalLights[0].color * diffuseColor.rgb * vec3(0.55, 0.6, 0.2);
        }
        #endif`);
  };
  m.customProgramCacheKey = () => 'baron-real';
}
const shared = { rIndoor: { value: 1 }, rDay: { value: 1 } };

// ---------------------------------------------------------------- post effects
// Sun shafts: march through the sun's shadow map, at half resolution, then add them with camera motion blur.
class ShaftsAndBlurPass extends Pass {
  constructor(camera, sun, getDepth) {
    super();
    Object.assign(this, { camera, sun, getDepth, shafts: true, blur: true, dt: 1 / 60, first: true });
    this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.prev = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.inv = new THREE.Matrix4();
    const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.march = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: vs,
      uniforms: { tDepth: { value: null }, tSun: { value: null }, sunM: { value: new THREE.Matrix4() }, inv: { value: this.inv }, eye: { value: new THREE.Vector3() }, L: { value: SUN_DIR }, col: { value: new THREE.Color() }, indoor: shared.rIndoor },
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D tDepth; uniform sampler2DShadow tSun; uniform mat4 sunM, inv; uniform vec3 eye, L, col; uniform float indoor;
        ${GLSL_INSIDE}
        void main() {
          vec4 w = inv * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0); w.xyz /= w.w;
          vec3 ray = w.xyz - eye; float len = length(ray); vec3 dir = ray / len; len = min(len, 34.0);
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          const int N = 36; float acc = 0.0, st = len / float(N);
          for (int i = 0; i < N; i++) {
            vec3 p = eye + dir * st * (float(i) + j); vec4 s = sunM * vec4(p, 1.0);
            float lit = (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) ? texture(tSun, vec3(s.xy, s.z - 0.0006)) : 1.0;
            acc += lit * st * mix(0.0005, 0.03, insideHouse(p) * indoor);
          }
          float c = dot(dir, L), g = 0.55, ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
          gl_FragColor = vec4(col * (1.0 - exp(-acc)) * (0.35 + 0.3 * ph), 1.0);
        }` });
    this.mix = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: vs,
      uniforms: { tDiffuse: { value: null }, tShaft: { value: this.half.texture }, tDepth: { value: null }, inv: { value: this.inv }, prev: { value: this.prev }, amount: { value: 0 }, shaft: { value: 1 }, px: { value: new THREE.Vector2() } },
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D tDiffuse, tShaft, tDepth; uniform mat4 inv, prev; uniform float amount, shaft; uniform vec2 px;
        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          if (amount > 0.0) {
            vec4 w = inv * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0); w /= w.w;
            vec4 q = prev * w; vec2 v = q.w > 0.0 ? (vUv - (q.xy / q.w * 0.5 + 0.5)) * amount : vec2(0.0);
            v *= min(1.0, 0.03 / max(length(v), 1e-5));
            if (length(v / px) > 0.75) { for (int i = 1; i < 9; i++) c += texture2D(tDiffuse, vUv - v * (float(i) / 8.0 - 0.5)).rgb; c /= 9.0; }
          }
          vec3 s = vec3(0.0);
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture2D(tShaft, vUv + vec2(x, y) * px * 2.5).rgb;
          gl_FragColor = vec4(c + s / 9.0 * shaft, 1.0);
        }` });
    this.quad = new FullScreenQuad();
  }
  setSize(w, h) { this.half.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.mix.uniforms.px.value.set(1 / w, 1 / h); }
  render(renderer, writeBuffer, readBuffer) {
    const cam = this.camera, depth = this.getDepth(), map = this.sun.shadow.map;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.inv.copy(this.vp).invert();
    const on = this.shafts && map && map.depthTexture;
    if (on) {
      const u = this.march.uniforms; u.tDepth.value = depth; u.tSun.value = map.depthTexture; u.sunM.value.copy(this.sun.shadow.matrix);
      u.eye.value.setFromMatrixPosition(cam.matrixWorld); u.col.value.copy(this.sun.color).multiplyScalar(this.sun.intensity * 0.5);
      renderer.setRenderTarget(this.half); this.quad.material = this.march; this.quad.render(renderer);
    }
    const m = this.mix.uniforms; m.tDiffuse.value = readBuffer.texture; m.tDepth.value = depth; m.shaft.value = on ? 1 : 0;
    m.amount.value = this.blur && !this.first ? 0.5 * Math.min(1, (1 / 60) / Math.max(this.dt, 1 / 240)) : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.material = this.mix; this.quad.render(renderer);
    this.prev.copy(this.vp); this.first = false;
  }
}

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.06);                                                    // saturation
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);                                    // contrast
      c += mix(vec3(-0.004, 0.002, 0.012), vec3(0.014, 0.004, -0.014), smoothstep(0.1, 0.8, l)); // cool shadows, warm highlights
      vec2 d = vUv - 0.5; c *= 1.0 - 0.32 * smoothstep(0.25, 0.8, dot(d, d) * 1.7);  // vignette
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0; // hides banding
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// ---------------------------------------------------------------- particles (animated entirely on the graphics card)
function particles(count, kind, uniforms, additive) {
  const seed = new Float32Array(count * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const motion = {
    fire: `float a = fract(seed.x + time * (0.7 + seed.y * 0.7)); vec3 p = origin + vec3((seed.z - 0.5) * 0.42, a * (0.2 + 0.14 * seed.w), (seed.w - 0.5) * 0.12);
      p.x += sin(time * 5.0 + seed.y * 40.0) * 0.025 * a; p.x = mix(p.x, origin.x + (floor(seed.z * 3.0) - 1.0) * 0.17, a * 0.7);
      float size = mix(0.13, 0.03, a); vA = smoothstep(0.0, 0.12, a) * (1.0 - a); vC = mix(vec3(3.2, 1.5, 0.35), vec3(1.8, 0.25, 0.03), a);`,
    smoke: `float a = fract(seed.x + time * 0.055); vec3 p = origin + vec3((seed.y - 0.5) * 0.25 - a * a * 2.6, a * 3.4, (seed.z - 0.5) * 0.25 + a * a * 1.8);
      p.xz += vec2(sin(time * 0.6 + seed.w * 20.0), cos(time * 0.5 + seed.y * 20.0)) * 0.22 * a;
      float size = 0.35 + a * 1.7; vA = 0.13 * smoothstep(0.0, 0.1, a) * (1.0 - a); vC = vec3(0.75, 0.77, 0.8) * (0.04 + 0.96 * rDay);`,
    dust: `vec3 p = origin + (fract(seed.xyz + vec3(time * 0.004, -time * 0.003, time * 0.005) * (0.5 + seed.w)) - 0.5) * vec3(5.8, 2.5, 10.0);
      p += 0.05 * sin(time * 0.4 + seed.xyz * 30.0); float size = 0.006 + 0.007 * seed.w; vA = 0.35 * (0.5 + 0.5 * sin(time * 0.8 + seed.x * 50.0)); vC = vec3(1.0, 0.9, 0.72);`,
  }[kind];
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms,
    vertexShader: `attribute vec4 seed; uniform float time, viewH, rDay; uniform vec3 origin; varying float vA; varying vec3 vC;
      void main() { ${motion} vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(size * projectionMatrix[1][1] * viewH * 0.5 / -mv.z, 400.0); }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = vA * smoothstep(1.0, 0.0, r); if (a < 0.002) discard; gl_FragColor = vec4(vC, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; return pts;
}

// ================================================================= PUBLIC API
export function createRealism({ renderer, scene, camera, sun, hemi, roomLights, levelGroups, M, isTouch, chimneyTop, getState }) {
  let on = false, built = null, time = 0, sig = '', slow = 0, frames = 0, tier = 0;
  const swaps = [], geoSwaps = [], added = [], saved = {};
  const api = { lockQuality: false, get enabled() { return on; }, get tier() { return tier; } };

  // ---- upgraded clones of every lit material
  function upgradeMaterials() {
    const names = new Map(Object.entries(M).map(([k, v]) => [v, k])), maps = new Map(), clones = new Map();
    const upgrade = (m) => {
      if (!m || !m.isMeshStandardMaterial) return m;
      if (clones.has(m)) return clones.get(m);
      const c = m.clone(); clones.set(m, c);
      let name = names.get(m);
      if (!name && m.map) name = [...names].find(([k]) => k.map === m.map)?.[1];      // clipped roof copies
      const hex = m.color.getHex();
      let p = { ...(NAMED[name] || (!name && BY_COLOR[hex]) || {}) };
      if (m.map && MAPPED[name]) {
        if (!maps.has(m.map)) maps.set(m.map, reliefMaps(m.map, ...MAPPED[name]));
        const r = maps.get(m.map); c.normalMap = r.normal; c.roughnessMap = r.rough;
        p = { s: 45, b: 0.06, c: 0.14, ...p };
        if (name === 'grass') c.color.set(0xb4b89a);
        if (name === 'grass') p = { s: 30, b: 0.35, c: 0.45, sss: 0.15 };
      }
      if (p.rough) c.roughness = p.rough;
      if (hex === 0xf3ead6 || hex === 0xf2e7cf) { c.emissive.set(0xffc98a); c.emissiveIntensity = 0.55; }   // lamp shades glow
      if (m.transparent) { c.envMapIntensity = m === M.glass ? 1.1 : 0.4; if (m === M.glass) c.opacity = 0.16; return c; }
      patchMaterial(c, p); return c;
    };
    scene.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const next = Array.isArray(o.material) ? o.material.map(upgrade) : upgrade(o.material);
      if (next !== o.material) swaps.push([o, o.material, next]);
    });
  }

  // ---- rounded edges on the furniture (desktop only)
  function roundFurniture() {
    scene.traverse(o => {
      if (!o.isMesh || !o.userData.furniture || o.geometry.type !== 'BoxGeometry') return;
      const { width: w, height: h, depth: d } = o.geometry.parameters, s = Math.min(w, h, d); if (s < 0.02) return;
      const soft = o.material.roughness >= 0.9 && s >= 0.08;
      geoSwaps.push([o, o.geometry, new RoundedBoxGeometry(w, h, d, soft ? 4 : 2, soft ? Math.min(0.06, s * 0.4) : Math.min(0.008, s * 0.2))]);
    });
  }

  // ---- real leaves on trees, shrubs and hedges
  function growLeaves() {
    const leaf = new THREE.BufferGeometry();
    leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.5, 0, 0.3, 0, 0.08, 0, 0.5, 0, -0.3, 0, 0.08], 3)); leaf.setIndex([0, 1, 2, 0, 2, 3]); leaf.computeVertexNormals();
    const o3 = new THREE.Object3D(), n = new THREE.Vector3(), c = new THREE.Color(), hosts = [];
    scene.traverse(o => { if (o.isMesh && (o.geometry.type === 'IcosahedronGeometry' || ((o.material === M.hedge || o.material === M.beech) && o.geometry.type === 'BoxGeometry'))) hosts.push(o); });
    for (const o of hosts) {
      const ball = o.geometry.type === 'IcosahedronGeometry', q = o.geometry.parameters;
      const area = ball ? 4 * Math.PI * q.radius ** 2 : 2 * q.height * q.width + q.width * q.depth;
      const size = ball ? THREE.MathUtils.clamp(q.radius * 0.16, 0.05, 0.17) : 0.085;
      const count = Math.min(isTouch ? 500 : 5000, Math.round(area / (size * size) * (isTouch ? 0.35 : 1.5)));
      const mat = new THREE.MeshStandardMaterial({ color: o.material.color, roughness: 0.75, side: THREE.DoubleSide }); patchMaterial(mat, { s: 20, b: 0, c: 0.25, sss: 0.9 });
      const inst = new THREE.InstancedMesh(leaf, mat, count); inst.castShadow = ball; inst.receiveShadow = true;
      for (let i = 0; i < count; i++) {
        if (ball) { n.randomDirection(); o3.position.copy(n).multiplyScalar(q.radius * (0.86 + 0.26 * Math.random() ** 2)); }
        else {
          const r = Math.random() * area, side = q.height * q.width;
          if (r < 2 * side) { const s = r < side ? 1 : -1; n.set(0, 0, s); o3.position.set((Math.random() - 0.5) * q.width, (Math.random() - 0.5) * q.height, s * (q.depth / 2 + Math.random() * 0.03)); }
          else { n.set(0, 1, 0); o3.position.set((Math.random() - 0.5) * q.width, q.height / 2 + Math.random() * 0.03, (Math.random() - 0.5) * q.depth); }
        }
        n.x += (Math.random() - 0.5) * 1.1; n.y += (Math.random() - 0.5) * 1.1 + 0.15; n.z += (Math.random() - 0.5) * 1.1;
        o3.lookAt(n.multiplyScalar(5).add(o3.position)); o3.rotateZ(Math.random() * 6.283); o3.scale.setScalar(size * (0.7 + Math.random() * 0.7)); o3.updateMatrix(); inst.setMatrixAt(i, o3.matrix);
        inst.setColorAt(i, c.setHSL(0, 0, 0.72 + Math.random() * 0.28));
      }
      add(inst, o);
    }
  }
  const add = (obj, parent) => { added.push([obj, parent]); return obj; };

  // ---- blurred planar reflection on the poured ground floor
  function floorReflection() {
    const rects = [[0, 6, 0, 2.67], [2.77, 6, 2.67, 6.54], [0, 6, 6.54, 10.2], [0, 2.67, 3.83, 6.41], [2.34, 5.63, 10.2, 11.63]];
    const shapes = rects.map(([x0, x1, z0, z1]) => new THREE.Shape([new THREE.Vector2(x0, -z1), new THREE.Vector2(x1, -z1), new THREE.Vector2(x1, -z0), new THREE.Vector2(x0, -z0)]));
    const r = new Reflector(new THREE.ShapeGeometry(shapes), { textureWidth: 1024, textureHeight: 1024, multisample: 0, clipBias: 0.002, shader: {
      name: 'PolishedFloor', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vP; varying vec3 vW; void main() { vP = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`uniform sampler2D tDiffuse; varying vec4 vP; varying vec3 vW; ${GLSL_NOISE}
        void main() {
          vec2 uv = vP.xy / vP.w; vec3 V = normalize(cameraPosition - vW); float dist = distance(cameraPosition, vW);
          float rough = 0.7 + 0.8 * rNoise(vW * 2.3); vec2 rad = vec2(0.010, 0.022) * rough / max(0.6, dist * 0.35);
          float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832; vec3 c = vec3(0.0);
          for (int i = 0; i < 14; i++) { float r = sqrt((float(i) + 0.5) / 14.0), a = float(i) * 2.39996 + a0; c += min(texture2D(tDiffuse, uv + vec2(cos(a), sin(a)) * r * rad).rgb, vec3(3.0)); }
          float f = pow(1.0 - max(V.y, 0.0), 4.0);
          gl_FragColor = vec4(c / 14.0, clamp(0.05 + 0.6 * f, 0.0, 0.6));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` } });
    r.material.transparent = true; r.material.depthWrite = false; r.rotation.x = -Math.PI / 2; r.position.y = 0.004; r.renderOrder = 1;
    return add(r, levelGroups[0]);
  }

  function build() {
    upgradeMaterials();
    if (!isTouch) roundFurniture();
    growLeaves();
    const b = built = { envAt: -1, u: { time: { value: 0 }, viewH: { value: 1 } } };
    // HDR sky: used as background and, pre-filtered, as light source and reflections
    const sky = b.sky = add(new Sky(), scene); sky.scale.setScalar(350); sky.material.depthWrite = false;
    Object.assign(sky.material.uniforms.sunPosition, { value: SUN_DIR }); const su = sky.material.uniforms;
    su.turbidity.value = 3; su.rayleigh.value = 1.2; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.8; su.cloudCoverage.value = 0.42; su.cloudDensity.value = 0.5;
    // the physical sky is far brighter than the scene exposure: scale it down and cap it so bloom does not flood the view
    sky.material = sky.material.clone(); sky.material.uniforms.sunPosition.value = SUN_DIR;
    sky.material.fragmentShader = sky.material.fragmentShader.replace(/gl_FragColor = vec4\(\s*(\w+),\s*1\.0\s*\);/, (_, v) => `float skyL = max(max(${v}.r, ${v}.g), ${v}.b) * 0.2; gl_FragColor = vec4(${v} * 0.2 * min(1.0, 1.35 / max(skyL, 1e-4)), 1.0);
      gl_FragColor.rgb += (1.0 - rDay) * mix(vec3(0.030, 0.036, 0.055), vec3(0.006, 0.010, 0.024), clamp(direction.y * 1.6, 0.0, 1.0));
      vec3 sq = direction * 170.0, sc = floor(sq); float sh = fract(sin(dot(sc, vec3(127.1, 311.7, 74.7))) * 43758.5453);   // stars
      gl_FragColor.rgb += pow(1.0 - rDay, 3.0) * step(0.9965, sh) * smoothstep(0.45, 0.1, length(fract(sq) - 0.5)) * smoothstep(0.02, 0.25, direction.y) * 0.9;`)
      .replace('void main() {', 'uniform float rDay; void main() {'); sky.material.uniforms.rDay = shared.rDay;
    const pm = b.pm = new THREE.PMREMGenerator(renderer), envScene = b.envScene = new THREE.Scene(), envSky = new Sky(); envSky.scale.setScalar(50); envSky.material = sky.material.clone();
    envSky.material.uniforms.showSunDisc.value = 0; envSky.material.uniforms.sunPosition.value = SUN_DIR; envSky.material.uniforms.rDay = shared.rDay;
    envSky.material.fragmentShader = envSky.material.fragmentShader.replace(/}\s*$/, 'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), 0.4); }');   // softer blue in the shade
    envScene.add(envSky);
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.MeshBasicMaterial({ color: 0x5d6448 })); lawn.rotation.x = -Math.PI / 2; lawn.position.y = -1.5; envScene.add(lawn);
    b.envLawn = lawn.material.color; b.envLawnDay = b.envLawn.clone();
    // particles and the flickering fire light
    const pu = (x, y, z) => ({ ...b.u, rDay: shared.rDay, origin: { value: new THREE.Vector3(x, y, z) } });
    b.fire = add(particles(isTouch ? 50 : 110, 'fire', pu(2.415, 0.56, 6.885), true), levelGroups[0]);
    add(particles(isTouch ? 20 : 45, 'smoke', pu(3.0, chimneyTop, 2.7), false), levelGroups[3]);
    add(particles(isTouch ? 80 : 320, 'dust', pu(3.0, 1.35, 5.2), true), levelGroups[0]);
    b.fireLight = add(new THREE.PointLight(0xff8a3c, 3, 4.5, 1.8), levelGroups[0]); b.fireLight.position.set(2.55, 0.9, 7.25);
    b.oldFlames = []; scene.traverse(o => { if (o.isMesh && o.geometry.type === 'ConeGeometry' && o.material.emissiveIntensity > 1) b.oldFlames.push(o); });
    if (!isTouch) b.floor = floorReflection();
    // post-processing chain
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const composer = b.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    if (!isTouch) {
      const ao = b.ao = new GTAOPass(scene, camera, size.x, size.y);
      ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 0.35, distanceFallOff: 1, scale: 1.05, samples: 24 });
      ao.updatePdMaterial({ lumaPhi: 1.5, depthPhi: 2, normalPhi: 3, radius: 9, rings: 3, samples: 24 }); ao.blendIntensity = 0.95;
      // the occlusion pass ignores clipping planes: draw the clipped roof parts separately, with their planes
      const clippedOf = o => [].concat(o.material).find(m => m.clippingPlanes?.length), clipped = [];
      scene.traverse(o => { if (o.isMesh && clippedOf(o)) { const nm = c => new THREE.MeshNormalMaterial({ blending: THREE.NoBlending, side: THREE.FrontSide, clippingPlanes: c.clippingPlanes, clipIntersection: c.clipIntersection }); clipped.push([o, Array.isArray(o.material) ? o.material.map(nm) : nm(o.material)]); } });
      ao.normalMaterial.side = THREE.DoubleSide;                                   // cloth and leaves count from both sides
      const over = ao._renderOverride.bind(ao);
      ao._renderOverride = (r, mat, target, ...rest) => {
        const keep = clipped.map(([o]) => [o.material, o.layers.mask]); clipped.forEach(([o]) => { o.layers.mask = 0; }); over(r, mat, target, ...rest);
        const auto = r.autoClear, cam = camera.layers.mask; r.autoClear = false; camera.layers.set(5); r.setRenderTarget(target);
        clipped.forEach(([o, m]) => { o.material = m; o.layers.set(5); }); r.render(scene, camera);
        clipped.forEach(([o], i) => { [o.material, o.layers.mask] = keep[i]; }); camera.layers.mask = cam; r.autoClear = auto;
      };
      const base = ao.render.bind(ao);                            // see-through things must not cast occlusion
      ao.render = (...a) => {
        const hid = []; scene.traverseVisible(o => { if ((o.isMesh || o.isPoints || o.isLine) && (o === b.sky || o.isPoints || o.isLine || (o.material && !Array.isArray(o.material) && o.material.transparent))) hid.push(o); });
        // layers instead of visible: hiding a parent must not hide its children
        for (const o of hid) { o.userData.lm = o.layers.mask; o.layers.mask = 0; } base(...a); for (const o of hid) o.layers.mask = o.userData.lm;
      };
      composer.addPass(ao);
      composer.addPass(b.shafts = new ShaftsAndBlurPass(camera, sun, () => ao.normalRenderTarget.depthTexture));
    }
    composer.addPass(b.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.07, 0.35, 1.5));
    composer.addPass(new OutputPass()); composer.addPass(new ShaderPass(GradeShader));
  }

  api.setEnabled = (v) => {
    if (v === on) return; on = v;
    if (v) {
      if (!built) build();
      Object.assign(saved, { bg: scene.background, fog: scene.fog, exposure: renderer.toneMappingExposure, sunI: sun.intensity, sunC: sun.color.clone(), sunP: sun.position.clone(), radius: sun.shadow.radius, nb: sun.shadow.normalBias, hemi: hemi.intensity, room: roomLights.map(l => l.intensity) });
      for (const [o, , next] of swaps) o.material = next;
      for (const [o, , g] of geoSwaps) o.geometry = g;
      for (const [o, p] of added) p.add(o);
      built.oldFlames.forEach(o => { o.visible = false; });
      scene.background = null; scene.fog = new THREE.Fog(HAZE, 60, 230); scene.environmentIntensity = 0.95;
      sun.shadow.radius = 2; sun.shadow.normalBias = 0.03;
      api.setSun({ dir: sun.position.clone().sub(sun.target.position).normalize().toArray(), altitude: 45, day: 1, direct: 1 });
      renderer.shadowMap.autoUpdate = false; sig = ''; api.resize(); if (built.shafts) built.shafts.first = true; slow = frames = 0;
    } else {
      for (const [o, prev] of swaps) o.material = prev;
      for (const [o, g] of geoSwaps) o.geometry = g;
      for (const [o, p] of added) p.remove(o);
      built.oldFlames.forEach(o => { o.visible = true; });
      scene.background = saved.bg; scene.fog = saved.fog; scene.environment = null; scene.environmentIntensity = 1;
      renderer.toneMappingExposure = saved.exposure; hemi.intensity = saved.hemi;
      sun.intensity = saved.sunI; sun.color.copy(saved.sunC); sun.position.copy(saved.sunP); sun.shadow.radius = saved.radius; sun.shadow.normalBias = saved.nb;
      roomLights.forEach((l, i) => { l.intensity = saved.room[i]; });
      renderer.shadowMap.autoUpdate = true; renderer.setRenderTarget(null);
    }
  };

  // called by the time slider; the sky's light is refreshed a few times per second at most
  api.setSun = ({ dir, altitude, day, direct }) => {
    SUN_DIR.set(...dir); shared.rDay.value = day; built.envDirty = true; sig = '';
    sun.intensity = 6.2 * direct; if (altitude > 22) sun.color.set(0xffe3bd); hemi.intensity = 0.03 + 0.12 * day;
    scene.environmentIntensity = 0.95 + 2.1 * day * (1 - direct);                 // eyes adapt at dusk
    scene.fog.color.set(HAZE).multiplyScalar(0.02 + 0.98 * day * day); if (altitude < 8) scene.fog.color.lerp(new THREE.Color(0xd99a78), 0.45 * day * (1 - direct));
    renderer.toneMappingExposure = 0.85 - 0.23 * day; roomLights.forEach((l, i) => { l.intensity = saved.room[i] * (0.8 - 0.18 * day); });
  };
  function refreshSkyLight() {
    built.envLawn.copy(built.envLawnDay).multiplyScalar(0.02 + 0.98 * shared.rDay.value);
    const old = built.envRT; built.envRT = built.pm.fromScene(built.envScene, 0, 0.1, 100); scene.environment = built.envRT.texture; old?.dispose();
    built.envDirty = false; built.envAt = time;
  }

  api.resize = () => {
    if (!built) return;
    const pr = renderer.getPixelRatio() * [1, 0.75, 0.6][tier]; built.composer.setPixelRatio(pr); built.composer.setSize(innerWidth, innerHeight);
    built.u.viewH.value = innerHeight * pr;
    if (built.floor) { const k = tier ? 0.35 : 0.6; built.floor.getRenderTarget().setSize(Math.round(innerWidth * k), Math.round(innerHeight * k)); }
  };

  api.render = (dt) => {
    const st = getState(), now = `${st.level}|${st.extras}|${st.moving}`;
    if (now !== sig) { sig = now; renderer.shadowMap.needsUpdate = true; }      // the scene is static: redraw shadows only on a change
    time += dt; built.u.time.value = time;
    if (built.envDirty && (time - built.envAt > 0.15 || !scene.environment)) refreshSkyLight();
    shared.rIndoor.value = st.level === 3 ? 1 : 0.25;                           // opened up from above: let daylight in
    built.fireLight.intensity = 3 + 0.7 * Math.sin(time * 11) + 0.5 * Math.sin(time * 23.7);
    if (built.floor) { const c = camera.position; built.floor.visible = tier < 2 && (st.level === 0 || (c.y > 0 && c.y < 2.7 && c.x > -5 && c.x < 13 && c.z > -4 && c.z < 17)); }
    if (built.shafts) { built.shafts.dt = dt; built.shafts.blur = st.walking; }
    built.composer.render(dt);
    // too slow on this machine? step down: lower resolution first, then drop reflections and light shafts
    if (!api.lockQuality && tier < 2 && document.visibilityState === 'visible') {
      if (++frames > 40) slow += dt; if (frames === 130) { if (slow / 90 > 0.036) { tier++; if (tier === 2 && built.shafts) built.shafts.shafts = false; api.resize(); } frames = 0; slow = 0; }
    }
  };
  return api;
}
