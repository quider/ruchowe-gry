// Przypisanie wykrytych osob do stalych graczy. Slot (P1..P4) dostaje tylko ten, kto dolaczyl gestem
// (podniesiona reka), reszta osob w kadrze jest ignorowana przez gry.
import { Gestures } from './gestures.js';

const center = kp => [(kp[5][0] + kp[6][0] + kp[11][0] + kp[12][0]) / 4, (kp[5][1] + kp[6][1] + kp[11][1] + kp[12][1]) / 4];
export const MAX_PLAYERS = 4;
const DUP = 0.15;   // srodki tulowi blizej niz 15% wzrostu = ta sama osoba

export class Tracker {
  tracks = []; #id = 1;

  update(people, t) {
    // Model potrafi zwrocic te sama osobe dwa razy (np. ramka z rekami w gorze i bez). Zostaje pewniejsze wykrycie.
    const dets = [];
    for (const p of [...people].sort((x, y) => y.conf - x.conf)) {
      const h = p.box[3] - p.box[1], c = center(p.kp);
      if (h <= 0.18) continue;
      if (dets.some(o => Math.hypot(o.c[0] - c[0], o.c[1] - c[1]) < DUP * Math.min(h, o.h))) continue;
      dets.push({ ...p, c, h, used: false });
    }
    for (const tr of this.tracks) { tr.hit = false; tr.events = []; }
    const dist = (tr, d) => Math.hypot(d.c[0] - tr.c[0], d.c[1] - tr.c[1]) / Math.max(0.12, tr.box[3] - tr.box[1]);
    const match = (tracks, gate, ok = () => true) => {
      const pairs = [];
      for (const tr of tracks) for (const d of dets) {
        if (d.used) continue;
        const k = dist(tr, d);
        if (k < gate(tr) && ok(tr, d)) pairs.push([k, tr, d]);
      }
      pairs.sort((a, b) => a[0] - b[0]);
      for (const [, tr, d] of pairs) if (!tr.hit && !d.used) { tr.hit = d.used = true; this.#apply(tr, d, t); }
    };
    const watchers = this.tracks.filter(tr => tr.slot == null), was = new Map(watchers.map(tr => [tr, tr.seen]));
    // Najpierw gracze: wykrycie nalezy do gracza, a nie do przypadkowej nowej sciezki obok niego.
    // Zgubiony gracz moze wrocic nieco dalej, ale nie przejmuje widza, ktory stal tam juz wczesniej
    // (wykrycie blizsze widzowi widzianemu przed zgubieniem gracza zostaje przy widzu).
    match(this.tracks.filter(tr => tr.slot != null), tr => Math.min(1.8, 0.6 + (t - tr.seen) * 1.2), (tr, d) =>
      !watchers.some(w => w.born < tr.seen && t - was.get(w) < 0.25 && dist(w, d) < dist(tr, d)));
    match(watchers, tr => Math.min(1.8, 0.35 + (t - tr.seen) * 0.9));
    for (const d of dets) if (!d.used) {
      const tr = { id: this.#id++, slot: null, g: new Gestures(), kp: null, seen: t, born: t, events: [], hit: true };
      this.tracks.push(tr); this.#apply(tr, d, t);
    }
    this.tracks = this.tracks.filter(tr => tr.slot != null || t - tr.seen < 0.8);
  }

  #apply(tr, d, t) {
    if (t - tr.seen > 1.2) tr.g.reset();
    tr.kp = tr.kp && t - tr.seen < 0.3
      ? d.kp.map((p, i) => [tr.kp[i][0] + (p[0] - tr.kp[i][0]) * 0.65, tr.kp[i][1] + (p[1] - tr.kp[i][1]) * 0.65, p[2]])
      : d.kp;
    tr.box = d.box; tr.c = d.c; tr.seen = t;
    tr.events = tr.g.update(d.kp, t);
  }

  get players() { return this.tracks.filter(t => t.slot != null).sort((a, b) => a.slot - b.slot); }
  join(tr) {
    const used = new Set(this.players.map(p => p.slot));
    for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) { tr.slot = i; return true; }
    return false;
  }
  leave(tr) { tr.slot = null; }
}
