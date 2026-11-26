// Tek kalıcı Three.js sahnesi: bir sergi salonu. Nesneler sabit istasyonlarda durur,
// her slayt bir "çekim" (SHOTS) — slayt geçişi = kameranın istasyonlar arasında uçuşu.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from '../vendor/jsm/environments/RoomEnvironment.js';
import { SONGS, ALBUMS } from './data.js';

const PAL = {
  ink: 0x07040a, purple: 0x8a2be2, neon: 0xb14cff, bordo: 0x7a0f24,
  orange: 0xff6a1a, amber: 0xffb347, cream: 0xf3e6d3, red: 0xff2a3a,
};
const V = (a) => new THREE.Vector3(...a);
const lerp = THREE.MathUtils.lerp;
const TAU = Math.PI * 2;

/* ───────────── doku üreticileri (canvas) ───────────── */
function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function drawLabelRing(g, cx, cy, r, text, font, color) {
  g.save(); g.translate(cx, cy); g.fillStyle = color; g.font = font;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const chars = [...text]; const step = TAU / chars.length * 0.5;
  g.rotate(-step * chars.length / 2);
  for (const ch of chars) { g.save(); g.translate(0, -r); g.fillText(ch, 0, 0); g.restore(); g.rotate(step); }
  g.restore();
}

