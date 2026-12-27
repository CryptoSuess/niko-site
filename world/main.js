// Controls (desktop, phone, headset), sound and the render loop.
import * as THREE from './lib/three.module.js';
import { buildWorld } from './scene.js';
import { panel } from './kit.js';
import { createBooth } from './booth.js';
import { createRugs } from './rugs.js';
import { createPaws } from './paws.js';
import { createPack } from './pack.js';
import { createMusic } from './music.js';
import { load, save, clear } from './store.js';

const $ = (id) => document.getElementById(id);
const EYE = 1.65, LIMIT = 75;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch {
  $('intro').innerHTML = '<div><h1>Niko World needs 3D graphics</h1><p>This browser could not start WebGL.</p><a class="ghost" href="/">Back to the site</a></div>';
  throw new Error('no webgl');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.08, 600);
const rig = new THREE.Group(); // the player: moving this moves you, in VR too
rig.position.set((Math.random() - 0.5) * 3, 0, 11);
camera.position.y = EYE;
rig.add(camera);
scene.add(rig);

// ---------- sound (synthesised, so there are no files to load) ----------
let audio;
function tone(freqs, dur, { type = 'sawtooth', gain = 0.12, delay = 0 } = {}) {
  if (!audio) return;
  const t = audio.currentTime + delay;
  const o = audio.createOscillator(), g = audio.createGain(), f = audio.createBiquadFilter();
  o.type = type; f.type = 'lowpass'; f.frequency.value = 1500;
  freqs.forEach((hz, i) => i ? o.frequency.exponentialRampToValueAtTime(hz, t + dur * i / (freqs.length - 1)) : o.frequency.setValueAtTime(hz, t));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(audio.destination);
  o.start(t); o.stop(t + dur + 0.05);
}
const sfx = (name) => {
  if (name === 'howl') tone([230, 520, 500, 260], 2.1, { gain: 0.16 });
  if (name === 'pack') [[260, 560, 300], [200, 430, 230], [320, 690, 380]].forEach((f, i) => tone(f, 1.9, { gain: 0.07, delay: i * 0.25 }));
  if (name === 'pop') tone([620, 180], 0.18, { type: 'square', gain: 0.07 });
  if (name === 'bad') tone([200, 110], 0.4, { gain: 0.1 });
  if (name === 'mark') [523, 659, 784, 1046].forEach((f, i) => tone([f, f], 0.5, { type: 'triangle', gain: 0.1, delay: i * 0.1 }));
};

