// Ses: önce sinema/muzik/<dosya>.mp3 (varsa), yoksa YouTube'dan canlı akış (gizli oynatıcı).
// + sentezlenmiş plak cızırtısı. İnternet yoksa ve mp3 de yoksa sahne sessiz geçer.
import { SONGS } from './data.js';

// YouTube video kimlikleri — sırayla denenir (biri gömmeye kapalıysa sonrakine geçer)
export const YT = {
  'cemalim':               ['n9kqUU7sylI', 'gWi7Ho5pcKA', 'F-k_Fr67bPQ'],
  'bir-eylul-aksami':      ['iCp6xgTO-B8', 'WKmPlZHakQo', 'qDwsZjMk22I', 'NYVkRwy1kQU'],
  'anma-arkadas':          ['eDM8W2E1opM', 'AXE8-IvXEmA'],
  'hor-gorme-garibi':      ['ph7x9ShpMKA', 'gZX-smm5eNg', 'TE5dyaTZV4c', 'W1RYl8Gf_8w'],
  'saskin':                ['400JXoEZpAY', 'x6guDgN5xTI'],
  'estarabim':             ['UfLkbu8H4Uw', 'jsd8h83BLnU'],
  'fesuphanallah':         ['1svA65PmRKw', 'VDuJR7oBGxc'],
  'mesafeler':             ['JME1jNsMnDY', 'edqswyWdWA8'],
  'krallar':               ['EJikfnio-cQ', 'R5f5_F2eKzM', '34yJK6Eclm4'],
  'arap-saci':             ['kv0vBU3XjRU', 'ONoC416O1tw'],
  'sana-bir-seyler-olmus': ['4vxjOFXR2v4', '_yERg85oCPo'],
  'copculer':              ['15FvurDFK00', '_u__X80_ePE'],
};

// sahne → şarkı. `at`: kaçıncı saniyeden başlasın
export const SCENE_MUSIC = {
  intro:     { file: 'saskin', at: 0 },
  kimdir:    { file: 'bir-eylul-aksami', at: 0 },
  baslangic: { file: 'anma-arkadas', at: 0 },
  mucadele:  { file: 'hor-gorme-garibi', at: 0 },
  anadolu:   { file: 'saskin', at: 0 },
  sarkilar:  null,                         // seçili şarkı çalar
  albumler:  { file: 'estarabim', at: 0 },
  etki:      { file: 'fesuphanallah', at: 0 },
  son:       { file: 'mesafeler', at: 0 },
  kapanis:   { file: 'saskin', at: 60, turntable: true }, // plakla birlikte yavaşlayıp durur
  kaynak:    null,
};
const VOL = 0.85;
// dosyadan açılınca (flash bellek, internetsiz sürüm): YouTube file:// sayfada çalmaz (hata 153),
// Web Audio da yerel dosyayı susturur → mp3 doğrudan <audio> ile çalınır
const FILE_MODE = location.protocol === 'file:';

/* ── YouTube IFrame API ── */
let ytReady = null;
function loadYT() {
  if (ytReady) return ytReady;
  ytReady = new Promise((res, rej) => {
    if (window.YT?.Player) return res(window.YT);
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = rej;
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('yt timeout')), 12000);
  });
  ytReady.catch(() => { ytReady = null; }); // internet gelirse yeniden denenebilsin
  return ytReady;
}
const ytBox = () => {
  let b = document.getElementById('yt-box');
  if (!b) { b = document.createElement('div'); b.id = 'yt-box'; b.style.cssText = 'position:fixed;left:-400px;top:0;width:240px;height:240px;opacity:0;pointer-events:none;overflow:hidden'; document.body.appendChild(b); }
  return b;
};

// ortak arayüz: target (0..1 hedef ses, tick'te yumuşatılır), rate(), stop()
class YTSource {
  constructor(file, at, loop, onFail) {
    this.file = file; this.at = at; this.loop = loop; this.ids = [...(YT[file] || [])]; this.v = 0; this.target = VOL; this.dead = false;
    loadYT().then(YTns => {
      if (this.dead) return;
      const host = document.createElement('div'); ytBox().appendChild(host);
      this.p = new YTns.Player(host, {
        width: 240, height: 240, videoId: this.ids[0],
        playerVars: { autoplay: 1, controls: 0, playsinline: 1, start: Math.floor(at), origin: location.origin },
        events: {
          onReady: e => { if (this.dead) return; e.target.setVolume(0); e.target.playVideo(); },
          onStateChange: e => { if (e.data === 0 && this.loop && !this.dead) { e.target.seekTo(this.at, true); e.target.playVideo(); } },
          onError: () => { // gömme kapalı / silinmiş → sıradaki video
            this.ids.shift();
            if (this.ids.length && !this.dead) this.p.loadVideoById({ videoId: this.ids[0], startSeconds: this.at });
            else onFail();
          },
        },
      });
    }).catch(onFail);
  }
  tick(dt) {
    this.v += (this.target - this.v) * Math.min(1, dt * 2.2);
    if (this.p?.setVolume) this.p.setVolume(Math.round(this.v * 100));
    if (this.dead && this.v < 0.01) { try { this.p?.destroy(); } catch (e) {} this.gone = true; }
  }
  rate(r) { // YouTube yalnızca 0.25 adımlarını kabul eder
    if (!this.p?.setPlaybackRate) return;
    const q = Math.max(0.25, Math.round(r * 4) / 4);
    if (q !== this.q) { this.q = q; this.p.setPlaybackRate(q); }
  }
  stop() { this.dead = true; this.target = 0; }
}

