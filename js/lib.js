// Bibliothek: Katalog, Buchtexte, Sprache je Buch, Offline-Speicher
import { S, save, own } from "./store.js";
export const CAT = { books: [], v: "" };
const mem = new Map();
export async function loadCatalog() {
  const j = await (await fetch("data/catalog.json")).json(); CAT.books = j.books; CAT.v = j.v;
  for (const o of await own.all()) CAT.books.push(ownMeta(o));
}
export const ownMeta = (o) => ({ id: o.id, own: 1, area: "adult", type: "novel", tags: [], mood: [], color: o.color, langs: { [o.lang]: { title: o.title, by: o.by, blurb: "", words: o.words, ch: o.chapters.map((c) => ({ t: c.t, w: c.w })) } } });
export const byId = (id) => CAT.books.find((b) => b.id === id);
export const langsOf = (b) => Object.keys(b.langs);
export function bookLang(b) { const l = S.blang[b.id]; if (l && b.langs[l]) return l; if (b.langs[S.lang]) return S.lang; if (b.langs.en) return "en"; return langsOf(b)[0]; }
export const L = (b, l) => b.langs[l || bookLang(b)];
export async function getBook(id, lang) {
  const k = id + "." + lang; if (mem.has(k)) return mem.get(k);
  const b = byId(id); let d;
  if (b?.own) d = await own.get(id); else { const r = await fetch(`data/${k}.json`); if (!r.ok) throw new Error("offline"); d = await r.json(); }
  let n = 0; d.tot = d.chapters.reduce((a, c) => (c.w0 = a, a + c.w), 0); d.chapters.forEach((c, i) => { c.i = i; n += c.w; });
  mem.set(k, d); return d;
}
export const forget = (id) => { for (const k of mem.keys()) if (k.startsWith(id + ".")) mem.delete(k); };
export const wpm = (b) => (b?.area === "kids" ? 110 : S.wpm || 215);
export const mins = (w, b) => Math.max(1, Math.round(w / wpm(b)));
export const hasAudio = (b, l) => !!L(b, l)?.ch.some((c) => c.a);
export const audioLen = (b, l) => L(b, l).ch.reduce((a, c) => a + (c.a || 0), 0);
export const pct = (b) => S.done[b.id] ? 100 : Math.round(S.pos[b.id]?.pct || 0);
export const audioUrl = (id, l, i) => `audio/${id}/${l}/${String(i + 1).padStart(2, "0")}.m4a`;
export const files = (b, l) => [`data/${b.id}.${l}.json`, `img/cover/${b.id}.${l}.webp`, ...(b.img || []).map((n) => `img/${b.id}/${n}.webp`), ...L(b, l).ch.map((c, i) => c.a ? audioUrl(b.id, l, i) : null).filter(Boolean)];
export const BOOKS = "bn-books";
export async function download(b, l, on) {
  const c = await caches.open(BOOKS), f = files(b, l); let n = 0, bytes = 0; navigator.storage?.persist?.();
  const one = async (u) => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u); const bl = await r.blob(); bytes += bl.size; await c.put(u, new Response(bl, { headers: { "Content-Type": r.headers.get("Content-Type") || bl.type, "Content-Length": bl.size } })); on?.(++n / f.length); };
  const q = [...f]; await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); }));
  S.dl[b.id + "." + l] = { t: Date.now(), bytes }; save();
}
export async function undownload(b, l) { const c = await caches.open(BOOKS); for (const u of files(b, l)) await c.delete(u); delete S.dl[b.id + "." + l]; save(); }
export const isDl = (b, l) => !!S.dl[b.id + "." + (l || bookLang(b))];
