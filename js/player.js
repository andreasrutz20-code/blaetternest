// Hörbuch-Player: Datei oder Gerätestimme, satzgenau, Schlaf-Timer, Sperrbildschirm-Steuerung
import { S, save, addTime } from "./store.js";
import { byId, getBook, bookLang, L, audioUrl, mins, hasAudio, coverUrl } from "./lib.js";
import { audioSrc, dlState } from "./offline.js";
import { $, ic, esc, cover, sheet, closeSheet, toast, fmtT } from "./ui.js";
import { t, TAG } from "./i18n.js";
import { AMB, ambient, ambNow, ambVol, getVol } from "./ambient.js";
export const P = { id: "", lang: "", ch: 0, s: 0, d: null, on: false, dev: false, sleep: null, open: false, stopAt: null };
const au = new Audio(); au.preload = "auto"; au.preservesPitch = true;
const subs = new Set(); export const onPlayer = (f) => (subs.add(f), () => subs.delete(f)); const emit = (e) => { draw(e); subs.forEach((f) => f(e)); };
const C = () => P.d?.chapters[P.ch];
export const sentences = (c) => c._s ||= c.p.flatMap((x) => Array.isArray(x) ? x : x.s || []);
export const plain = (x) => x.replace(/_/g, "").replace(/·/g, "");
let tok = 0, lastT = 0, want = null, voices = [], cur = "", ld = 0, busy = false, free = false;
// iPhone: Der Ton darf nur starten, wenn der Player direkt beim Antippen einmal angesprochen wurde
const SIL = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
const unlock = () => { if (free) return; free = true; if (au.getAttribute("src")) return; au.src = SIL; au.play().catch(() => {}); };
const V = () => { voices = window.speechSynthesis?.getVoices() || []; }; V(); if (window.speechSynthesis) speechSynthesis.onvoiceschanged = V;
const pick = (l) => { const c = voices.filter((v) => v.lang.toLowerCase().startsWith(l)); return c.find((v) => /natural|neural|premium|enhanced|siri/i.test(v.name)) || c.find((v) => v.localService) || c[0]; };
export const canDevice = (l) => !!window.speechSynthesis && (voices.length === 0 || !!pick(l));
const devOk = (b, l) => (b.own || S.audio.dev) && canDevice(l); // Handy-Stimme nur auf Wunsch (klingt künstlich)
export const canListen = (b, l) => hasAudio(b, l) || devOk(b, l);

