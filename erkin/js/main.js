import { Stage } from './scene.js';
import { SONGS, ALBUMS } from './data.js';
import { Sound } from './audio.js';
let sound = null;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = n => String(n).padStart(2, '0');
const W = 1920, H = 1080;

/* ── metni harf / kelime parçalarına böl (animasyon için) ── */
function splitText() {
  $$('[data-a=letters]').forEach(el => {
    let i = 0;
    const walk = node => [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        // harfler kelime kutusunda: satır kelime ortasından kırılmasın
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(w => {
          if (!w) return;
          if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
          const word = document.createElement('span'); word.style.cssText = 'display:inline-block;white-space:nowrap';
          [...w].forEach(c => { const s = document.createElement('span'); s.className = 'ch'; s.style.setProperty('--i', i++); s.textContent = c; word.appendChild(s); });
          frag.appendChild(word);
        });
        n.replaceWith(frag);
      } else walk(n);
    });
    walk(el);
  });
  $$('[data-a=words]').forEach(el => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map((w, i) => `<span class="wd" style="--i:${i}">${w}</span>`).join(' ');
  });
}

/* ── film greni dokusu ── */
function makeGrain() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); $('#grain').style.backgroundImage = `url(${c.toDataURL()})`;
}

/* ── şarkılar ve albümler ── */
function buildSongs(stage) {
  const list = $('#songlist');
  list.innerHTML = SONGS.map((s, i) => `<li style="--i:${i}" data-i="${i}">${s.t}<span>${s.y}</span></li>`).join('');
  const card = $('#songcard');
  const show = i => {
    const s = SONGS[i]; songSel = i; stage.selectSong(i);
    $$('li', list).forEach((li, k) => li.classList.toggle('sel', k === i));
    $('#sc-year').textContent = s.y === '?' ? 'Tarih belirsiz' : s.y;
    $('#sc-title').textContent = s.t;
    $('#sc-meta').textContent = `${s.f} · ${s.kind}`;
    $('#sc-note').textContent = s.note;
    const b = $('#sc-badge'); b.className = 'badge ' + (s.kesin ? 'ok' : 'no');
    b.textContent = s.kesin ? 'Kaynakla doğrulandı' : 'Kaynaklarda kısmen belirsiz';
    card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
    sound?.song(i);
  };
  list.addEventListener('click', e => { const li = e.target.closest('li'); if (li) show(+li.dataset.i); });
  show(0);
  return show;
}

function buildAlbums(stage) {
  const ticks = $('#albticks');
  ticks.innerHTML = ALBUMS.map((a, i) => `<button data-i="${i}"><span>${a.y}</span></button>`).join('');
  const info = $('.albinfo');
  const show = (i, user = true) => {
    i = (i + ALBUMS.length) % ALBUMS.length; albSel = i; stage.selectAlbum(i);
    if (user) albAuto = false;
    const a = ALBUMS[i];
    $('#alb-year').textContent = a.y; $('#alb-title').textContent = a.t; $('#alb-note').textContent = a.n;
    $$('button', ticks).forEach((b, k) => b.classList.toggle('sel', k === i));
    info.classList.remove('swap'); void info.offsetWidth; info.classList.add('swap');
  };
  ticks.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); });
  show(0, false);
  return show;
}

// etki slaytı: 3D takımyıldız düğümleri üzerine isimler
const NODES = [
  ['Barış Manço', 'a', 'dönemin yol arkadaşı'], ['Duman', 'b', 'Türk rock'], ['Electric Turk', 'c', '1995 · İsveç derlemesi'],
  ['Cem Karaca', 'a', 'Anadolu rock'], ['Mor ve Ötesi', 'b', 'Türk rock'], ['Moğollar', 'a', 'Anadolu rock'],
  ['Altın Gün', 'b', 'Hollanda · Anadolu psych'], ['Selda Bağcan', 'a', 'Anadolu rock'], ['maNga', 'b', 'Türk rock'],
  ['Halimem', 'c', '2020 · İspanya derlemesi'], ['Fikret Kızılok', 'a', 'Anadolu rock'], ['Gaye Su Akyol', 'b', 'yeni Anadolu psych'],
  ['Kit Sebastian', 'b', 'Birleşik Krallık'], ['Record Collector', 'c', '“son derece etkili”'],
];
function buildNodes() {
  $('#nodes').innerHTML = NODES.map(([n, c, s]) => `<div class="node ${c}">${n}<small>${s}</small></div>`).join('');
  return $$('.node');
}

/* ── ana akış ── */
let songSel = 0, albSel = 0, albAuto = true;

