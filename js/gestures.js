// Gesty z 17 punktow COCO. Wszystkie progi sa wzgledem dlugosci tulowia gracza (T),
// dzieki czemu dziecko i dorosly maja te same reguly niezaleznie od odleglosci od kamery.
export const K = { nose: 0, lSh: 5, rSh: 6, lEl: 7, rEl: 8, lWr: 9, rWr: 10, lHip: 11, rHip: 12, lKn: 13, rKn: 14, lAn: 15, rAn: 16 };

export const TH = {
  jumpOn: 0.16, jumpOff: 0.08, ankle: 0.07,   // uniesienie bioder / kostek
  squatOn: 0.32, squatOff: 0.18, squatHip: 0.18, // opuszczenie barkow / bioder
  sideOn: 0.5, sideOff: 0.68,                 // szerokosc barkow wzgledem normalnej
  hand: 0.4, handOff: 0.2,                    // nadgarstek nad barkami: prog podniesienia / opuszczenia
  handHold: 0.1, handDrop: 0.15, handGuard: 0.35, // s: ile trzymac do zdarzenia, ile reka musi byc na dole
  stepOn: 0.6, stepStill: 0.2, stepHold: 0.2, stepDrift: 2.5, // krok w bok: dystans, strefa i czas uspokojenia, powolny dryf
  elbow: 0.1,                                 // lokiec nad barkami, gdy nadgarstka nie widac
  calib: 0.6,                                 // sekundy spokojnego stania
};

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(a[2], b[2])];
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];

export class Gestures {
  constructor() { this.reset(); }

  reset() {
    this.base = null; this.buf = []; this.lastT = null; this.offSince = null; this.jumpAt = null;
    this.up = { L: null, R: null }; this.down = { L: null, R: null }; this.fired = { L: false, R: false }; this.lastJump = -9;
    this.ax = null; this.moving = false; this.still = 0;
    this.s = { ready: false, jump: false, squat: false, side: false, left: false, right: false, both: false,
      holdL: 0, holdR: 0, holdBoth: 0, holdAny: 0, rise: 0, drop: 0, width: 1, legs: false };
  }

  // t w sekundach; zwraca liste zdarzen: jump, squat, side, left, right (reka w gorze albo krok w bok)
  update(kp, t) {
    const s = this.s, ev = [];
    const dt = this.lastT == null ? 0 : Math.min(0.2, t - this.lastT);
    this.lastT = t;
    const sh = mid(kp[K.lSh], kp[K.rSh]), hip = mid(kp[K.lHip], kp[K.rHip]), an = mid(kp[K.lAn], kp[K.rAn]);
    if (sh[2] < 0.3 || hip[2] < 0.3) return ev;   // za malo danych: trzymaj poprzedni stan
    s.legs = an[2] > 0.4;
    const m = { sh: sh[1], hip: hip[1], an: s.legs ? an[1] : null, T: Math.hypot(hip[0] - sh[0], hip[1] - sh[1]), w: Math.abs(kp[K.lSh][0] - kp[K.rSh][0]) };

    // Rece dzialaja takze w trakcie kalibracji (z biezaca dlugoscia tulowia), zeby zmiana toru nie znikala.
    if (!this.base) { this.#calibrate(m, t); if (!this.base) { this.#hands(kp, m, t, ev, m.T); this.#step((sh[0] + hip[0]) / 2, m.T, t, dt, ev); return ev; } }
    const b = this.base;
    const rise = (b.hip - m.hip) / b.T, riseSh = (b.sh - m.sh) / b.T;
    const ankleOk = m.an == null || b.an == null || (b.an - m.an) / b.T > TH.ankle;
    s.rise = rise; s.drop = -riseSh; s.width = m.w / b.w;

    // skok
    if (!s.jump && rise > TH.jumpOn && riseSh > TH.jumpOn * 0.7 && ankleOk) { s.jump = true; this.jumpAt = t; ev.push('jump'); }
    else if (s.jump && rise < TH.jumpOff) s.jump = false;
    if (s.jump) this.lastJump = t;
    // przysiad
    if (!s.squat && !s.jump && -riseSh > TH.squatOn && -rise > TH.squatHip) { s.squat = true; ev.push('squat'); }
    else if (s.squat && -riseSh < TH.squatOff) s.squat = false;
    // bokiem
    if (!s.side && s.width < TH.sideOn) { s.side = true; ev.push('side'); }
    else if (s.side && s.width > TH.sideOff) s.side = false;

    this.#hands(kp, m, t, ev, b.T);
    this.#step((sh[0] + hip[0]) / 2, b.T, t, dt, ev);

    // Linia bazowa podaza za graczem, tylko gdy stoi neutralnie. Dluzszy "gest" = gracz zmienil miejsce.
    const neutral = !s.jump && !s.squat && Math.abs(rise) < 0.14 && Math.abs(riseSh) < 0.2;
    if (neutral) {
      this.offSince = null;
      const a = 1 - Math.exp(-dt / 1.2);
      b.sh += (m.sh - b.sh) * a; b.hip += (m.hip - b.hip) * a; b.T += (m.T - b.T) * a;
      if (m.an != null) b.an = b.an == null ? m.an : b.an + (m.an - b.an) * a;
      if (!s.side) b.w += (Math.max(m.w, 0.45 * b.T) - b.w) * (m.w > b.w ? a : a * 0.4);
    } else {
      this.offSince ??= t;
      const limit = s.jump ? 1.3 : 4;
      if (t - this.offSince > limit) { this.base = null; this.buf = []; s.jump = s.squat = s.side = false; this.offSince = null; }
    }
    return ev;
  }

  #calibrate(m, t) {
    this.buf.push({ ...m, t });
    this.buf = this.buf.filter(x => t - x.t <= TH.calib + 0.1);
    if (t - this.buf[0].t < TH.calib || this.buf.length < 6) return;
    const T = med(this.buf.map(x => x.T)), hips = this.buf.map(x => x.hip);
    if (Math.max(...hips) - Math.min(...hips) > 0.12 * T) return;
    const ans = this.buf.filter(x => x.an != null).map(x => x.an);
    this.base = { sh: med(this.buf.map(x => x.sh)), hip: med(hips), T, w: Math.max(0.45 * T, med(this.buf.map(x => x.w))), an: ans.length ? med(ans) : null };
    this.s.ready = true;
  }