// Uzunçalar: oluklar + kenar boşluğu + etiket
function vinylTexture({ size = 2048, label = 'ERKİN KORAY', sub = '33⅓ · STEREO', c1 = '#ff6a1a', c2 = '#7a0f24', labelR = 0.33 } = {}) {
  return canvasTex(size, (g, S) => {
    const c = S / 2;
    g.fillStyle = '#060507'; g.fillRect(0, 0, S, S);
    // oluklar: çok ince, rastgele parlaklıkta halkalar
    for (let r = c * 0.985; r > c * labelR; r -= 1.6) {
      const band = Math.sin(r * 0.045) > 0.93 ? 0.02 : 1; // şarkı arası boşluklar
      const v = 10 + Math.random() * 14 * band;
      g.strokeStyle = `rgb(${v},${v},${v + 2})`; g.lineWidth = 1;
      g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke();
    }
    // dış kenar ve iç boş halka
    g.strokeStyle = '#1b1a1d'; g.lineWidth = S * 0.012; g.beginPath(); g.arc(c, c, c * 0.993, 0, TAU); g.stroke();
    g.fillStyle = '#0b0a0c'; g.beginPath(); g.arc(c, c, c * (labelR + 0.04), 0, TAU); g.fill();
    // etiket
    const R = c * labelR;
    const grd = g.createRadialGradient(c, c, R * 0.1, c, c, R);
    grd.addColorStop(0, c1); grd.addColorStop(1, c2);
    g.fillStyle = grd; g.beginPath(); g.arc(c, c, R, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = S * 0.003;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.arc(c, c, R * (0.45 + i * 0.13), 0, TAU); g.stroke(); }
    g.fillStyle = '#120509';
    g.font = `900 ${S * 0.034}px "Archivo", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, c, c - R * 0.42);
    g.font = `600 ${S * 0.014}px "IBM Plex Mono", monospace`;
    g.fillText(sub, c, c + R * 0.5);
    drawLabelRing(g, c, c, R * 0.86, '· ANADOLU ROCK · PSİKEDELİK · 1941–2023 ', `500 ${S * 0.011}px "IBM Plex Mono", monospace`, 'rgba(20,4,8,.8)');
  });
}

// Plağın pürüzlülük haritası: oluk bölgesi daha parlak, boşluklar mat → ışık halkaları
function vinylRoughness(size = 1024, labelR = 0.33) {
  return canvasTex(size, (g, S) => {
    const c = S / 2; g.fillStyle = '#888'; g.fillRect(0, 0, S, S);
    for (let r = c; r > c * labelR; r -= 2) {
      const gap = Math.sin(r * 0.09) > 0.93;
      const v = gap ? 150 : 50 + Math.random() * 40;
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 2;
      g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke();
    }
    g.fillStyle = '#b4b4b4'; g.beginPath(); g.arc(c, c, c * labelR, 0, TAU); g.fill();
  }, false);
}

function singleTexture(song, i) {
  const pal = [['#ff6a1a', '#7a0f24'], ['#b14cff', '#2a0f3d'], ['#ffb347', '#a3341a'], ['#e9203b', '#3a0712']][i % 4];
  return canvasTex(512, (g, S) => {
    const c = S / 2; g.fillStyle = '#070607'; g.fillRect(0, 0, S, S);
    for (let r = c * 0.98; r > c * 0.4; r -= 1.4) { const v = 10 + Math.random() * 12; g.strokeStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke(); }
    const R = c * 0.4; const grd = g.createLinearGradient(c - R, c - R, c + R, c + R);
    grd.addColorStop(0, pal[0]); grd.addColorStop(1, pal[1]);
    g.fillStyle = grd; g.beginPath(); g.arc(c, c, R, 0, TAU); g.fill();
    g.fillStyle = '#0a0406'; g.beginPath(); g.arc(c, c, R * 0.2, 0, TAU); g.fill(); // 45'lik büyük delik
    g.fillStyle = '#140409'; g.textAlign = 'center';
    g.font = `900 ${S * 0.042}px "Archivo", sans-serif`; g.fillText(song.t.toLocaleUpperCase('tr'), c, c - R * 0.45);
    g.font = `600 ${S * 0.03}px "IBM Plex Mono", monospace`; g.fillText(song.y === '?' ? '45' : song.y, c, c + R * 0.62);
  });
}

// Albüm kapağı "yorumları": orijinal kapak değil, her biri farklı bir 70'ler/80'ler grafik deseni
function sleeveTexture(a, i) {
  const pals = [
    ['#1a0710', '#ff6a1a', '#ffb347'], ['#12061d', '#b14cff', '#ff6a1a'], ['#2a0712', '#e9203b', '#f3e6d3'],
    ['#0d0a05', '#ffb347', '#7a0f24'], ['#09060f', '#8a2be2', '#f3e6d3'], ['#1d0c05', '#ff6a1a', '#2a0f3d'],
  ];
  const [bg, a1, a2] = pals[a.p];
  return canvasTex(1024, (g, S) => {
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    const c = S / 2; const k = i % 6;
    g.save();
    if (k === 0) { // güneş patlaması
      for (let j = 0; j < 36; j++) { g.fillStyle = j % 2 ? a1 : bg; g.beginPath(); g.moveTo(c, S * 0.62); g.arc(c, S * 0.62, S, j / 36 * TAU, (j + 1) / 36 * TAU); g.fill(); }
      g.fillStyle = a2; g.beginPath(); g.arc(c, S * 0.62, S * 0.16, 0, TAU); g.fill();
    } else if (k === 1) { // eşmerkezli halkalar
      for (let r = S * 0.75; r > 10; r -= S * 0.04) { g.strokeStyle = (r / (S * 0.04)) % 2 < 1 ? a1 : a2; g.lineWidth = S * 0.02; g.beginPath(); g.arc(c, c * 1.1, r, 0, TAU); g.stroke(); }
    } else if (k === 2) { // dalgalar
      for (let j = 0; j < 22; j++) { g.strokeStyle = j % 3 ? a1 : a2; g.lineWidth = S * 0.018; g.beginPath(); for (let x = 0; x <= S; x += 8) g.lineTo(x, S * 0.2 + j * S * 0.035 + Math.sin(x * 0.012 + j * 0.5) * S * 0.04); g.stroke(); }
    } else if (k === 3) { // göz / mandala
      for (let j = 0; j < 12; j++) { g.strokeStyle = j % 2 ? a1 : a2; g.lineWidth = 6; g.beginPath(); g.ellipse(c, c, S * 0.42, S * (0.04 + j * 0.018), 0, 0, TAU); g.stroke(); }
      g.fillStyle = a1; g.beginPath(); g.arc(c, c, S * 0.1, 0, TAU); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(c, c, S * 0.04, 0, TAU); g.fill();
    } else if (k === 4) { // ızgara perspektif
      g.strokeStyle = a1; g.lineWidth = 3;
      for (let j = 0; j < 20; j++) { const y = S * 0.55 + Math.pow(j / 20, 2) * S * 0.45; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
      for (let j = -12; j <= 12; j++) { g.beginPath(); g.moveTo(c, S * 0.55); g.lineTo(c + j * S * 0.12, S); g.stroke(); }
      const grd = g.createLinearGradient(0, S * 0.15, 0, S * 0.55); grd.addColorStop(0, a2); grd.addColorStop(1, a1);
      g.fillStyle = grd; g.beginPath(); g.arc(c, S * 0.55, S * 0.26, Math.PI, 0); g.fill();
      g.fillStyle = bg; for (let j = 0; j < 6; j++) g.fillRect(0, S * 0.36 + j * S * 0.032, S, j * 3 + 2);
    } else { // şeritler
      for (let j = 0; j < 9; j++) { g.fillStyle = [a1, a2, bg][j % 3]; g.save(); g.translate(c, c); g.rotate(-0.5); g.fillRect(-S, -S * 0.5 + j * S * 0.11, S * 2, S * 0.07); g.restore(); }
    }
    g.restore();
    // tipografi bandı
    g.fillStyle = bg; g.fillRect(0, S * 0.04, S, S * 0.18);
    g.fillStyle = a2; g.font = `900 ${S * 0.085}px "Archivo", sans-serif`; g.textBaseline = 'top';
    g.fillText('ERKİN KORAY', S * 0.05, S * 0.06);
    g.fillStyle = a1; g.font = `italic 600 ${S * 0.05}px "Fraunces", serif`;
    g.fillText(a.t, S * 0.05, S * 0.15);
    g.fillStyle = a2; g.font = `600 ${S * 0.035}px "IBM Plex Mono", monospace`; g.textAlign = 'right';
    g.fillText(a.y, S * 0.95, S * 0.9);
    // eskime: lekeler ve kenar aşınması
    for (let j = 0; j < 900; j++) { g.fillStyle = `rgba(255,240,220,${Math.random() * 0.05})`; g.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
    g.strokeStyle = 'rgba(255,240,220,.12)'; g.lineWidth = 10; g.strokeRect(5, 5, S - 10, S - 10);
  });
}

// gerçek kapak: kare tuvale "contain" yerleşim (kaset kapakları kare değil), hafif eskime
function loadCover(src) {
  return new Promise((res, rej) => {
    const im = new Image(); im.onerror = rej;
    im.onload = () => res(canvasTex(1024, (g, S) => {
      g.fillStyle = '#0c0809'; g.fillRect(0, 0, S, S);
      const k = Math.min(S / im.width, S / im.height), w = im.width * k, h = im.height * k;
      g.imageSmoothingQuality = 'high'; g.drawImage(im, (S - w) / 2, (S - h) / 2, w, h);
      for (let j = 0; j < 700; j++) { g.fillStyle = `rgba(255,240,220,${Math.random() * 0.05})`; g.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
      g.strokeStyle = 'rgba(255,240,220,.10)'; g.lineWidth = 8; g.strokeRect(4, 4, S - 8, S - 8);
    }));
    im.src = src;
  });
}

/* ───────────── modeller ───────────── */
function makeRecord() {
  const grp = new THREE.Group();
  const map = vinylTexture(); const rough = vinylRoughness();
  const top = new THREE.MeshPhysicalMaterial({ map, roughnessMap: rough, roughness: 0.55, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.18, envMapIntensity: 0.9 });
  const side = new THREE.MeshStandardMaterial({ color: 0x050405, roughness: 0.4 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.05, 160, 1), [side, top, top]);
  grp.add(disc);
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 24), new THREE.MeshStandardMaterial({ color: 0xcfc6bb, metalness: 1, roughness: 0.25 }));
  grp.add(spindle);
  grp.userData.disc = disc;
  return grp;
}

function makeTurntable() {
  const grp = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xbdb3a8, metalness: 1, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c0a0d, metalness: 0.4, roughness: 0.5 });
  const platter = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.2, 0.25, 128), new THREE.MeshStandardMaterial({ color: 0x151215, metalness: 0.9, roughness: 0.35 }));
  platter.position.y = -0.16; grp.add(platter);
  // platter kenarındaki strobe noktaları
  const dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.08, 0.02), metal, 90);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 90; i++) { const a = i / 90 * TAU; m.makeRotationY(-a); m.setPosition(Math.cos(a) * 3.2, -0.16, Math.sin(a) * 3.2); dots.setMatrixAt(i, m); }
  grp.add(dots); grp.userData.platter = platter; grp.userData.dots = dots;
  // ton kolu
  const arm = new THREE.Group(); arm.position.set(4.2, 0.1, -3.2);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.35, 48), dark); arm.add(base);
  const pivot = new THREE.Group(); pivot.position.y = 0.35; arm.add(pivot);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 4.4, 16), metal);
  tube.rotation.z = Math.PI / 2; tube.position.x = -2.2; tube.rotation.y = 0; pivot.add(tube);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.28), dark); head.position.set(-4.45, -0.05, 0); pivot.add(head);
  const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 32), metal); cw.rotation.z = Math.PI / 2; cw.position.x = 0.45; pivot.add(cw);
  grp.add(arm); grp.userData.arm = pivot;
  return grp;
}

function sgBodyShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -1.6);
  s.bezierCurveTo(0.9, -1.62, 1.42, -1.25, 1.36, -0.55);
  s.bezierCurveTo(1.32, -0.1, 1.18, 0.15, 1.3, 0.75);
  s.bezierCurveTo(1.36, 1.05, 1.32, 1.3, 1.22, 1.42);      // sağ boynuz ucu
  s.bezierCurveTo(1.05, 1.3, 0.95, 0.95, 0.72, 0.8);
  s.bezierCurveTo(0.55, 0.7, 0.4, 0.78, 0.3, 1.0);
  s.lineTo(-0.3, 1.0);
  s.bezierCurveTo(-0.4, 0.78, -0.55, 0.7, -0.72, 0.8);
  s.bezierCurveTo(-0.95, 0.95, -1.05, 1.3, -1.22, 1.42);
  s.bezierCurveTo(-1.32, 1.3, -1.36, 1.05, -1.3, 0.75);
  s.bezierCurveTo(-1.18, 0.15, -1.32, -0.1, -1.36, -0.55);
  s.bezierCurveTo(-1.42, -1.25, -0.9, -1.62, 0, -1.6);
  return s;
}

function makeGuitar() {
  const g = new THREE.Group();
  const cherry = new THREE.MeshPhysicalMaterial({ color: 0x6e0a17, roughness: 0.28, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.4, sheenColor: new THREE.Color(0xff6a1a) });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe8e2da, metalness: 1, roughness: 0.15 });
  const black = new THREE.MeshStandardMaterial({ color: 0x0a0809, roughness: 0.35 });
  const rose = new THREE.MeshStandardMaterial({ color: 0x24120b, roughness: 0.75 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a54a, metalness: 1, roughness: 0.3 });
  const pearl = new THREE.MeshStandardMaterial({ color: 0xf3e6d3, roughness: 0.3, emissive: 0x332211, emissiveIntensity: 0.3 });

  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sgBodyShape(), { depth: 0.24, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 6, curveSegments: 48 }), cherry);
  body.position.z = -0.12; g.add(body);
  // pickguard
  const pg = new THREE.Shape(); pg.moveTo(-0.25, 0.98); pg.lineTo(0.28, 0.98); pg.bezierCurveTo(0.62, 0.72, 0.95, 0.25, 0.86, -0.05);
  pg.bezierCurveTo(0.6, -0.12, 0.3, 0.05, 0.25, 0.2); pg.lineTo(-0.25, 0.25); pg.lineTo(-0.25, 0.98);
  const guard = new THREE.Mesh(new THREE.ExtrudeGeometry(pg, { depth: 0.015, bevelEnabled: false }), new THREE.MeshPhysicalMaterial({ color: 0x120608, roughness: 0.2, clearcoat: 1 })); guard.scale.set(0.8, 0.8, 1); guard.position.z = 0.175; g.add(guard);
  // manyetikler + köprü + düğmeler
  for (const y of [0.55, -0.05]) {
    const pu = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.06), black); pu.position.set(0, y, 0.2); g.add(pu);
    for (let i = 0; i < 6; i++) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10), chrome); pole.rotation.x = Math.PI / 2; pole.position.set(-0.22 + i * 0.088, y + 0.04, 0.24); g.add(pole); }
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.07), chrome); bridge.position.set(0, -0.45, 0.2); g.add(bridge);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.06), chrome); tail.position.set(0, -0.78, 0.2); g.add(tail);
  [[0.75, -0.55], [1.0, -0.85], [0.55, -1.0], [0.85, -1.2]].forEach(([x, y]) => {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 24), gold); k.rotation.x = Math.PI / 2; k.position.set(x, y, 0.22); g.add(k);
  });
  // sap
  const NECK = 4.3, NY = 1.0;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.42, NECK, 0.16), cherry); neck.position.set(0, NY + NECK / 2 - 0.1, 0.02); g.add(neck);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.44, NECK, 0.05), rose); board.position.set(0, NY + NECK / 2 - 0.1, 0.12); g.add(board);
  const frets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, 0.018, 0.02), chrome, 22);
  const inl = []; const mtx = new THREE.Matrix4();
  for (let i = 0; i < 22; i++) {
    const t = 1 - Math.pow(2, -(i + 1) / 12); // gerçek perde aralıkları (12-TET)
    const y = NY + NECK - 0.1 - t * 5.7;
    mtx.makeTranslation(0, y, 0.155); frets.setMatrixAt(i, mtx);
    if ([2, 4, 6, 8, 11, 14, 16, 18, 20].includes(i)) inl.push(y + 0.06);
  }
  g.add(frets);
  inl.forEach(y => { const d = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.012), pearl); d.position.set(0, y, 0.15); g.add(d); });
  // kafa
  const hs = new THREE.Shape(); hs.moveTo(-0.24, 0); hs.lineTo(0.24, 0); hs.lineTo(0.42, 1.25); hs.quadraticCurveTo(0.2, 1.42, 0, 1.3); hs.quadraticCurveTo(-0.2, 1.42, -0.42, 1.25); hs.lineTo(-0.24, 0);
  const head = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 }), black);
  head.position.set(0, NY + NECK - 0.12, 0.0); head.rotation.x = -0.18; g.add(head);
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1, row = i % 3;
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 12), chrome);
    peg.rotation.z = Math.PI / 2; peg.position.set(side * 0.5, NY + NECK + 0.2 + row * 0.33, 0.0); g.add(peg);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), pearl);
    btn.rotation.z = Math.PI / 2; btn.position.set(side * 0.68, NY + NECK + 0.2 + row * 0.33, 0); g.add(btn);
  }
  // teller (titreşir)
  const strings = [];
  const sMat = new THREE.MeshStandardMaterial({ color: 0xfff1dd, metalness: 1, roughness: 0.2, emissive: 0xff8a3a, emissiveIntensity: 0.05 });
  const y0 = -0.45, y1 = NY + NECK - 0.1, L = y1 - y0;
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006 + i * 0.0015, 0.006 + i * 0.0015, L, 6, 24), sMat);
    s.position.set(-0.17 + i * 0.068, y0 + L / 2, 0.19);
    s.userData.base = s.geometry.attributes.position.array.slice();
    s.userData.L = L; strings.push(s); g.add(s);
  }
  g.userData.strings = strings;
  // merkezi gövdeye göre ortala
  g.children.forEach(c => c.position.y -= 1.3);
  return g;
}

function makeSaz() {
  const g = new THREE.Group();
  const wood = new THREE.MeshPhysicalMaterial({ color: 0x7a3a14, roughness: 0.42, clearcoat: 0.9, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a140a, roughness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe8e2da, metalness: 1, roughness: 0.2 });
  // armut tekne: yarım lathe (arka kase), önü düz göğüs kapağı
  const pts = [];
  for (let i = 0; i <= 48; i++) { const t = i / 48; const y = -1.5 + t * 3.0; const r = Math.sin(Math.PI * Math.pow(t, 0.75)) * (1.05 - t * 0.45); pts.push(new THREE.Vector2(Math.max(0.001, r), y)); }
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 48, Math.PI / 2, Math.PI), wood); bowl.scale.z = 0.7; g.add(bowl);
  const sh = new THREE.Shape(); pts.forEach((v, i) => i ? sh.lineTo(v.x, v.y) : sh.moveTo(v.x, v.y)); [...pts].reverse().forEach(v => sh.lineTo(-v.x, v.y));
  const face = new THREE.Mesh(new THREE.ShapeGeometry(sh, 48), new THREE.MeshPhysicalMaterial({ color: 0xc98b4a, roughness: 0.5, clearcoat: 0.6 }));
  g.add(face);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), new THREE.MeshBasicMaterial({ color: 0x050302 })); hole.position.set(0.35, 0.55, 0.002); g.add(hole);
  const pickup = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.06), new THREE.MeshStandardMaterial({ color: 0x0a0809, roughness: 0.3 }));
  pickup.position.set(0, 0.25, 0.03); g.add(pickup);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.08), dark); bridge.position.set(0, -0.8, 0.04); g.add(bridge);
  // uzun sap + bağlı perdeler
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.4, 0.2), wood); neck.position.set(0, 4.1, -0.02); g.add(neck);
  const frets = new THREE.InstancedMesh(new THREE.TorusGeometry(0.17, 0.012, 6, 24), dark, 18);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 18; i++) { const t = 1 - Math.pow(2, -(i + 1) / 10); m.makeRotationX(Math.PI / 2); m.scale(new THREE.Vector3(1.0, 1, 0.75)); m.setPosition(0, 6.7 - t * 6.2, -0.02); frets.setMatrixAt(i, m); }
  g.add(frets);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.1, 0.2), dark); head.position.set(0, 7.35, -0.05); head.rotation.x = -0.12; g.add(head);
  for (let i = 0; i < 7; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.4, 10), wood); p.rotation.z = Math.PI / 2; p.position.set(i % 2 ? 0.3 : -0.3, 6.95 + i * 0.12, -0.05); g.add(p); }
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 7.6, 4), chrome); s.position.set(-0.07 + i * 0.07, 3.0, 0.1); g.add(s); }
  g.children.forEach(c => c.position.y -= 2.6);
  return g;
}

function makeKeys() {
  const g = new THREE.Group();
  const white = new THREE.MeshPhysicalMaterial({ color: 0x8f8376, roughness: 0.35, clearcoat: 0.6 });
  const black = new THREE.MeshPhysicalMaterial({ color: 0x0a0809, roughness: 0.2, clearcoat: 1 });
  const keys = [];
  for (let i = 0; i < 22; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 2.2), white); k.position.set((i - 11) * 0.38, 0, 0); g.add(k); keys.push(k); }
  for (let i = 0; i < 21; i++) {
    if ([2, 6, 9, 13, 16, 20].includes(i)) continue; // E-F ve B-C arası boşluk
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 1.35), black); k.position.set((i - 11) * 0.38 + 0.19, 0.18, -0.42); g.add(k); keys.push(k);
  }
  g.userData.keys = keys;
  return g;
}

function noteGeometries() {
  const head = new THREE.SphereGeometry(0.22, 20, 14); head.scale(1, 0.72, 0.4); head.rotateZ(0.45);
  const stem = new THREE.BoxGeometry(0.035, 1.0, 0.035); stem.translate(0.19, 0.5, 0);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.bezierCurveTo(0.05, -0.2, 0.42, -0.3, 0.3, -0.62); fs.bezierCurveTo(0.32, -0.38, 0.12, -0.3, 0, -0.26);
  const flag = new THREE.ExtrudeGeometry(fs, { depth: 0.03, bevelEnabled: false }); flag.translate(0.2, 1.0, -0.015);
  return [head, stem, flag];
}

/* ───────────── ışık huzmesi & partikül shader'ları ───────────── */
const beamMat = (color) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: 0.0 }, uT: { value: 0 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
    void main(){ vY = uv.y; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uI; uniform float uT; varying vec3 vN; varying vec3 vV; varying float vY;
    void main(){ float edge = pow(abs(dot(vN, vV)), 2.2);
      float len = smoothstep(0., .9, vY) * (0.75 + 0.25*sin(vY*14. - uT*1.3));
      gl_FragColor = vec4(uColor * edge * len * uI, 1.); }`,
});

const pointsMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uT: { value: 0 }, uC1: { value: new THREE.Color(PAL.orange) }, uC2: { value: new THREE.Color(PAL.neon) }, uI: { value: 1 }, uPR: { value: 1 }, uRise: { value: 0 } },
  vertexShader: `uniform float uT; uniform float uPR; uniform float uRise; attribute float aR; varying float vR; varying float vA;
    void main(){ vR = aR; vec3 p = position;
      p.y = mod(p.y + uT*(0.08 + aR*0.25)*(0.4 + uRise) + 20., 40.) - 20.;
      p.x += sin(uT*0.2 + aR*40.)*0.6; p.z += cos(uT*0.17 + aR*30.)*0.6;
      vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
      gl_PointSize = (1.0 + aR*2.6) * uPR * (18. / -mv.z); vA = smoothstep(60., 4., -mv.z); }`,
  fragmentShader: `uniform vec3 uC1; uniform vec3 uC2; uniform float uI; varying float vR; varying float vA;
    void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); a *= a;
      gl_FragColor = vec4(mix(uC1, uC2, vR) * a * vA * uI * (0.18 + vR*0.45), 1.); }`,
});

