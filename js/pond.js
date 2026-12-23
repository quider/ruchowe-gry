// ZABI STAW: reka = skok na sasiedni lisc, podskok = zlap muche, przysiad = schowaj sie przed bocianem.
import { W, H, COLORS, INK, CREAM, text, rr, line, ellipse } from './draw.js';

const LEAVES = 3, FLY = 6;
export class Pond {
  static title = 'Żabi staw'; duration = 75; unit = 'muchy';
  constructor(slots, rnd = Math.random) {
    this.rnd = rnd; this.t = 0; this.sounds = []; this.stork = { at: 14, phase: 'off', t: 0 };
    this.p = new Map(slots.map(s => [s, { slot: s, leaf: 1, x: 1, score: 0, fly: null, wait: 1 + rnd(), tongue: 0, hop: 0, squat: -9, away: false, msg: null, missed: 0 }]));
  }
  get left() { return Math.max(0, this.duration - this.t); }
  get done() { return this.t >= this.duration; }
  scores() { return [...this.p.values()].map(p => ({ slot: p.slot, score: p.score })); }
  say(p, s, good) { p.msg = { s, good, t: this.t }; }

  update(dt, players) {
    this.t += dt;
    for (const q of players) {
      const p = this.p.get(q.slot); if (!p) continue;
      p.away = q.away; p.s = q.s;
      if (q.s.squat) p.squat = this.t;
      for (const e of q.events) {
        const d = e === 'left' ? -1 : e === 'right' ? 1 : 0;
        if (d && p.leaf + d >= 0 && p.leaf + d < LEAVES) { p.leaf += d; p.hop = 1; this.sounds.push('move'); }
        if (e === 'jump') {
          p.tongue = 0.35;
          if (p.fly && p.fly.leaf === p.leaf) { p.score++; p.fly = null; p.wait = 0.5 + this.rnd() * 0.6; this.say(p, 'MNIAM!', true); this.sounds.push('good'); }
        }
      }
    }
    for (const p of this.p.values()) {
      p.x += (p.leaf - p.x) * Math.min(1, dt * 9); p.hop = Math.max(0, p.hop - dt * 3.2); p.tongue = Math.max(0, p.tongue - dt);
      if (p.fly) { if ((p.fly.ttl -= dt) <= 0) { p.fly = null; p.wait = 0.6; p.missed++; } }
      else if ((p.wait -= dt) <= 0) {
        let leaf = Math.floor(this.rnd() * LEAVES); if (leaf === p.leaf && this.rnd() < 0.6) leaf = (leaf + 1) % LEAVES;
        p.fly = { leaf, ttl: FLY };
      }
    }
    const b = this.stork; b.t += dt;
    if (b.phase === 'off' && this.t >= b.at && this.left > 5) { b.phase = 'warn'; b.t = 0; this.sounds.push('warn'); }
    else if (b.phase === 'warn' && b.t > 2.2) {
      b.phase = 'strike'; b.t = 0;
      for (const p of this.p.values()) if (!p.away) {
        if (this.t - p.squat < 0.5) { p.score++; this.say(p, 'UFF! +1', true); this.sounds.push('good'); }
        else { p.score = Math.max(0, p.score - 1); this.say(p, 'DZIOB! -1', false); this.sounds.push('bad'); }
      }
    } else if (b.phase === 'strike' && b.t > 0.9) { b.phase = 'off'; b.at = this.t + 10 + this.rnd() * 5; }
  }

