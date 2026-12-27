// The Niko World: every place comes from the Wolf Paper, the Saga and the codex.
import * as THREE from './lib/three.module.js';
import { load, save } from './store.js';
import { C, toon, glow, Batch, box, cyl, cone, ball, panel, halo, wolf, animateWolf } from './kit.js';

const CA = '0x422273666d77f504e30e2573c063c7c50cce8453';

// Seeded random, so the world is the same for everyone.
let seed = 8453;
const rnd = (a = 0, b = 1) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);

export function buildWorld(scene, api) {
  const batch = new Batch();
  const colliders = [];   // [x, z, radius]
  const targets = [];     // meshes you can click or point at
  const floors = [];      // surfaces you can teleport to
  const updates = [];     // (t, dt) callbacks
  const wolves = [];
  const block = (x, z, r) => colliders.push([x, z, r]);

  function use(mesh, hint, run) {
    mesh.userData.use = { hint, run };
    targets.push(mesh);
    return mesh;
  }
  // A sign that faces a given spot.
  function sign(opts, x, y, z, faceX = 0, faceZ = 0) {
    const p = panel(opts);
    p.position.set(x, y, z);
    p.rotation.y = Math.atan2(faceX - x, faceZ - z);
    scene.add(p);
    return p;
  }
  function addWolf(opts, x, z, ry, scale = 1) {
    const w = wolf(opts);
    w.position.set(x, 0, z); w.rotation.y = ry; w.scale.setScalar(scale);
    scene.add(w); wolves.push(w);
    block(x, z, 0.5 * scale);
    return w;
  }

  // ---------- sky ----------
  scene.background = new THREE.Color(C.night);
  scene.fog = new THREE.Fog(0x0a1536, 45, 190);
  scene.add(new THREE.HemisphereLight(0x9fbcff, 0x1a2450, 1.6));
  const moonLight = new THREE.DirectionalLight(0xdbe8ff, 1.5);
  moonLight.position.set(-20, 40, -30);
  scene.add(moonLight);
  const fill = new THREE.DirectionalLight(0xaac6ff, 0.8);
  fill.position.set(10, 15, 40);
  scene.add(fill);

  const stars = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i++) {
    const a = rnd(0, Math.PI * 2), h = rnd(0.05, 1), r = 240;
    stars.set([Math.cos(a) * Math.sqrt(1 - h * h) * r, h * r, Math.sin(a) * Math.sqrt(1 - h * h) * r], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdfe9ff, size: 1.6, sizeAttenuation: false, fog: false })));

  const moon = new THREE.Mesh(ball(16, 32, 24), new THREE.MeshBasicMaterial({ color: 0xeef5ff, fog: false }));
  moon.position.set(0, 58, -190);
  const moonGlow = halo(0x6ea8ff, 90, 0.6); moonGlow.material.fog = false; moonGlow.position.copy(moon.position);
  scene.add(moon, moonGlow);

  // Aurora: dim until the quest is done.
  const aurora = new THREE.Mesh(
    new THREE.CylinderGeometry(200, 200, 70, 64, 1, true),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, power: { value: 0.3 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float t; uniform float power; varying vec2 v;
        void main(){ float a=v.x*6.28318;
          float wave=0.5+0.16*sin(a*3.+t*.25)+0.08*sin(a*7.-t*.4);
          float band=exp(-pow((v.y-wave)*7.,2.));
          float rays=0.6+0.4*sin(a*90.+sin(a*11.+t)*3.);
          vec3 col=mix(vec3(.1,1.,.65),vec3(.15,.4,1.),v.y*1.4);
          gl_FragColor=vec4(col*band*rays*power,1.); }`,
    }));
  aurora.position.y = 45;
  scene.add(aurora);
  updates.push((t) => { aurora.material.uniforms.t.value = t; });

  // ---------- ground, mountains, forest ----------
  const ground = new THREE.Mesh(new THREE.CircleGeometry(230, 64), toon(0x7f9bd1));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  floors.push(ground);

  const disc = (x, z, r, color, y) => batch.add(new THREE.CircleGeometry(r, 40), toon(color), x, y, z, -Math.PI / 2);
  disc(0, 0, 13, 0x3b4d7c, 0.02);
  disc(0, 0, 9, 0x4a5f94, 0.03);
  batch.add(new THREE.RingGeometry(12.4, 12.9, 64), glow(C.cyan), 0, 0.045, 0, -Math.PI / 2);
  batch.add(new THREE.RingGeometry(6, 6.2, 64), glow(C.baseBlue), 0, 0.045, 0, -Math.PI / 2);

  const zones = [[-34, 0], [34, 0], [0, -44], [-26, 30], [26, 30], [0, 36]];
  for (const [x, z] of zones) {
    const len = Math.hypot(x, z), ang = Math.atan2(x, z);
    batch.add(box(2.6, 0.02, len - 12), toon(0x44588a), x / len * (len + 12) / 2, 0.015, z / len * (len + 12) / 2, 0, ang);
    for (let d = 15; d < len - 6; d += 5) {
      const px = x / len * d + Math.cos(ang) * 1.7, pz = z / len * d - Math.sin(ang) * 1.7;
      batch.add(cyl(0.06, 0.09, 1.6, 6), toon(C.dark), px, 0.8, pz);
      batch.add(ball(0.16, 8, 6), glow(0xbfe9ff), px, 1.7, pz);
      const h = halo(0x4aa8ff, 1.6, 0.55); h.position.set(px, 1.7, pz); scene.add(h);
      block(px, pz, 0.15);
    }
  }

  for (let i = 0; i < 70; i++) {
    const a = i / 70 * Math.PI * 2 + rnd(-0.04, 0.04), r = rnd(105, 165), h = rnd(20, 52), w = h * rnd(0.6, 0.95);
    batch.add(cone(w, h, 7), toon(0x1d2f66), Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r, 0, rnd(0, 6));
    batch.add(cone(w * 0.34, h * 0.34, 7), toon(C.snow), Math.cos(a) * r, h * 0.835 - 1, Math.sin(a) * r, 0, 0);
  }
  const clear = (x, z) => Math.hypot(x, z) > 20 &&
    zones.every(([zx, zz]) => {
      if (Math.hypot(x - zx, z - zz) < 15) return false;
      const k = Math.max(0, Math.min(1, (x * zx + z * zz) / (zx * zx + zz * zz)));
      return Math.hypot(x - zx * k, z - zz * k) > 4.5;
    });
  for (let i = 0, n = 0; i < 900 && n < 230; i++) {
    const x = rnd(-85, 85), z = rnd(-85, 85);
    if (!clear(x, z)) continue;
    n++;
    const s = rnd(0.8, 1.9);
    batch.add(cyl(0.16, 0.22, 0.8, 6), toon(C.wood), x, 0.4 * s, z, 0, 0, 0, s, s, s);
    for (const [r, y] of [[1.3, 1.5], [1.0, 2.35], [0.66, 3.1]]) batch.add(cone(r, 1.4, 8), toon(C.pine), x, y * s, z, 0, rnd(0, 3), 0, s, s, s);
    batch.add(cone(0.36, 0.55, 8), toon(C.snow), x, 3.75 * s, z, 0, 0, 0, s, s, s);
    block(x, z, 0.6 * s);
  }

  // ---------- "off the chart": a ridge of giant candles behind the castle ----------
  let price = 8;
  for (let i = 0; i < 34; i++) {
    const x = -82 + i * 5, open = price;
    price = Math.max(4, open + rnd(-3, 5.2));
    const up = price >= open, mat = toon(up ? C.green : C.red, 0.55);
    const lo = Math.min(open, price), h = Math.max(0.8, Math.abs(price - open));
    batch.add(box(2.4, h, 2.4), mat, x, lo + h / 2, -92);
    batch.add(box(0.3, h + rnd(2, 6), 0.3), mat, x, lo + h / 2, -92);
  }

  // ---------- plaza: the Guardian ----------
  batch.add(cyl(3.2, 3.6, 0.6, 24), toon(C.stone), 0, 0.3, -5);
  batch.add(cyl(2.4, 2.8, 0.7, 24), toon(0xaebbd8), 0, 0.95, -5);
  batch.add(new THREE.TorusGeometry(2.45, 0.08, 8, 48), glow(C.cyan), 0, 1.32, -5, -Math.PI / 2);
  const giant = wolf({ hero: true });
  giant.position.set(0, 1.3, -5); giant.scale.setScalar(3.4); scene.add(giant); wolves.push(giant);
  block(0, -5, 3.7);
  const niko = addWolf({ hero: true }, 2.6, 4.2, -0.45, 1.15);
  const nikoSign = sign({ title: 'NIKO', body: 'Guardian Wolf of Base. Click me.', width: 1.9, height: 0.85, titleSize: 56, bodySize: 30 }, 2.6, 3.05, 4.2, 0, 11);
  let line = 0;
  const lines = [
    'Without loyalty, hype is nothing.',
    'Earn three marks. Base: the machine in ToshiMart, west.',
    'Loyalty: howl beside the pack fire, south.',
    'Ethereum: a Shadow haunts the Rug Fields, east. Howl at it.',
    'The Saga stones keep my story. The castle needs a defender.',
  ];
  const talker = new THREE.Mesh(box(1.1, 2.4, 1), new THREE.MeshBasicMaterial({ visible: false }));
  talker.position.set(2.6, 1.2, 4.2); scene.add(talker);
  use(talker, 'Talk to Niko', () => {
    line = (line + 1) % lines.length;
    nikoSign.userData.redraw('NIKO', lines[line], '');
  });
  sign({ title: 'WELCOME TO NIKO WORLD', body: 'Loyalty Is Our Value.\nEarn the three blue marks. Press H (or squeeze the grip) to howl.', width: 4.6, height: 1.9 }, -5.4, 2.2, 1.5, 0, 11);

  // signposts around the plaza
  const names = ['ToshiMart', 'The Rug Fields', 'Castle Guardian', 'The Saga Stones', 'The Vault', 'The Pack Fire'];
  zones.forEach(([x, z], i) => {
    const len = Math.hypot(x, z), px = x / len * 12, pz = z / len * 12;
    const ox = -pz / 12 * 2.3, oz = px / 12 * 2.3;
    batch.add(cyl(0.08, 0.1, 2.6, 8), toon(C.wood), px + ox, 1.3, pz + oz);
    sign({ title: names[i], width: 2.3, height: 0.6, titleSize: 64 }, px + ox, 2.75, pz + oz, 0, 0);
    block(px + ox, pz + oz, 0.25);
  });

  // ---------- photo booth ----------
  {
    const X = -12.5, Z = 7;
    for (const s of [-1.3, 1.3]) batch.add(cyl(0.09, 0.11, 3, 8), toon(C.gold, 0.3), X - s * 0.45, 1.5, Z - s * 0.9);
    const booth = sign({ title: '📸 PHOTO BOOTH', body: 'Pose with Niko. Make a meme.', width: 2.6, height: 1.3, accent: '#ffd166', titleSize: 56 }, X, 2.3, Z, 0, 2);
    use(booth, 'Open the photo booth', () => api.photo());
    block(X, Z, 1.2);
  }

  // ---------- quest ----------
  const marks = { Base: false, Ethereum: false, Loyalty: false };
  for (const name of load('marks', [])) if (name in marks) marks[name] = true;
  function earn(name) {
    if (marks[name]) return;
    marks[name] = true;
    save('marks', Object.keys(marks).filter((k) => marks[k]));
    api.sfx('mark');
    const n = Object.values(marks).filter(Boolean).length;
    api.toast(n === 3 ? 'All three marks. Diamond Paws forever.' : `Mark of ${name} earned (${n}/3)`);
    api.marks(marks);
    if (n === 3) celebrate();
  }

  // ---------- ToshiMart (west) ----------
  {
    const X = -34, Z = 0;
    disc(X, Z, 12, 0x2d2a55, 0.025);
    const neon = [0xff5fd2, 0x67e8f9, 0xffd166, 0x7cffb2, 0x8b5cf6];
    for (let row = 0; row < 3; row++) for (const sgn of [-1, 1]) {
      const sx = X - 6 + row * 4.2, sz = Z + sgn * 5.5;
      batch.add(box(3, 1.6, 1.1), toon(C.dark), sx, 0.8, sz);
      batch.add(box(3.4, 0.2, 1.8), toon(neon[(row + (sgn > 0 ? 2 : 0)) % 5], 0.5), sx, 2.55, sz);
      for (const e of [-1.45, 1.45]) batch.add(cyl(0.05, 0.05, 2.5, 6), toon(C.stone), sx + e, 1.25, sz + sgn * -0.75);
      for (let k = 0; k < 8; k++) batch.add(cyl(0.18, 0.18, 0.1, 12), toon(neon[(k + row) % 5], 0.6), sx - 1.1 + (k % 4) * 0.72, 1.75 + Math.floor(k / 4) * 0.28, sz, Math.PI / 2);
      for (const e of [-1, 0, 1]) block(sx + e, sz, 0.75);
    }
    sign({ title: 'TOSHIMART', body: 'Part market, part myth, part battlefield.', width: 6, height: 1.8, accent: '#ff5fd2', titleSize: 110 }, X - 9, 4.4, Z, 0, 0);
    const mx = X - 7;
    batch.add(box(1.2, 2.3, 1.8), toon(0x1c2f7a, 0.3), mx, 1.15, Z);
    block(mx, Z, 1.2);
    const h = halo(0x2f8bff, 4, 0.5); h.position.set(mx + 0.7, 1.4, Z); scene.add(h);
    sign({ title: 'CHOOSE YOUR CHAIN', width: 1.7, height: 0.45, titleSize: 44 }, mx + 0.62, 2.0, Z, mx + 5, Z);
    const press = (label, y, color, run) => {
      const b = sign({ title: label, width: 1.3, height: 0.34, accent: color, titleSize: 54 }, mx + 0.63, y, Z, mx + 5, Z);
      use(b, 'Press ' + label, run);
    };
    press('BASE', 1.55, '#4d8dff', () => { api.howl(); earn('Base'); });
    press('ETHEREUM', 1.15, '#a9b4ff', () => api.toast('Phase II. Not yet, pup.'));
    press('SOMETHING ELSE', 0.75, '#8a93ad', () => api.toast('The machine stays silent.'));
    addWolf({ hoodie: 0x6b7280, fur: 0x8b919c, accent: 0xd9dee8 }, X - 1, Z - 2.6, 0.6, 0.95);
    sign({ title: 'The Old Dog', body: '"The pack needs a wolf who stays."', width: 1.9, height: 0.7, titleSize: 44, bodySize: 30 }, X - 1, 2.55, Z - 2.6, 0, 0);
  }

  // ---------- Rug Fields (east) ----------
  {
    const X = 34, Z = 0;
    disc(X, Z, 13, 0x241a3a, 0.025);
    const tickers = ['MOON', 'SAFE', 'INU', 'AI', 'PEPE', 'MOON2', 'SAFEMOON', 'INU AI', '100X', 'TRUST ME', 'DEV AFK', 'LP GONE'];
    tickers.forEach((t, i) => {
      const a = i / tickers.length * Math.PI * 2, r = 6 + (i % 3) * 2.4;
      const x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r;
      if (x < 27 && Math.abs(z) < 3) return;
      batch.add(box(1.3, 1.5, 0.28), toon(0x4a4666), x, 0.75, z, 0, Math.atan2(-x, -z), rnd(-0.14, 0.14));
      sign({ title: t, body: 'R.I.P.', width: 1.05, height: 0.8, accent: '#b9a6ff', bg: '#3a3654', titleSize: 56 }, x - x / Math.hypot(x, z) * 0.22, 0.95, z - z / Math.hypot(x, z) * 0.22, 0, 0);
      block(x, z, 0.65);
    });
    sign({ title: 'THE RUG FIELDS', body: 'Friendly faces. Big promises. Then silence.', width: 4.2, height: 1.4, accent: '#ff4d5e' }, X - 9, 4.2, Z + 9, 0, 0);

    const shadow = new THREE.Group(); shadow.position.set(X + 1, 0, Z); scene.add(shadow);
    const smoke = new THREE.MeshBasicMaterial({ color: 0x07040f, transparent: true, opacity: 0.86 });
    for (const [r, y, s] of [[1.2, 1.2, 1.3], [0.95, 2.6, 1.2], [0.6, 3.8, 1]]) {
      const m = new THREE.Mesh(ball(r), smoke); m.position.y = y; m.scale.y = s; shadow.add(m);
    }
    const eyes = [-0.22, 0.22].map((e) => {
      const m = new THREE.Mesh(ball(0.09, 8, 6), glow(C.red));
      m.position.set(-0.6, 3.9, e); shadow.add(m); return m;
    });
    const lies = ['"Community first."', '"Dev is just sleeping."', '"Audit coming soon."', '"Green candle. Trust me."'];
    const lie = panel({ title: lies[0], width: 2.6, height: 0.55, accent: '#ff4d5e', titleSize: 46 });
    lie.position.set(-0.7, 5, 0); lie.rotation.y = -Math.PI / 2; shadow.add(lie);
    let gone = 0, li = 0, next = 3;
    updates.push((t, dt) => {
      gone = Math.max(0, gone - dt);
      const want = gone > 0 ? 0.001 : 1;
      shadow.scale.setScalar(shadow.scale.x + (want - shadow.scale.x) * Math.min(1, dt * 3));
      shadow.visible = shadow.scale.x > 0.02 && !api.gameOn();
      shadow.position.y = Math.sin(t * 1.4) * 0.25;
      shadow.children[1].position.x = Math.sin(t * 3) * 0.2;
      eyes.forEach((e) => { e.scale.y = 0.5 + Math.abs(Math.sin(t * 2.2)); });
      if ((next -= dt) < 0) { next = 3; li = (li + 1) % lies.length; lie.userData.redraw(lies[li], '', ''); }
    });
    api.onHowl((p) => {
      if (gone === 0 && Math.hypot(p.x - (X + 1), p.z - Z) < 11) {
        gone = 40;
        setTimeout(() => { api.toast('The Shadow steps back. It will return.'); earn('Ethereum'); }, 900);
      }
    });
  }

  // ---------- Castle Guardian (north) ----------
  {
    const X = 0, Z = -46;
    const wall = toon(0x9aa8c8), roof = toon(C.blue, 0.15);
    for (const [dx, h, r] of [[-8, 9, 2], [8, 9, 2], [0, 13, 2.6]]) {
      const z = dx ? Z : Z - 4;
      batch.add(cyl(r, r * 1.1, h, 14), wall, X + dx, h / 2, z);
      batch.add(cone(r * 1.35, 4.2, 14), roof, X + dx, h + 2.1, z);
      for (let y = 3; y < h - 1; y += 2.6) batch.add(box(0.45, 0.8, 0.1), glow(C.gold), X + dx, y, z + r * 1.06);
      block(X + dx, z, r * 1.2);
    }
    for (const side of [-1, 1]) {
      batch.add(box(5.2, 5, 1.6), wall, X + side * 4.3, 2.5, Z);
      for (let k = 0; k < 4; k++) batch.add(box(0.7, 0.8, 1.6), wall, X + side * (2.2 + k * 1.35), 5.4, Z);
      for (let k = 0; k < 4; k++) block(X + side * (2.4 + k * 1.3), Z, 1);
    }
    batch.add(box(3.6, 1.2, 1.6), wall, X, 5.2, Z);
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6), glow(0x4ad8ff, 0.55));
    gate.position.set(X, 2.3, Z); scene.add(gate);
    updates.push((t) => { gate.material.opacity = 0.45 + Math.sin(t * 2) * 0.12; });
    block(X, Z - 0.6, 1.6);
    use(gate, 'Play Castle Guardian', () => api.go('/play/', 'Castle Guardian'));
    const board = sign({ title: 'CASTLE GUARDIAN', body: 'Three castles. One wolf. Hold the wall.\nStep up to the gate and click it to play.', width: 5, height: 2.6, footer: '' }, X - 7, 3.2, Z + 8, 0, 0);
    fetch('/api/castle/scores').then((r) => r.ok ? r.json() : null).then((d) => {
      const top = d?.scores?.slice(0, 5);
      if (!top?.length) return;
      board.userData.redraw('TOP GUARDIANS', top.map((s, i) => `${i + 1}. ${s.name}  ${Number(s.score).toLocaleString()}`).join('\n'), 'Click the gate to play');
    }).catch(() => {});
  }

  // ---------- Saga stones (south-west): only released chapters are ever shown ----------
  {
    const X = -26, Z = 30;
    disc(X, Z, 10, 0x283a6c, 0.025);
    const stones = [];
    for (let i = 0; i < 6; i++) {
      // leave a gap in the circle on the side you walk in from
      const a = Math.atan2(-Z, -X) + 0.9 + i * (Math.PI * 2 - 1.8) / 5, x = X + Math.cos(a) * 7, z = Z + Math.sin(a) * 7;
      batch.add(box(2.3, 3.2, 0.5), toon(C.stone), x, 1.6, z, 0, Math.atan2(X - x, Z - z));
      block(x, z, 1.1);
      const fx = x + (X - x) / 7 * 0.3, fz = z + (Z - z) / 7 * 0.3;
      const p = sign({ title: 'Chapter ' + (i + 1), body: 'The stone is waking...', width: 2.05, height: 2.7, titleSize: 44, bodySize: 30 }, fx, 1.65, fz, X, Z);
      use(p, 'Read chapter ' + (i + 1), () => api.go('/saga#chapter-' + (i + 1), 'Chapter ' + (i + 1)));
      stones.push(p);
    }
    const title = sign({ title: 'THE SAGA STONES', body: 'NIKO: THE WOLF OF BASE', width: 3.6, height: 1.1 }, X, 4.6, Z, 0, 0);
    fetch('/chapters/released.json').then((r) => r.json()).then((d) => {
      const out = d.chapters.filter((c) => c.number <= d.releasedThrough);
      const latest = out.slice(-6);
      latest.forEach((c, i) => {
        const first = c.body.split('\n').filter(Boolean).slice(0, 3).join(' ');
        stones[i].userData.redraw(`${c.number}. ${c.title}`, first.length > 190 ? first.slice(0, 190) + '…' : first, 'Click to read');
        stones[i].userData.use = { hint: 'Read ' + c.title, run: () => api.go('/saga#chapter-' + c.number, c.title) };
      });
      title.userData.redraw('THE SAGA STONES', `${d.releasedThrough} of ${d.meta.totalChapters} chapters released`, '');
    }).catch(() => stones.forEach((s, i) => s.userData.redraw('Chapter ' + (i + 1), 'Click to read the Saga', '')));
  }

  // ---------- The Vault (south-east): facts as the site lists them ----------
  {
    const X = 26, Z = 30;
    disc(X, Z, 10, 0x1f3560, 0.025);
    const coin = new THREE.Group(); coin.position.set(X, 3, Z); scene.add(coin);
    coin.add(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.25, 40).rotateX(Math.PI / 2), toon(C.gold, 0.25)));
    new THREE.TextureLoader().load('/assets/coin.png', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      for (const s of [1, -1]) {
        const face = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshBasicMaterial({ map: tex }));
        face.position.z = 0.14 * s; face.rotation.y = s > 0 ? 0 : Math.PI; coin.add(face);
      }
    });
    updates.push((t) => { coin.rotation.y = t * 0.7; });
    batch.add(cyl(1.6, 1.9, 0.8, 16), toon(C.stone), X, 0.4, Z);
    block(X, Z, 2);
    const facts = [
      ['SUPPLY', '744,999,956 NIKO\nafter 255,000,043 burned'],
      ['LIQUIDITY', '99.94% of the Uniswap V3 LP locked until 9999 (GoPlus)'],
      ['CONTRACT', 'Ownership renounced\n0% buy and sell tax\nOn Base'],
      ['TEAM', '100M dev tokens locked\nVesting through UNCX'],
    ];
    facts.forEach(([t, b], i) => {
      const a = -0.55 + i * 0.65, x = X + Math.cos(a) * 6.5, z = Z + Math.sin(a) * 6.5;
      sign({ title: t, body: b, width: 2.4, height: 1.7, titleSize: 52, bodySize: 34, footer: 'Check it on-chain' }, x, 1.8, z, X, Z);
      block(x, z, 0.5);
    });
    const ca = sign({ title: 'OFFICIAL CONTRACT', body: CA.slice(0, 21) + '\n' + CA.slice(21), width: 3.6, height: 1.4, titleSize: 54, bodySize: 40, footer: 'Click to copy' }, X - 5.6, 2, Z + 4.6, X, Z);
    use(ca, 'Copy contract address', () => api.copy(CA));
    const bs = sign({ title: 'VERIFY ON BASESCAN', width: 2.6, height: 0.55, titleSize: 54 }, X - 5.6, 0.9, Z + 4.6, X, Z);
    use(bs, 'Open BaseScan', () => api.go('https://basescan.org/token/' + CA, 'BaseScan'));
  }

  // ---------- The Pack Fire (south) ----------
  {
    const X = 0, Z = 36;
    disc(X, Z, 8, 0x3a3550, 0.025);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      batch.add(ball(0.28, 8, 6), toon(C.stone), X + Math.cos(a) * 1.1, 0.18, Z + Math.sin(a) * 1.1);
    }
    for (let i = 0; i < 4; i++) batch.add(cyl(0.12, 0.12, 1.5, 8), toon(C.wood), X, 0.35, Z, 1.25, i * Math.PI / 4);
    const flames = [[0.55, 1.5, 0xff7a1a], [0.36, 1.2, 0xffb020], [0.2, 0.9, 0x8fd8ff]].map(([r, h, c]) => {
      const m = new THREE.Mesh(cone(r, h, 8), glow(c, 0.85)); m.position.set(X, 0.35 + h / 2, Z); scene.add(m); return m;
    });
    const h = halo(0xff8a2a, 9, 0.55); h.position.set(X, 1.2, Z); scene.add(h);
    const light = new THREE.PointLight(0xff8a3a, 30, 16); light.position.set(X, 1.6, Z); scene.add(light);
    updates.push((t) => {
      flames.forEach((f, i) => { f.scale.set(1, 0.85 + Math.sin(t * (9 + i * 3)) * 0.15, 1); f.rotation.y = t * (1 + i); });
      light.intensity = 28 + Math.sin(t * 11) * 4;
    });
    block(X, Z, 1.4);
    const pack = [['Pup', 0x0ea5a5, 0.75], ['Raider', 0xb91c1c, 0.95], ['Sentinel', 0x6d28d9, 1.05], ['Alpha', 0x1f2937, 1.15]];
    pack.forEach(([rank, hoodie, s], i) => {
      const a = Math.PI * (0.05 + i * 0.3), x = X + Math.cos(a) * 3.3, z = Z + Math.sin(a) * 3.3;
      addWolf({ hoodie, fur: i % 2 ? 0x4b5563 : C.black }, x, z, Math.atan2(X - x, Z - z), s);
      sign({ title: rank, width: 1, height: 0.34, titleSize: 54 }, x, 2.25 * s + 0.35, z, X, Z);
    });
    sign({ title: 'THE PACK FIRE', body: 'A pack is built from wolves who keep showing up.\nHowl here.', width: 3.4, height: 1.3 }, X, 4.2, Z + 5, 0, 0);
    api.onHowl((p) => {
      if (Math.hypot(p.x - X, p.z - Z) < 8) setTimeout(() => { api.sfx('pack'); earn('Loyalty'); }, 1100);
    });
  }

  // ---------- The Elder Kingdom: Ethereum, floating, Phase II ----------
  {
    const g = new THREE.Group(); g.position.set(62, 22, -52); scene.add(g);
    g.add(new THREE.Mesh(cone(9, 14, 8).rotateX(Math.PI), toon(0x2a2f55)));
    g.children[0].position.y = -7;
    for (const [y, flip, h] of [[7.5, 0, 6], [3.2, Math.PI, 3]]) {
      const m = new THREE.Mesh(cone(3.2, h, 4).rotateX(flip), toon(0xaab4ff, 0.55)); m.position.y = y; g.add(m);
    }
    const lbl = panel({ title: 'THE ELDER KINGDOM', body: 'Ethereum. Phase II.', width: 14, height: 4, accent: '#a9b4ff' });
    lbl.position.set(0, 16, 0); lbl.rotation.y = Math.atan2(-62, 52); g.add(lbl);
    updates.push((t) => { g.position.y = 22 + Math.sin(t * 0.5) * 1.2; });
  }

  // ---------- gates to other worlds, listed in portals.json ----------
  fetch('./portals.json').then((r) => r.ok ? r.json() : []).then((list) => {
    for (const { name, text = '', url, x, z, color = '#67e8f9' } of list) {
      if (!/^https:\/\//.test(url) || !Number.isFinite(x) || !Number.isFinite(z)) continue;
      const gate = new THREE.Group();
      gate.position.set(x, 0, z); gate.rotation.y = Math.atan2(-x, -z); scene.add(gate);
      const tint = new THREE.Color(color);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.16, 10, 40), glow(tint));
      const door = new THREE.Mesh(new THREE.CircleGeometry(1.55, 40), glow(tint, 0.45));
      door.material.side = THREE.DoubleSide;
      ring.position.y = door.position.y = 1.9;
      const label = panel({ title: name, body: text, width: 3.4, height: 1.2, accent: color, titleSize: 58, bodySize: 32 });
      label.position.y = 4.4;
      gate.add(ring, door, label);
      use(door, 'Travel to ' + name, () => api.go(url, name));
      block(x, z, 1.5);
      updates.push((t) => { door.material.opacity = 0.4 + Math.sin(t * 2.5) * 0.12; });
    }
  }).catch(() => {});

  // ---------- snow and celebration ----------
  const flakes = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) flakes.set([rnd(-30, 30), rnd(0, 16), rnd(-30, 30)], i * 3);
  const flakeGeo = new THREE.BufferGeometry();
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
  const snow = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.8 }));
  snow.frustumCulled = false;
  scene.add(snow);
  updates.push((t, dt) => {
    for (let i = 1; i < flakes.length; i += 3) flakes[i] = (flakes[i] - dt * 0.8 + 16) % 16;
    flakeGeo.attributes.position.needsUpdate = true;
    api.head(snow.position); snow.position.y = 0;
  });

  const bursts = [];
  function firework() {
    const n = 90, p = new Float32Array(n * 3), v = [];
    for (let i = 0; i < n; i++) v.push(new THREE.Vector3().randomDirection().multiplyScalar(rnd(5, 9)));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.Points(geo, new THREE.PointsMaterial({ color: [C.cyan, C.gold, 0x4d8dff, C.green][Math.floor(rnd(0, 4))], size: 0.45, transparent: true }));
    m.position.set(rnd(-18, 18), rnd(14, 24), rnd(-30, -12)); m.frustumCulled = false; scene.add(m);
    bursts.push({ m, v, age: 0 });
  }
  let party = 0, fuse = 0;
  function celebrate() { party = 25; aurora.material.uniforms.power.value = 1.1; nikoSign.userData.redraw('NIKO', 'Three marks. You stayed. Welcome to the pack.', ''); }
  updates.push((t, dt) => {
    if (party > 0) { party -= dt; if ((fuse -= dt) < 0) { fuse = 0.45; firework(); } }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], pos = b.m.geometry.attributes.position;
      b.age += dt;
      b.v.forEach((v, k) => { v.y -= dt * 4; v.multiplyScalar(1 - dt * 0.9); pos.setXYZ(k, pos.getX(k) + v.x * dt, pos.getY(k) + v.y * dt, pos.getZ(k) + v.z * dt); });
      pos.needsUpdate = true;
      b.m.material.opacity = 1 - b.age / 2.4;
      if (b.age > 2.4) { scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); bursts.splice(i, 1); }
    }
  });

  // howl shockwave
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  wave.rotation.x = -Math.PI / 2; wave.position.y = 0.2; scene.add(wave);
  let waveAge = 9, howling = 0;
  api.onHowl((p) => { wave.position.set(p.x, 0.25, p.z); waveAge = 0; howling = 2.4; });
  updates.push((t, dt) => {
    waveAge += dt; howling -= dt;
    wave.scale.setScalar(0.5 + waveAge * 11);
    wave.material.opacity = Math.max(0, 0.9 - waveAge * 0.8);
    wolves.forEach((w) => animateWolf(w, t, howling > 0));
  });

  api.marks(marks);
  if (Object.values(marks).every(Boolean)) aurora.material.uniforms.power.value = 1.1;

  batch.build(scene);
  return { colliders, targets, floors, update: (t, dt) => updates.forEach((u) => u(t, dt)), niko, photoHide: [niko, nikoSign], celebrate };
}
