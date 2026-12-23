import test from 'node:test';
import assert from 'node:assert/strict';
import { Gestures } from '../js/gestures.js';
import { Tracker } from '../js/tracker.js';
import { Runner } from '../js/runner.js';
import { Pond } from '../js/pond.js';
import { body, Bots, runnerPlan, pondPlan } from '../js/demo.js';

const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// odtwarza ruch pose(t) przy 30 FPS z szumem i zwraca zdarzenia
function run(pose, secs, { h = .55, fps = 30, noise = .006, seed = 1 } = {}) {
  const g = new Gestures(), r = rng(seed), ev = [];
  for (let i = 0; i < secs * fps; i++) { const t = i / fps, a = pose(t), k = body(a.x ?? .9, a.h ?? h, a).kp.map(p => [p[0] + (r() - .5) * noise, p[1] + (r() - .5) * noise, p[2]]); for (const e of g.update(k, t)) ev.push(e); }
  return { ev, g };
}
const at = (t, a, d) => t > a && t < a + d, arc = (t, a, d, hi) => at(t, a, d) ? 4 * hi * ((t - a) / d) * (1 - (t - a) / d) : 0;

test('stanie z szumem nie daje gestow', () => { for (let s = 0; s < 20; s++) assert.deepEqual(run(() => ({}), 10, { seed: s }).ev, []); });
test('kazdy podskok liczony raz, dziecko i dorosly', () => { for (const h of [.3, .5, .8]) assert.deepEqual(run(t => ({ rise: arc(t, 2, .5, .4) + arc(t, 3.5, .5, .4) }), 5, { h }).ev, ['jump', 'jump']); });
test('rece w gorze podczas skoku nie zmieniaja toru', () => assert.deepEqual(run(t => ({ rise: arc(t, 2, .5, .4), left: at(t, 2.15, .5), right: at(t, 2.2, .3) }), 4).ev, ['jump']));
test('przysiad i wstanie to nie skok', () => assert.deepEqual(run(t => ({ squat: Math.min(1, 3 * arc(t, 2, 1.2, 1)) }), 5).ev, ['squat']));
test('obrot bokiem', () => assert.deepEqual(run(t => ({ side: at(t, 2, 1) ? 1 : 0 }), 5).ev, ['side']));
test('reka: jedno zdarzenie na podniesienie, obie = brak', () => { assert.deepEqual(run(t => ({ left: at(t, 2, 1), right: at(t, 4, .5) }), 6).ev, ['left', 'right']); assert.deepEqual(run(t => ({ left: at(t, 2, 1), right: at(t, 2.05, 1) }), 4).ev, []); });
test('podchodzenie do kamery nie jest gestem', () => assert.deepEqual(run(t => { const k = Math.min(1, Math.max(0, (t - 2) / 3)); return { h: .5 + .12 * k, foot: .85 + .08 * k }; }, 8).ev, []));

test('tracker: widz nie zajmuje miejsca, gracz wraca na swoj slot', () => {
  const tr = new Tracker(); let t = 0; const step = (p, n) => { for (let i = 0; i < n; i++) tr.update(p, t += 1 / 30); };
  step([body(.4, .5), body(1.3, .5)], 30); tr.join(tr.tracks.find(x => x.c[0] < .9)); const id = tr.players[0].id;
  step([body(1.3, .5)], 60); assert.equal(tr.players.length, 1);
  step([body(.55, .5), body(1.3, .5)], 5); assert.equal(tr.players[0].id, id); assert.ok(tr.players[0].hit && tr.players[0].c[0] < .7); assert.equal(tr.tracks.filter(x => x.slot != null).length, 1);
});

function sim(Game, plan, n, seed, idle) {
  const r = rng(seed), bots = new Bots(n, r), tr = new Tracker(); let t = 0;
  for (; t < 1; t += 1 / 30) tr.update(bots.step(t), t);
  [...tr.tracks].sort((a, b) => a.c[0] - b.c[0]).forEach(x => tr.join(x));
  const g = new Game(tr.players.map(p => p.slot), r);
  while (!g.done) { t += 1 / 30; tr.update(bots.step(t, idle ? null : plan(g)), t); g.update(1 / 30, tr.players.map(p => ({ slot: p.slot, s: p.g.s, events: p.events, away: false }))); }
  return g;
}
test('Bieg po sali: dobry gracz przechodzi bez kolizji, bierny traci zycia', () => {
  for (let s = 1; s <= 15; s++) { const g = sim(Runner, runnerPlan, 1 + s % 4, s); for (const p of g.p.values()) { assert.ok(p.hits === 0, `seed ${s} P${p.slot + 1} kolizje ${p.hits}`); assert.ok(p.score > 150); } }
  for (const p of sim(Runner, runnerPlan, 2, 5, true).p.values()) assert.ok(p.hits > 5);
});
test('Zabi staw: aktywny gracz lapie muchy, bierny ma 0', () => {
  for (let s = 1; s <= 10; s++) for (const p of sim(Pond, pondPlan, 1 + s % 4, s).p.values()) assert.ok(p.score >= 12, `seed ${s}: ${p.score}`);
  for (const p of sim(Pond, pondPlan, 2, 5, true).p.values()) assert.equal(p.score, 0);
});