export async function playBook(id, { lang, ch, s, ui = true, stopAt = null } = {}) {
  unlock(); const b = byId(id); lang = lang || bookLang(b); const pos = S.pos[id];
  let d; try { d = await getBook(id, lang); } catch { return toast(t("offline")); }
  const nc = Math.min(d.chapters.length - 1, ch ?? pos?.ch ?? 0), ns = s ?? (ch === undefined || ch === pos?.ch ? pos?.s : 0) ?? 0;
  stopDev(); P.id = id; P.lang = lang; P.d = d; P.stopAt = stopAt; if (S.done[id] && ch === undefined) { delete S.done[id]; }
  start(nc, ns, true); if (ui) openPlayer();
}
function start(ch, s = 0, play = P.on) {
  P.ch = ch; const c = C(); P.s = Math.min(s, Math.max(0, sentences(c).length - 1)); P.dev = !c.a; meta();
  if (P.dev && !devOk(byId(P.id), P.lang)) { stopDev(); au.pause(); P.on = false; emit("state"); return play && toast(t("chSoon")); }
  if (P.dev) { au.pause(); if (play) { if (!canDevice(P.lang)) { P.on = false; emit("state"); return toast(t("noVoice")); } P.on = true; speak(); } emit("state"); return; }
  stopDev(); want = P.s > 0 ? c.a.s[P.s] : 0; const u = audioUrl(P.id, P.lang, P.ch) + "?h=" + (L(byId(P.id), P.lang).ch[P.ch].k || ""); lastT = want;
  const go = (src) => { busy = false; au.src = src; au.load(); au.playbackRate = au.defaultPlaybackRate = S.audio.rate; if (P.on) resume(); };
  if (cur !== u) { cur = u; const my = ++ld; if (dlState(byId(P.id), P.lang)?.a) { busy = true; if (play) P.on = true; audioSrc(P.id, P.lang, P.ch).then((x) => my === ld && P.d && go(x || u)); } else { if (play) P.on = true; go(u); } }
  else { if (!busy && au.readyState > 0) { au.currentTime = want; want = null; } au.playbackRate = au.defaultPlaybackRate = S.audio.rate; if (play) resume(); } emit("state");
}
export function resume() { if (!P.d) return; P.on = true; if (P.dev) speak(); else if (busy) return emit("state"); else au.play().catch((e) => { if (e.name !== "AbortError") { P.on = false; emit("state"); toast(t(navigator.onLine ? "playErr" : "offline")); } }); emit("state"); }
export function pause() { P.on = false; if (P.dev) stopDev(); else au.pause(); emit("state"); save(); }
export const toggle = () => P.on ? pause() : resume();
export function stop() { pause(); P.id = ""; P.d = null; P.sleep = null; ld++; busy = false; cur = ""; au.removeAttribute("src"); emit("stop"); closePlayer(); }
export function seekS(s) { const c = C(); if (!c) return; s = Math.max(0, Math.min(s, sentences(c).length - 1)); P.s = s; if (P.dev) { stopDev(); if (P.on) speak(); } else { au.currentTime = c.a.s[s]; lastT = au.currentTime; } track(); emit("s"); }
export function skip(sec) { const c = C(); if (!c) return; if (P.dev) return seekS(P.s + (sec > 0 ? 2 : -2)); const x = au.currentTime + sec; if (x >= (au.duration || c.a.d) - .5) return chapter(1); au.currentTime = Math.max(0, x); lastT = au.currentTime; tick(true); }
export function chapter(n) { const k = P.ch + n; if (n < 0 && time() > 4 && !P.dev) { au.currentTime = 0; lastT = 0; return tick(true); } if (k >= 0 && k < P.d.chapters.length) start(k, 0); }
export const toChapter = (i, s = 0) => start(i, s, true);
export const time = () => P.dev ? 0 : au.currentTime || 0;
export const dur = () => P.dev ? 0 : C()?.a?.d || au.duration || 0;
export function rate(r) { S.audio.rate = r; au.playbackRate = au.defaultPlaybackRate = r; save(); if (P.dev && P.on) { stopDev(); speak(); } emit("rate"); }
function track() { const c = C(); if (!c || P.stopAt) return; const n = sentences(c).length; S.pos[P.id] = { ch: P.ch, s: P.s, pct: (c.w0 + c.w * (P.s / Math.max(1, n))) / P.d.tot * 100, t: Date.now(), l: P.lang }; if (!S.shelf[P.id] || S.shelf[P.id] === "want") S.shelf[P.id] = "reading"; save(); }
function tick(force) { const c = C(); if (!c?.a) return; const x = au.currentTime, a = c.a.s; if (x > lastT && x - lastT < 2) addTime((x - lastT) / S.audio.rate, "heard"); lastT = x; let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; a[m] <= x + .06 ? lo = m : hi = m - 1; } if (lo !== P.s || force) { P.s = lo; if (P.stopAt && lo >= P.stopAt[1]) { const e = P.stopAt[0]; pause(); return emit("part:" + e); } track(); emit("s"); } emit("t"); }
au.addEventListener("timeupdate", () => tick()); au.addEventListener("loadedmetadata", () => { if (!cur) return; if (want !== null) { au.currentTime = want; want = null; } au.playbackRate = S.audio.rate; });
au.addEventListener("ended", () => P.d && cur && done()); au.addEventListener("pause", () => { if (P.on && !P.dev && !au.ended && !au.seeking && au.readyState > 2) { P.on = false; emit("state"); } }); au.addEventListener("play", () => { if (!P.d || !cur) return; if (!P.on) { P.on = true; emit("state"); } au.playbackRate = S.audio.rate; });
au.addEventListener("error", () => { if (P.id && au.getAttribute("src")) { P.on = false; emit("state"); toast(t(navigator.onLine ? "playErr" : "offline")); } });
function done() {
  const f = S.chDone[P.id] ||= []; if (!f.includes(P.ch)) f.push(P.ch); emit("ch:" + P.ch);
  if (P.sleep?.end) { P.sleep = null; P.on = false; if (P.ch + 1 < P.d.chapters.length) start(P.ch + 1, 0, false); return emit("sleep"); }
  if (byId(P.id).type === "nights" || byId(P.id).type === "quest") { P.on = false; return emit("end1"); }
  if (P.ch + 1 < P.d.chapters.length) start(P.ch + 1, 0, true); else { P.on = false; S.done[P.id] = Date.now(); S.shelf[P.id] = "done"; save(); emit("end"); }
}
function stopDev() { tok++; window.speechSynthesis?.cancel(); }
function speak() { const c = C(), all = sentences(c), my = ++tok; if (P.s >= all.length) return done(); const u = new SpeechSynthesisUtterance(plain(all[P.s])); u.lang = TAG[P.lang] || P.lang; u.voice = pick(P.lang) || null; u.rate = S.audio.rate; const t0 = Date.now(); u.onend = () => { if (my !== tok || !P.on) return; addTime((Date.now() - t0) / 1000, "heard"); P.s++; if (P.stopAt && P.s >= P.stopAt[1]) { const e = P.stopAt[0]; P.on = false; return emit("part:" + e); } if (P.s >= all.length) return done(); track(); emit("s"); speak(); }; u.onerror = (e) => { if (my === tok && e.error !== "canceled" && e.error !== "interrupted") { P.on = false; emit("state"); } }; speechSynthesis.speak(u); }
// Schlaf-Timer
export function sleep(m) { P.sleep = m === 0 ? null : m === "end" ? { end: true } : { until: Date.now() + m * 6e4 }; emit("sleepset"); }
setInterval(() => { if (P.sleep?.until) { const r = P.sleep.until - Date.now(); if (r <= 0) { P.sleep = null; pause(); ambient(""); au.volume = 1; emit("sleep"); } else { if (r < 12000) au.volume = Math.max(.05, r / 12000); emit("t"); } } }, 1000);
function meta() { if (!("mediaSession" in navigator) || !window.MediaMetadata) return; const b = byId(P.id), x = L(b, P.lang), ms = navigator.mediaSession; ms.metadata = new MediaMetadata({ title: C().t, artist: x.title, album: "Blätternest", artwork: b.own ? [] : [{ src: new URL(coverUrl(b, P.lang), location.href).href, sizes: "600x900", type: "image/webp" }] }); const H = { play: resume, pause, seekbackward: () => skip(-15), seekforward: () => skip(15), previoustrack: () => chapter(-1), nexttrack: () => chapter(1), seekto: (e) => { au.currentTime = e.seekTime; lastT = e.seekTime; tick(true); } }; for (const k in H) try { ms.setActionHandler(k, H[k]); } catch {} }

