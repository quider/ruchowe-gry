import { W, H, COLORS, INK, CREAM, text, rr, ellipse, cameraView } from './draw.js';
import { Tracker } from './tracker.js';
import { Runner } from './runner.js';
import { Pond } from './pond.js';
import { Bots, runnerPlan, pondPlan } from './demo.js';
import { sfx, unlock } from './sound.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const cv = $('c'), c = cv.getContext('2d'), video = $('v');
const tracker = new Tracker();
const GAMES = { runner: Runner, pond: Pond };
let state = 'setup', since = 0, game = null, gameKey = null, aspect = 16 / 9, preview = true, diag = q.has('diag'), bots = null, worker = null, busy = false, armed = false, lastBeep = 0;
let pending = new Map();        // zdarzenia gestow zebrane miedzy klatkami rysowania
const stat = { backend: '-', infer: 0, pre: 0, lat: 0, fps: 0, n: 0, t0: 0, skipped: 0 };
const now = () => performance.now() / 1000;
const go = s => { state = s; since = now(); armed = false; };

function resize() {
  const s = Math.min(innerWidth / W, innerHeight / H), d = devicePixelRatio || 1;
  cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px'; cv.width = Math.round(W * s * d); cv.height = Math.round(H * s * d);
  c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); c.__base = c.getTransform();
}
addEventListener('resize', resize); resize();

function onPeople(people, t) {
  tracker.update(people, t);
  for (const tr of tracker.tracks) if (tr.events.length && tr.slot != null) pending.set(tr.slot, [...(pending.get(tr.slot) || []), ...tr.events]);
  stat.n++; if (t - stat.t0 > 1) { stat.fps = stat.n / (t - stat.t0); stat.n = 0; stat.t0 = t; }
}
const mirror = (p, a) => ({ ...p, box: [a - p.box[2], p.box[1], a - p.box[0], p.box[3]], kp: p.kp.map(k => [a - k[0], k[1], k[2]]) });

// ---------- kamera i model ----------
const loadModel = () => new Promise((ok, no) => {
  worker = new Worker(new URL('./pose-worker.js', import.meta.url), { type: 'module' });
  worker.onerror = e => no(new Error(e.message || 'worker'));
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'ready') { stat.backend = m.backend; return ok(); }
    if (m.type === 'error') { busy = false; console.error(m.message); return m.init && no(new Error(m.message)); }
    busy = false; aspect = m.aspect;
    const e = (a, b) => a ? a * .9 + b * .1 : b;
    stat.infer = e(stat.infer, m.infer); stat.pre = e(stat.pre, m.pre); stat.lat = e(stat.lat, performance.now() - m.t);
    onPeople(m.people.map(p => mirror(p, m.aspect)), m.t / 1000);
  };
  worker.postMessage({ type: 'init', backend: q.get('backend') });
});
async function openCamera(id) {
  video.srcObject?.getTracks().forEach(t => t.stop());
  const base = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60, min: 15 } };
  video.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: id ? { ...base, deviceId: { exact: id } } : base });
  await video.play();
}
function pump() {
  video.requestVideoFrameCallback(pump);
  if (busy) { stat.skipped++; return; }       // tylko najnowsza klatka, bez kolejki
  busy = true; const t = performance.now();
  createImageBitmap(video).then(bitmap => worker.postMessage({ type: 'frame', bitmap, t }, [bitmap]), () => { busy = false; });
}
async function listCameras() {
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), cur = video.srcObject.getVideoTracks()[0].getSettings().deviceId;
  $('cam').replaceChildren(...cams.map((d, i) => new Option(d.label || 'Kamera ' + (i + 1), d.deviceId, false, d.deviceId === cur))); $('camrow').hidden = cams.length < 2;
}
const say = (s, err) => { $('status').textContent = s; $('status').className = err ? 'err' : ''; };
async function start() {
  unlock(); $('start').disabled = true;
  try { say('Czekam na zgodę na kamerę…'); await openCamera(localStorageGet('cam')).catch(e => e.name === 'NotAllowedError' ? Promise.reject(e) : openCamera()); await listCameras(); }
  catch (e) { $('start').disabled = false; return say(e.name === 'NotAllowedError' ? 'Brak zgody na kamerę. Ustawienia systemowe → Prywatność i ochrona → Kamera → włącz przeglądarkę, potem odśwież stronę.' : 'Nie mogę otworzyć kamery: ' + e.message, true); }
  try { say('Ładuję model…'); await loadModel(); }
  catch (e) { $('start').disabled = false; return say('Model nie ruszył: ' + e.message, true); }
  pump(); $('setup').hidden = true; go('lobby');
}
function localStorageGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
$('start').onclick = start;
$('cam').onchange = async e => { try { localStorage.setItem('cam', e.target.value); } catch {} await openCamera(e.target.value).catch(x => alert(x.message)); };

