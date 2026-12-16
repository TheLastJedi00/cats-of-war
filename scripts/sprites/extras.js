/* ---------- Spec 027: filhote frajola e itens no chão (16x16) ----------
 * Roda junto com o gerador de gatos da spec 001 (usa ell, tri, cap, hit, tailPts, shrink, SHADE e CHARS).
 * Saída: KIT[anim] (filhote; grades com chaves de KPAL) e ITEMS[id] (grades já com a cor final).
 * Usado pelo preview da spec 027 e pelo scripts/export-sprites.mjs.
 */
const KN = 16;
const KPAL = { ...CHARS.coraline.pal, x: "#fffbe0" };
function kittenSprite(f, mode) {
  const walk = mode === "walk", ph = f * Math.PI / 2;
  const bob = walk && f % 2 === 1 ? -0.6 : 0, lean = !walk && f === 1 ? 0.6 : 0;
  const bx = 7 + lean, by = 10.5 + bob, hx = 11.3 + lean, hy = 7.3 + bob;
  const legs = [
    { sx: bx + 2.3, o: 0, far: false, front: true }, { sx: bx + 1.5, o: 0.7, far: true },
    { sx: bx - 2, o: Math.PI, far: false }, { sx: bx - 1.2, o: Math.PI + 0.7, far: true }
  ].map(l => {
    let fx = l.sx + (walk ? 1.4 * Math.cos(ph + l.o) : 0), fy = 14 - (walk ? Math.max(0, Math.sin(ph + l.o)) : 0);
    if (!walk && l.front) { fx = f === 0 ? bx + 4 : bx + 6.6; fy = f === 0 ? 8.6 : 10; } // patada
    const o = l.far ? { far: true } : {};
    return [cap([[l.sx, by + 0.5], [fx, fy]], 0.75, "leg", o), ell(fx + 0.3, fy, 0.9, 0.6, "paw", o)];
  });
  const tail = tailPts([bx - 3.2, by - 1], walk ? [-150, -120, -95] : [-120, -95, -70], 1.6, 16, ph);
  const nearEar = [[hx - 0.5, hy - 2], [hx + 0.4, hy - 5], [hx + 2.3, hy - 2.1]];
  const farEar = [[hx - 3, hy - 1.6], [hx - 2.6, hy - 4.6], [hx - 0.8, hy - 2.4]];
  const shapes = [
    ...legs.filter((_, i) => i % 2 === 1).flat(),
    cap(tail, 0.7, "tail"),
    ell(bx, by, 3.6, 2.4, "body"),
    ell(bx + 2.6, by, 1.3, 1.7, "body", { overlay: true, tone: "l" }),
    ell(bx + 0.5, by + 1.7, 2, 0.8, "body", { overlay: true, tone: "l" }),
    ...legs.filter((_, i) => i % 2 === 0).flat(),
    tri(farEar, "ear", { far: true }),
    ell(hx, hy, 3.2, 2.9, "head"),
    ell(hx + 2, hy + 1.3, 1.5, 1.1, "head", { overlay: true, tone: "l" }),
    tri(nearEar, "ear"),
    tri(shrink(nearEar, 0.45), "ear", { overlay: true, tone: "i" })
  ];
  const kg = v => [...Array(KN)].map(() => Array(KN).fill(v));
  const part = kg(null), tone = kg(null), far = kg(false);
  for (let y = 0; y < 15; y++) for (let x = 1; x < 15; x++) for (const s of shapes) {
    if (!hit(s, x, y)) continue;
    if (s.overlay) { if (part[y][x] === s.part) tone[y][x] = s.tone; continue; }
    part[y][x] = s.part; tone[y][x] = s.tone || null; far[y][x] = !!s.far;
  }
  const out = kg(null);
  for (let y = 0; y < KN; y++) for (let x = 0; x < KN; x++) {
    const k = part[y][x]; if (!k) continue;
    let c = k === "paw" ? "l" : (tone[y][x] || "b");
    if (far[y][x]) c = SHADE[c] || c;
    else if (SHADE[c] && (!part[y][x + 1] || !part[y + 1]?.[x])) c = SHADE[c];
    out[y][x] = c;
  }
  const ex = Math.round(hx + 1), ey = Math.round(hy - 0.6);
  [[ex, ey, "e"], [ex, ey + 1, "e"], [Math.round(hx + 3), Math.round(hy + 0.7), "n"]].forEach(([x, y, c]) => { if (out[y]) out[y][x] = c; });
  const fin = out.map(r => r.slice());
  for (let y = 0; y < KN; y++) for (let x = 0; x < KN; x++) {
    if (out[y][x]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (out[y + dy]?.[x + dx]) fin[y][x] = "o";
  }
  if (!walk && f === 1) [[14, 6], [15, 7], [15, 8], [15, 9], [14, 10]].forEach(([x, y]) => { if (!fin[y][x] || fin[y][x] === "o") fin[y][x] = "x"; });
  return fin;
}
const flip = g => g.map(r => r.slice().reverse());
const KIT = {
  walk_right:   [0, 1, 2, 3].map(f => kittenSprite(f, "walk")),
  attack_right: [0, 1].map(f => kittenSprite(f, "attack"))
};
KIT.walk_left = KIT.walk_right.map(flip);
KIT.attack_left = KIT.attack_right.map(flip);

/* ---------- Itens no chão (caças e petisco), 16x16 ---------- */
const ITEM_ART = {
  lagartixa: { name: "Lagartixa", kind: "Caça", heal: "12% do HP máximo", life: 8,
    pal: { o: "#1a2410", G: "#7fae4a", L: "#b8d97a", E: "#0d0d0d" },
    rows: ["", "", "", "", "", "....oo....oo....", "...oGGo..oGGo...", "....oGoooooGooo.", ".oooGGGGGGGGGGEo",
           "oGGGGLLLLLLGGGGo", ".oooGGGGGGGGGGGo", "....oGoooooGooo.", "...oGGo..oGGo...", "....oo....oo...."] },
  mariposa: { name: "Mariposa", kind: "Caça", heal: "12% do HP máximo", life: 8,
    pal: { o: "#2b2016", W: "#d8c7a0", w: "#7a6248", b: "#8a7458", a: "#5a4630" },
    rows: ["", "", "", "......a..a......", ".......aa.......", ".oooo..bb..oooo.", "oWWWWo.bb.oWWWWo", "oWwWWWobboWWWwWo",
           "oWWWWWobboWWWWWo", ".oWWWWobboWWWWo.", "..oWWoobbooWWo..", "..oWWo.bb.oWWo..", "...oo..oo..oo..."] },
  ratinho: { name: "Ratinho de brinquedo", kind: "Caça", heal: "12% do HP máximo", life: 8,
    pal: { o: "#1c1b26", M: "#9a98b0", P: "#f0a0b4", E: "#0d0d0d", n: "#f08aa8", t: "#e07a86" },
    rows: ["", "", "", "", "", "..........oo....", ".........oPPo...", "......oooooPoo..", "....ooMMMMMMMMo.",
           "...oMMMMMMMMMEMo", "..oMMMMMMMMMMMMn", "t.oMMMMMMMMMMMo.", ".tooooooooooooo."] },
  petisco: { name: "Petisco", kind: "Patada Protetora", heal: "25 HP", life: 6,
    pal: { o: "#3a1e08", F: "#e8a65a", h: "#ffd59a", e: "#2a1400" },
    rows: ["", "", "", "", "", "....oooooo...oo.", "...oFhhhhFo.oFo.", "..oFFeFFFFFooFFo", "..oFFFFFFFFFFFo.",
           "...oFFFFFFo.oFo.", "....oooooo...oo."] }
};
const RAW = new Proxy({}, { get: (_, k) => k });              // grades já com a cor final
const ITEMS = Object.fromEntries(Object.entries(ITEM_ART).map(([id, A]) => [id,
  [...Array(16)].map((_, y) => [...Array(16)].map((_, x) => { const c = (A.rows[y] || "")[x]; return c && c !== "." ? A.pal[c] : null; }))]));
const CACAS = ["lagartixa", "mariposa", "ratinho"];