// ---------- messages ----------
let toastTimer, toastAge = 9;
const vrToast = panel({ title: ' ', width: 1.3, height: 0.22, titleSize: 30 });
vrToast.position.set(0, -0.28, -1.4);
vrToast.material.depthTest = false; vrToast.renderOrder = 10; vrToast.visible = false;
camera.add(vrToast);
function toast(text) {
  $('toast').textContent = text; $('toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3500);
  vrToast.userData.redraw(text, '', ''); toastAge = 0;
}

// ---------- world ----------
const howlers = [];
let lastHowl = -9;
const head = new THREE.Vector3();
function howl() {
  const now = performance.now() / 1000;
  if (now - lastHowl < 2) return;
  lastHowl = now;
  sfx('howl');
  camera.getWorldPosition(head);
  howlers.forEach((f) => f(head));
}
let leaving = { url: '', at: 0 };
function go(url, label) {
  const session = renderer.xr.getSession();
  if (session) {
    // Leaving the headset view is jarring, so ask twice.
    if (leaving.url !== url || performance.now() - leaving.at > 4000) {
      leaving = { url, at: performance.now() };
      toast(`Select again to leave VR for ${label}`);
      return;
    }
    session.end().then(() => location.assign(url));
  } else location.assign(url);
}
let rugs = null;
const world = buildWorld(scene, {
  gameOn: () => rugs?.playing,
  sfx, toast, howl, go,
  photo: () => {
    if (renderer.xr.isPresenting) toast('The photo booth works outside VR.');
    else openBooth();
  },
  onHowl: (f) => howlers.push(f),
  head: (v) => camera.getWorldPosition(v),
  marks: (m) => {
    document.querySelectorAll('#marks span').forEach((s) => s.classList.toggle('got', m[s.dataset.mark]));
  },
  copy: (text) => navigator.clipboard?.writeText(text).then(() => toast('Contract address copied'), () => toast(text)) ?? toast(text),
});

// ---------- games, collectables and other players ----------
const here = new THREE.Vector3();
const extrasApi = {
  sfx, toast,
  onHowl: (f) => howlers.push(f),
  position: () => camera.getWorldPosition(here),
  heading: () => { camera.getWorldQuaternion(q); forward.set(0, 0, -1).applyQuaternion(q); return Math.atan2(-forward.x, -forward.z); },
  face: faceTo,
  inVR: () => renderer.xr.isPresenting,
  started: () => started,
  celebrate: () => world.celebrate(),
  paws: (n, of) => { $('paws').textContent = `🐾 ${n}/${of}`; },
  online: (n) => { $('online').textContent = `🐺 ${n} here`; $('online').hidden = false; },
};
rugs = createRugs({ scene, targets: world.targets, api: extrasApi });
const paws = createPaws({ scene, api: extrasApi });
const pack = createPack({ scene, api: extrasApi });

// ---------- music ----------
const music = createMusic();
let musicOn = load('music', true);
function setMusic(on) {
  musicOn = on; save('music', on);
  $('sound').textContent = on ? '🔊 Music' : '🔇 Music';
  music.set(audio, on);
}
$('sound').addEventListener('click', () => setMusic(!musicOn));

// ---------- fast travel ----------
const PLACES = [['Plaza', 0, 11, 0], ['ToshiMart', -31, 0, Math.PI / 2], ['Rug Fields', 23, 0, -Math.PI / 2], ['Rug Blaster', 30, 0, -Math.PI / 2],
  ['Castle Guardian', 0, -33, 0], ['Saga Stones', -23, 26.5, 2.43], ['The Vault', 22, 25.5, -2.43], ['Pack Fire', 0, 30, Math.PI], ['Photo Booth', -12.5, 11, 0]];
function faceTo(x, z, facing) {
  if (renderer.xr.isPresenting) {
    // turn the play space so the headset ends up looking the right way
    rig.rotation.y += facing - extrasApi.heading();
    rig.updateMatrixWorld(true);
    camera.getWorldPosition(head);
    rig.position.x += x - head.x; rig.position.z += z - head.z;
  } else {
    rig.position.set(x, 0, z); yaw = facing; pitch = 0.03;
  }
}
const toggleMap = (open = $('map').hidden) => { $('map').hidden = !open; keys.clear(); };
$('places').replaceChildren(...PLACES.map(([name, x, z, facing]) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = name;
  b.addEventListener('click', () => { toggleMap(false); rugs.stop(); faceTo(x, z, facing); if (name === 'Rug Blaster') rugs.start(); });
  return b;
}));
$('mapBtn').addEventListener('click', () => toggleMap());
$('mapClose').addEventListener('click', () => toggleMap(false));
$('reset').addEventListener('click', () => {
  if (!confirm('Clear your marks, paws and best score on this device?')) return;
  clear(); location.reload();
});

const booth = createBooth({ renderer, scene, hide: [...world.photoHide, vrToast], extraHoodie: () => paws.done });
function openBooth() {
  keys.clear();
  booth.open();
}
$('photo').addEventListener('click', openBooth);

