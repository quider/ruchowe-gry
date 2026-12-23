let ac;
export const unlock = () => { ac ??= new AudioContext(); ac.resume(); };
function tone(f0, f1, dur, type = 'triangle', vol = 0.18, at = 0) {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
export const sfx = {
  good: () => { tone(620, 660, .1); tone(930, 980, .16, 'triangle', .18, .08); },
  bad: () => tone(210, 70, .3, 'sawtooth', .14),
  move: () => tone(320, 480, .08, 'sine', .14),
  join: () => [523, 659, 784].forEach((f, i) => tone(f, f, .14, 'triangle', .18, i * .09)),
  tick: () => tone(440, 440, .1), go: () => tone(880, 880, .35),
  warn: () => [0, .18, .36].forEach(a => tone(300, 240, .14, 'square', .08, a)),
  end: () => [784, 659, 784, 1047].forEach((f, i) => tone(f, f, .2, 'triangle', .18, i * .14)),
};