// ---------- przebieg gry ----------
function begin(key) {
  const slots = tracker.players.map(p => p.slot); if (!slots.length) return;
  gameKey = key; game = new GAMES[key](slots); pending.clear(); go('count'); lastBeep = 4;
}
addEventListener('keydown', e => {
  if (state === 'setup' || e.metaKey || e.ctrlKey) return;
  if (state === 'lobby' && e.key === '1') begin('runner');
  if (state === 'lobby' && e.key === '2') begin('pond');
  if (e.key === 'Escape') go('lobby');
  if (e.key === 'r' && state === 'over') begin(gameKey);
  if (e.key === 'd') diag = !diag;
  if (e.key === 'k') preview = !preview;
  if (e.key === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
});
const HOLD = 1.2, JOIN = 0.8;   // s trzymania reki: wybor gry / dolaczenie
const src = () => bots ? null : video;

function lobby(t) {
  for (const tr of tracker.tracks) {
    if (tr.slot == null && tr.g.s.holdAny > JOIN && tracker.join(tr)) { tr.lock = true; sfx.join(); }
    if (tr.slot != null && t - tr.seen > 4) tracker.leave(tr);
  }
  const map = cameraView(c, src(), aspect, tracker.tracks, 0, 0, W, H, { dim: .15 }), ps = tracker.players;
  c.fillStyle = 'rgba(43,33,24,.86)'; c.fillRect(0, 0, W, 92);
  text(c, ps.length ? 'Kolejni gracze: ręka w górę' : 'Stańcie w kadrze i podnieście rękę', W / 2, 48, 42, { align: 'center', color: CREAM });
  for (const tr of tracker.tracks) if (tr.kp && tr.hit) {
    const p = map([(tr.box[0] + tr.box[2]) / 2, tr.box[1]]), y = Math.max(150, p[1] - 60);
    if (tr.slot == null && tr.g.s.holdAny > 0) ring(p[0], y, tr.g.s.holdAny / JOIN, '#FFD23F');
    if (!tr.g.s.legs) text(c, 'Cofnij się: nie widać nóg', p[0], Math.min(520, y + 60), 26, { align: 'center', color: '#fff', stroke: '#C22F23' });
  }
  let L = 0, R = 0;
  for (const p of ps) { const s = p.g.s; if (!s.left && !s.right && !s.both) p.lock = false; if (!p.lock && p.hit) { L = Math.max(L, s.holdL); R = Math.max(R, s.holdR); } }
  card(24, 'Bieg po sali', 'lewa ręka w górze', '1', L, '#C8442F'); card(W - 484, 'Żabi staw', 'prawa ręka w górze', '2', R, '#2E8C8C');
  if (L > HOLD) begin('runner'); else if (R > HOLD) begin('pond');
}
function card(x, title, how, key, hold, col) {
  const on = tracker.players.length > 0; c.globalAlpha = on ? 1 : .55;
  rr(c, x, H - 148, 460, 124, 22, CREAM, col, 7);
  if (hold > .15) { c.save(); c.beginPath(); c.roundRect(x, H - 148, 460, 124, 22); c.clip(); c.fillStyle = col; c.globalAlpha = .35; c.fillRect(x, H - 148, 460 * Math.min(1, hold / HOLD), 124); c.restore(); }
  text(c, title, x + 28, H - 106, 40); text(c, `${how}  (klawisz ${key})`, x + 28, H - 56, 24, { color: '#6A5646' }); c.globalAlpha = 1;
}
function ring(x, y, k, col) { ellipse(c, x, y, 34, 34, 'rgba(43,33,24,.7)'); c.beginPath(); c.arc(x, y, 26, -Math.PI / 2, -Math.PI / 2 + Math.min(1, k) * Math.PI * 2); c.lineWidth = 11; c.strokeStyle = col; c.stroke(); }

function play(t, dt) {
  const ps = tracker.players.map(p => ({ slot: p.slot, s: p.g.s, events: pending.get(p.slot) || [], away: t - p.seen > 0.7 })); pending.clear();
  const allAway = ps.every(p => p.away);
  if (!allAway) game.update(dt, ps);
  for (const s of game.sounds.splice(0)) sfx[s]();
  game.draw(c, tracker.tracks);
  if (allAway) banner('Pauza: wróćcie do kadru');
  if (game.done) { sfx.end(); go('over'); }
}
function banner(s) { rr(c, W / 2 - 380, H / 2 - 60, 760, 120, 24, INK); text(c, s, W / 2, H / 2, 46, { align: 'center', color: CREAM }); }

function over(t) {
  game.draw(c, tracker.tracks); c.fillStyle = 'rgba(43,33,24,.6)'; c.fillRect(0, 0, W, H);
  const r = game.scores().sort((a, b) => b.score - a.score), h = 78, y0 = 150;
  rr(c, 290, 50, 700, 170 + r.length * h + 90, 30, CREAM); text(c, r.length > 1 ? (r[0].score === r[1].score ? 'Remis!' : `Wygrywa P${r[0].slot + 1}!`) : 'Koniec!', W / 2, 106, 54, { align: 'center' });
  r.forEach((p, i) => { rr(c, 330, y0 + i * h, 620, h - 12, 16, COLORS[p.slot]); text(c, 'P' + (p.slot + 1), 356, y0 + i * h + 34, 36, { color: '#fff' }); text(c, `${game.unit}: ${p.score}`, 924, y0 + i * h + 34, 36, { color: '#fff', align: 'right' }); });
  const y = y0 + r.length * h + 40; text(c, 'Obie ręce w górę: jeszcze raz', W / 2, y, 32, { align: 'center' }); text(c, 'Lewa ręka: menu', W / 2, y + 44, 28, { align: 'center', color: '#6A5646' });
  const idle = tracker.players.every(p => !p.g.s.both && !p.g.s.left);
  if (t - since > 1.5 && idle) armed = true;
  if (armed) for (const p of tracker.players) if (p.hit) { if (p.g.s.holdBoth > 1) return begin(gameKey); if (p.g.s.holdL > HOLD) { tracker.players.forEach(x => { x.lock = true; }); return go('lobby'); } }
}

let prev = now();
function frame() {
  requestAnimationFrame(frame);
  const t = now(), dt = Math.min(.1, t - prev); prev = t;
  if (state === 'setup') return;
  if (bots) demoStep(t);
  if (state === 'lobby') lobby(t);
  else if (state === 'count') {
    game.draw(c, tracker.tracks); pending.clear(); const n = 3 - Math.floor(t - since);
    if (n < lastBeep) { lastBeep = n; n > 0 ? sfx.tick() : sfx.go(); }
    if (n <= 0) go('play'); else text(c, String(n), W / 2, H / 2 - 40, 220, { align: 'center', color: CREAM, stroke: INK });
  } else if (state === 'play') play(t, dt);
  else if (state === 'over') over(t);
  if (preview && (state === 'play' || state === 'count')) cameraView(c, src(), aspect, tracker.tracks, W - 214, gameKey === 'runner' ? 90 : 112, 190, 107);
  if (diag) diagnostics(t);
}
function diagnostics(t) {
  const L = [`backend ${stat.backend}   poza ${stat.fps.toFixed(1)} FPS   inferencja ${stat.infer.toFixed(1)} ms   preproc ${stat.pre.toFixed(1)} ms   klatka→wynik ${stat.lat.toFixed(1)} ms   pominięte ${stat.skipped}`,
    ...tracker.tracks.map(p => { const s = p.g.s; return `${p.slot == null ? '--' : 'P' + (p.slot + 1)} #${p.id}  biodra ${s.rise.toFixed(2)}  opad ${s.drop.toFixed(2)}  szer ${s.width.toFixed(2)}  ${['jump', 'squat', 'side', 'left', 'right', 'both'].filter(k => s[k]).join(' ')}${s.ready ? '' : ' kalibracja'}${t - p.seen > .3 ? ' ZGUBIONY' : ''}`; })];
  c.fillStyle = 'rgba(0,0,0,.75)'; c.fillRect(0, 170, 1060, 16 + L.length * 24); c.font = '16px ui-monospace, Menlo, monospace'; c.textAlign = 'left'; c.fillStyle = '#B8F5C8'; L.forEach((s, i) => c.fillText(s, 12, 190 + i * 24));
}

// ---------- demo ----------
let demoT0 = 0, demoLast = 0;
function demoStep(t) {
  if (t - demoLast < 1 / 31) return; demoLast = t;
  const e = t - demoT0, plan = state === 'play' ? (gameKey === 'runner' ? runnerPlan : pondPlan)(game) : null;
  onPeople(bots.step(t, plan, state === 'lobby' && e > 1.5 && e < 3), t);
  if (state === 'lobby' && e > 4 && q.get('game')) begin(q.get('game'));
}
if (q.has('demo')) { bots = new Bots(Math.min(4, Math.max(1, +q.get('demo') || 1))); stat.backend = 'demo'; demoT0 = now(); $('setup').hidden = true; go('lobby'); }
window.__app = { get state() { return state; }, get game() { return game; }, tracker, stat };
frame();
