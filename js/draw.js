export const W = 1280, H = 720;
export const COLORS = ['#E4483B', '#2F6FDE', '#1E9E5A', '#8A45C9'];
export const INK = '#2B2118', CREAM = '#FFF6E3';
const FONT = '"Arial Rounded MT Bold", ui-rounded, "Nunito", "Trebuchet MS", sans-serif';

export function text(c, s, x, y, size, { color = INK, align = 'left', stroke, weight = 700, max } = {}) {
  c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
  if (stroke) { c.lineJoin = 'round'; c.lineWidth = size * 0.24; c.strokeStyle = stroke; c.strokeText(s, x, y, max); }
  c.fillStyle = color; c.fillText(s, x, y, max);
}
export function rr(c, x, y, w, h, r, fill, stroke, lw = 3) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
}
export function line(c, pts, w, color) {
  c.lineWidth = w; c.strokeStyle = color; c.lineCap = c.lineJoin = 'round';
  c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke();
}
export function ellipse(c, x, y, rx, ry, fill, stroke, lw = 3) {
  c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, 7);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
}

const BONES = [[5, 7], [7, 9], [6, 8], [8, 10], [11, 13], [13, 15], [12, 14], [14, 16], [5, 6], [5, 11], [6, 12], [11, 12]];
export function skeleton(c, kp, map, color, w = 5) {
  for (const [a, b] of BONES) if (kp[a][2] > 0.35 && kp[b][2] > 0.35) line(c, [map(kp[a]), map(kp[b])], w, color);
  for (const p of kp) if (p[2] > 0.35) { const q = map(p); ellipse(c, q[0], q[1], w * 1.1, w * 1.1, '#fff', color, w * 0.5); }
}

// Pozycja neutralna w jednostkach tulowia: x od srodka bioder, y nad podloga.
const REST = { 5: [-.36, 2.6], 6: [.36, 2.6], 7: [-.5, 2.05], 8: [.5, 2.05], 9: [-.52, 1.5], 10: [.52, 1.5], 11: [-.22, 1.6], 12: [.22, 1.6], 13: [-.24, .85], 14: [.24, .85], 15: [-.25, .08], 16: [.25, .08] };

// Postac poruszajaca sie tak jak gracz (na zywo z punktow szkieletu). u = piksele na dlugosc tulowia.
export function figure(c, tr, x, floor, u, color, { alpha = 1, dizzy = false } = {}) {
  const b = tr?.g.base, kp = tr?.kp, P = {};
  const hx = kp ? (kp[11][0] + kp[12][0]) / 2 : 0;
  for (const k in REST) {
    let q = REST[k];
    if (b && kp && kp[k][2] > 0.35) q = [(kp[k][0] - hx) / b.T, 1.6 + (b.hip - kp[k][1]) / b.T];
    P[k] = [x + q[0] * u, floor - q[1] * u];
  }
  const lift = b && kp && tr.g.s.jump ? Math.max(0, tr.g.s.rise) : 0;
  c.save(); c.globalAlpha *= alpha;
  ellipse(c, x, floor + 2, u * (0.62 - lift * 0.3), u * 0.13, 'rgba(43,33,24,.28)');
  const limb = u * 0.2, skin = '#F2B98A', pants = '#3A3F55';
  for (const ids of [[11, 13, 15], [12, 14, 16]]) line(c, ids.map(i => P[i]), limb * 1.2, pants);
  for (const i of [15, 16]) ellipse(c, P[i][0], P[i][1], limb * .75, limb * .55, CREAM, INK, 2);
  c.beginPath(); [5, 6, 12, 11].forEach((i, n) => n ? c.lineTo(...P[i]) : c.moveTo(...P[i])); c.closePath();
  c.fillStyle = c.strokeStyle = color; c.lineJoin = 'round'; c.lineWidth = limb * 1.3; c.fill(); c.stroke();
  for (const ids of [[5, 7, 9], [6, 8, 10]]) { line(c, ids.map(i => P[i]), limb * .85, skin); line(c, [P[ids[0]], P[ids[1]]], limb * 1.05, color); }
  const sx = (P[5][0] + P[6][0]) / 2, sy = (P[5][1] + P[6][1]) / 2, r = u * .36, hy = sy - u * .58;
  ellipse(c, sx, hy, r, r * 1.05, skin, INK, 2.5);
  c.beginPath(); c.ellipse(sx, hy - r * .22, r * 1.04, r * .85, 0, Math.PI, 0); c.fillStyle = color; c.fill();
  if (dizzy) text(c, '× ×', sx, hy + r * .2, r * .9, { align: 'center' });
  else for (const d of [-1, 1]) ellipse(c, sx + d * r * .36, hy + r * .18, r * .11, r * .15, INK);
  c.restore();
  return hy - r;
}

// Lustrzany podglad kamery ze szkieletami. aspect = szer/wys klatki.
export function cameraView(c, src, aspect, tracks, x, y, w, h, { dim = 0, label = true } = {}) {
  const s = Math.max(w / aspect, h), ow = s * aspect, ox = x + (w - ow) / 2, oy = y + (h - s) / 2;
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, w < 500 ? 12 : 0); c.clip();
  if (src) { c.translate(2 * ox + ow, 0); c.scale(-1, 1); c.drawImage(src, ox, oy, ow, s); c.setTransform(c.__base); }
  else { c.fillStyle = '#4B5A60'; c.fillRect(x, y, w, h); }
  if (dim) { c.fillStyle = `rgba(30,24,18,${dim})`; c.fillRect(x, y, w, h); }
  const map = p => [ox + p[0] * s, oy + p[1] * s];
  for (const tr of tracks) if (tr.kp && tr.hit) {
    const col = tr.slot == null ? 'rgba(255,255,255,.65)' : COLORS[tr.slot];
    skeleton(c, tr.kp, map, col, Math.max(2, w / 200));
    if (label && tr.slot != null) { const q = map([(tr.box[0] + tr.box[2]) / 2, tr.box[1]]); text(c, 'P' + (tr.slot + 1), q[0], Math.max(y + 24, q[1] - w * .02), Math.max(13, w * .028), { align: 'center', color: '#fff', stroke: col }); }
  }
  c.restore();
  return map;
}
