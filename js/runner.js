// BIEG PO SALI: tor z 4 pasami, przeszkody jada na graczy.
import { W, H, COLORS, INK, CREAM, text, rr, line, ellipse, figure } from './draw.js';

export const LANES = 4;
const LW = 1.5, FAR = 30, F = 790, CAM = 4.5, CH = 2.34, HOR = 230;
const proj = (x, y, z) => { const s = F / (z + CAM); return [W / 2 + x * s, HOR + (CH - y) * s, s]; };
const laneX = l => (l - (LANES - 1) / 2) * LW;
export const KIND = {
  low: { label: 'SKOK', color: '#F4B400' }, high: { label: 'KUCNIJ', color: '#E4483B' },
  gate: { label: 'BOKIEM', color: '#8A45C9' }, wall: { label: 'ZMIEŃ TOR', color: '#2F6FDE' }, star: { label: '', color: '#FFD23F' },
};
const GRACE = 0.25;   // s po minieciu przeszkody, w ktorych gest jeszcze sie liczy
const CUE = 1.5;      // od ilu sekund przed pokazywac polecenie nad graczem
const EARLY = 0.35;   // s przed

export class Runner {
  static title = 'Bieg po sali'; duration = 90; unit = 'punkty';
  constructor(slots, rnd = Math.random) {
    this.rnd = rnd; this.t = 0; this.obs = []; this.nextWave = 1; this.sounds = [];
    const start = slots.length === 1 ? [1] : slots.length === 2 ? [1, 2] : slots.length === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    this.p = new Map(slots.map((s, i) => [s, { slot: s, lane: start[i], x: laneX(start[i]), score: 0, lives: 3, out: 0, away: false, last: { jump: -9, squat: -9, side: -9 }, msg: null, hits: 0 }]));
  }
  get left() { return Math.max(0, this.duration - this.t); }
  get done() { return this.t >= this.duration; }
  get travel() { return 4.2 - 1.5 * Math.min(1, this.t / 75); }
  scores() { return [...this.p.values()].map(p => ({ slot: p.slot, score: p.score })); }
  say(p, s, good) { p.msg = { s, good, t: this.t }; }

  // players: [{slot, s: stan gestow, events, away}]
  update(dt, players) {
    this.t += dt;
    for (const q of players) {
      const p = this.p.get(q.slot); if (!p) continue;
      p.away = q.away;
      for (const k of ['jump', 'squat', 'side']) if (q.s[k] || q.events.includes(k)) p.last[k] = this.t;
      for (const e of q.events) {
        const d = e === 'left' ? -1 : e === 'right' ? 1 : 0;
        if (d && p.lane + d >= 0 && p.lane + d < LANES) { p.lane += d; this.sounds.push('move'); }
      }
    }
    for (const p of this.p.values()) {
      p.x += (laneX(p.lane) - p.x) * Math.min(1, dt * 12);
      if (p.out > 0 && (p.out -= dt) <= 0) { p.lives = 3; this.say(p, 'WRACASZ!', true); }
    }
    if (this.t >= this.nextWave && this.left > this.travel + 0.5) this.#wave();
    for (const o of this.obs) {
      o.eta -= dt;
      if (o.eta <= 0 && !o.who) {
        o.who = [...this.p.values()].filter(p => p.lane === o.lane && !p.away && p.out <= 0);
        if (o.kind === 'star') { for (const p of o.who) { p.score += 5; this.say(p, '+5', true); o.taken = true; this.sounds.push('good'); } o.judged = true; }
        if (o.kind === 'wall') { o.who.forEach(p => this.#hit(p)); o.judged = true; }
      }
      if (!o.judged && o.eta <= -GRACE) {
        o.judged = true;
        const need = { low: 'jump', high: 'squat', gate: 'side' }[o.kind];
        for (const p of o.who) if (this.t - p.last[need] <= GRACE + EARLY) { p.score += 10; this.say(p, '+10', true); this.sounds.push('good'); } else this.#hit(p);
      }
    }
    this.obs = this.obs.filter(o => o.eta > -0.45 && !o.taken);
  }
  #hit(p) {
    p.lives--; p.hits++; this.sounds.push('bad'); this.say(p, 'AUĆ!', false);
    if (p.lives <= 0) { p.out = 6; this.say(p, 'PRZERWA', false); }
  }
  #wave() {
    const r = this.rnd, T = this.travel;
    const busy = new Set([...this.p.values()].filter(p => p.out <= 0).map(p => p.lane));
    let walls = 0;
    const easy = this.t < 12 ? ['low', 'high'] : this.t < 24 ? ['low', 'high', 'gate'] : ['low', 'high', 'gate', 'wall'];
    for (let l = 0; l < LANES; l++) {
      if (r() > (busy.has(l) ? 0.85 : 0.4)) { if (r() < 0.6) this.obs.push({ lane: l, kind: 'star', eta: T, T }); continue; }
      let kind = easy[Math.floor(r() * easy.length)];
      // sciana ma sens tylko, gdy obok jest tor bez sciany
      if (kind === 'wall' && (walls >= 2 || this.obs.some(o => o.eta === T && o.lane === l - 1 && o.kind === 'wall'))) kind = 'low';
      if (kind === 'wall') walls++;
      this.obs.push({ lane: l, kind, eta: T, T });
    }
    this.nextWave = this.t + 2.9 - 1.0 * Math.min(1, this.t / 70);
  }