  draw(c) {
    c.fillStyle = '#2E8C8C'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { const x = (i * 197 + this.t * 9) % (W + 120) - 60, y = 110 + (i * 83) % 590; line(c, [[x, y], [x + 34 + i % 3 * 14, y]], 4, 'rgba(255,255,255,.13)'); }
    const n = this.p.size, gap = 14, w = (W - gap * (n + 1)) / n; let i = 0;
    for (const p of this.p.values()) this.#panel(c, p, gap + i++ * (w + gap), 96, w, H - 96 - gap);
    const b = this.stork;
    if (b.phase !== 'off') {
      const k = b.phase === 'warn' ? 0 : Math.sin(Math.min(1, b.t / .9) * Math.PI);
      let j = 0; for (const _ of this.p.values()) this.#stork(c, gap + j++ * (w + gap) + w / 2, 270 + k * 200, b.phase === 'warn' ? Math.min(1, b.t * 2) : 1);
      rr(c, W / 2 - 290, 106, 580, 74, 18, '#C22F23'); text(c, 'BOCIAN! KUCNIJ!', W / 2, 144, 46, { align: 'center', color: '#fff' });
    }
    i = 0; for (const p of this.p.values()) this.#msg(c, p, gap + i++ * (w + gap), 96, w, H - 96 - gap);
    c.fillStyle = 'rgba(20,60,62,.9)'; c.fillRect(0, 0, W, 82);
    text(c, 'Ręka: lewa / prawa = skok na liść    Podskok = złap muchę', 28, 42, 27, { color: CREAM, max: 1060 });
    rr(c, W - 142, 12, 118, 58, 14, INK); text(c, Math.ceil(this.left) + ' s', W - 83, 42, 32, { color: CREAM, align: 'center' });
  }
  #panel(c, p, x, y, w, h) {
    rr(c, x, y, w, h, 24, 'rgba(16,84,88,.35)', COLORS[p.slot], 7);
    rr(c, x + 18, y + 18, 138, 56, 14, COLORS[p.slot]); text(c, `P${p.slot + 1}  ${p.score}`, x + 87, y + 48, 32, { align: 'center', color: '#fff' });
    const lx = i => x + w * (0.5 + (i - 1) * 0.31), ly = y + h * .76, R = Math.min(w * .14, 105);
    for (let i = 0; i < LEAVES; i++) {
      const by = ly + Math.sin(this.t * 1.7 + i * 2 + p.slot) * 4;
      ellipse(c, lx(i), by + 8, R, R * .4, 'rgba(0,40,42,.35)');
      c.beginPath(); c.moveTo(lx(i), by); c.ellipse(lx(i), by, R, R * .4, 0, -.95, Math.PI * 2 - 1.35); c.closePath(); c.fillStyle = i === p.leaf ? '#8CCB4A' : '#5FA83C'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#3C7A2A'; c.stroke();
    }
    const u = Math.min(R * .72, 62), jump = p.s?.jump ? Math.max(0, p.s.rise) : 0, low = p.s?.squat;
    const fx = lx(p.x), fy = ly - 6 - Math.sin(p.hop * Math.PI) * 90 - Math.min(1, jump) * 110 + (low ? u * .55 : 0), flyY = y + h * .4;
    if (p.tongue > 0) line(c, [[fx, fy - u * .5], [fx, flyY]], 11, '#F07C8C');
    if (p.fly) this.#fly(c, lx(p.fly.leaf), flyY + Math.sin(this.t * 7 + p.slot) * 9, p.fly.ttl);
    c.globalAlpha = p.away ? .4 : 1; this.#frog(c, fx, fy, u, COLORS[p.slot], low); c.globalAlpha = 1;
    if (p.away) text(c, 'WRÓĆ DO KADRU', x + w / 2, y + h * .57, Math.min(32, w * .1), { align: 'center', color: '#fff', stroke: INK });
  }
  #msg(c, p, x, y, w, h) {
    const a = p.msg ? this.t - p.msg.t : 9;
    if (a < 1) text(c, p.msg.s, x + w / 2, y + h * .3 - a * 30, Math.min(50, w * .15), { align: 'center', color: p.msg.good ? '#FFE27A' : '#FFB3A8', stroke: INK });
  }
  #frog(c, x, y, u, col, low) {
    const sq = low ? .62 : 1, g = '#77C943', d = '#3C7A2A';
    for (const s of [-1, 1]) ellipse(c, x + s * u * .95, y - u * .12, u * .42, u * .24, g, d, 4);
    ellipse(c, x, y - u * .55 * sq, u, u * .72 * sq, g, d, 4);
    ellipse(c, x, y - u * .3 * sq, u * .62, u * .36 * sq, '#D8EFA0');
    for (const s of [-1, 1]) { const ex = x + s * u * .5, ey = y - u * 1.2 * sq; ellipse(c, ex, ey, u * .3, u * .3, '#fff', d, 4); ellipse(c, ex, ey, u * .13, u * .15, INK); }
    line(c, [[x - u * .45, y - u * .66 * sq], [x, y - u * .52 * sq], [x + u * .45, y - u * .66 * sq]], 4, d);
    rr(c, x - u * .7, y - u * .2 * sq, u * 1.4, u * .17, u * .08, col);
  }
  #fly(c, x, y, ttl) {
    if (ttl < 1.5 && Math.floor(ttl * 8) % 2) return;
    const f = Math.sin(this.t * 60) * 8;
    for (const s of [-1, 1]) { c.save(); c.translate(x + s * 20, y - 14); c.rotate(s * (.6 + f / 40)); ellipse(c, 0, 0, 22, 12, 'rgba(255,255,255,.8)', '#5B7C80', 2); c.restore(); }
    ellipse(c, x, y, 17, 20, INK); for (const s of [-1, 1]) ellipse(c, x + s * 8, y - 11, 7, 7, '#E4483B');
  }
  #stork(c, x, y, a) {
    c.globalAlpha = a; line(c, [[x, 86], [x, y - 60]], 30, '#fff'); ellipse(c, x, y - 48, 38, 34, '#fff', INK, 4);
    c.beginPath(); c.moveTo(x - 17, y - 26); c.lineTo(x + 17, y - 26); c.lineTo(x, y + 74); c.closePath(); c.fillStyle = '#E8622C'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
    for (const s of [-1, 1]) ellipse(c, x + s * 15, y - 54, 6, 8, INK); c.globalAlpha = 1;
  }
}
