// Rug Blaster: a 60 second round in the Rug Fields. Pop the rugs, spare the paws.
import * as THREE from './lib/three.module.js';
import { C, toon, glow, panel } from './kit.js';
import { load, save } from './store.js';

const ROUND = 60;
const START = { x: 30, z: 0, yaw: -Math.PI / 2 }; // facing east

export function createRugs({ scene, targets, api }) {
  const $ = (id) => document.getElementById(id);
  const board = panel({ title: 'RUG BLASTER', body: 'Pop rugs by clicking or howling. Spare the blue paws.', width: 4.6, height: 1.5, accent: '#ff4d5e' });
  board.position.set(39, 4.6, 0); board.rotation.y = -Math.PI / 2; scene.add(board);

  const startSign = panel({ title: '▶ PLAY RUG BLASTER', body: '60 seconds. Click here.', width: 2.4, height: 0.9, accent: '#ff4d5e', titleSize: 52 });
  startSign.position.set(24, 1.8, -4.2); startSign.rotation.y = Math.atan2(-24, 4.2);
  startSign.userData.use = { hint: 'Play Rug Blaster', run: () => start() };
  scene.add(startSign); targets.push(startSign);

  const rugGeo = new THREE.BoxGeometry(1.25, 0.85, 0.08);
  const eyeGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const fringeGeo = new THREE.BoxGeometry(0.06, 0.18, 0.05);
  const pawGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 24).rotateX(Math.PI / 2);
  const toeGeo = new THREE.SphereGeometry(0.09, 8, 6);

  function makeRug() {
    const m = new THREE.Mesh(rugGeo, toon(C.red, 0.35));
    for (const x of [-0.25, 0.25]) {
      const e = new THREE.Mesh(eyeGeo, glow(C.gold)); e.position.set(x, 0.1, 0.07); m.add(e);
    }
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(fringeGeo, toon(C.gold)); f.position.set(-0.5 + i * 0.2, -0.5, 0); m.add(f);
    }
    return m;
  }
  function makePaw() {
    const m = new THREE.Mesh(pawGeo, toon(C.baseBlue, 0.7));
    const pad = new THREE.Mesh(toeGeo, glow(C.white)); pad.position.set(0, -0.07, 0.07); pad.scale.set(1.5, 1.2, 0.4); m.add(pad);
    for (const x of [-0.17, 0, 0.17]) {
      const t = new THREE.Mesh(toeGeo, glow(C.white)); t.position.set(x, 0.13 - Math.abs(x) * 0.3, 0.07); t.scale.set(0.8, 0.8, 0.4); m.add(t);
    }
    return m;
  }

  const live = [];
  let playing = false, left = 0, spawn = 0, score = 0, combo = 0, shown = -1, run = null, ready = false;

  const post = (body) => fetch('/api/world/rugs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => r.ok ? r.json() : null).catch(() => null);
  function showTop(scores, title = 'TOP RUG BLASTERS') {
    if (!scores?.length) return;
    board.userData.redraw(title, scores.slice(0, 5).map((s, i) => `${i + 1}. ${s.name}  ${s.score}`).join('\n'), 'Play again at the red sign');
  }
  fetch('/api/world/rugs').then((r) => r.ok ? r.json() : null).then((d) => { if (d) { ready = true; showTop(d.scores); } }).catch(() => {});

  function remove(item) {
    live.splice(live.indexOf(item), 1);
    const i = targets.indexOf(item.mesh);
    if (i >= 0) targets.splice(i, 1);
    scene.remove(item.mesh);
  }
  function hit(item) {
    if (!playing || !live.includes(item)) return;
    if (item.paw) {
      combo = 0; score = Math.max(0, score - 30); api.sfx('bad'); api.toast('That was a friend. -30');
    } else {
      combo++; score += 10 * Math.min(5, 1 + Math.floor(combo / 4)); api.sfx('pop');
    }
    remove(item);
    shown = -1;
  }
  function add() {
    const paw = Math.random() < 0.16;
    const mesh = paw ? makePaw() : makeRug();
    const a = (Math.random() - 0.5) * 1.5, d = 3.8 + Math.random() * 3.5;
    mesh.position.set(START.x + Math.cos(a) * d, -0.8, START.z + Math.sin(a) * d);
    mesh.rotation.y = -Math.PI / 2 - a;
    const item = { mesh, paw, age: 0, life: 2.2 + Math.random() * 1.4, y: 1 + Math.random() * 1.6 };
    mesh.userData.use = { hint: paw ? 'A friend. Leave it' : 'Pop the rug', run: () => hit(item) };
    scene.add(mesh); targets.push(mesh); live.push(item);
  }

  async function start() {
    if (playing) return;
    api.face(START.x, START.z, START.yaw);
    playing = true; left = ROUND; spawn = 1; score = 0; combo = 0; shown = -1; run = null;
    $('post').hidden = true;
    api.toast('Pop the rugs. Spare the paws.');
    if (ready) run = (await post({}))?.run ?? null;
  }
  async function submit(name) {
    const d = await post({ run, name, score });
    if (!d) return api.toast('That score could not be posted. Try another name.');
    save('name', name); run = null; $('post').hidden = true;
    showTop(d.scores);
    api.toast('Score posted');
  }
  function end(quiet) {
    playing = false;
    [...live].forEach(remove);
    if (quiet) { board.userData.redraw('RUG BLASTER', 'Round stopped.', ''); return; }
    const best = Math.max(score, load('best', 0));
    save('best', best);
    board.userData.redraw(`SCORE ${score}`, `Your best: ${best}`, 'Play again at the red sign');
    api.toast(`Time. You scored ${score}.`);
    api.sfx('mark');
    if (!ready || !run || !score) return;
    // headsets have no keyboard here, so a saved name is posted as it is
    if (api.inVR()) { const name = load('name', ''); if (name) submit(name); return; }
    $('postScore').textContent = `Post ${score} to the leaderboard`;
    $('postName').value = load('name', '');
    $('post').hidden = false;
  }
  $('postForm').addEventListener('submit', (e) => { e.preventDefault(); submit($('postName').value); });
  $('postSkip').addEventListener('click', () => { $('post').hidden = true; });
  api.onHowl((p) => {
    for (const item of [...live]) if (!item.paw && item.mesh.position.distanceTo(p) < 7.5) hit(item);
  });

  return {
    start,
    get playing() { return playing; },
    stop: () => playing && end(true),
    update(t, dt) {
      if (!playing) return;
      // walking away ends the round
      const p = api.position();
      if (Math.hypot(p.x - START.x, p.z - START.z) > 9) return end(true);
      if ((left -= dt) <= 0) return end(false);
      if ((spawn -= dt) < 0 && live.length < 7) { spawn = 0.45 + 0.6 * (left / ROUND); add(); }
      for (const item of [...live]) {
        item.age += dt;
        const rise = Math.min(1, item.age * 3);
        item.mesh.position.y = -0.8 + (item.y + 0.8) * rise + Math.sin(t * 4 + item.life * 9) * 0.08;
        item.mesh.rotation.z = Math.sin(t * 6 + item.life * 5) * 0.12;
        if (item.age > item.life) { if (!item.paw) combo = 0; remove(item); shown = -1; }
      }
      const sec = Math.ceil(left);
      if (sec !== shown) {
        shown = sec;
        board.userData.redraw(`SCORE ${score}`, `${sec} seconds left` + (combo > 3 ? `\nCombo x${Math.min(5, 1 + Math.floor(combo / 4))}` : ''), '');
      }
    },
  };
}
