// Dekodowanie wyjscia YOLO11n-pose [1, 56, N]: cx, cy, w, h, conf, 17 x (x, y, conf)
export const IN_W = 640, IN_H = 384;

export function letterbox(w, h) {
  const s = Math.min(IN_W / w, IN_H / h);
  return { s, dx: (IN_W - w * s) / 2, dy: (IN_H - h * s) / 2 };
}

const iou = (a, b) => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  const i = w * h;
  return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i);
};

// Wynik w jednostkach "wysokosc klatki = 1", zeby geometria nie zalezala od rozdzielczosci.
export function decode(d, n, lb, frameH, minConf = 0.4, maxIou = 0.6, maxDet = 8) {
  const cand = [];
  for (let i = 0; i < n; i++) if (d[4 * n + i] > minConf) cand.push(i);
  cand.sort((a, b) => d[4 * n + b] - d[4 * n + a]);
  const X = v => (v - lb.dx) / lb.s / frameH, Y = v => (v - lb.dy) / lb.s / frameH;
  const out = [];
  for (const i of cand) {
    const cx = d[i], cy = d[n + i], w = d[2 * n + i] / 2, h = d[3 * n + i] / 2;
    const box = [X(cx - w), Y(cy - h), X(cx + w), Y(cy + h)];
    if (out.some(o => iou(o.box, box) > maxIou)) continue;
    const kp = [];
    for (let k = 0; k < 17; k++) {
      const r = (5 + 3 * k) * n + i;
      kp.push([X(d[r]), Y(d[r + n]), d[r + 2 * n]]);
    }
    out.push({ box, conf: d[4 * n + i], kp });
    if (out.length >= maxDet) break;
  }
  return out;
}
