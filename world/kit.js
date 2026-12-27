// Shared builders for the Niko World: materials, merged geometry, signs and characters.
import * as THREE from './lib/three.module.js';

export const C = {
  night: 0x070d24, snow: 0xc9dcff, stone: 0x8fa0c4, dark: 0x1a2130, black: 0x171d27,
  blue: 0x0a5cd6, baseBlue: 0x0052ff, cyan: 0x67e8f9, white: 0xf4f8ff, grey: 0xd3dcea,
  wood: 0x6b4a33, pine: 0x14405a, green: 0x2fd27a, red: 0xff4d5e, purple: 0x8b5cf6, gold: 0xffd166,
};

// Three-step cartoon shading, to match the drawn art.
const ramp = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
ramp.needsUpdate = true;

const toonCache = new Map();
export function toon(color, emissive = 0) {
  const key = color + ':' + emissive;
  if (!toonCache.has(key)) {
    toonCache.set(key, new THREE.MeshToonMaterial({ color, emissive: color, emissiveIntensity: emissive, gradientMap: ramp }));
  }
  return toonCache.get(key);
}
export const glow = (color, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

// Static scenery is collected here and merged into one mesh per material (few draw calls in VR).
export class Batch {
  constructor() { this.parts = new Map(); }
  add(geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz));
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
  }
  build(parent) {
    for (const [material, geos] of this.parts) {
      const total = geos.reduce((n, g) => n + g.attributes.position.count, 0);
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
      let o = 0;
      for (const g of geos) {
        pos.set(g.attributes.position.array, o);
        nor.set(g.attributes.normal.array, o);
        o += g.attributes.position.array.length;
        g.dispose();
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      parent.add(new THREE.Mesh(merged, material));
    }
    this.parts.clear();
  }
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const cone = (r, h, seg = 10) => new THREE.ConeGeometry(r, h, seg);
export const ball = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);

function wrap(ctx, text, width) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width > width && line) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}

// A sign drawn on a canvas, so text stays readable inside a headset.
export function panel({ title, body = '', width = 3, height = 2, accent = '#67e8f9', bg = 'rgba(9,16,42,0.93)', titleSize = 64, bodySize = 38, footer = '' }) {
  const px = 256;
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(1024, Math.round(width * px));
  canvas.height = Math.round(canvas.width * height / width);
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = (t, b, f) => {
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(4, 4, W - 8, H - 8, 30); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = accent;
    let size = titleSize;
    do { ctx.font = `800 ${size}px system-ui, sans-serif`; size -= 4; } while (ctx.measureText(t).width > W - 60 && size > 20);
    let y = b || f ? 34 : (H - size) / 2;
    ctx.fillText(t, W / 2, y);
    y += size + 30;
    ctx.fillStyle = '#eef3ff';
    let bs = bodySize, lines;
    do {
      ctx.font = `500 ${bs}px system-ui, sans-serif`;
      lines = wrap(ctx, b, W - 70);
      bs -= 2;
    } while (lines.length * (bs + 12) > H - y - (f ? 80 : 30) && bs > 16);
    if (b) for (const line of lines) { ctx.fillText(line, W / 2, y); y += bs + 12; }
    if (f) { ctx.fillStyle = accent; ctx.font = '800 34px system-ui, sans-serif'; ctx.fillText(f, W / 2, H - 62); }
    tex.needsUpdate = true;
  };
  draw(title, body, footer);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.FrontSide }));
  mesh.userData.redraw = draw;
  return mesh;
}

let glowTex;
export function halo(color, size, opacity = 0.7) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    glowTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(size, size, 1);
  return s;
}

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x05070d, side: THREE.BackSide });