/* ───────────── dünya: istasyonlar ─────────────
   Tüm nesneler tek bir sergi salonunda sabit yerde durur. Slayt değişince nesneler değil,
   kamera bir istasyondan ötekine uçar — salon hep aynı, tutarlı. */
const ST = {
  A: [0, 0, 0],        // pikap: açılış, son yıllar, kapanış
  B: [-22, 0, -6],     // piyano: kimdir
  C: [-12, 0, -28],    // gitar + bağlama: başlangıç, mücadele, anadolu rock
  E: [14, 0, -32],     // 45'likler: şarkılar
  F: [30, 0, -12],     // albüm duvarı: albümler
  G: [2, 12, -16],     // takımyıldız, salonun üstünde: etki
};
const at = (st, v = [0, 0, 0]) => [ST[st][0] + v[0], ST[st][1] + v[1], ST[st][2] + v[2]];

// nesnelerin sabit yerleri: [x,y,z, rx,ry,rz, ölçek]
const PLACE = {
  rec:     [...at('A', [0, -1.2, 0]), 0, 0, 0, 1],
  tt:      [...at('A', [0, -1.2, 0]), 0, 0, 0, 1],
  keys:    [...at('B', [4.6, -1.2, -0.5]), 0.55, -0.5, 0.05, 1],
  gtr:     [...at('C', [-1.3, 1.5, -1]), 0.1, 0.25, 0.42, 0.85],
  saz:     [...at('C', [1.4, 1.6, -1.2]), 0.1, -0.25, -0.42, 0.85],
  singles: [...at('E'), 0, 0, 0, 1],
  sleeves: [...at('F'), 0, 0, 0, 1],
};
// kaideler: [istasyon, yarıçap, üst yükseklik, ofset x, ofset z]
const PEDESTALS = [['A', 4.3, -1.55, 0.6, -0.4], ['B', 4.6, -2.7, 4.6, -0.5], ['C', 3.6, -2.4, 0, -1.1], ['E', 2.4, -3.05, 6.6, -1.2]];