async function boot() {
  splitText(); makeGrain();
  try { await Promise.race([Promise.all(['900 40px Archivo', 'italic 600 40px Fraunces', '600 20px "IBM Plex Mono"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}

  const low = matchMedia('(max-width: 900px), (pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  const snap = location.search.includes('snap'); if (snap) document.body.classList.add('snap');
  const stage = new Stage($('#gl'), { lowPower: low, snap });
  const status = $('#snd-status');
  sound = new Sound(stage, (txt, err) => { status.textContent = txt; status.classList.toggle('err', !!err); });
  const showSong = buildSongs(stage), showAlb = buildAlbums(stage), nodes = buildNodes();

  const slides = $$('.slide'); let cur = -1;
  $('#tot').textContent = pad(slides.length);

  // 16:9 ölçekleme
  const frame = $('#frame'), stg = $('#stage');
  function fit() {
    const s = Math.min(innerWidth / W, innerHeight / H);
    const w = Math.round(W * s), h = Math.round(H * s);
    Object.assign(frame.style, { width: w + 'px', height: h + 'px', marginLeft: -w / 2 + 'px', marginTop: -h / 2 + 'px' });
    stg.style.transform = `scale(${s})`;
    stage.resize(w, h); fit.w = w; fit.h = h; fit.s = s;
  }
  addEventListener('resize', fit); fit();

  function go(n, instant = false) {
    n = Math.max(0, Math.min(slides.length - 1, n)); if (n === cur) return;
    const prev = slides[cur];
    if (prev) { prev.classList.remove('on'); prev.classList.add('out'); setTimeout(() => prev.classList.remove('out'), 700); }
    cur = n;
    const sl = slides[n];
    // yazılar kamera yeni istasyona varmaya yakın belirir
    const dur = stage.setShot(sl.dataset.shot);
    clearTimeout(go.tm); go.tm = setTimeout(() => { if (slides[cur] === sl) sl.classList.add('on'); }, Math.max(prev ? 300 : 0, dur * 1000 * 0.62));
    sound.songSel = songSel; sound.scene(sl.dataset.shot, dur);
    $('#cur').textContent = pad(n + 1);
    $('#bar').style.width = ((n + 1) / slides.length * 100) + '%';
    try { history.replaceState(null, '', '#' + (n + 1)); } catch (e) {}
    if (sl.dataset.shot === 'albumler') { albAuto = true; showAlb(0, false); }
    if (sl.dataset.shot === 'baslangic') setTimeout(() => stage.pluck(), 900);
    sl.querySelectorAll('.count').forEach(countUp);
  }

  function countUp(el) {
    const to = +el.dataset.to, t0 = performance.now() + 1400;
    const step = now => { const u = Math.min(1, Math.max(0, (now - t0) / 1600)); el.textContent = Math.round(to * (1 - (1 - u) ** 3)).toLocaleString('tr-TR'); if (u < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
  }

  // klavye
  const toggleFs = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
  addEventListener('keydown', e => {
    const shot = slides[cur].dataset.shot;
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(cur + 1); }
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(slides.length - 1);
    else if (e.key === 'f' || e.key === 'F') toggleFs();
    else if (e.key === 'm' || e.key === 'M') toggleSnd();
    else if (e.key === 'Escape' && document.fullscreenElement) document.exitFullscreen();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const d = e.key === 'ArrowDown' ? 1 : -1;
      if (shot === 'sarkilar') showSong((songSel + d + SONGS.length) % SONGS.length);
      if (shot === 'albumler') showAlb(albSel + d);
    }
  });
  const toggleSnd = () => { const on = sound.toggle(); $('#snd').textContent = on ? '♪' : '×'; $('#snd').classList.toggle('off', !on); };
  $('#snd').onclick = () => { sound.unlock(); toggleSnd(); };
  // tarayıcılar sesi ilk etkileşime kadar engeller
  for (const ev of ['keydown', 'pointerdown', 'touchstart']) addEventListener(ev, () => sound.unlock(), { capture: true, passive: true });
  $('#next').onclick = () => go(cur + 1); $('#prev').onclick = () => go(cur - 1); $('#fs').onclick = toggleFs;
  $('.pluck').onclick = () => stage.pluck();
  $('#rotate-ok').onclick = () => document.body.classList.add('portrait-ok');

  // dokunmatik / akıllı tahta: kaydır ya da ekranın sağına-soluna dokun.
  // Pointer olayları: tahtalar dokunuşu çoğu zaman "fare" olarak bildirir, touch olayı gelmez.
  const interactive = 'button, a, li, kbd, .songlist, .albticks, #ctrl, #rotate';
  let px = null, py = null, pt = 0;
  addEventListener('pointerdown', e => { if (e.button > 0 || e.target.closest(interactive)) { px = null; return; } px = e.clientX; py = e.clientY; pt = performance.now(); });
  addEventListener('pointerup', e => {
    if (px == null) return;
    const dx = e.clientX - px, dy = e.clientY - py, quick = performance.now() - pt < 600; px = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) { go(cur + (dx < 0 ? 1 : -1)); return; } // kaydırma
    if (quick && Math.hypot(dx, dy) < 12) {                                                               // dokunma
      const r = frame.getBoundingClientRect(), u = (e.clientX - r.left) / r.width;
      if (u > 0.62) go(cur + 1); else if (u < 0.38) go(cur - 1);
    }
  });
  addEventListener('contextmenu', e => { if (matchMedia('(pointer: coarse)').matches) e.preventDefault(); }); // uzun basınca menü açılmasın

  // fare hareketsizse HUD gizlenir
  let idleT; addEventListener('pointermove', () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 2500); });

  // albüm otomatik ilerleme + düğüm etiketleri
  setInterval(() => { if (slides[cur]?.dataset.shot === 'albumler' && albAuto) { showAlb(albSel + 1, false); } }, 3600);
  (function tick() {
    requestAnimationFrame(tick);
    if (slides[cur]?.dataset.shot !== 'etki') return;
    nodes.forEach((el, i) => { const [x, y] = stage.project(i, W, H); el.style.left = x + 'px'; el.style.top = y + 'px'; });
  })();

  const h = parseInt(location.hash.slice(1));
  go(isNaN(h) ? 0 : h - 1, true);
  setTimeout(() => $('#loader').classList.add('done'), 300);
  window.__deck = { go, stage };
}
boot();
