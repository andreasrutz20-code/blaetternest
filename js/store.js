// Speicher: alles bleibt auf diesem Gerät (localStorage + IndexedDB für eigene Bücher)
const KEY = "blaetternest.v1";
const DEF = {
  v: 1, lang: "", area: "adult", theme: "auto", welcome: 0,
  reader: { size: 19, font: "literata", lh: 1.55, mar: 1, mode: "auto", flow: "page", just: 0, anim: 1, wake: 1, duo: "", foot: 0, sil: 1 },
  pos: {}, done: {}, chDone: {}, marks: {}, bm: {}, shelf: {}, rate: {}, blang: {},
  log: {}, heard: {}, goal: 10, wpm: 0,
  audio: { rate: 1, vol: 1, dev: false }, kids: { stars: {}, ends: {}, gate: 1, seenSt: 0 },
  badges: {}, dl: {}, jar: [], hint: {}, opened: 0,
};
const merge = (d, s) => { for (const k in d) if (s[k] === undefined) s[k] = structuredClone(d[k]); else if (d[k] && typeof d[k] === "object" && !Array.isArray(d[k]) && s[k] && typeof s[k] === "object") merge(d[k], s[k]); return s; };
let raw = {}; try { raw = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { raw = {}; }
export const S = merge(DEF, raw && typeof raw === "object" ? raw : {});
let tm = 0;
export const flush = () => { clearTimeout(tm); tm = 0; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn("Speicher voll", e); } };
export const save = () => { if (!tm) tm = setTimeout(flush, 250); };
addEventListener("pagehide", flush); document.addEventListener("visibilitychange", () => document.hidden && flush());
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addTime = (sec, kind = "log") => { if (sec > 0 && sec < 600) { const k = day(); S[kind][k] = Math.round((S[kind][k] || 0) + sec); save(); } };
export const minsOn = (k) => Math.floor(((S.log[k] || 0) + (S.heard[k] || 0)) / 60);
export const week = () => { const n = new Date(), wd = (n.getDay() + 6) % 7; return [...Array(7)].map((_, i) => { const d = new Date(n); d.setDate(n.getDate() - wd + i); return { k: day(d), i, today: i === wd, future: i > wd, min: minsOn(day(d)) }; }); };
export function streak() { let n = 0, d = new Date(); if (minsOn(day(d)) < 1) d.setDate(d.getDate() - 1); while (minsOn(day(d)) >= 1) { n++; d.setDate(d.getDate() - 1); } return n; }
export const exportAll = () => JSON.stringify({ app: "blaetternest", at: new Date().toISOString(), data: S }, null, 1);
export function importAll(txt) { const j = JSON.parse(txt); if (j.app !== "blaetternest" || !j.data) throw new Error("format"); for (const k in S) delete S[k]; Object.assign(S, merge(DEF, j.data)); flush(); }
export function resetAll() { localStorage.removeItem(KEY); for (const k in S) delete S[k]; Object.assign(S, structuredClone(DEF)); }

// --- IndexedDB (eigene Bücher) ---
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("blaetternest", 1); r.onupgradeneeded = () => r.result.createObjectStore("own", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction("own", mode), q = fn(t.objectStore("own")); t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); }); };
export const own = { all: () => tx("readonly", (s) => s.getAll()).catch(() => []), get: (id) => tx("readonly", (s) => s.get(id)), put: (b) => tx("readwrite", (s) => s.put(b)), del: (id) => tx("readwrite", (s) => s.delete(id)) };