// A cartoon wolf. Niko by default: blue stripes, blue hoodie, flame-tipped tail.
export function wolf({ hoodie = C.blue, fur = C.black, accent = C.blue, hero = false, eye = 0x0b0e14 } = {}) {
  const g = new THREE.Group();
  const batches = new Map();
  // Parts that move together are merged per colour, so a wolf costs few draw calls.
  const part = (parent, geo, color, x, y, z, { r = [0, 0, 0], s = [1, 1, 1], line = 0.035, e = 0.08 } = {}) => {
    if (!batches.has(parent)) batches.set(parent, new Batch());
    const b = batches.get(parent);
    b.add(geo, toon(color, e), x, y, z, ...r, ...s);
    if (hero && line) {
      geo.computeBoundingSphere();
      const k = 1 + line / geo.boundingSphere.radius;
      b.add(geo, outlineMat, x, y, z, ...r, s[0] * k, s[1] * k, s[2] * k);
    }
  };
  // paws and legs
  for (const side of [-1, 1]) {
    part(g, ball(0.17), C.white, side * 0.19, 0.11, 0.07, { s: [1, 0.65, 1.35] });
    part(g, cyl(0.14, 0.13, 0.52), fur, side * 0.17, 0.42, 0);
    part(g, box(0.02, 0.07, 0.2), accent, side * 0.31, 0.45, 0, { r: [0.5, 0, 0], line: 0 });
  }
  // hoodie
  part(g, cyl(0.29, 0.37, 0.64, 16), hoodie, 0, 0.98, 0);
  part(g, ball(0.3), hoodie, 0, 1.28, -0.03, { s: [1.12, 0.6, 1] });
  part(g, new THREE.TorusGeometry(0.1, 0.038, 8, 24), C.white, 0, 1.06, 0.34, { r: [-0.1, 0, 0], line: 0, e: 0.5 });
  part(g, box(0.12, 0.035, 0.03), C.white, -0.075, 1.06, 0.36, { line: 0, e: 0.5 });
  // arms
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.33, 1.23, 0); g.add(arm);
    part(arm, cyl(0.1, 0.085, 0.5), hoodie, side * 0.07, -0.22, 0, { r: [0, 0, side * 0.3] });
    part(arm, ball(0.11), C.white, side * 0.15, -0.5, 0.02);
    arms.push(arm);
  }
  // head
  const head = new THREE.Group(); head.position.set(0, 1.68, 0.02); g.add(head);
  part(head, ball(0.4, 24, 18), fur, 0, 0, 0, { s: [1.08, 0.94, 0.95] });
  part(head, ball(0.22), C.white, 0, -0.17, 0.25, { s: [1.3, 0.7, 1.05], e: 0.4 });
  for (const side of [-1, 1]) part(head, ball(0.17), C.white, side * 0.21, -0.14, 0.2, { s: [1.1, 0.85, 0.9], line: 0, e: 0.4 });
  part(g, cone(0.17, 0.3, 4), C.white, 0, 1.3, 0.25, { r: [Math.PI, Math.PI / 4, 0], s: [1.2, 1, 0.5], line: 0, e: 0.4 });
  part(head, ball(0.085), 0x0b0e14, 0, -0.1, 0.48, { s: [1.25, 0.85, 1], line: 0 });
  for (const side of [-1, 1]) {
    part(head, cone(0.15, 0.4, 4), fur, side * 0.27, 0.42, -0.02, { r: [0, 0, -side * 0.3] });
    part(head, cone(0.085, 0.27, 4), accent, side * 0.27, 0.4, 0.055, { r: [0, 0, -side * 0.3], line: 0, e: 0.3 });
    part(head, cone(0.12, 0.3, 4), C.white, side * 0.4, -0.13, 0.08, { r: [0, 0, side * -1.9] });
    part(head, ball(0.085), C.white, side * 0.15, 0.06, 0.35, { s: [1.05, 0.95, 0.6], line: 0, e: 0.35 });
    part(head, ball(0.05), eye, side * 0.14, 0.05, 0.405, { line: 0, e: eye === 0x0b0e14 ? 0 : 1 });
    part(head, ball(0.012), C.white, side * 0.125, 0.072, 0.452, { line: 0, e: 1 });
    part(head, box(0.2, 0.05, 0.06), 0x05070d, side * 0.16, 0.17, 0.39, { r: [0, side * 0.35, side * 0.32], line: 0 });
  }
  // the three blue marks
  for (const [x, tilt] of [[-0.09, 0.35], [0, 0.1], [0.09, -0.15]]) {
    part(head, cone(0.028, 0.22, 4), accent, x, 0.28, 0.27, { r: [-0.75, 0, tilt], line: 0, e: 0.7 });
  }
  // tail
  const tail = new THREE.Group(); tail.position.set(0, 0.72, -0.28); g.add(tail);
  part(tail, ball(0.18), fur, 0.12, 0.02, -0.18, { s: [0.9, 0.9, 1.5], r: [0.4, -0.5, 0] });
  part(tail, ball(0.21), fur, 0.33, 0.22, -0.34, { s: [0.85, 1.35, 0.85], r: [0, 0, -0.6] });
  part(tail, cone(0.15, 0.42, 8), accent, 0.52, 0.58, -0.36, { r: [0, 0, -0.45], e: 0.55 });
  if (hero) { const flame = halo(0x2f8bff, 0.8, 0.55); flame.position.set(0.54, 0.64, -0.36); tail.add(flame); }

  for (const [parent, b] of batches) b.build(parent);
  g.userData = { head, tail, arms, phase: Math.random() * 6 };
  return g;
}

export function animateWolf(w, t, howling) {
  const { head, tail, arms, phase } = w.userData;
  tail.rotation.y = Math.sin(t * 2.4 + phase) * 0.28;
  head.rotation.x += ((howling ? -0.8 : Math.sin(t * 1.3 + phase) * 0.04) - head.rotation.x) * 0.12;
  arms[0].rotation.x = Math.sin(t * 1.7 + phase) * 0.05;
  arms[1].rotation.x = -arms[0].rotation.x;
}
