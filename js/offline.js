// Offline-Bücher: laden, abbrechen, aktuell halten, Ton direkt vom Gerät abspielen
import { S, save } from "./store.js";
import { CAT, byId, bookLang, L, audioUrl, coverUrl, dataUrl, imgUrl } from "./lib.js";
export const BOOKS = "bn-books";
const key = (b, l) => b.id + "." + (l || bookLang(b)), jobs = new Map(), subs = new Set(); export const dlKey = key;
export const onDl = (f) => subs.add(f); const emit = (k, e) => subs.forEach((f) => f(k, e));
export const job = (b, l) => jobs.get(key(b, l)), dlState = (b, l) => S.dl[key(b, l)], isDl = (b, l) => !!dlState(b, l), can = () => "caches" in window;
const bare = (u) => u.split("?")[0], textF = (b, l) => [dataUrl(b, l), coverUrl(b, l), ...(b.img || []).map((n) => imgUrl(b, n))].map((u) => [bare(u), u.split("?h=")[1] || ""]);
const audioF = (b, l) => L(b, l).ch.map((c, i) => c.a ? [audioUrl(b.id, l, i), c.k || ""] : null).filter(Boolean);
export const sizes = (b, l) => { const x = L(b, l); return { text: x.mb || 0, audio: x.ab || 0 }; };
export const newRec = (b, l) => { const d = dlState(b, l); return !!d?.a && d.ha !== L(b, l).ha; };
export function download(b, l, audio) {
  l ||= bookLang(b); const k = key(b, l); if (jobs.has(k)) return jobs.get(k).p; const ctl = new AbortController(), j = { k: 0, n: 0, ctl }, had = S.dl[k]; jobs.set(k, j); let raf = 0; const step = () => { j.k = Math.min(.99, j.n / j.all); if (!raf) raf = setTimeout(() => { raf = 0; jobs.has(k) && emit(k, "p"); }, 120); };
  j.p = (async () => {
    try { navigator.storage?.persist?.(); } catch {} const c = await caches.open(BOOKS), f = [...textF(b, l), ...(audio ? audioF(b, l) : [])], z = sizes(b, l); j.all = z.text + (audio ? z.audio : 0) || 1; let bytes = 0; emit(k, "start");
    const one = async ([u, h]) => {
      const old = await c.match(u); if (old && h && old.headers.get("X-H") === h) { const n = +old.headers.get("Content-Length") || 0; bytes += n; j.n += n; return step(); }
      const r = await fetch(u + "?neu=" + h, { cache: "no-cache", signal: ctl.signal }); if (!r.ok) throw new Error(u); const type = r.headers.get("Content-Type") || "", parts = []; let n = 0; if (r.body?.getReader) { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; j.n += value.length; step(); } } else { const x = await r.blob(); parts.push(x); n = x.size; j.n += n; step(); }
      if (ctl.signal.aborted) throw new DOMException("", "AbortError"); await c.put(u, new Response(new Blob(parts, { type }), { headers: { "Content-Type": type, "Content-Length": n, "X-H": h } })); bytes += n;
    };
    const q = [...f]; await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); })); const x = L(b, l); S.dl[k] = { t: Date.now(), bytes, a: audio ? audioF(b, l).length : 0, h: x.h, ha: audio ? x.ha : "" }; save();
  })().catch(async (e) => { ctl.abort(); if (e.name === "AbortError" && !had) await wipe(b, l); throw e; }).finally(() => { jobs.delete(k); clearTimeout(raf); emit(k, "end"); });
  return j.p;
}
export const cancel = (b, l) => job(b, l)?.ctl.abort();
const shared = (b, l, u) => u.startsWith("img/" + b.id + "/") && Object.keys(S.dl).some((k) => k !== key(b, l) && k.startsWith(b.id + "."));
async function wipe(b, l) { const c = await caches.open(BOOKS); for (const [u] of [...textF(b, l), ...audioF(b, l)]) if (!shared(b, l, u)) await c.delete(u); }
export async function undownload(b, l) { l ||= bookLang(b); await wipe(b, l); delete S.dl[key(b, l)]; save(); }
// geänderte Texte still nachladen; neue Aufnahmen nur, wenn es wenig ist (sonst Knopf auf der Buchseite)
export async function refresh() {
  if (!navigator.onLine || !can()) return; const c = await caches.open(BOOKS);
  for (const k of Object.keys(S.dl)) { const i = k.lastIndexOf("."), b = byId(k.slice(0, i)), l = k.slice(i + 1), x = b?.langs?.[l], d = S.dl[k]; if (!x || (x.h === d.h && (!d.a || d.ha === x.ha))) continue; let sec = 0; if (d.a) for (const [n, [u, h]] of audioF(b, l).entries()) if ((await c.match(u))?.headers.get("X-H") !== h) sec += x.ch.filter((q) => q.a)[n].a; if (sec > 1500) continue; try { await download(b, l, !!d.a); } catch {} }
}
export async function warm() { if (!navigator.onLine || !navigator.serviceWorker?.controller) return; for (const b of CAT.books) if (!b.own) await fetch(coverUrl(b, bookLang(b))).catch(() => {}); }
export async function space() { try { const e = await navigator.storage.estimate(); return Math.max(0, e.quota - e.usage); } catch { return 0; } }
let ou = ""; export async function audioSrc(id, l, i) { const u = audioUrl(id, l, i); try { const r = await (await caches.open(BOOKS)).match(u); if (r) { const x = await r.blob(); if (ou) URL.revokeObjectURL(ou); return ou = URL.createObjectURL(x.type ? x : new Blob([x], { type: "audio/mp4" })); } } catch {} return ""; }