// ---------- movement ----------
function collide(p) {
  for (const [x, z, r] of world.colliders) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), min = r + 0.3;
    if (d < min && d > 0.0001) { p.x = x + dx / d * min; p.z = z + dz / d * min; }
  }
  const d = Math.hypot(p.x, p.z);
  if (d > LIMIT) { p.x *= LIMIT / d; p.z *= LIMIT / d; }
}
const forward = new THREE.Vector3(), q = new THREE.Quaternion();
function move(strafe, ahead, dist) {
  if (!strafe && !ahead) return;
  camera.getWorldQuaternion(q);
  forward.set(0, 0, -1).applyQuaternion(q); forward.y = 0; forward.normalize();
  const len = Math.max(1, Math.hypot(strafe, ahead));
  // move where the head is, then keep the head (not the play-space centre) out of walls
  camera.getWorldPosition(head);
  const offX = head.x - rig.position.x, offZ = head.z - rig.position.z;
  head.x += (forward.x * ahead - forward.z * strafe) / len * dist;
  head.z += (forward.z * ahead + forward.x * strafe) / len * dist;
  collide(head);
  rig.position.x = head.x - offX; rig.position.z = head.z - offZ;
}

// ---------- using things ----------
const ray = new THREE.Raycaster();
function pick(far) {
  ray.far = far;
  const hit = ray.intersectObjects(world.targets, false)[0];
  return hit ? { ...hit, use: hit.object.userData.use } : null;
}
function pickScreen(x, y) {
  ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, camera);
  return pick(18);
}

// ---------- desktop and phone ----------
let yaw = 0, pitch = 0, started = false;
const keys = new Set();
const stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 };
let look = null;
const el = renderer.domElement;
addEventListener('keydown', (e) => {
  if (booth.isOpen) { if (e.code === 'Escape') booth.close(); return; }
  if (e.target instanceof HTMLInputElement) return;
  if (started && (e.code === 'KeyM' || (e.code === 'Escape' && !$('map').hidden))) return toggleMap();
  if (!started || e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.code);
  $('hint').textContent = '';
  if (e.code === 'KeyH') howl();
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.4 && stick.id === null) {
    Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
    const s = $('stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.hidden = false;
  } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
});
el.addEventListener('pointermove', (e) => {
  if (e.pointerId === stick.id) {
    const dx = e.clientX - stick.x, dy = e.clientY - stick.y, k = Math.min(1, 50 / (Math.hypot(dx, dy) || 1));
    stick.dx = dx * k / 50; stick.dy = dy * k / 50;
    $('knob').style.transform = `translate(${dx * k}px,${dy * k}px)`;
  } else if (look && e.pointerId === look.id) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y;
    look.x = e.clientX; look.y = e.clientY; look.moved += Math.abs(dx) + Math.abs(dy);
    yaw += dx * 0.0042; pitch = Math.max(-1.2, Math.min(1.2, pitch + dy * 0.0042));
  } else if (e.pointerType === 'mouse') {
    const hit = pickScreen(e.clientX, e.clientY);
    $('hint').textContent = hit ? hit.use.hint : '';
    el.style.cursor = hit ? 'pointer' : 'grab';
  }
});
function up(e) {
  if (e.pointerId === stick.id) {
    stick.id = null; stick.dx = stick.dy = 0; $('stick').hidden = true; $('knob').style.transform = '';
  } else if (look && e.pointerId === look.id) {
    $('hint').textContent = '';
    if (look.moved < 8 && e.type === 'pointerup') pickScreen(e.clientX, e.clientY)?.use.run();
    look = null;
  }
}
el.addEventListener('pointerup', up);
el.addEventListener('pointercancel', up);
$('howl').addEventListener('click', howl);

function start() {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  started = true;
  $('intro').hidden = true;
  $('hud').hidden = false;
  setMusic(musicOn);
  pack.beat();
}
$('enter').addEventListener('click', start);