  draw(c, tracks) {
    this.#hall(c);
    const items = this.obs.map(o => ({ z: o.eta / o.T * FAR, o })).filter(i => i.z > -2.4).sort((a, b) => b.z - a.z);
    for (const i of items) if (i.z > 0) this.#obstacle(c, i.o, i.z, i.o.eta > CUE);
    const by = {}; for (const p of this.p.values()) (by[p.lane] ??= []).push(p);
    for (const p of this.p.values()) {
      const g = by[p.lane], off = (g.indexOf(p) - (g.length - 1) / 2) * 0.55;
      const [x, y, s] = proj(p.x + off, 0, 0), tr = tracks.find(t => t.slot === p.slot);
      const top = figure(c, tr, x, y, s * 0.41, COLORS[p.slot], { alpha: p.out > 0 || p.away ? 0.4 : 1, dizzy: p.out > 0 });
      text(c, p.away ? 'WRÓĆ DO KADRU' : 'P' + (p.slot + 1), x, y + 34, 26, { align: 'center', color: '#fff', stroke: COLORS[p.slot] });
      const a = p.msg ? this.t - p.msg.t : 9;
      if (a < 0.9) { c.globalAlpha = Math.min(1, (0.9 - a) * 4); text(c, p.msg.s, x, top - 70 - a * 40, 46, { align: 'center', color: p.msg.good ? '#1E7A45' : '#C22F23', stroke: CREAM }); c.globalAlpha = 1; }
    }
    // Najblizsza przeszkoda jest zaslonieta przez postac, wiec polecenie idzie nad glowe.
    const cued = new Set();
    for (const i of [...items].reverse()) {
      const o = i.o; if (o.kind === 'star' || o.judged || o.eta > CUE || cued.has(o.lane) || !by[o.lane]) continue;
      cued.add(o.lane);
      const x = proj(laneX(o.lane), 0, 0)[0], hot = o.eta < 0.45, fs = hot ? 44 : 34, w = hot ? 244 : 200;
      rr(c, x - w / 2, 290 - fs * .8, w, fs * 1.6, 16, hot ? KIND[o.kind].color : INK, hot ? '#fff' : KIND[o.kind].color, 6);
      text(c, KIND[o.kind].label, x, 292, fs, { align: 'center', color: hot && o.kind === 'low' ? INK : '#fff', max: w - 24 });
    }
    for (const i of items) if (i.z <= 0) { c.globalAlpha = Math.max(0, 0.7 + i.z / 3.4); this.#obstacle(c, i.o, i.z, false); c.globalAlpha = 1; }
    this.#hud(c);
  }

  #hall(c) {
    c.fillStyle = '#CFE3DA'; c.fillRect(0, 0, W, HOR + 60);
    for (let i = 0; i < 8; i++) { rr(c, 40 + i * 155, 96, 115, 74, 6, '#F4FAF6', '#9FBFB2', 4); line(c, [[97 + i * 155, 98], [97 + i * 155, 168]], 3, '#9FBFB2'); }
    const y0 = proj(0, 0, FAR)[1];
    c.fillStyle = '#A9C8BB'; c.fillRect(0, y0 - 26, W, 26);
    c.fillStyle = '#DDA863'; c.fillRect(0, y0, W, H - y0);
    const quad = (x0, x1, z0, z1, col) => { c.beginPath(); [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z], i) => { const q = proj(x, 0, z); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.fillStyle = col; c.fill(); };
    const NEAR = -1.6, E = LANES * LW / 2, v = FAR / this.travel, off = (this.t * v) % 4;
    for (let z = FAR + 2; z > NEAR - 4; z -= 4) { const a = Math.max(NEAR, z - off), b = Math.min(FAR, a + 2); if (b > a && a < FAR) quad(-E, E, a, b, '#E6B878'); }
    for (let i = 0; i <= LANES; i++) { const x = -E + i * LW, w = i % LANES ? .035 : .06; quad(x - w, x + w, NEAR, FAR, i % LANES ? CREAM : '#C8442F'); }
    quad(-E, E, -.06, .06, '#2F6FDE');
  }

