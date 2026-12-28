// Stimmungsgeräusche, komplett im Gerät erzeugt (keine Dateien): Regen, Kamin, Meer, Schneewind, Nacht
let ctx, out, cur = "", nodes = [], tmr = 0, vol = .5;
const buf = (sec, fn) => { const n = ctx.sampleRate * sec, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) fn(b.getChannelData(c), n, c); return b; };
const seam = (d, n) => { const f = Math.floor(ctx.sampleRate * .5); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); } };
const brown = (d, n, g = 3.5) => { let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * g; } seam(d, n); };
const pink = (d, n, g = .11) => { let b = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b[0] = .99886 * b[0] + w * .0555179; b[1] = .99332 * b[1] + w * .0750759; b[2] = .969 * b[2] + w * .153852; b[3] = .8665 * b[3] + w * .3104856; b[4] = .55 * b[4] + w * .5329522; b[5] = -.7616 * b[5] - w * .016898; d[i] = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * .5362) * g; b[6] = w * .115926; } seam(d, n); };
const loop = (b) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = b.duration - .5; s.start(); nodes.push(s); return s; };
const filt = (type, f, q = .7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; nodes.push(x); return x; };
const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; nodes.push(g); return g; };
const lfo = (param, hz, depth) => { const o = ctx.createOscillator(), g = gain(depth); o.frequency.value = hz; o.connect(g); g.connect(param); o.start(); nodes.push(o); };
const ping = (f, d, v, type = "sine", pan = 0) => { const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .7, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); p.pan.value = pan; o.connect(g).connect(p).connect(out); o.start(); o.stop(t + d + .02); };
const every = (min, max, fn) => { const k = cur; const go = () => { if (cur !== k) return; fn(); tmr = setTimeout(go, min + Math.random() * (max - min)); }; go(); };
const MAKE = {
  rain() { const a = loop(buf(9, (d, n) => pink(d, n))); a.connect(filt("highpass", 700)).connect(filt("lowpass", 7800)).connect(gain(.85)).connect(out); const b = loop(buf(7, (d, n) => brown(d, n, 2.4))); b.connect(filt("lowpass", 320)).connect(gain(.35)).connect(out); every(60, 260, () => ping(1400 + Math.random() * 2600, .035, .02 + Math.random() * .03, "sine", Math.random() * 1.6 - .8)); },
  fire() { const a = loop(buf(8, (d, n) => brown(d, n))); const g = gain(.55); a.connect(filt("lowpass", 420)).connect(g).connect(out); lfo(g.gain, .23, .16); lfo(g.gain, .61, .08); const c = loop(buf(11, (d, n) => { d.fill(0); for (let k = 0; k < 90; k++) { let p = Math.floor(Math.random() * (n - 3000)), l = 60 + Math.random() * 900, v = Math.pow(Math.random(), 3) * .9 + .05; for (let i = 0; i < l; i++) d[p + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / (l * .16)); } })); c.connect(filt("bandpass", 2300, .5)).connect(gain(.8)).connect(out); },
  sea() { const a = loop(buf(10, (d, n) => pink(d, n))), g = gain(.32), f = filt("lowpass", 900); a.connect(f).connect(g).connect(out); lfo(g.gain, .085, .24); lfo(f.frequency, .085, 520); const b = loop(buf(8, (d, n) => brown(d, n, 2.6))); b.connect(filt("lowpass", 200)).connect(gain(.35)).connect(out); },
  wind() { const a = loop(buf(10, (d, n) => pink(d, n))), f = filt("bandpass", 420, 1.6), g = gain(.6); a.connect(f).connect(g).connect(out); lfo(f.frequency, .07, 190); lfo(f.frequency, .19, 70); lfo(g.gain, .11, .26); },
  night() { const a = loop(buf(9, (d, n) => brown(d, n, 1.6))); a.connect(filt("lowpass", 300)).connect(gain(.4)).connect(out); every(700, 1500, () => { const p = Math.random() * 1.4 - .7, f = 4100 + Math.random() * 500; for (let i = 0; i < 3; i++) setTimeout(() => cur === "night" && ping(f, .05, .012, "sine", p), i * 75); }); },
};
export const AMB = Object.keys(MAKE);
export const ambNow = () => cur;
export function ambient(name) {
  clearTimeout(tmr); cur = ""; const old = nodes; nodes = [];
  if (out) { const o = out; o.gain.linearRampToValueAtTime(0, ctx.currentTime + .5); setTimeout(() => { old.forEach((n) => { try { n.stop?.(); } catch {} n.disconnect(); }); o.disconnect(); }, 650); out = null; }
  if (!name || !MAKE[name]) return;
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.();
  out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination); out.gain.linearRampToValueAtTime(vol, ctx.currentTime + 1.2); cur = name; MAKE[name]();
}
export const ambVol = (v) => { vol = v; if (out) out.gain.linearRampToValueAtTime(v, ctx.currentTime + .15); };
export const getVol = () => vol;
// kurze freundliche Töne für den Kinderbereich
export function chime(seq = [523, 659, 784]) { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.(); const keep = out; if (!out) { out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination); } const o = out; seq.forEach((f, i) => setTimeout(() => { const s = out; out = o; ping(f, .5, .12, "triangle"); out = s; }, i * 90)); if (!keep) setTimeout(() => { if (out === o && !cur) out = null; }, seq.length * 90 + 700); } catch {} }