// ---------- headset ----------
const hands = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0x67e8f9 }));
  const paw = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xf4f8ff }));
  c.add(beam, paw);
  rig.add(c);
  const hand = { c, beam, hit: null, spot: null, turned: false };
  c.addEventListener('connected', (e) => { hand.source = e.data; });
  c.addEventListener('disconnected', () => { hand.source = null; });
  c.addEventListener('selectstart', () => {
    aim(hand);
    if (hand.hit) hand.hit.use.run();
    else if (hand.spot) {
      camera.getWorldPosition(head);
      const offX = head.x - rig.position.x, offZ = head.z - rig.position.z;
      const p = hand.spot.clone(); collide(p);
      rig.position.set(p.x - offX, 0, p.z - offZ);
    }
  });
  c.addEventListener('squeezestart', howl);
  return hand;
});
const marker = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.4, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
marker.visible = false;
scene.add(marker);
const tmp = new THREE.Matrix4();
function aim(hand) {
  tmp.identity().extractRotation(hand.c.matrixWorld);
  ray.ray.origin.setFromMatrixPosition(hand.c.matrixWorld);
  ray.ray.direction.set(0, 0, -1).applyMatrix4(tmp);
  ray.camera = camera; // lets the ray test sprites
  hand.hit = pick(18);
  hand.spot = null;
  if (!hand.hit) {
    ray.far = 16;
    hand.spot = ray.intersectObjects(world.floors, false)[0]?.point ?? null;
  }
  hand.beam.scale.z = hand.hit ? hand.hit.distance : hand.spot ? ray.ray.origin.distanceTo(hand.spot) : 4;
}
function headsetInput(dt) {
  marker.visible = false;
  for (const hand of hands) {
    if (!hand.source) continue;
    aim(hand);
    if (hand.spot) { marker.position.copy(hand.spot); marker.position.y = 0.06; marker.visible = true; }
    const axes = hand.source.gamepad?.axes;
    if (!axes || axes.length < 4) continue;
    const [x, y] = [axes[2], axes[3]];
    if (hand.source.handedness === 'right') {
      // snap turn, around where you are standing
      if (Math.abs(x) > 0.7 && !hand.turned) {
        hand.turned = true;
        camera.getWorldPosition(head);
        const a = -Math.sign(x) * Math.PI / 6;
        rig.position.sub(head).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).add(head);
        rig.rotation.y += a;
        rig.position.y = 0;
      } else if (Math.abs(x) < 0.3) hand.turned = false;
    } else if (Math.hypot(x, y) > 0.15) move(x, -y, 2.4 * dt);
  }
}

const vrButton = $('vr');
if (navigator.xr) {
  navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
    if (!ok) return;
    document.querySelectorAll('.vr-only').forEach((n) => { n.hidden = false; });
    const enterVR = async () => {
      start();
      try {
        const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
        await renderer.xr.setSession(session);
      } catch { toast('VR could not start. Check your headset and try again.'); }
    };
    vrButton.addEventListener('click', enterVR);
    $('vrHud').addEventListener('click', enterVR);
  }).catch(() => {});
}
renderer.xr.addEventListener('sessionstart', () => {
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
  rig.rotation.set(0, yaw, 0);
  keys.clear();
  booth.close();
});
renderer.xr.addEventListener('sessionend', () => {
  yaw = rig.rotation.y; pitch = 0; rig.rotation.set(0, 0, 0);
  camera.position.set(0, EYE, 0);
  marker.visible = false; vrToast.visible = false;
});

addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- loop ----------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  toastAge += dt;
  if (renderer.xr.isPresenting) {
    vrToast.visible = toastAge < 3.5;
    headsetInput(dt);
  } else {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    if (started && !booth.isOpen && $('map').hidden && $('post').hidden) {
      const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
      const strafe = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.dx;
      const ahead = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.dy;
      move(strafe, ahead, (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 11 : 6) * dt);
    }
  }
  world.update(t, dt);
  rugs.update(t, dt);
  if (started) paws.update(t);
  pack.update(t, dt);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
$('enter').disabled = false;
$('enter').textContent = 'Enter the world';

// for automated checks
window.__niko = {
  renderer, rig, world, start,
  look: (x, z, ry, rx = 0) => { rig.position.set(x, 0, z); yaw = ry; pitch = rx; },
  howl, booth, rugs, paws, pack, faceTo,
};