  #box(c, x0, x1, y0, y1, z, d, col) {
    const z1 = z + d, f = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => proj(x, y, z)), k = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => proj(x, y, z1));
    const face = (p, shade) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fillStyle = col; c.fill(); if (shade) { c.fillStyle = shade; c.fill(); } };
    if (y1 < CH) face([f[3], f[2], k[2], k[3]], 'rgba(255,255,255,.35)');
    if (x0 > 0) face([f[0], f[3], k[3], k[0]], 'rgba(0,0,0,.22)');
    if (x1 < 0) face([f[1], f[2], k[2], k[1]], 'rgba(0,0,0,.22)');
    face(f);
  }
  #obstacle(c, o, z, label = true) {
    const x = laneX(o.lane), col = KIND[o.kind].color, h = LW / 2 - .08;
    let top = 1.6;
    if (o.kind === 'star') {
      const [px, py, s] = proj(x, .95, z), r = s * .27;
      c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .48 : r; c.lineTo(px + Math.cos(a) * q * Math.cos(this.t * 3), py + Math.sin(a) * q); }
      c.closePath(); c.fillStyle = col; c.strokeStyle = '#B27A00'; c.lineWidth = s * .03; c.lineJoin = 'round'; c.fill(); c.stroke(); return;
    }
    if (o.kind === 'low') {
      for (const d of [-1, 1]) this.#box(c, x + d * h - .05, x + d * h + .05, 0, .36, z, .12, INK);
      this.#box(c, x - h, x + h, .2, .42, z, .1, col); top = .42;
      for (let i = -2; i <= 2; i += 2) this.#box(c, x + i * .28 - .09, x + i * .28 + .09, .2, .42, z, 0, INK);
    } else if (o.kind === 'high') {
      for (const d of [-1, 1]) this.#box(c, x + d * h - .05, x + d * h + .05, 0, 1.75, z, .1, INK);
      this.#box(c, x - h, x + h, 1.02, 1.4, z, .12, col); top = 1.75;
      for (let i = -2; i <= 2; i += 2) this.#box(c, x + i * .28 - .09, x + i * .28 + .09, 1.02, 1.4, z, 0, CREAM);
    } else if (o.kind === 'gate') {
      for (const d of [-1, 1]) this.#box(c, Math.min(x + d * .2, x + d * h), Math.max(x + d * .2, x + d * h), 0, 1.75, z, .5, col); top = 1.75;
    } else { this.#box(c, x - h, x + h, 0, 1.6, z, .6, col); for (const y of [.5, 1.05]) this.#box(c, x - h, x + h, y, y + .05, z, 0, CREAM); }
    if (label) { const [px, py, s] = proj(x, top + .12, z); const fs = Math.max(17, Math.min(38, s * .3)); text(c, KIND[o.kind].label, px, py - fs * .6, fs, { align: 'center', color: '#fff', stroke: INK, max: s * LW * 1.15 }); }
  }
  #hud(c) {
    const n = this.p.size, w = 250; let i = 0;
    for (const p of this.p.values()) {
      const x = 24 + i++ * (w + 12);
      rr(c, x, 16, w, 62, 14, COLORS[p.slot]);
      text(c, 'P' + (p.slot + 1), x + 16, 48, 28, { color: '#fff' }); text(c, String(p.score), x + 72, 48, 36, { color: '#fff' });
      for (let k = 0; k < 3; k++) ellipse(c, x + w - 24 - k * 28, 47, 10, 10, k < p.lives ? '#fff' : 'rgba(0,0,0,.25)');
    }
    rr(c, W - 142, 16, 118, 62, 14, INK); text(c, Math.ceil(this.left) + ' s', W - 83, 48, 32, { color: CREAM, align: 'center' });
  }
}
