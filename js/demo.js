// Sztuczni gracze (?demo=1..4): generuja punkty szkieletu, ktore przechodza przez ten sam
// tracker, rozpoznawanie gestow i gre co prawdziwa kamera. Uzywane tez w testach.
export function body(x, h, { rise = 0, squat = 0, side = 0, left = 0, right = 0, foot = 0.93 } = {}) {
  const T = h * 0.3, f = foot - rise * T, d = squat * 0.55 * T, w = 1 - side * 0.8;
  const hip = f - 0.48 * h + d, sh = hip - T + squat * .05 * T, sw = .36 * T * w, kn = f - .25 * h + d * .3;
  const P = (dx, y) => [x + dx, y, .95], hand = (s, up) => up ? [P(s * .55 * T, sh - .3 * T), P(s * .5 * T, sh - .85 * T)] : [P(s * .5 * T * w, sh + .5 * T), P(s * .52 * T * w, sh + T)];
  const [le, lw] = hand(-1, left), [re, rw] = hand(1, right);
  const kp = [P(0, sh - .5 * T), P(-.07 * T, sh - .56 * T), P(.07 * T, sh - .56 * T), P(-.15 * T, sh - .52 * T), P(.15 * T, sh - .52 * T),
    P(-sw, sh), P(sw, sh), le, re, lw, rw, P(-.22 * T * w, hip), P(.22 * T * w, hip), P(-.24 * T * w, kn), P(.24 * T * w, kn), P(-.25 * T * w, f), P(.25 * T * w, f)];
  return { kp, conf: .9, box: [x - .6 * T, sh - .75 * T, x + .6 * T, f + .05 * T] };
}

export class Bots {
  constructor(n, rnd = Math.random) { this.rnd = rnd; this.b = Array.from({ length: n }, (_, i) => ({ i, x: 1.78 * (i + .5) / n, h: [.62, .5, .56, .46][i], jumpT: -9, squatT: -9, sideT: -9, hand: null, plan: new Set() })); }
  // want(slot) -> {act:'jump'|'squat'|'side'|'left'|'right', key} albo null
  step(t, want, both = false) {
    return this.b.map(b => {
      const w = want?.(b.i);
      if (w && !b.plan.has(w.key)) {
        b.plan.add(w.key);
        if (w.act === 'jump') b.jumpT = t; else if (w.act === 'squat') b.squatT = t; else if (w.act === 'side') b.sideT = t; else b.hand = { k: w.act, t };
      }
      const j = (t - b.jumpT) / .5, q = (t - b.squatT) / .9, s = (t - b.sideT) / .9, hump = v => v > 0 && v < 1 ? Math.min(1, Math.sin(v * Math.PI) * 1.8) : 0;
      const hu = b.hand && t - b.hand.t < .55 ? b.hand.k : null, n = () => (this.rnd() - .5) * .006;
      const p = body(b.x, b.h, { rise: j > 0 && j < 1 ? 4 * j * (1 - j) * .5 : 0, squat: hump(q), side: hump(s), left: both || hu === 'left', right: both || hu === 'right' });
      p.kp.forEach(k => { k[0] += n(); k[1] += n(); });
      return p;
    });
  }
}
export function runnerPlan(g) {
  return slot => {
    const p = g.p.get(slot); if (!p) return null;
    const o = g.obs.filter(o => o.lane === p.lane && o.kind !== 'star' && o.eta > -.1).sort((a, b) => a.eta - b.eta)[0];
    if (!o) return null;
    o.id ??= Math.random();
    if (o.kind === 'wall') {
      if (o.eta > 1.6) return null;
      const free = d => p.lane + d >= 0 && p.lane + d < 4 && !g.obs.some(q => q.lane === p.lane + d && q.kind === 'wall' && Math.abs(q.eta - o.eta) < .1);
      return { act: free(1) ? 'right' : 'left', key: slot + 'w' + o.id };
    }
    return o.eta < { low: .25, high: .4, gate: .4 }[o.kind] ? { act: { low: 'jump', high: 'squat', gate: 'side' }[o.kind], key: slot + 'a' + o.id } : null;
  };
}
export function pondPlan(g) {
  return slot => {
    const p = g.p.get(slot), b = g.stork; if (!p) return null;
    if (b.phase === 'warn') return b.t > 1.75 ? { act: 'squat', key: 's' + b.at } : null;
    if (!p.fly || p.fly.ttl > 5) return null;
    p.fly.id ??= Math.random(); const d = p.fly.leaf - p.leaf;
    if (!d) return p.fly.ttl < 4.4 || p.fly.moved ? { act: 'jump', key: 'j' + p.fly.id + Math.floor(p.fly.ttl) } : null;
    return { act: d < 0 ? 'left' : 'right', key: 'm' + p.fly.id + p.leaf };
  };
}
