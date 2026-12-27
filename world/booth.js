// Photo booth: pose with Niko somewhere in the world, add meme text, save or share.
// Everything happens in the browser; nothing is uploaded.
import * as THREE from './lib/three.module.js';
import { wolf, C } from './kit.js';

const SIZE = 1080;
// where the wolves stand [x, z] and where the camera looks from [x, z]
const SPOTS = {
  'Guardian statue': { at: [0, 2], cam: [0, 7] },
  'Castle': { at: [0, -33], cam: [0, -28] },
  'ToshiMart': { at: [-35.5, 0], cam: [-30.5, 0] },
  'Rug Fields': { at: [31.5, -1], cam: [27, -3.2] },
  'Pack fire': { at: [0, 32.5], cam: [0, 27.8] },
};
const POSES = {
  Chill: () => {},
  Wave: (w) => { w.userData.arms[1].rotation.z = 2.3; },
  Flex: (w) => { w.userData.arms[0].rotation.z = -1.7; w.userData.arms[1].rotation.z = 1.7; },
  Howl: (w) => { w.userData.head.rotation.x = -0.38; },
};
const HOODIES = { Blue: C.blue, Red: 0xc62f3f, Green: 0x1f9d63, Purple: 0x6d28d9, Gold: 0xc99014, Black: 0x20242e };
const LINES = [
  ['', ''], ['GM', 'THE PACK IS UP'], ['DIAMOND PAWS', 'FOREVER'], ['SIR, THIS IS', 'TOSHIMART'],
  ['DEV SAID SOON', 'I SAID AWOO'], ['STILL HERE', 'STILL HOWLING'],
];

export function createBooth({ renderer, scene, hide, extraHoodie }) {
  const $ = (id) => document.getElementById(id);
  const root = $('booth'), view = $('shot'), ctx = view.getContext('2d');
  view.width = view.height = SIZE;
  const camera = new THREE.PerspectiveCamera(49, 1, 0.1, 600);

  const fill = (id, names) => { $(id).replaceChildren(...names.map((n) => new Option(n))); };
  fill('bSpot', Object.keys(SPOTS));
  fill('bPose', Object.keys(POSES));
  fill('bHoodie', Object.keys(HOODIES).reverse());
  $('bHoodie').value = 'Red';

  function caption(text, y, baseline) {
    if (!text) return;
    let size = 110;
    do { ctx.font = `900 ${size}px Impact, "Arial Black", system-ui, sans-serif`; size -= 4; } while (ctx.measureText(text).width > SIZE - 60 && size > 36);
    ctx.textAlign = 'center'; ctx.textBaseline = baseline;
    ctx.lineJoin = 'round'; ctx.lineWidth = size / 6; ctx.strokeStyle = '#05070d';
    ctx.strokeText(text, SIZE / 2, y);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, SIZE / 2, y);
  }

  function snap() {
    const { at, cam } = SPOTS[$('bSpot').value];
    const facing = Math.atan2(cam[0] - at[0], cam[1] - at[1]);
    const right = [Math.cos(facing), -Math.sin(facing)];
    const solo = !$('bMe').checked;
    const wolves = [wolf({ hero: true })];
    if (!solo) {
      const hoodie = HOODIES[$('bHoodie').value];
      wolves.push(wolf({ hero: true, hoodie, fur: 0x5b6472, accent: 0xdfe6f2 }));
    }
    wolves.forEach((w, i) => {
      const side = solo ? 0 : i ? 0.66 : -0.66;
      w.position.set(at[0] + right[0] * side, 0, at[1] + right[1] * side);
      w.rotation.y = facing - side * 0.18;
      POSES[$('bPose').value](w);
      scene.add(w);
    });
    camera.position.set(cam[0], 1.75, cam[1]);
    camera.lookAt(at[0], 1.3, at[1]);

    const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
    const shown = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0, SIZE, SIZE);
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.x, size.y, false);
    hide.forEach((o, i) => { o.visible = shown[i]; });
    for (const w of wolves) {
      scene.remove(w);
      w.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    }

    caption($('bTop').value.toUpperCase(), 30, 'top');
    caption($('bBottom').value.toUpperCase(), SIZE - 76, 'bottom');
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.lineWidth = 6; ctx.strokeStyle = '#05070d'; ctx.fillStyle = '#67e8f9';
    ctx.strokeText('thewolfofbase.xyz  $NIKO', SIZE - 22, SIZE - 18);
    ctx.fillText('thewolfofbase.xyz  $NIKO', SIZE - 22, SIZE - 18);
  }

  const file = () => new Promise((done) => view.toBlob((b) => done(new File([b], 'niko-world.png', { type: 'image/png' })), 'image/png'));
  $('bSave').addEventListener('click', async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await file());
    a.download = 'niko-world.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
  if (navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] })) {
    $('bShare').hidden = false;
    $('bShare').addEventListener('click', async () => {
      try {
        await navigator.share({ files: [await file()], text: 'Me and NIKO in Niko World 🐺 thewolfofbase.xyz/world/' });
      } catch { /* the person closed the share sheet */ }
    });
  }
  let meme = 0;
  $('bMeme').addEventListener('click', () => {
    meme = (meme + 1) % LINES.length;
    [$('bTop').value, $('bBottom').value] = LINES[meme];
    snap();
  });
  for (const id of ['bSpot', 'bPose', 'bHoodie', 'bMe', 'bTop', 'bBottom']) $(id).addEventListener('input', snap);
  const close = () => { root.hidden = true; };
  $('bClose').addEventListener('click', close);

  return {
    open() {
      if (extraHoodie?.() && !HOODIES.Diamond) {
        HOODIES.Diamond = 0x67e8f9;
        $('bHoodie').prepend(new Option('Diamond'));
      }
      root.hidden = false; snap();
    },
    close,
    get isOpen() { return !root.hidden; },
  };
}