  // Krok albo skok w bok = jedna zmiana toru. Kotwica (ax) to miejsce, w ktorym gracz ostatnio stal;
  // po zdarzeniu podaza za graczem, az ten sie zatrzyma, wiec dlugi skok nie liczy sie podwojnie.
  #step(x, T, t, dt, ev) {
    if (this.ax == null) { this.ax = x; return; }
    const d = (x - this.ax) / T;
    if (this.moving) {
      if (Math.abs(d) > TH.stepStill) { this.ax = x; this.still = t; }
      else if (t - this.still >= TH.stepHold) this.moving = false;
    } else if (Math.abs(d) > TH.stepOn) { ev.push(d < 0 ? 'left' : 'right'); this.moving = true; this.ax = x; this.still = t; }
    else this.ax += (x - this.ax) * (1 - Math.exp(-dt / TH.stepDrift));   // powolne przesuwanie sie to nie krok
  }

  #hands(kp, m, t, ev, T) {
    const s = this.s;
    // Reka jest "w gorze" z histereza, a opada dopiero po handDrop sekund na dole. Pojedyncza klatka
    // z niepewnym albo przeskakujacym nadgarstkiem nie konczy gestu, wiec nie robi drugiej zmiany toru.
    const side = (k, wr, el) => {
      const w = kp[wr], e = kp[el], on = this.up[k] != null;
      let up = null;                                             // null = nie wiadomo
      if (w[2] > 0.3) up = (m.sh - w[1]) / T > (on ? TH.handOff : TH.hand);
      else if (e[2] > 0.3) up = (m.sh - e[1]) / T > TH.elbow ? true : null;   // dlon poza kadrem, lokiec wysoko
      if (up) { this.up[k] ??= t; this.down[k] = null; }
      else if (on) { this.down[k] ??= t; if (t - this.down[k] >= TH.handDrop) this.up[k] = this.down[k] = null; }
      return this.up[k] != null;
    };
    const L = side('L', K.lWr, K.lEl), R = side('R', K.rWr, K.rEl);
    s.both = L && R; s.left = L && !R; s.right = R && !L;
    const since = v => (v == null ? 0 : t - v);
    s.holdBoth = s.both ? Math.min(since(this.up.L), since(this.up.R)) : 0;
    s.holdL = s.left ? since(this.up.L) : 0;
    s.holdR = s.right ? since(this.up.R) : 0;
    s.holdAny = Math.max(since(this.up.L), since(this.up.R));   // dowolna reka: dolaczanie do gry
    // Przy skoku rece same leca w gore, wiec wtedy nie zmieniaja toru.
    const guard = t - this.lastJump < TH.handGuard;
    for (const [k, up, name] of [['L', L, 'left'], ['R', R, 'right']]) {
      if (!up) this.fired[k] = false;
      else if (s.both) this.fired[k] = true;
      else if (!guard && !this.fired[k] && since(this.up[k]) >= TH.handHold) { this.fired[k] = true; ev.push(name); }
    }
  }
}
