// eigene Bücher: EPUB oder TXT direkt im Gerät einlesen (nichts wird hochgeladen)
import { own } from "./store.js";
import { CAT, ownMeta, forget } from "./lib.js";
const dec = new TextDecoder("utf-8");
async function unzip(ab) {
  const v = new DataView(ab), u8 = new Uint8Array(ab); let e = ab.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("zip");
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const m = new Map();
  for (let i = 0; i < n; i++) { const me = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); m.set(name, { me, cs, lo }); p += 46 + nl + xl + cl; }
  return { names: [...m.keys()], async text(name) { const f = m.get(name); if (!f) throw new Error("fehlt " + name); const s = f.lo + 30 + v.getUint16(f.lo + 26, true) + v.getUint16(f.lo + 28, true), raw = u8.subarray(s, s + f.cs); if (f.me === 0) return dec.decode(raw); const st = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")); return new Response(st).text(); } };
}
const xml = (s, t = "application/xml") => new DOMParser().parseFromString(s, t);
const clean = (s) => s.replace(/\u00ad/g, "").replace(/[\s\u00a0]+/g, " ").trim();
const split = (s, lang) => { s = clean(s).replace(/_/g, " "); if (!s) return []; try { return [...new Intl.Segmenter(lang, { granularity: "sentence" }).segment(s)].map((x) => x.segment.trim()).filter(Boolean); } catch { return s.match(/[^.!?…]+[.!?…]*[“”"»«’]*\s*/g)?.map((x) => x.trim()).filter(Boolean) || [s]; } };
const words = (p) => p.reduce((a, x) => a + (Array.isArray(x) ? x.join(" ").split(/\s+/).length : 0), 0);
async function epub(ab) {
  const z = await unzip(ab), opfP = xml(await z.text("META-INF/container.xml")).getElementsByTagName("rootfile")[0].getAttribute("full-path"), opf = xml(await z.text(opfP)), dir = opfP.includes("/") ? opfP.replace(/[^/]+$/, "") : "";
  const g = (n) => clean(opf.getElementsByTagNameNS("*", n)[0]?.textContent || ""), man = {}; for (const i of opf.getElementsByTagNameNS("*", "item")) man[i.getAttribute("id")] = i.getAttribute("href");
  const lang = (g("language") || "de").slice(0, 2).toLowerCase(), chapters = []; if (z.names.includes("META-INF/encryption.xml") && /AdeptKey|adobe|lcp/i.test(await z.text("META-INF/encryption.xml"))) throw new Error("drm");
  for (const r of opf.getElementsByTagNameNS("*", "itemref")) {
    const href = man[r.getAttribute("idref")]; if (!href) continue; const path = decodeURIComponent(new URL(href, "http://x/" + dir).pathname.slice(1)); let doc; try { doc = xml(await z.text(path), "text/html"); } catch { continue; }
    let ti = "", p = []; for (const el of doc.body.querySelectorAll("h1,h2,h3,h4,p,li,blockquote,pre,hr")) { if (el.tagName === "HR") { p.length && p.push({ h: 1 }); continue; } if (el.querySelector("p,li,h1,h2,h3")) continue; const x = clean(el.textContent); if (!x) continue; if (/^H[1-3]$/.test(el.tagName)) { if (!ti && !p.length) { ti = x; continue; } if (words(p) > 300) { chapters.push({ t: ti || x, p }); ti = x; p = []; continue; } } p.push(split(x, lang)); }
    if (!p.length) { const x = clean(doc.body.textContent); if (x.length > 40) p.push(split(x, lang)); } if (p.length) { if (words(p) < 40 && chapters.length && !ti) chapters.at(-1).p.push(...p); else chapters.push({ t: ti || `${chapters.length + 1}`, p }); }
  }
  return { title: g("title") || "?", by: g("creator"), lang, chapters };
}
function txt(s, name) {
  const lang = /\b(und|der|die|nicht|ist)\b/i.test(s.slice(0, 4000)) ? "de" : "en", ps = s.replace(/\r/g, "").split(/\n\s*\n/).map((x) => x.replace(/\n/g, " ").trim()).filter(Boolean), chapters = []; let c = { t: "1", p: [] };
  for (const x of ps) { if (x.length < 70 && /^(kapitel|chapter|teil|part|prolog|epilog|[ivxlc]+\.?$|\d+\.?$)/i.test(x)) { if (c.p.length) chapters.push(c); c = { t: x, p: [] }; } else { if (/^[*\s#–-]{3,}$/.test(x)) { c.p.push({ h: 1 }); continue; } c.p.push(split(x, lang)); if (words(c.p) > 4500) { chapters.push(c); c = { t: `${chapters.length + 1}`, p: [] }; } } } if (c.p.length) chapters.push(c);
  return { title: name.replace(/\.[^.]+$/, ""), by: "", lang, chapters };
}
export async function importFile(f) {
  const ab = await f.arrayBuffer(); let b; if (/\.epub$/i.test(f.name) || f.type.includes("epub")) b = await epub(ab); else { let s = dec.decode(ab); if (s.includes("\ufffd")) s = new TextDecoder("windows-1252").decode(ab); b = txt(s, f.name); }
  if (!b.chapters.length) throw new Error("leer"); b.chapters.forEach((c) => c.w = Math.max(1, words(c.p))); const cs = ["#6f8a74", "#b5716f", "#c79a4b", "#5b7a99", "#8a6f97", "#a86f4f"];
  b.id = "own-" + Date.now().toString(36); b.words = b.chapters.reduce((a, c) => a + c.w, 0); b.color = cs[b.words % cs.length]; await own.put(b); const m = ownMeta(b); CAT.books.push(m); return m;
}
export async function removeOwn(id) { await own.del(id); forget(id); const i = CAT.books.findIndex((b) => b.id === id); if (i >= 0) CAT.books.splice(i, 1); }
