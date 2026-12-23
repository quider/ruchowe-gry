// Inferencja poza watkiem gry. Glowny watek wysyla nowa klatke dopiero, gdy worker jest wolny,
// wiec nigdy nie ma kolejki starych klatek.
import * as ort from '../vendor/ort.webgpu.min.mjs';
import { IN_W, IN_H, letterbox, decode } from './decode.js';

const cv = new OffscreenCanvas(IN_W, IN_H);
const cx = cv.getContext('2d', { willReadFrequently: true });
const input = new Float32Array(3 * IN_W * IN_H);
let session;

async function init(want) {
  ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(6, navigator.hardwareConcurrency || 4) : 1;
  const model = new URL('../models/yolo11n-pose.onnx', import.meta.url).href;
  const order = want ? [want] : ['webgpu', 'wasm'];
  let err;
  for (const ep of order) {
    try {
      if (ep === 'webgpu' && !(await navigator.gpu?.requestAdapter())) throw new Error('brak WebGPU');
      session = await ort.InferenceSession.create(model, { executionProviders: [ep], graphOptimizationLevel: 'all' });
      await infer(); // rozgrzewka: kompilacja shaderow
      return ep;
    } catch (e) { err = e; session = null; console.warn('backend', ep, e); }
  }
  throw err;
}

async function infer() {
  const t = new ort.Tensor('float32', input, [1, 3, IN_H, IN_W]);
  const r = (await session.run({ [session.inputNames[0]]: t }))[session.outputNames[0]];
  const data = r.location === 'cpu' ? r.data : await r.getData();
  return { data, n: r.dims[2] };
}

onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') return postMessage({ type: 'ready', backend: await init(m.backend) });
    const { bitmap, t } = m, w = bitmap.width, h = bitmap.height, lb = letterbox(w, h);
    const t0 = performance.now();
    cx.fillStyle = 'rgb(114,114,114)';
    cx.fillRect(0, 0, IN_W, IN_H);
    cx.drawImage(bitmap, lb.dx, lb.dy, w * lb.s, h * lb.s);
    bitmap.close();
    const px = cx.getImageData(0, 0, IN_W, IN_H).data, A = IN_W * IN_H;
    for (let i = 0, j = 0; i < A; i++, j += 4) {
      input[i] = px[j] / 255; input[A + i] = px[j + 1] / 255; input[2 * A + i] = px[j + 2] / 255;
    }
    const t1 = performance.now();
    const { data, n } = await infer();
    const t2 = performance.now();
    const people = decode(data, n, lb, h);
    postMessage({ type: 'pose', t, aspect: w / h, people, pre: t1 - t0, infer: t2 - t1 });
  } catch (e) { postMessage({ type: 'error', init: m.type === 'init', message: String(e?.message || e) }); }
};