// ---- dwoch graczy przy niedoskonalym modelu ----
const jit = (p, r, n = .006) => ({ ...p, kp: p.kp.map(k => [k[0] + (r() - .5) * n, k[1] + (r() - .5) * n, k[2]]) });
function duo(seed) {
  const r = rng(seed), tr = new Tracker(), ev = [[], []]; let t = 0;
  const step = (f, n) => { for (let i = 0; i < n; i++) { t += 1 / 30; tr.update(f(), t); for (const p of tr.players) ev[p.slot].push(...p.events); } };
  const two = (a = {}, b = {}, x = .5) => [jit(body(x, .55, a), r), jit(body(1.2, .55, b), r)];
  step(() => two(), 30); [...tr.tracks].sort((a, b) => a.c[0] - b.c[0]).forEach(x => tr.join(x));
  return { r, tr, ev, step, two, now: () => t };
}
test('tracker: podwojne wykrycie tej samej osoby nie zabiera graczowi gestow', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { r, tr, ev, step, two } = duo(seed);
    const dup = () => { const d = jit(body(.5, .55), r, .02); d.conf = .5; d.box = [d.box[0], d.box[1] - .15, d.box[2], d.box[3]]; return d; };
    step(() => [...two(), dup()], 20);
    for (let k = 0; k < 5; k++) { step(() => [...two({ left: 1 }), ...(r() < .5 ? [dup()] : [])], 12); step(() => two(), 15); }
    assert.deepEqual(ev, [Array(5).fill('left'), []], `seed ${seed}`);
    assert.equal(tr.tracks.length, 2);
  }
});
test('tracker: gracz po naglym przesunieciu zostaje na swoim slocie, widz nie jest przejmowany', () => {
  const { tr, step, two, now } = duo(3);
  step(() => two({}, {}, .75), 30);
  assert.ok(tr.players.every(p => now() - p.seen < .05)); assert.equal(tr.tracks.length, 2);
  const a = duo(4); a.step(() => [...a.two(), body(.85, .55)], 30);          // widz stoi miedzy graczami
  a.step(() => [body(.85, .55), a.two()[1]], 60);                             // P1 wychodzi z kadru
  assert.ok(a.now() - a.tr.players[0].seen > 1.9);
});
test('reka: migajacy nadgarstek to jedna zmiana toru, dlon poza kadrem liczy sie po lokciu', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = rng(seed), g = new Gestures(), ev = [];
    for (let i = 0; i < 150; i++) { const t = i / 30, up = t > 2 && t < 3.2, p = jit(body(.9, .55, { left: up }), r); if (up && r() < .15) p.kp[9][2] = .1; ev.push(...g.update(p.kp, t)); }
    assert.deepEqual(ev, ['left'], `seed ${seed}`);
  }
  const g = new Gestures(), ev = [];
  for (let i = 0; i < 120; i++) { const t = i / 30, p = body(.9, .55, { right: t > 2 && t < 3 }); p.kp[10][2] = t > 2 && t < 3 ? .05 : .95; ev.push(...g.update(p.kp, t)); }
  assert.deepEqual(ev, ['right']);
});
test('lobby: dolacza tylko ten, kto podniosl reke (jedna wystarczy)', () => {
  const tr = new Tracker(); let t = 0;
  const step = (p, n) => { for (let i = 0; i < n; i++) { tr.update(p, t += 1 / 30); for (const x of tr.tracks) if (x.slot == null && x.g.s.holdAny > .8) tr.join(x); } };
  step([body(.4, .55), body(1.2, .5)], 120); assert.equal(tr.players.length, 0);
  step([body(.4, .55), body(1.2, .5, { right: 1 })], 20); assert.equal(tr.players.length, 0);
  step([body(.4, .55), body(1.2, .5, { right: 1 })], 10); assert.deepEqual(tr.players.map(p => p.c[0] > .8), [true]);
  step([body(.4, .55, { left: 1, right: 1 }), body(1.2, .5)], 30); assert.equal(tr.players.length, 2);
});
test('krok w bok: jeden skok = jedna zmiana toru, kolysanie i powolny dryf nic nie robia', () => {
  const T = .55 * .3, ease = (t, a, d) => Math.min(1, Math.max(0, (t - a) / d));
  for (let seed = 1; seed <= 10; seed++) {
    // skok w prawo o 1.3 T z uniesieniem, powrot krokiem w lewo
    assert.deepEqual(run(t => ({ x: .9 + 1.3 * T * (ease(t, 2, .35) - ease(t, 4, .5)), rise: arc(t, 2, .35, .12) }), 6, { seed }).ev, ['right', 'left'], `seed ${seed}`);
    assert.deepEqual(run(t => ({ x: .9 + .25 * T * Math.sin(t * 4) }), 8, { seed }).ev, []);
    assert.deepEqual(run(t => ({ x: .9 + 1.5 * T * ease(t, 1, 12) }), 14, { seed }).ev, []);
    assert.deepEqual(run(t => ({ x: .9 - 1.2 * T * (ease(t, 2, .3) + ease(t, 3, .3)) }), 5, { seed }).ev, ['left', 'left']);
  }
});
