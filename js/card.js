// Zitatkarte als Bild (1080×1920) zum Teilen
import { esc, sheet, toast, $, $$ } from "./ui.js";
import { t } from "./i18n.js";
import { L } from "./lib.js";
const ST = [["#FBF6EC", "#2F3A34", "#B5716F"], ["#27334F", "#EFE7D8", "#EBC47A"], ["#E3EBDD", "#2B3A2C", "#4F6B55"], ["#F5E1DC", "#4A2E2C", "#B5716F"]];
export async function quoteCard(b, lang, txt, chap) {
  let k = 0; const x = L(b, lang), box = sheet(`<h3>${t("quote")}</h3><canvas width="1080" height="1920" class="qc"></canvas><div class="chips mid">${ST.map((s, i) => `<button class="dot" data-k="${i}" style="background:${s[0]};border-color:${s[2]}"></button>`).join("")}</div><button class="btn wide" data-share>${t("shareImg")}</button>`, { cls: "tall", on: async (e) => { const d = e.target.closest("[data-k]"); if (d) { k = +d.dataset.k; draw(); } if (e.target.closest("[data-share]")) { const bl = await new Promise((r) => cv.toBlob(r, "image/png")); const f = new File([bl], "zitat.png", { type: "image/png" }); try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else { const a = document.createElement("a"); a.href = URL.createObjectURL(bl); a.download = "zitat.png"; a.click(); toast(t("saved")); } } catch {} } } });
  const cv = $("canvas", box), c = cv.getContext("2d"), im = new Image(); if (!b.own) { im.src = `img/cover/${b.id}.${lang}.webp`; await im.decode().catch(() => {}); } await Promise.all([document.fonts.load("600 80px Fraunces"), document.fonts.load("700 40px Nunito")]).catch(() => {});
  const wrap = (s, w) => { const o = []; let l = ""; for (const q of s.split(" ")) { if (c.measureText(l + " " + q).width > w && l) { o.push(l); l = q; } else l = l ? l + " " + q : q; } o.push(l); return o; };
  function draw() {
    const [bg, ink, ac] = ST[k]; c.fillStyle = bg; c.fillRect(0, 0, 1080, 1920); c.globalAlpha = .1; c.fillStyle = ac; for (let i = 0; i < 9; i++) { c.save(); c.translate((i * 397 + 90) % 1080, (i * 613 + 120) % 1900); c.rotate(i * 1.3); c.beginPath(); c.moveTo(0, -90); c.quadraticCurveTo(70, 0, 0, 100); c.quadraticCurveTo(-70, 0, 0, -90); c.fill(); c.restore(); } c.globalAlpha = 1;
    let fs = 92, ls; do { fs -= 4; c.font = `600 ${fs}px Fraunces, Georgia, serif`; ls = wrap("„" + txt + "“", 860); } while (ls.length * fs * 1.28 > 940 && fs > 36);
    c.fillStyle = ink; c.textBaseline = "alphabetic"; const y0 = 250 + (980 - ls.length * fs * 1.28) / 2 + fs; ls.forEach((l, i) => c.fillText(l, 110, y0 + i * fs * 1.28)); c.fillStyle = ac; c.fillRect(110, 1330, 120, 8);
    if (im.naturalWidth) { c.save(); c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 40; c.shadowOffsetY = 16; c.beginPath(); c.roundRect(110, 1390, 220, 330, 16); c.fill(); c.restore(); c.save(); c.beginPath(); c.roundRect(110, 1390, 220, 330, 16); c.clip(); c.drawImage(im, 110, 1390, 220, 330); c.restore(); }
    c.fillStyle = ink; c.font = "700 46px Nunito, sans-serif"; const tx = im.naturalWidth ? 372 : 110; wrap(x.title, 1080 - tx - 90).slice(0, 3).forEach((l, i) => c.fillText(l, tx, 1470 + i * 56)); c.globalAlpha = .7; c.font = "600 34px Nunito, sans-serif"; wrap(chap, 1080 - tx - 90).slice(0, 2).forEach((l, i) => c.fillText(l, tx, 1650 + i * 42)); c.globalAlpha = 1; c.fillStyle = ac; c.font = "700 34px Nunito, sans-serif"; c.fillText("Blätternest", 110, 1812);
  } draw();
}