/* çekimler: kamera nereye bakar + ışık/atmosfer. cam/look dünya koordinatı */
const SHOTS = {
  intro:    { cam: at('A', [-6.4, 6.6, 10.2]), look: at('A', [-4.9, -1.2, 0.6]), spin: 1.1, arm: 0.3,
              key: PAL.orange, rim: PAL.neon, rim2: PAL.bordo, beams: 1, fog: 0.03, notes: 0.0, p1: PAL.orange, p2: PAL.neon, bloom: 0.85 },
  kimdir:   { cam: at('B', [-3.6, 2.2, 8.8]), look: at('B', [-0.6, 0.2, 0]),
              key: PAL.amber, rim: PAL.bordo, rim2: PAL.purple, beams: 0.55, fog: 0.035, notes: 0.6, p1: PAL.amber, p2: PAL.orange, bloom: 0.6 },
  baslangic:{ cam: at('C', [-4.6, 0.9, 8.2]), look: at('C', [-3.6, 0.9, 0]),
              key: PAL.orange, rim: PAL.neon, rim2: PAL.amber, beams: 0.9, fog: 0.03, notes: 0.35, p1: PAL.orange, p2: PAL.amber, bloom: 0.7 },
  mucadele: { cam: at('C', [5.5, -0.8, 7.5]), look: at('C', [2.2, 1.4, -1]),
              key: PAL.red, rim: PAL.bordo, rim2: 0x220006, beams: 0.5, fog: 0.05, notes: 0, p1: PAL.red, p2: PAL.bordo, bloom: 0.55, flicker: 1 },
  anadolu:  { cam: at('C', [0, 0.6, 11]), look: at('C', [0, 0.5, 0]),
              key: PAL.amber, rim: PAL.neon, rim2: PAL.orange, beams: 1.1, fog: 0.03, notes: 0.5, p1: PAL.orange, p2: PAL.neon, bloom: 0.8 },
  sarkilar: { cam: at('E', [0, 1.4, 10]), look: at('E', [1.2, -0.2, 0]),
              key: PAL.orange, rim: PAL.neon, rim2: PAL.bordo, beams: 0.45, fog: 0.03, notes: 0.25, p1: PAL.orange, p2: PAL.neon, bloom: 0.65 },
  albumler: { cam: at('F', [0, 1.0, 11.5]), look: at('F', [0, 0.3, 0]),
              key: PAL.amber, rim: PAL.purple, rim2: PAL.orange, beams: 0.6, fog: 0.028, notes: 0, p1: PAL.amber, p2: PAL.purple, bloom: 0.55 },
  etki:     { cam: at('G', [0, 0, 14]), look: at('G'),
              key: PAL.neon, rim: PAL.orange, rim2: PAL.purple, beams: 0.35, fog: 0.02, notes: 0.3, p1: PAL.neon, p2: PAL.orange, bloom: 0.75, constel: 1 },
  son:      { cam: at('A', [6.5, 5.5, 12.5]), look: at('A', [5.6, -0.6, 3]), spin: 0.6,
              key: PAL.amber, rim: PAL.bordo, rim2: PAL.purple, beams: 0.4, fog: 0.04, notes: 0.0, p1: PAL.amber, p2: PAL.bordo, bloom: 0.5, rise: 1 },
  kapanis:  { cam: at('A', [0, 4.8, 6.4]), look: at('A', [0, -1.4, 0]), spin: 1.2, arm: 0.3, stopAfter: 3.5,
              key: PAL.amber, rim: 0x4a1470, rim2: PAL.bordo, beams: 0.5, fog: 0.04, notes: 0, p1: PAL.orange, p2: PAL.amber, bloom: 0.45 },
  kaynak:   { cam: [16, 22, 36], look: [4, -3, -14], spin: 0.5,
              key: PAL.amber, rim: PAL.purple, rim2: PAL.bordo, beams: 0.25, fog: 0.012, notes: 0, p1: PAL.amber, p2: PAL.purple, bloom: 0.5 },
};
const START_CAM = [16, 22, 36], START_LOOK = [4, -3, -14]; // açılışta salonun tepesinden içeri uçar