class FileSource {
  constructor(ctx, master, url, at, loop, onFail) {
    const el = this.el = new Audio(); el.loop = loop; el.preservesPitch = false; el.webkitPreservesPitch = false;
    if (ctx) { this.g = ctx.createGain(); this.g.gain.value = 0; ctx.createMediaElementSource(el).connect(this.g).connect(master); }
    else { el.volume = 0; if (onFail) el.addEventListener('error', onFail, { once: true }); }
    el.addEventListener('loadedmetadata', () => { try { if (at) el.currentTime = Math.min(at, Math.max(0, el.duration - 5)); } catch (e) {} el.play().catch(() => {}); }, { once: true });
    el.src = url; this.v = 0; this.target = VOL;
  }
  tick(dt) {
    this.v += (this.target - this.v) * Math.min(1, dt * 2.2);
    if (this.g) this.g.gain.value = this.v; else this.el.volume = Math.max(0, Math.min(1, this.v)) * (Sound.master ?? 1);
    if (this.dead && this.v < 0.01) { this.el.pause(); this.el.removeAttribute('src'); this.gone = true; }
  }
  rate(r) { try { this.el.playbackRate = Math.max(0.0625, r); } catch (e) {} } // perde de düşer (pikap etkisi)
  stop() { this.dead = true; this.target = 0; }
}

export class Sound {
  static local = {}; // dosya → Promise<blobURL | null>  (blob: basit sunucularda da ileri sarma çalışsın)
  constructor(stage, onStatus) {
    this.stage = stage; this.onStatus = onStatus || (() => {});
    this.on = true; this.ctx = null; this.cur = null; this.old = []; this.want = null;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 1; this.master.connect(ctx.destination);
    this.makeCrackle();
    if (!FILE_MODE) loadYT().catch(() => {});
    this.last = performance.now();
    setInterval(() => this.update(), 50);
    if (this.want) this.play(this.want);
  }

  makeCrackle() {
    const ctx = this.ctx, n = ctx.sampleRate * 4, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) { let v = (Math.random() * 2 - 1) * 0.04; if (Math.random() < 0.0006) v += (Math.random() * 2 - 1) * (0.4 + Math.random() * 0.6); d[i] = v; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    this.crackle = ctx.createGain(); this.crackle.gain.value = 0;
    src.connect(hp).connect(lp).connect(this.crackle).connect(this.master); src.start();
  }

  // slayt değişince müzik hemen susar; yenisi kamera vardığında (delay sn sonra) başlar
  scene(name, delay = 0) {
    this.want = null; this.play(null);
    clearTimeout(this.tm);
    const start = () => {
      if (this.stage.shotName !== name) return;
      if (name === 'sarkilar') return this.song(this.songSel ?? 0);
      const m = SCENE_MUSIC[name]; this.request(m ? { file: m.file, at: m.at || 0, turntable: !!m.turntable } : null);
    };
    this.tm = setTimeout(start, delay * 1000 + 200);
  }
  song(i) { this.songSel = i; if (this.stage.shotName === 'sarkilar' && !this.stage.fly) this.request({ file: SONGS[i].file, at: 0 }); }

  request(w) {
    if (this.want && w && this.want.file === w.file && !w.turntable && !this.want.turntable) return; // aynı şarkı sürer
    this.want = w;
    if (this.ctx) this.play(w);
  }

  async play(w) {
    if (this.cur) { this.cur.stop(); this.old.push(this.cur); this.cur = null; }
    const token = this.token = {};
    if (!w) { this.onStatus(''); return; }
    const title = SONGS.find(s => s.file === w.file)?.t || 'Bir Eylül Akşamı';
    if (FILE_MODE) {
      this.cur = new FileSource(null, null, `muzik/${w.file}.mp3`, w.at, !w.turntable, () => { if (token === this.token) this.onStatus(`muzik/${w.file}.mp3 yok · internetli kısayolla müzikli açılır`, true); });
      this.onStatus(`♪ ${title}`); if (!this.on) this.cur.target = 0; return;
    }
    const url = await (Sound.local[w.file] ||= fetch(`muzik/${w.file}.mp3`).then(r => r.ok ? r.blob() : null).then(b => b && URL.createObjectURL(b)).catch(() => null));
    if (token !== this.token) return; // bu arada sahne değişti
    if (url) { this.cur = new FileSource(this.ctx, this.master, url, w.at, !w.turntable); this.onStatus(`♪ ${title}`); }
    else {
      this.onStatus(`♪ ${title} · YouTube`);
      this.cur = new YTSource(w.file, w.at, !w.turntable, () => { if (token === this.token) this.onStatus(`${title}: çalınamadı (internet?)`, true); });
    }
    if (!this.on) this.cur.target = 0;
  }

  update() {
    const now = performance.now(), dt = (now - this.last) / 1000; this.last = now;
    const st = this.stage, ctx = this.ctx;
    const sp = Math.min(1, (st.recSpin || 0) / 1.1);
    const nearRec = ['intro', 'son', 'kapanis', 'kaynak'].includes(st.shotName);
    this.crackle.gain.setTargetAtTime(this.on ? (nearRec ? 0.04 + sp * 0.1 : 0.012) : 0, ctx.currentTime, 0.3);
    const c = this.cur;
    if (c && this.want?.turntable && st.shotName === 'kapanis') {
      const r = (st.recSpin || 0) / 1.2;
      c.rate(r);
      if (r < 0.2) c.target = 0;
    }
    if (c) c.tick(dt);
    this.old.forEach(o => o.tick(dt)); this.old = this.old.filter(o => !o.gone);
  }

  toggle() {
    this.on = !this.on; Sound.master = this.on ? 1 : 0;
    if (this.master) this.master.gain.setTargetAtTime(this.on ? 1 : 0, this.ctx.currentTime, 0.1);
    if (this.cur) this.cur.target = this.on ? VOL : 0;
    return this.on;
  }
}
