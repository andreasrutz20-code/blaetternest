// Blätternest – Offline-Dienst. Wird von tools/build.mjs erzeugt (Version + Dateiliste).
const V = "1.14-572058e616", SHELL = "bn-shell-" + V, RT = "bn-rt", BOOKS = "bn-books", FILES = ["./","index.html","manifest.webmanifest","css/fonts.css","css/app.css","js/ambient.js","js/app.js","js/card.js","js/i18n.js","js/importer.js","js/kids.js","js/lib.js","js/offline.js","js/player.js","js/reader.js","js/store.js","js/ui.js","fonts/fraunces.woff2","fonts/nunito.woff2","fonts/literata.woff2","fonts/literata-i.woff2","fonts/caveat.woff2","img/korn.png","icons/icon-192.png","icons/apple-touch-icon.png","img/szene/morgen.webp","img/szene/tag.webp","img/szene/abend.webp","img/szene/nacht.webp","img/szene/kinder.webp","data/catalog.json"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))));
self.addEventListener("message", (e) => { if (e.data === "skip") self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith("bn-shell-") && k !== SHELL) await caches.delete(k); await self.clients.claim(); })()));
async function range(req, res) { const h = req.headers.get("range"); if (!h) return res; const b = await res.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(h), s = m[1] ? +m[1] : Math.max(0, b.byteLength - +m[2]), e = m[1] && m[2] ? Math.min(+m[2], b.byteLength - 1) : b.byteLength - 1; if (s >= b.byteLength) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${b.byteLength}` } }); return new Response(b.slice(s, e + 1), { status: 206, headers: { "Content-Type": res.headers.get("Content-Type") || "audio/mp4", "Content-Range": `bytes ${s}-${e}/${b.byteLength}`, "Content-Length": e - s + 1, "Accept-Ranges": "bytes" } }); }
const hit = async (n, r, o) => (await caches.open(n)).match(r, o), IG = { ignoreSearch: true };
// Texte und Bilder: Adresse trägt eine Prüfsumme (?h=…). Gleiche Prüfsumme → aus dem Speicher, sonst neu holen, ohne Netz → letzte Fassung
async function asset(r, u) {
  const s = await hit(SHELL, r, IG); if (s) return s; const h = u.searchParams.get("h"), b = await hit(BOOKS, r, IG); if (b && (!h || b.headers.get("X-H") === h)) return b;
  const c = h && await hit(RT, r); if (c) return c;
  try { const x = await fetch(r); if (x.status === 200) { const rt = await caches.open(RT); await rt.delete(r, IG); await rt.put(r, x.clone()); } return x; } catch (e) { return b || await hit(RT, r, IG) || Response.error(); }
}
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET" || u.origin !== location.origin || u.searchParams.has("neu")) return; const p = u.pathname.slice(new URL("./", self.registration.scope).pathname.length);
  if (r.mode === "navigate") return e.respondWith(hit(SHELL, "./index.html").then((c) => c || fetch(r)));
  if (p.startsWith("audio/")) return e.respondWith((async () => { const c = await hit(BOOKS, u.href, IG); return c ? range(r, c) : fetch(r); })());
  if (/^(data|img)\//.test(p)) return e.respondWith(asset(r, u));
  e.respondWith(caches.match(r, IG).then((c) => c || fetch(r)));
});