/* ───────────── sahne ───────────── */
export class Stage {
  constructor(canvas, { lowPower = false, snap = false } = {}) {
    this.canvas = canvas; this.low = lowPower; this.snap = snap;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.25 : 1.75));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = !lowPower; r.shadowMap.type = THREE.PCFSoftShadowMap;

    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(PAL.ink);
    s.fog = new THREE.FogExp2(PAL.ink, 0.03);
    const pm = new THREE.PMREMGenerator(r);
    s.environment = pm.fromScene(new RoomEnvironment(r), 0.04).texture;

    this.cam = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 260);
    this.camPos = V(START_CAM); this.camLook = V(START_LOOK);
    this.cam.position.copy(this.camPos);

    // ışıklar (kameranın baktığı istasyonu takip eder)
    s.add(new THREE.AmbientLight(0x2a1830, 0.6));
    const key = this.key = new THREE.SpotLight(PAL.orange, 260, 40, 0.5, 0.65, 1.6);
    key.castShadow = !lowPower; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004;
    s.add(key, key.target);
    this.rim = new THREE.PointLight(PAL.neon, 90, 30, 1.6); s.add(this.rim);
    this.rim2 = new THREE.PointLight(PAL.bordo, 70, 30, 1.6); s.add(this.rim2);

    // zemin
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ color: 0x0a070c, roughness: 0.55, metalness: 0.4 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -3.4; floor.receiveShadow = true; s.add(floor);

    // kaideler + neon halkalar
    const plinth = new THREE.MeshStandardMaterial({ color: 0x120c12, roughness: 0.35, metalness: 0.6 });
    const glow = new THREE.MeshBasicMaterial({ color: 0xff7a2a });
    PEDESTALS.forEach(([st, rad, top, ox, oz]) => {
      const h = top + 3.4, p = at(st, [ox, 0, oz]);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.04, h, 64), plinth); m.position.set(p[0], -3.4 + h / 2, p[2]); m.receiveShadow = true; s.add(m);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad + 0.02, 0.025, 8, 96), glow); ring.rotation.x = Math.PI / 2; ring.position.set(p[0], top, p[2]); s.add(ring);
      const ring2 = ring.clone(); ring2.position.y = -3.38; ring2.scale.setScalar(1.06); s.add(ring2);
    });
    // istasyonları bağlayan ışıklı yol (zeminde)
    const path = new THREE.CatmullRomCurve3(['A', 'B', 'C', 'E', 'F', 'A'].map(k => { const p = at(k); return new THREE.Vector3(p[0], -3.37, p[2] + 2); }), false, 'centripetal');
    const road = new THREE.Mesh(new THREE.TubeGeometry(path, 400, 0.035, 6, false), new THREE.MeshBasicMaterial({ color: 0x8a2be2, transparent: true, opacity: 0.55 }));
    road.scale.y = 0.2; road.position.y = -3.37 * 0.8; s.add(road);
    // albüm duvarının arkasında koyu panel
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), new THREE.MeshStandardMaterial({ color: 0x0d080e, roughness: 0.8 }));
    const wp = at('F', [0, 2.6, -6.5]); wall.position.set(...wp); s.add(wall);

    // nesneler: sabit yerlerine konur
    this.objs = {};
    const add = (name, o) => {
      o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      const P = PLACE[name]; o.position.set(P[0], P[1], P[2]); o.rotation.set(P[3], P[4], P[5]); o.scale.setScalar(P[6]);
      s.add(o); this.objs[name] = o;
    };
    add('rec', makeRecord()); add('tt', makeTurntable()); add('gtr', makeGuitar()); add('saz', makeSaz()); add('keys', makeKeys());
    this.gtrBaseY = this.objs.gtr.position.y;

    // 45'likler
    const singles = new THREE.Group();
    this.singleMeshes = SONGS.map((song, i) => {
      const mat = new THREE.MeshPhysicalMaterial({ map: singleTexture(song, i), roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.2, metalness: 0.15 });
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.03, 96), [new THREE.MeshStandardMaterial({ color: 0x050405 }), mat, mat]);
      singles.add(m); return m;
    });
    add('singles', singles); this.selSong = 0;

    // albüm kılıfları
    const sleeves = new THREE.Group();
    const vinylBack = new THREE.MeshPhysicalMaterial({ map: vinylTexture({ size: 1024, label: '', sub: '' }), roughness: 0.4, clearcoat: 1 });
    this.sleeveMeshes = ALBUMS.map((a, i) => {
      const holder = new THREE.Group();
      const cover = new THREE.MeshStandardMaterial({ map: sleeveTexture(a, i), roughness: 0.7 });
      if (a.img) loadCover(`gorsel/${a.img}`).then(t => { cover.map.dispose(); cover.map = t; cover.needsUpdate = true; }).catch(() => {});
      const edge = new THREE.MeshStandardMaterial({ color: 0x140c0a, roughness: 0.9 });
      const sl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 0.06), [edge, edge, edge, edge, cover, cover]);
      holder.add(sl);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.02, 80), [new THREE.MeshStandardMaterial({ color: 0x050405 }), vinylBack, vinylBack]);
      disc.rotation.x = Math.PI / 2; disc.position.z = -0.05; holder.add(disc); holder.userData.disc = disc;
      sleeves.add(holder); return holder;
    });
    add('sleeves', sleeves); this.selAlbum = 0;

    // notalar (kameranın baktığı yerin çevresinde)
    const [nh, ns, nf] = noteGeometries();
    const nm = new THREE.MeshStandardMaterial({ color: 0x1a0a10, emissive: PAL.orange, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.4 });
    this.noteN = lowPower ? 18 : 34;
    this.notes = [nh, ns, nf].map(geo => { const im = new THREE.InstancedMesh(geo, nm, this.noteN); im.frustumCulled = false; s.add(im); return im; });
    this.noteMat = nm;
    this.noteData = Array.from({ length: this.noteN }, () => ({
      p: new THREE.Vector3((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 12, -2 - Math.random() * 14),
      r: new THREE.Euler(Math.random(), Math.random() * TAU, Math.random()), sp: 0.2 + Math.random() * 0.6, s: 0.5 + Math.random() * 0.9,
    }));
    this.noteVis = 0;

    // partiküller: bütün salona yayılır
    const N = lowPower ? 2200 : 5200;
    const pg = new THREE.BufferGeometry(); const pos = new Float32Array(N * 3); const ar = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 100 + 4; pos[i * 3 + 1] = (Math.random() - 0.5) * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * 80 - 14; ar[i] = Math.random(); }
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aR', new THREE.BufferAttribute(ar, 1));
    this.pmat = pointsMat(); this.points = new THREE.Points(pg, this.pmat); this.points.frustumCulled = false; s.add(this.points);

    // takımyıldız: salonun üstünde asılı, her yerden hafifçe görünür
    const cg = new THREE.BufferGeometry(); const cp = [];
    this.constelNodes = [];
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + (i % 2) * 0.2; const rr = 3.6 + (i % 3) * 1.4; this.constelNodes.push(new THREE.Vector3(Math.cos(a) * rr * 1.5, Math.sin(a) * rr * 0.62, -1 - (i % 4))); }
    this.constelNodes.forEach((n, i) => { cp.push(0, 0, -3, n.x, n.y, n.z); const m2 = this.constelNodes[(i + 1) % 14]; cp.push(n.x, n.y, n.z, m2.x, m2.y, m2.z); });
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    this.constel = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: PAL.neon, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.constel.position.set(...at('G')); s.add(this.constel);
    // takımyıldızın merkezinde parlayan "güneş"
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffb347, fog: false }));
    sun.position.set(...at('G', [0, 0, -3])); s.add(sun);

    // ışık huzmeleri (kamerayla birlikte istasyonları takip eder)
    this.beams = [PAL.orange, PAL.neon, PAL.amber].map((c, i) => {
      const geo = new THREE.CylinderGeometry(0.12, 2.6 + i * 0.4, 16, 48, 1, true); geo.translate(0, -8, 0);
      const m = new THREE.Mesh(geo, beamMat(c)); s.add(m); return m;
    });

    // env yansımaları: sahne koyu kalsın, yalnızca parlak yüzeyler yakalasın
    s.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => { if ('envMapIntensity' in m) m.envMapIntensity = m.map && m.clearcoat ? 0.45 : 0.35; }); });

    // post-process
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(s, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(960, 540), 0.7, 0.55, 0.72);
    this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());

    this.mouse = new THREE.Vector2(); this.mouseS = new THREE.Vector2();
    addEventListener('pointermove', e => { this.mouse.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); });
    this.clock = new THREE.Clock(); this.t = 0; this.spin = 0; this.shotTime = 0;
    this.shot = SHOTS.intro; this.cur = { key: new THREE.Color(PAL.orange), rim: new THREE.Color(PAL.neon), rim2: new THREE.Color(PAL.bordo), p1: new THREE.Color(), p2: new THREE.Color(), beams: 0, fog: 0.03, bloom: 0.7, arm: 0.3, constel: 0, rise: 0 };
    this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    this.pmat.uniforms.uPR.value = pr * h / 1080 * 1.6;
    this.bloom.resolution.set(w / 2, h / 2);
  }

  // kamera uçuşu: mevcut konumdan hedefe, yükselen bir yay üzerinden. Süreyi (sn) döndürür.
  setShot(name) {
    this.shot = SHOTS[name] || SHOTS.intro; this.shotName = name; this.shotTime = 0;
    const p0 = this.camPos.clone(), p1 = V(this.shot.cam), l0 = this.camLook.clone(), l1 = V(this.shot.look);
    const d = p0.distanceTo(p1);
    if (this.snap || d < 0.01) { this.camPos.copy(p1); this.camLook.copy(l1); this.fly = null; return 0; }
    const dur = Math.min(3.6, 1.3 + d * 0.05);
    const ctrl = p0.clone().add(p1).multiplyScalar(0.5); ctrl.y += Math.min(9, d * 0.22);
    // aynı istasyonda kısa hareketlerde yay yerine yanal kavis
    if (d < 8) { const side = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3(0, 1, 0)).normalize(); ctrl.addScaledVector(side, d * 0.25); ctrl.y -= Math.min(9, d * 0.22) * 0.6; }
    this.fly = { p0, p1, l0, l1, ctrl, t: 0, dur };
    return dur;
  }
  selectSong(i) { this.selSong = i; }
  selectAlbum(i) { this.selAlbum = i; }
  pluck() { this.pluckT = this.t; }

  loop() {
    requestAnimationFrame(this.loop);
    if (document.hidden) return;
    const dt = Math.min(this.clock.getDelta(), 0.05); this.t += dt; this.shotTime += dt;
    const S = this.shot, t = this.t;
    const k = this.snap ? 1 : 1 - Math.exp(-dt * 2.0), kf = this.snap ? 1 : 1 - Math.exp(-dt * 3.5);

    // kamera uçuşu + parallax
    const F = this.fly;
    if (F) {
      F.t += dt; const u = Math.min(1, F.t / F.dur);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const a = 1 - e;
      this.camPos.set(
        a * a * F.p0.x + 2 * a * e * F.ctrl.x + e * e * F.p1.x,
        a * a * F.p0.y + 2 * a * e * F.ctrl.y + e * e * F.p1.y,
        a * a * F.p0.z + 2 * a * e * F.ctrl.z + e * e * F.p1.z);
      // bakış hedefi biraz önden gider: önce dönüp sonra ilerleyen kamera hissi
      const el = Math.min(1, e * 1.25);
      this.camLook.lerpVectors(F.l0, F.l1, el);
      if (u >= 1) this.fly = null;
    }
    this.mouseS.lerp(this.mouse, 1 - Math.exp(-dt * 3));
    const breathe = Math.sin(t * 0.25) * 0.15;
    this.cam.position.set(this.camPos.x + this.mouseS.x * 0.6 + breathe, this.camPos.y - this.mouseS.y * 0.35, this.camPos.z);
    this.cam.lookAt(this.camLook);
    const L = this.camLook;

    // plak dönüşü (kapanışta yavaşça durur)
    const baseSpin = S.spin ?? 1.1;
    let targetSpin = baseSpin;
    if (S.stopAfter != null) { const u = Math.max(0, this.shotTime - S.stopAfter) / 5.5; targetSpin = baseSpin * Math.max(0, 1 - u) ** 2; }
    this.spin = S.stopAfter != null && this.shotTime > S.stopAfter ? targetSpin : lerp(this.spin, targetSpin, k);
    this.objs.rec.userData.disc.rotation.y -= this.spin * dt;
    this.objs.tt.userData.dots.rotation.y -= this.spin * dt;
    // ton kolu: kapanışta plak durunca kalkar
    let armT = S.arm ?? 0.3; if (S.stopAfter != null && this.shotTime > S.stopAfter + 4.5) armT = 0.0;
    this.cur.arm = lerp(this.cur.arm, armT, k * 0.8);
    this.objs.tt.userData.arm.rotation.y = this.cur.arm;
    this.objs.tt.userData.arm.rotation.z = 0.085 - Math.max(0, 0.3 - this.cur.arm) * 0.3;
    this.recSpin = this.spin;

    // gitar telleri: sürekli hafif titreşim + tıklayınca vuruş
    const gtr = this.objs.gtr;
    const amp = 0.004 + (this.pluckT ? Math.max(0, 1 - (t - this.pluckT) / 1.6) * 0.05 : 0);
    gtr.userData.strings.forEach((s, i) => {
      const a = s.geometry.attributes.position, b = s.userData.base;
      for (let j = 0; j < a.count; j++) { const y = b[j * 3 + 1] / s.userData.L + 0.5; a.array[j * 3 + 2] = b[j * 3 + 2] + Math.sin(y * Math.PI) * Math.sin(t * (60 + i * 9)) * amp; }
      a.needsUpdate = true;
    });
    gtr.position.y = this.gtrBaseY + Math.sin(t * 0.6) * 0.08;
    this.objs.saz.rotation.y = PLACE.saz[4] + Math.sin(t * 0.5) * 0.05;
    // piyano tuşları dalga gibi basılır
    this.objs.keys.userData.keys.forEach((kk, i) => { kk.rotation.x = Math.max(0, Math.sin(t * 1.6 - i * 0.45)) ** 6 * 0.06; });

    // 45'likler: seçili plak yığından kalkıp kameraya döner; diğerleri üst üste yığın
    this.singleMeshes.forEach((m, i) => {
      const sel = i === this.selSong; const pile = i < this.selSong ? i : i - 1;
      const tp = sel ? new THREE.Vector3(4.6, 0.5, 1.6) : new THREE.Vector3(6.6 + Math.sin(i * 7.1) * 0.12, -2.9 + pile * 0.075, -1.2 + Math.cos(i * 5.3) * 0.12);
      m.position.lerp(tp, kf);
      m.rotation.x = lerp(m.rotation.x, sel ? 1.32 : 0.0, kf); m.rotation.z = lerp(m.rotation.z, sel ? -0.12 : 0.0, kf);
      m.rotation.y -= sel ? dt * 1.4 : 0;
    });
    // albüm kılıfları: yay biçiminde dizilim, seçili öne gelir ve plak dışarı kayar
    this.sleeveMeshes.forEach((h, i) => {
      const off = i - this.selAlbum, sel = off === 0, ang = off * 0.32;
      const tp = new THREE.Vector3(Math.sin(ang) * 9, sel ? 0.55 : 0.2, Math.cos(ang) * 4 - 4 + (sel ? 2.4 : 0));
      h.position.lerp(tp, kf);
      h.rotation.y = lerp(h.rotation.y, -ang * 1.4, kf);
      h.rotation.x = lerp(h.rotation.x, sel ? Math.sin(t * 0.8) * 0.04 : 0, kf);
      const d = h.userData.disc; d.position.x = lerp(d.position.x, sel ? 1.15 : 0, kf * 0.7); d.rotation.y -= sel ? dt * 0.8 : 0;
      h.visible = Math.abs(off) < 7;
    });

    // notalar: bakılan istasyonun çevresinde süzülür
    const noteT = S.notes ?? 0; this.noteVis = lerp(this.noteVis, noteT, k);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), np = new THREE.Vector3();
    this.noteData.forEach((n, i) => {
      n.p.y += n.sp * dt * 0.5; if (n.p.y > 7) n.p.y = -7;
      n.r.y += dt * n.sp * 0.6; n.r.z = Math.sin(t * n.sp + i) * 0.3;
      q.setFromEuler(n.r); sc.setScalar(n.s * this.noteVis + 0.0001); np.copy(n.p).add(L);
      m4.compose(np, q, sc); this.notes.forEach(im => im.setMatrixAt(i, m4));
    });
    this.notes.forEach(im => { im.instanceMatrix.needsUpdate = true; im.visible = this.noteVis > 0.01; });

    // ışıklar istasyonu takip eder; renk, sis
    const C = this.cur;
    this.key.position.set(L.x + 2, L.y + 10, L.z + 5); this.key.target.position.copy(L);
    this.rim.position.set(L.x + Math.sin(t * 0.3) * 7, L.y + 3 + Math.sin(t * 0.5), L.z - 4);
    this.rim2.position.set(L.x + 6, L.y - 2, L.z + 3);
    C.key.lerp(new THREE.Color(S.key), k); C.rim.lerp(new THREE.Color(S.rim), k); C.rim2.lerp(new THREE.Color(S.rim2), k);
    this.key.color.copy(C.key);
    let flick = 1; if (S.flicker) flick = 0.75 + 0.25 * Math.sin(t * 23) * Math.sin(t * 7.3) + (Math.sin(t * 3.1) > 0.97 ? -0.5 : 0);
    this.key.intensity = 260 * flick;
    this.rim.color.copy(C.rim); this.rim2.color.copy(C.rim2);
    this.noteMat.emissive.copy(C.key);
    C.fog = lerp(C.fog, S.fog, k); this.scene.fog.density = C.fog;
    C.beams = lerp(C.beams, S.beams, k);
    this.beams.forEach((b, i) => {
      b.position.set(L.x - 5 + i * 5, L.y + 9, L.z - 4 - i);
      b.material.uniforms.uI.value = C.beams * (0.22 + 0.06 * Math.sin(t * 0.7 + i)) * (S.flicker ? flick : 1);
      b.material.uniforms.uT.value = t; b.rotation.z = (i - 1) * -0.28 + Math.sin(t * 0.21 + i * 2) * 0.08;
      b.material.uniforms.uColor.value.copy(i === 0 ? C.key : i === 1 ? C.rim : C.rim2);
    });
    C.p1.lerp(new THREE.Color(S.p1), k); C.p2.lerp(new THREE.Color(S.p2), k);
    this.pmat.uniforms.uC1.value.copy(C.p1); this.pmat.uniforms.uC2.value.copy(C.p2); this.pmat.uniforms.uT.value = t;
    C.rise = lerp(C.rise, S.rise || 0, k); this.pmat.uniforms.uRise.value = C.rise;
    C.constel = lerp(C.constel, S.constel || 0, k); this.constel.material.opacity = 0.1 + C.constel * (0.3 + 0.1 * Math.sin(t * 2));
    this.constel.rotation.z = Math.sin(t * 0.1) * 0.05;
    C.bloom = lerp(C.bloom, S.bloom, k); this.bloom.strength = C.bloom;

    this.composer.render();
  }

  // etki slaytında DOM etiketlerini 3D düğümlere yapıştırmak için ekran koordinatı
  project(i, w, h) {
    const v = this.constelNodes[i].clone().applyMatrix4(this.constel.matrixWorld).project(this.cam);
    return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h];
  }
}
