/*
 * Gerador da arte da sala (spec 008): chão, paredes, aberturas, móveis, estados quebrados e itens em pixel art,
 * desenhados em canvas. O mesmo código desenha o preview da spec e as texturas do jogo (src/game/houseArt.ts).
 * Entrada: HOUSE (src/data/house.json). Vista de cima em 3/4: o "pé" de cada coisa fica no chão e o que tem
 * altura z é desenhado z px acima. Um móvel é um bloco: tampo (subido z px) + frente (z px de altura).
 */
const HT = HOUSE.tile;
const HW = HOUSE.size.w * HT, HH = HOUSE.size.h * HT;

const HC = {
  floorA: "#f3f0f8", floorB: "#ebe7f2", floorC: "#e4dfee", grout: "#d2cce0", shine: "#ffffff",
  wall: "#b3abd1", wallD: "#9d94c0", wallTop: "#4a4370", wallEdge: "#5f5788", board: "#f2ecff", boardD: "#cfc8e2",
  out: "#2a2540", shadow: "rgba(42, 37, 64, 0.14)", shadowD: "rgba(42, 37, 64, 0.32)",
  wood: "#b07a4c", woodD: "#8a5a36", woodDD: "#5e3b22", woodL: "#d29a64",
  white: "#f2ecff", glass: "#9fd8ff", glassL: "#d8f1ff",
  sofa: "#3f7a8c", sofaD: "#2f5f6e", sofaDD: "#1f4250", sofaL: "#5fa0b2",
  carpet: "#c9b28d", carpetD: "#a38c68", carpetL: "#e3cfa8", hole: "#2a1d14",
  tv: "#2b2938", tvD: "#1b1a24", tvL: "#454358",
  leaf: "#2d6a4a", leafD: "#1f4a35", leafL: "#4f9a6c", leafLL: "#79c48e", pot: "#c4683f", potD: "#9c4f2e", potL: "#e08a5c", dirt: "#4a3222",
  tileR: "#d9534f", tileW: "#f4efe6", grade: "#f2ecff",
  shoe1: "#e85d75", shoe2: "#3a7bd5", shoe3: "#f5a623", shoe4: "#55546a", sole: "#f2ecff",
};

function hrng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hr = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const hOpening = (id) => HOUSE.openings.find(o => o.id === id);