// --- Oberfläche ---
const left = () => { const c = C(); return P.dev ? mins(c.w * (1 - P.s / Math.max(1, sentences(c).length)), byId(P.id)) + " min" : "−" + fmtT((dur() - time()) / S.audio.rate); };
const sleepTxt = () => !P.sleep ? t("sleepT") : P.sleep.end ? t("sleepEnd") : fmtT((P.sleep.until - Date.now()) / 1000);
function draw(e) {
  const m = $("#mini"), b = P.id && byId(P.id); if (!b) { m.className = ""; m.innerHTML = ""; document.body.classList.remove("has-mini"); return; }
  const kid = b.area === "kids" && P.stopAt; document.body.classList.toggle("has-mini", !kid); if (kid) { m.className = ""; return; }
  if (!m.firstChild || m.dataset.k !== P.id + P.lang) { m.dataset.k = P.id + P.lang; m.innerHTML = `<button class="mini-open" data-pl="open">${cover(b, "xs", P.lang)}<span><b></b><small></small></span></button><button class="rnd" data-pl="toggle"></button><button class="mini-x" data-pl="stop" aria-label="${t("close")}">${ic("close")}</button><i class="mini-bar"></i>`; }
  m.className = "on"; const x = L(b, P.lang), c = C(), tg = $("[data-pl=toggle]", m); $("b", m).textContent = x.title; $("small", m).textContent = c.t; if (tg.dataset.on !== String(P.on)) { tg.dataset.on = P.on; tg.innerHTML = ic(P.on ? "pause" : "play"); tg.setAttribute("aria-label", t(P.on ? "pause" : "play")); }
  const n = sentences(c).length, k = P.dev ? P.s / n : time() / (dur() || 1); $(".mini-bar", m).style.transform = `scaleX(${k})`;
  if (!P.open) return; const h = $("#player"); if (e === "state" || e === "rate" || !h.firstChild || h.dataset.k !== P.id + P.ch + P.lang) return drawFull(h, b, x, c);
  if (e === "s") line(h, c); $("[data-l=now]", h).textContent = P.dev ? `${P.s + 1}/${n}` : fmtT(time()); $("[data-l=left]", h).textContent = left(); const r = $("[data-pl=scrub]", h); if (!r.dataset.drag) { r.value = k * 1000; r.style.setProperty("--v", k * 100 + "%"); } $("[data-l=sleep]", h).textContent = sleepTxt();
}
const line = (h, c) => { const a = sentences(c), el = $(".pl-line", h); if (el) { el.innerHTML = `<p class="in">${esc(plain(a[P.s] || ""))}</p>`; } };
function drawFull(h, b, x, c) {
  h.dataset.k = P.id + P.ch + P.lang; const n = P.d.chapters.length;
  h.innerHTML = `<div class="pl-blur">${cover(b, "", P.lang)}</div><div class="pl-in"><header><button class="ib" data-pl="close" aria-label="${t("close")}">${ic("back", "down")}</button><span>${P.dev ? t("devVoice") : x.voice?.length ? `${t("readBy", { n: esc(x.voice.length > 1 ? c.a?.v || x.voice[0] : x.voice[0]) })} · ${t("aiVoice")}` : t("audiobook")}</span><button class="ib" data-pl="stop" aria-label="${t("stop")}">${ic("close")}</button></header>
  <div class="pl-cov ${P.on ? "on" : ""}">${cover(b, "lg", P.lang)}</div>
  <div class="pl-t"><h2>${esc(c.t)}</h2><p>${esc(x.title)} · ${P.ch + 1}/${n}</p></div><div class="pl-line" aria-live="off"></div>
  <input type="range" class="rng" min="0" max="1000" value="0" data-pl="scrub" aria-label="${t("position")}"><div class="pl-tm"><span data-l="now"></span><span data-l="left"></span></div>
  <div class="pl-ctl"><button data-pl="prev" aria-label="${t("prevCh")}" class="ib">${ic("back")}</button><button data-pl="b15" class="ib big" aria-label="−15 s">${ic("b15")}<small>15</small></button><button class="rnd xl" data-pl="toggle" aria-label="${t(P.on ? "pause" : "play")}">${ic(P.on ? "pause" : "play")}</button><button data-pl="f15" class="ib big" aria-label="+15 s">${ic("f15")}<small>15</small></button><button data-pl="nextch" class="ib" aria-label="${t("nextCh")}">${ic("next")}</button></div>
  <div class="pl-row"><button data-pl="rate"><b>${String(S.audio.rate).replace(".", P.lang === "en" ? "." : ",")}×</b><small>${t("speed")}</small></button><button data-pl="sleep">${ic("timer")}<small data-l="sleep">${sleepTxt()}</small></button><button data-pl="amb" class="${ambNow() ? "act" : ""}">${ic("rain")}<small>${t("ambient")}</small></button><button data-pl="chs">${ic("list")}<small>${t("chapters")}</small></button><button data-pl="read">${ic("book")}<small>${t("readAlong")}</small></button></div></div>`;
  line(h, c); draw("t");
}
export function openPlayer() { P.open = true; const h = $("#player"); h.dataset.k = ""; h.className = "on"; document.body.classList.add("pl-open"); draw("state"); requestAnimationFrame(() => h.classList.add("in")); }
export function closePlayer() { if (!P.open) return; P.open = false; const h = $("#player"); h.classList.remove("in"); document.body.classList.remove("pl-open"); setTimeout(() => { if (!P.open) { h.className = ""; h.innerHTML = ""; } }, 320); }
export function ambSheet() {
  const row = () => ["", ...AMB].map((a) => `<button class="chip ${ambNow() === a ? "on" : ""}" data-amb="${a}">${t(a ? "amb_" + a : "amb_off")}</button>`).join("");
  sheet(`<h3>${t("ambient")}</h3><p class="mut">${t("ambientSub")}</p><div class="chips" data-r>${row()}</div><label class="fld">${t("volume")}<input type="range" class="rng" min="0" max="100" value="${getVol() * 100}" style="--v:${getVol() * 100}%" data-av></label>`, { on: (e, box) => { const a = e.target.closest("[data-amb]"); if (a) { ambient(a.dataset.amb); $("[data-r]", box).innerHTML = row(); draw("state"); } } }).oninput = (e) => { if (e.target.matches("[data-av]")) { ambVol(e.target.value / 100); e.target.style.setProperty("--v", e.target.value + "%"); } };
}
export function sleepSheet() { sheet(`<h3>${t("sleepT")}</h3><p class="mut">${t("sleepSub")}</p><div class="chips">${[0, 5, 10, 15, 20, 30, 45, 60].map((m) => `<button class="chip" data-m="${m}">${m ? m + " min" : t("off")}</button>`).join("")}<button class="chip" data-m="end">${t("sleepEnd")}</button></div>`, { on: (e) => { const b = e.target.closest("[data-m]"); if (b) { const v = b.dataset.m; sleep(v === "end" ? "end" : +v); closeSheet(); if (v !== "0") toast(t("sleepOk")); } } }); }
function rateSheet() { sheet(`<h3>${t("speed")}</h3><div class="chips">${[.75, .9, 1, 1.1, 1.25, 1.5, 1.75, 2].map((r) => `<button class="chip ${S.audio.rate === r ? "on" : ""}" data-v="${r}">${String(r).replace(".", ",")}×</button>`).join("")}</div>`, { on: (e) => { const b = e.target.closest("[data-v]"); if (b) { rate(+b.dataset.v); closeSheet(); } } }); }
function chSheet() { sheet(`<h3>${t("chapters")}</h3><ol class="chl">${P.d.chapters.map((c, i) => `<li><button data-c="${i}" class="${i === P.ch ? "on" : ""}"><i>${i + 1}</i><span>${esc(c.t)}</span><small>${c.a ? fmtT(c.a.d) : mins(c.w) + " min"}</small></button></li>`).join("")}</ol>`, { on: (e) => { const b = e.target.closest("[data-c]"); if (b) { toChapter(+b.dataset.c); closeSheet(); } } }); }
document.addEventListener("click", (e) => { const b = e.target.closest("[data-pl]"); if (!b) return; const a = b.dataset.pl; ({ open: openPlayer, close: closePlayer, stop, toggle, prev: () => chapter(-1), nextch: () => chapter(1), b15: () => skip(-15), f15: () => skip(15), rate: rateSheet, sleep: sleepSheet, amb: ambSheet, chs: chSheet, read: () => { closePlayer(); location.hash = `#/lesen/${P.id}`; dispatchEvent(new CustomEvent("bn-follow")); } })[a]?.(); });
document.addEventListener("input", (e) => { if (e.target.dataset?.pl === "scrub") { e.target.dataset.drag = 1; e.target.style.setProperty("--v", e.target.value / 10 + "%"); if (!P.dev) $("#player [data-l=now]").textContent = fmtT(dur() * e.target.value / 1000); } });
document.addEventListener("change", (e) => { if (e.target.dataset?.pl === "scrub") { delete e.target.dataset.drag; const k = e.target.value / 1000; if (P.dev) seekS(Math.floor(k * sentences(C()).length)); else { au.currentTime = k * dur(); lastT = au.currentTime; tick(true); } } });