/* ---------- Chão e paredes ---------- */
function drawRoom(ctx) {
  const r = hrng(8);
  const F = HOUSE.floor;
  // Porcelanato branco 64x64 com rejunte e brilho
  for (let y = F.y * HT; y < (F.y + F.h) * HT; y += 64)
    for (let x = F.x * HT; x < (F.x + F.w) * HT; x += 64) {
      const v = r();
      hr(ctx, x, y, 64, 64, HC.grout);
      hr(ctx, x + 1, y + 1, 63, 63, v < 0.45 ? HC.floorA : v < 0.85 ? HC.floorB : HC.floorC);
      if (r() < 0.35) { const sx = x + 8 + Math.floor(r() * 36); const sy = y + 8 + Math.floor(r() * 36); for (let i = 0; i < 5; i++) hr(ctx, sx + i, sy + i, 1, 1, HC.shine); }
    }
  // Sombra de contato junto às paredes
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(42, 37, 64, ${0.13 - i * 0.02})`;
    ctx.fillRect(F.x * HT, F.y * HT + i, F.w * HT, 1);
    ctx.fillRect(F.x * HT + i, F.y * HT, 1, F.h * HT);
    ctx.fillRect((F.x + F.w) * HT - 1 - i, F.y * HT, 1, F.h * HT);
  }

  // Parede de cima (face visível, 3 tiles)
  hr(ctx, 0, 0, HW, 3 * HT, HC.wall);
  for (let x = 0; x < HW; x += 6) hr(ctx, x, 8, 1, 74, HC.wallD);
  hr(ctx, 0, 0, HW, 8, HC.wallTop);
  hr(ctx, 0, 7, HW, 1, HC.wallEdge);
  hr(ctx, 0, 84, HW, 12, HC.board);
  hr(ctx, 0, 84, HW, 1, HC.boardD);
  hr(ctx, 0, 95, HW, 1, HC.boardD);
  // Quadro em cima da mesa e tomada
  hr(ctx, 20 * HT, 20, 6 * HT, 48, HC.woodDD);
  hr(ctx, 20 * HT + 4, 24, 6 * HT - 8, 40, "#ffd166");
  hr(ctx, 20 * HT + 4, 48, 6 * HT - 8, 16, "#5fae7a");
  for (let i = 0; i < 3; i++) hr(ctx, 20 * HT + 40 + i * 50, 36, 18, 12, "#f2ecff");
  hr(ctx, 33 * HT, 70, 8, 10, HC.board); hr(ctx, 33 * HT + 2, 73, 1, 3, HC.out); hr(ctx, 33 * HT + 5, 73, 1, 3, HC.out);
  // Interruptor ao lado da porta
  hr(ctx, 11 * HT, 44, 8, 12, HC.board); hr(ctx, 11 * HT + 3, 47, 2, 5, HC.boardD);

  // Paredes laterais e de baixo (vistas de cima: só a espessura)
  const sideWall = (x, y, w, h) => { hr(ctx, x, y, w, h, HC.wallTop); };
  sideWall(0, 3 * HT, HT, HH - 3 * HT);
  sideWall(HW - HT, 3 * HT, HT, HH - 3 * HT);
  sideWall(0, HH - HT, HW, HT);
  hr(ctx, HT - 3, 3 * HT, 3, HH - 4 * HT, HC.wallEdge);
  hr(ctx, HW - HT, 3 * HT, 3, HH - 4 * HT, HC.wallEdge);
  hr(ctx, HT, HH - HT, HW - 2 * HT, 3, HC.wallEdge);

  // Porta da cozinha: piso de cozinha no vão e a grade
  const k = hOpening("cozinha");
  for (let y = k.from * HT; y < k.to * HT; y += 8) for (let x = 0; x < HT; x += 8) hr(ctx, x, y, 8, 8, ((x + y) / 8) % 2 ? HC.tileR : HC.tileW);
  hr(ctx, HT - 4, k.from * HT, 4, (k.to - k.from) * HT, HC.grade);
  for (let y = k.from * HT + 4; y < k.to * HT; y += 9) hr(ctx, HT - 12, y, 12, 2, HC.grade);
  hr(ctx, 0, k.from * HT - 3, HT + 2, 3, HC.board); hr(ctx, 0, k.to * HT, HT + 2, 3, HC.board);

  // Janela: vidro na espessura da parede, batente e cortinas
  const j = hOpening("janela");
  hr(ctx, HW - HT, j.from * HT, HT, (j.to - j.from) * HT, HC.white);
  hr(ctx, HW - HT + 6, j.from * HT + 4, HT - 12, (j.to - j.from) * HT - 8, HC.glass);
  for (let y = j.from * HT + 10; y < j.to * HT - 10; y += 22) hr(ctx, HW - HT + 9, y, 6, 2, HC.glassL);
  hr(ctx, HW - HT + 6, ((j.from + j.to) / 2) * HT - 1, HT - 12, 3, HC.white);
  for (const y0 of [j.from * HT - 10, j.to * HT - 14]) { hr(ctx, HW - HT - 2, y0, 10, 24, "#e85d75"); for (let i = 0; i < 24; i += 4) hr(ctx, HW - HT, y0 + i, 6, 1, "#b8435a"); }

  // Corredor: porta fechada e luz passando por baixo
  const c = hOpening("corredor");
  hr(ctx, c.from * HT, HH - HT, (c.to - c.from) * HT, HT, HC.woodD);
  hr(ctx, c.from * HT, HH - HT, (c.to - c.from) * HT, 4, HC.woodL);
  hr(ctx, c.from * HT - 4, HH - HT, 4, HT, HC.board); hr(ctx, c.to * HT, HH - HT, 4, HT, HC.board);
  for (let i = 0; i < 10; i++) { ctx.fillStyle = `rgba(255, 209, 102, ${0.22 - i * 0.02})`; ctx.fillRect(c.from * HT + 6, HH - HT - 1 - i, (c.to - c.from) * HT - 12, 1); }

  // Batente da porta de entrada (a folha é desenhada por drawDoor)
  const p = hOpening("porta");
  hr(ctx, p.from * HT - 6, 10, 6, 86, HC.board); hr(ctx, p.to * HT, 10, 6, 86, HC.board); hr(ctx, p.from * HT - 6, 8, (p.to - p.from) * HT + 12, 6, HC.board);
  hr(ctx, p.from * HT, 14, (p.to - p.from) * HT, 82, "#1b1a24");
}

/**
 * Face em pé de uma parede lateral (falso 3D, fix 029): `side` "left" ou "right", `h` px de altura.
 * Coluna u = y - 3 tiles (norte à esquerda), linha 0 = topo. Mesmo acabamento da parede do fundo;
 * a direita tem a janela, a esquerda o vão da cozinha (transparente: mostra o piso atrás).
 */
function drawSideWall(side, h = 3 * HT) {
  const y0 = 3 * HT, L = HH - HT - y0;
  const c = newCanvas(L, h), ctx = c.getContext("2d");
  const k = h / (3 * HT);
  const Y = (v) => Math.round(v * k);
  hr(ctx, 0, 0, L, h, HC.wall);
  for (let x = 0; x < L; x += 6) hr(ctx, x, Y(8), 1, Y(82) - Y(8), HC.wallD);
  hr(ctx, 0, 0, L, Y(8), HC.wallTop);
  hr(ctx, 0, Y(8) - 1, L, 1, HC.wallEdge);
  hr(ctx, 0, h - Y(12), L, Y(12), HC.board);
  hr(ctx, 0, h - Y(12), L, 1, HC.boardD);
  hr(ctx, 0, h - 1, L, 1, HC.boardD);
  if (side === "right") {
    // Janela em pé: batente, vidro com reflexos, travessa e cortinas nas pontas
    const j = hOpening("janela");
    const a = j.from * HT - y0, b = j.to * HT - y0;
    hr(ctx, a, Y(12), b - a, Y(70), HC.white);
    hr(ctx, a + 6, Y(16), b - a - 12, Y(62), HC.glass);
    for (let x = a + 14; x < b - 20; x += 22) hr(ctx, x, Y(22), 2, Y(20), HC.glassL);
    hr(ctx, (a + b) / 2 - 1, Y(16), 3, Y(62), HC.white);
    hr(ctx, a - 4, Y(80), b - a + 8, Y(4), HC.boardD);
    for (const x0 of [a - 10, b - 14]) { hr(ctx, x0, Y(6), 24, Y(80), "#e85d75"); for (let i = 0; i < 24; i += 4) hr(ctx, x0 + i, Y(6), 1, Y(80), "#b8435a"); }
  } else {
    // Vão da cozinha: batente e o buraco transparente até o chão
    const q = hOpening("cozinha");
    const a = q.from * HT - y0, b = q.to * HT - y0;
    hr(ctx, a - 6, Y(8), b - a + 12, h - Y(8), HC.board);
    ctx.clearRect(a, Y(14), b - a, h - Y(14));
  }
  return c;
}

/**
 * Folha da porta. a = 0 fechada (na parede), 1 aberta (90°, rente à sapateira).
 * `leaf = false` (falso 3D, fix 029): só o vão, sempre aberto; a folha é uma peça em pé à parte.
 */
function drawDoor(ctx, a, leaf = true) {
  const p = hOpening("porta");
  const x0 = p.from * HT, w = (p.to - p.from) * HT;
  if (leaf && a <= 0.001) {
    hr(ctx, x0, 14, w, 82, HC.wood);
    hr(ctx, x0 + 8, 22, w - 16, 28, HC.woodD); hr(ctx, x0 + 10, 24, w - 20, 24, HC.woodL);
    hr(ctx, x0 + 8, 56, w - 16, 32, HC.woodD); hr(ctx, x0 + 10, 58, w - 20, 28, HC.woodL);
    hr(ctx, x0 + w - 16, 52, 8, 4, "#ffd166");
    return;
  }
  // Vão escuro com o lado de fora e a folha vista de cima, girando na dobradiça
  hr(ctx, x0, 14, w, 82, "#3b3555");
  hr(ctx, x0, 60, w, 36, "#5b5480");
  if (!leaf) return;
  const ang = a * Math.PI / 2;
  const hx = x0, hy = 3 * HT;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  hr(ctx, 0, -3, w, 7, HC.woodD);
  hr(ctx, 0, -3, w, 2, HC.woodL);
  hr(ctx, w - 14, 4, 6, 3, "#ffd166");
  ctx.restore();
}

/* ---------- Móveis ---------- */
// Cada móvel vira um canvas. Origem do canvas = canto do retângulo no chão, subido zMax px; mais 6 px de sombra.
const SH = 6;

/** Bloco: tampo z px acima do chão e frente de z px. (x, y, w, h) no chão, em px locais. */
function block(ctx, zMax, x, y, w, h, z, top, front, edge = HC.out) {
  const oy = zMax;
  hr(ctx, x, oy + y + h - z, w, z, front);
  hr(ctx, x, oy + y - z, w, h, top);
  hr(ctx, x, oy + y - z, w, 1, edge); hr(ctx, x, oy + y - z, 1, h + z, edge); hr(ctx, x + w - 1, oy + y - z, 1, h + z, edge);
  hr(ctx, x, oy + y + h - z, w, 1, edge); hr(ctx, x, oy + y + h - 1, w, 1, edge);
}
function dropShadow(ctx, zMax, x, y, w, h) { hr(ctx, x + SH - 2, zMax + y + 3, w, h, HC.shadow); }

function newCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

const FURN_DRAW = {
  sapateira(f) {
    const w = f.rect[2] * HT, h = f.rect[3] * HT, z = HOUSE.levels[1].z;
    const c = newCanvas(w + SH, h + z + SH), ctx = c.getContext("2d");
    dropShadow(ctx, z, 0, 0, w, h);
    block(ctx, z, 0, 0, w, h, z, HC.wood, HC.woodD);
    // Tampo com veios e as prateleiras abertas na lateral (pares de sapato espiando)
    const r = hrng(21);
    for (let y = 6; y < h - 4; y += 9) hr(ctx, 4 + Math.floor(r() * 30), z + y - z, 30 + Math.floor(r() * 40), 1, HC.woodL);
    const shoes = [HC.shoe1, HC.shoe2, HC.shoe3, HC.shoe4];
    for (let y = 10, i = 0; y < h - 24; y += 26, i++) {
      const col = shoes[i % 4];
      hr(ctx, w - 14, y + 4, 12, 7, col); hr(ctx, w - 14, y + 11, 12, 2, HC.sole);
      hr(ctx, w - 14, y + 14, 12, 7, col); hr(ctx, w - 14, y + 21, 12, 2, HC.sole);
    }
    hr(ctx, w - 16, 0, 2, h, HC.woodDD);
    // Os chinelos em cima (estoque da rodada) são desenhados à parte
    // Portinhas na frente
    hr(ctx, 6, z + h - z + 5, w / 2 - 8, z - 10, HC.woodL); hr(ctx, w / 2 + 2, z + h - z + 5, w / 2 - 8, z - 10, HC.woodL);
    return { c, oy: -z };
  },

  mesa(f) {
    const w = f.rect[2] * HT, h = f.rect[3] * HT, z = 30;
    const c = newCanvas(w + SH, h + z + SH), ctx = c.getContext("2d");
    // Sombra embaixo da mesa (a parte do chão que aparece entre as pernas)
    hr(ctx, 6, z + h - z, w - 12, z, "rgba(42, 37, 64, 0.22)");
    // Pernas
    for (const lx of [6, w - 14]) { hr(ctx, lx, z + h - z, 8, z, HC.woodDD); hr(ctx, lx, z + h - z, 2, z, HC.woodD); }
    for (const lx of [6, w - 14]) hr(ctx, lx, z - z + 4, 8, 6, HC.woodDD);
    // Tampo e borda
    hr(ctx, 0, 0, w, h, HC.wood);
    const r = hrng(13);
    for (let y = 4; y < h - 2; y += 5) hr(ctx, Math.floor(r() * w * 0.6), y, 40 + Math.floor(r() * w * 0.4), 1, r() > 0.5 ? HC.woodL : HC.woodD);
    hr(ctx, 0, h, w, 6, HC.woodD);
    hr(ctx, 0, 0, w, 1, HC.out); hr(ctx, 0, 0, 1, h + 6, HC.out); hr(ctx, w - 1, 0, 1, h + 6, HC.out); hr(ctx, 0, h + 6, w, 1, HC.out);
    // Toalhinha e fruteira
    hr(ctx, w / 2 - 120, h / 2 - 36, 240, 72, "#f2ecff");
    for (let x = w / 2 - 120; x < w / 2 + 120; x += 8) hr(ctx, x, h / 2 - 36, 4, 72, "#ffe0e6");
    const fx = w / 2 + 60, fy = h / 2 - 2;
    hr(ctx, fx - 22, fy - 8, 44, 16, HC.woodDD);
    [["#f5a623", -14], ["#5fd38d", -2], ["#e85d75", 10], ["#f5a623", 2]].forEach(([col, dx], i) => hr(ctx, fx + dx - 6, fy - 14 + (i > 2 ? 4 : 0), 12, 11, col));
    return { c, oy: -z };
  },

  cadeira(f, back) {
    const w = f.rect[2] * HT, h = f.rect[3] * HT, z = 16, bz = 24;
    const zMax = z + bz;
    const c = newCanvas(w + SH, h + zMax + SH), ctx = c.getContext("2d");
    dropShadow(ctx, zMax, 4, 4, w - 8, h - 8);
    const legs = (y) => { for (const lx of [8, w - 14]) hr(ctx, lx, zMax + y - z, 6, z, HC.woodDD); };
    legs(h - 6);
    // Encosto atrás (norte) para as cadeiras de cima
    const backrest = (y) => {
      for (const lx of [10, w - 16]) hr(ctx, lx, zMax + y - z - bz, 6, bz, HC.woodD);
      hr(ctx, 10, zMax + y - z - bz, w - 20, 7, HC.wood); hr(ctx, 10, zMax + y - z - bz, w - 20, 1, HC.out);
      hr(ctx, 10, zMax + y - z - bz + 12, w - 20, 4, HC.wood);
    };
    if (back === "n") backrest(8);
    block(ctx, zMax, 4, 4, w - 8, h - 8, z, HC.woodL, HC.woodD);
    hr(ctx, 14, zMax + 14 - z, w - 28, h - 28, "#e85d75");
    hr(ctx, 14, zMax + 14 - z, w - 28, 2, "#ff8aa0");
    if (back === "s") backrest(h - 2);
    return { c, oy: -zMax };
  },

  sofa(f) {
    const w = f.rect[2] * HT, h = f.rect[3] * HT, zb = 30, zs = 16, za = 22;
    const c = newCanvas(w + SH, h + zb + SH), ctx = c.getContext("2d");
    const bh = 1.5 * HT;
    block(ctx, zb, 0, 0, w, bh, zb, HC.sofa, HC.sofaD);
    for (let x = 0; x < w; x += w / 3) hr(ctx, x + 8, zb - zb + 6, w / 3 - 16, bh - 12, HC.sofaL);
    block(ctx, zb, 0, bh, w, h - bh, zs, HC.sofa, HC.sofaD);
    // Três almofadas do assento e a fresta escura embaixo
    for (let i = 0; i < 3; i++) {
      const x = 34 + i * ((w - 68) / 3);
      hr(ctx, x, zb + bh - zs + 4, (w - 68) / 3 - 4, h - bh - 10, HC.sofaL);
      hr(ctx, x, zb + bh - zs + 4, (w - 68) / 3 - 4, 2, "#8fc6d4");
      hr(ctx, x + 4, zb + h - zs - 10, (w - 68) / 3 - 12, 3, HC.sofaD);
    }
    hr(ctx, 1, zb + h - 6, w - 2, 5, HC.sofaDD);
    // Braços
    for (const ax of [0, w - 30]) block(ctx, zb, ax, bh - 6, 30, h - bh + 6, za, HC.sofaD, HC.sofaDD);
    return { c, oy: -zb };
  },

  toca(f) {
    const w = f.rect[2] * HT, h = f.rect[3] * HT, z = 30;
    const c = newCanvas(w + SH, h + z + SH), ctx = c.getContext("2d");
    dropShadow(ctx, z, 0, 0, w, h);
    block(ctx, z, 0, 0, w, h, z, HC.carpet, HC.carpetD);
    const r = hrng(31);
    for (let i = 0; i < 140; i++) hr(ctx, Math.floor(r() * (w - 4)) + 2, Math.floor(r() * (h - 4)) + 2, 2, 1, r() > 0.5 ? HC.carpetL : HC.carpetD);
    // Caminha redonda em cima
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - w / 2) / (w / 2 - 14), (y - h / 2) / (h / 2 - 14));
      if (d < 1 && d > 0.72) hr(ctx, x, y, 1, 1, "#e85d75");
      else if (d <= 0.72) hr(ctx, x, y, 1, 1, "#ffb3c1");
    }
    // Entrada redonda na frente
    for (let y = 0; y < z; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - w / 2, (y - z) * 1.3) < 24) hr(ctx, x, h + y, 1, 1, HC.hole);
    // Poste de sisal no canto
    hr(ctx, w - 18, h - 40, 12, 40, "#d8c08a"); for (let y = h - 40; y < h; y += 4) hr(ctx, w - 18, y, 12, 1, "#a38c68");
    return { c, oy: -z };
  },

  rack(f) {
    const w = f.rect[2] * HT, h = f.rect[3] * HT, z = 16;
    const tv = HOUSE.furniture.find(x => x.id === "rack").tv;
    const c = newCanvas(w + SH, h + z + SH), ctx = c.getContext("2d");
    dropShadow(ctx, z, 0, 0, w, h);
    block(ctx, z, 0, 0, w, h, z, HC.wood, HC.woodD);
    // Aberturas dos nichos (do lado do sofá)
    for (let i = 0; i < 4; i++) hr(ctx, 12 + i * (w - 24) / 4, 2, (w - 24) / 4 - 10, 8, HC.woodDD);
    const r = hrng(41);
    for (let y = 14; y < h - 6; y += 6) hr(ctx, Math.floor(r() * w * 0.5), y, 50 + Math.floor(r() * w * 0.4), 1, HC.woodL);
    // Faixa de fios e tomadas atrás da TV
    hr(ctx, 0, (4 * HT), w, 2 * HT - z, HC.woodD);
    for (let x = 20; x < w - 20; x += 37) hr(ctx, x, 4 * HT + 6, 2, 2 * HT - z - 10, HC.tvD);
    // TV de costas para a câmera, tela virada para o sofá: canvas à parte, desenhado na frente de quem está no rack
    const tw = tv[2] * HT, th = tv[3] * HT, tz = 62;
    const tc = newCanvas(tw, th + tz), t = tc.getContext("2d");
    hr(t, tw / 2 - 30, th + tz - 8, 60, 8, HC.tvD);
    hr(t, 0, 0, tw, th, HC.tvL);
    hr(t, 0, th, tw, tz - 8, HC.tv);
    for (let x = 40; x < tw - 40; x += 10) hr(t, x, th + 12, 4, 20, HC.tvD);
    hr(t, 0, 0, tw, 1, HC.out); hr(t, 0, 0, 1, th + tz - 8, HC.out); hr(t, tw - 1, 0, 1, th + tz - 8, HC.out); hr(t, 0, th + tz - 9, tw, 1, HC.out);
    return { c, oy: -z, tv: { c: tc, x: tv[0] * HT, y: tv[1] * HT - z - tz + 8, sortY: (tv[1] + tv[3]) * HT } };
  },

  planta(f) {
    const [cx, cy, rad] = f.circle, [px, py, pr] = f.pot;
    const w = f.rect[2] * HT, h = f.rect[3] * HT, zl = 60;
    const c = newCanvas(w + SH, h + zl + SH), ctx = c.getContext("2d");
    const ox = f.rect[0] * HT, oy = f.rect[1] * HT - zl;
    const P = (x, y) => [x * HT - ox, y * HT - oy];
    // Vaso de barro
    const [vx, vy] = P(px, py), vr = pr * HT, vz = 26;
    for (let y = -vr * 0.5; y < vr * 0.5; y++) for (let x = -vr; x <= vr; x++) if ((x / vr) ** 2 + (y / (vr * 0.5)) ** 2 <= 1) hr(ctx, vx + x + 3, vy + y + 3, 1, 1, HC.shadow);
    hr(ctx, vx - vr * 0.85, vy - vz, vr * 1.7, vz, HC.pot);
    hr(ctx, vx - vr * 0.85, vy - vz, 3, vz, HC.potL); hr(ctx, vx + vr * 0.85 - 4, vy - vz, 4, vz, HC.potD);
    hr(ctx, vx - vr, vy - vz - 6, vr * 2, 7, HC.potL); hr(ctx, vx - vr + 3, vy - vz - 5, vr * 2 - 6, 4, HC.dirt);
    // Folhas largas saindo do vaso
    const r = hrng(51);
    const [lx, ly] = P(cx, cy);
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2, d = (0.35 + r() * 0.65) * rad * HT;
      const ex = lx + Math.cos(a) * d, ey = ly - 34 + Math.sin(a) * d * 0.55;
      const len = 18 + r() * 12;
      ctx.strokeStyle = HC.leafD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(vx, vy - vz - 4); ctx.lineTo(ex, ey); ctx.stroke();
      for (let t = -len; t <= len; t++) for (let s = -6; s <= 6; s++) {
        if ((t / len) ** 2 + (s / 6) ** 2 > 1) continue;
        const qx = ex + Math.cos(a) * t - Math.sin(a) * s * 0.9, qy = ey + (Math.sin(a) * t + Math.cos(a) * s) * 0.6;
        hr(ctx, qx, qy, 1, 1, s === 0 ? HC.leafLL : s < -3 ? HC.leafD : (t + s) % 5 === 0 ? HC.leafLL : i % 2 ? HC.leaf : HC.leafL);
      }
    }
    return { c, oy: -zl };
  },
};

/** Canvas de cada móvel: { c, oy } (desenhar em rect.x*T, rect.y*T + oy). `back` só nas cadeiras: n ou s. */
function furnitureSprite(f, back) {
  const kind = f.kind || f.id;
  return FURN_DRAW[kind](f, back);
}

/* ---------- Estados quebrados (a sala vai se degradando na rodada) ---------- */

/** Cadeira tombada de lado: o assento vira uma parede de madeira e as pernas apontam para o lado. Pegada 4×2 tiles. */
function chairTippedSprite(dir) {
  const w = 4 * HT, h = 2 * HT, z = 22;
  const c = newCanvas(w + SH + 20, h + z + SH), ctx = c.getContext("2d");
  const ox = dir < 0 ? 20 : 0;
  hr(ctx, ox + 4, z + 6, w - 4, h - 6, HC.shadow);
  // Assento em pé (visto de cima fica a borda; de frente, o estofado)
  block(ctx, z, ox, 8, w, h - 16, z, HC.woodD, HC.woodL);
  hr(ctx, ox + 10, z + h - 16 - z + 3, w - 20, z - 8, "#e85d75");
  hr(ctx, ox + 10, z + h - 16 - z + 3, w - 20, 2, "#ff8aa0");
  // Pernas para o lado
  const lx = dir < 0 ? 0 : w;
  for (const ly of [14, h - 14]) hr(ctx, dir < 0 ? lx : lx - 2, z + ly - 10, 22, 5, HC.woodDD);
  // Encosto caído no chão
  hr(ctx, dir < 0 ? ox + w - 26 : ox + 4, z + h - 6, 22, 5, HC.wood);
  return { c, ox: -ox, oy: -z };
}

/** Planta deitada no chão depois que o jarro espatifou. dir = 1 caiu para a direita, -1 para a esquerda. */
function plantFallenSprite(dir) {
  const w = 120, h = 60;
  const c = newCanvas(w, h), ctx = c.getContext("2d");
  const r = hrng(57);
  const bx = dir > 0 ? 18 : w - 18, by = h - 18;
  // Torrão de terra com raízes
  for (let y = -8; y <= 8; y++) for (let x = -10; x <= 10; x++) if ((x / 10) ** 2 + (y / 8) ** 2 <= 1) hr(ctx, bx + x, by + y, 1, 1, r() > 0.7 ? "#6a4a32" : HC.dirt);
  for (let i = 0; i < 18; i++) {
    const a = (r() - 0.5) * 1.3, len = 40 + r() * 50;
    const ex = bx + dir * Math.cos(a) * len, ey = by - 6 + Math.sin(a) * len * 0.45;
    ctx.strokeStyle = HC.leafD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, by - 4); ctx.lineTo(ex, ey); ctx.stroke();
    for (let t = -12; t <= 12; t++) for (let k = -5; k <= 5; k++) {
      if ((t / 12) ** 2 + (k / 5) ** 2 > 1) continue;
      hr(ctx, ex + dir * t, ey + k * 0.6, 1, 1, k === 0 ? HC.leafLL : k < -2 ? HC.leafD : i % 2 ? HC.leaf : HC.leafL);
    }
  }
  return { c, bx, by };
}

/** TV caída de cara no chão, na frente do rack. Pegada = tip.fallen. */
function tvFallenSprite(rect) {
  const w = rect[2] * HT, h = rect[3] * HT, z = 10;
  const c = newCanvas(w + SH, h + z + SH), ctx = c.getContext("2d");
  dropShadow(ctx, z, 0, 0, w, h);
  block(ctx, z, 0, 0, w, h, z, HC.tv, HC.tvD);
  for (let x = 30; x < w - 30; x += 10) hr(ctx, x, 14, 4, h - 28, HC.tvD);
  hr(ctx, w / 2 - 30, h / 2 - 6, 60, 12, HC.tvL);
  // Pé quebrado jogado do lado
  hr(ctx, w - 40, h + z - 4, 26, 6, HC.tvL); hr(ctx, w - 40, h + z - 4, 26, 1, HC.out);
  return { c, oy: -z };
}

/* ---------- Itens pequenos ---------- */
const ITEM_DRAW = {
  copo(ctx, x, y, down, dir = 1) {
    x = Math.round(x); y = Math.round(y);
    if (!down) {
      hr(ctx, x - 4, y - 1, 11, 3, "rgba(42,37,64,.25)");
      hr(ctx, x - 5, y - 15, 10, 15, "#d8f1ff"); hr(ctx, x - 4, y - 9, 8, 8, "#6eb4f0");
      hr(ctx, x - 5, y - 15, 10, 2, "#ffffff"); hr(ctx, x - 4, y - 12, 1, 9, "#ffffff");
      hr(ctx, x - 5, y - 15, 1, 15, "#9fb8cc"); hr(ctx, x + 4, y - 15, 1, 15, "#9fb8cc");
      return;
    }
    // Deitado
    hr(ctx, x - 7, y - 1, 15, 3, "rgba(42,37,64,.25)");
    hr(ctx, x - 7, y - 9, 15, 9, "#d8f1ff"); hr(ctx, dir > 0 ? x + 6 : x - 7, y - 10, 2, 11, "#ffffff");
    hr(ctx, x - 7, y - 9, 15, 1, "#9fb8cc"); hr(ctx, x - 7, y - 1, 15, 1, "#9fb8cc");
  },
  controle(ctx, x, y, down) {
    x = Math.round(x); y = Math.round(y);
    if (!down) {
      hr(ctx, x - 3, y - 8, 7, 16, "#1b1a24"); hr(ctx, x - 1, y - 6, 3, 2, "#e85d75"); hr(ctx, x - 1, y - 2, 3, 6, "#9a93b8");
      return;
    }
    // Caído de lado, tampa aberta e duas pilhas rolando
    hr(ctx, x - 8, y - 4, 16, 7, "#1b1a24"); hr(ctx, x - 6, y - 3, 2, 2, "#e85d75"); hr(ctx, x - 2, y - 3, 6, 2, "#9a93b8");
    hr(ctx, x + 9, y - 3, 7, 5, "#2b2938");
    hr(ctx, x - 16, y + 4, 8, 3, "#f5a623"); hr(ctx, x - 16, y + 4, 2, 3, "#2b2938");
    hr(ctx, x + 12, y + 6, 8, 3, "#f5a623"); hr(ctx, x + 18, y + 6, 2, 3, "#2b2938");
  },
  chinelo(ctx, x, y, down, rot = 0) {
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(rot);
    hr(ctx, -9, -4, 18, 9, "rgba(42,37,64,.2)");
    hr(ctx, -10, -6, 20, 9, HC.shoe2); hr(ctx, -10, -6, 20, 1, "#6aa0e8");
    hr(ctx, -6, -5, 2, 7, "#ffd166"); hr(ctx, -6, -2, 9, 2, "#ffd166");
    ctx.restore();
  },
};

/* ---------- Sujeira pintada no chão (fica até o fim da rodada) ---------- */
function paintDirt(ctx, cx, cy, r, seed) {
  const g = hrng(seed);
  for (let i = 0; i < r * r * 0.9; i++) {
    const a = g() * Math.PI * 2, d = Math.sqrt(g()) * r;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.6;
    hr(ctx, x, y, g() > 0.8 ? 2 : 1, 1, g() > 0.6 ? "#6a4a32" : g() > 0.3 ? HC.dirt : "#8a6a4a");
  }
}
function paintShards(ctx, cx, cy, r, colors, seed) {
  const g = hrng(seed);
  for (let i = 0; i < r * 1.6; i++) {
    const a = g() * Math.PI * 2, d = Math.sqrt(g()) * r;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.6;
    const col = colors[Math.floor(g() * colors.length)];
    const w = 1 + Math.floor(g() * 3), h = 1 + Math.floor(g() * 2);
    hr(ctx, x, y, w, h, col);
    if (g() > 0.7) hr(ctx, x, y, 1, 1, "#ffffff");
  }
}
const GLASS = ["#3d5a7a", "#5a7fa8", "#9fd8ff", "#2b2938"];
const CLAY = [HC.pot, HC.potD, HC.potL];
/** Pegada de gato: almofada e 3 dedinhos. */
function paintPaw(ctx, x, y, color) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = color;
  ctx.fillRect(x - 1, y, 3, 2);
  ctx.fillRect(x - 2, y - 2, 1, 1); ctx.fillRect(x, y - 3, 1, 1); ctx.fillRect(x + 2, y - 2, 1, 1);
}
