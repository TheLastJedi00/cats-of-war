/* ---------- Mobs: sprites 32x32 gerados por código (spec 007, Mariposa na spec 030) ----------
 * Barata de lado, olhando para a direita; a esquerda é o espelho.
 * Saída: MOB_FRAMES[id][anim] = lista de grades 32x32 com chaves da paleta (ou null).
 * Usado pelo preview da spec 007 e pelo scripts/export-sprites.mjs (mesma pasta pai).
 */
const MOB_N = 32;

const MOB_PAL = {
  barata: {
    o: "#160c07", // contorno
    d: "#3e2214", // carapaça escura
    m: "#6b3a1f", // carapaça
    l: "#9a5a2e", // carapaça clara
    h: "#d9a066", // brilho
    p: "#d8b47c", // faixa clara do escudo
    w: "#2a160c", // emenda das asas
    k: "#4a2814", // cabeça
    e: "#050302", // olho
    g: "#2b1a10", // pernas
    G: "#1a0f08", // pernas do outro lado
    a: "#6e4126", // antena
    A: "#3a2215", // antena do outro lado
    b: "#b07a4c", // barriga (de costas)
    f: "#f2ecff"  // piscando (dano)
  }
};

function mobBlank() { return Array.from({ length: MOB_N }, () => Array(MOB_N).fill(null)); }
function mobPut(g, x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x >= 0 && x < MOB_N && y >= 0 && y < MOB_N) g[y][x] = c;
}
function mobLine(g, x0, y0, x1, y1, c) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2));
  for (let i = 0; i <= n; i++) mobPut(g, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c);
}
/** Elipse girada; shade(nx, ny) escolhe a cor pela posição normalizada (-1 a 1). */
function mobEllipse(g, cx, cy, rx, ry, rot, shade) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  for (let y = 0; y < MOB_N; y++) for (let x = 0; x < MOB_N; x++) {
    const px = x + 0.5 - cx, py = y + 0.5 - cy;
    const lx = px * cs + py * sn, ly = -px * sn + py * cs;
    const nx = lx / rx, ny = ly / ry;
    if (nx * nx + ny * ny <= 1) g[y][x] = shade(nx, ny);
  }
}
/** Contorno por dentro: pixel do corpo com vizinho vazio vira contorno. */
function mobOutline(g, body) {
  const edge = [];
  for (let y = 0; y < MOB_N; y++) for (let x = 0; x < MOB_N; x++) {
    if (!body.has(g[y][x])) continue;
    const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !(g[y + dy] && g[y + dy][x + dx]));
    if (out) edge.push([x, y]);
  }
  for (const [x, y] of edge) g[y][x] = "o";
}

/* Pose da barata:
 * tilt (rad, negativo = frente para cima), dy, headDx, mand (0 fechada, 1, 2 aberta),
 * ant/antFar (ângulo da base em graus, 0 = frente, negativo = para cima), bend (curva por segmento),
 * legs(i, far) -> { swing, lift }, flash */
function roachGrid(P) {
  const g = mobBlank();
  const pivot = [8, 28.5];
  const OX = -2.5; // corpo um pouco à esquerda: sobra espaço para as antenas
  const T = (x, y) => {
    const dx = x - pivot[0], dy = y - pivot[1], c = Math.cos(P.tilt || 0), s = Math.sin(P.tilt || 0);
    return [pivot[0] + dx * c - dy * s + OX, pivot[1] + dx * s + dy * c + (P.dy || 0)];
  };
  const legs = P.legs || (() => ({ swing: 0, lift: 0 }));
  const hips = [20.5, 16, 11], reach = [6.5, 1.5, -7.5], knee = [1.2, 0.2, -1.6];
  const drawLegs = (far) => legs && hips.forEach((hx, i) => {
    const { swing, lift } = legs(i, far);
    const [x0, y0] = T(hx + (far ? 1.4 : 0), far ? 25.4 : 26.4);
    const fx = hx + (far ? 1.4 : 0) + reach[i] + swing + OX, fy = (far ? 28.7 : 29.7) - lift;
    const kx = (x0 + fx) / 2 + knee[i], ky = Math.min(y0, fy) - 2.2;
    mobLine(g, x0, y0, kx, ky, far ? "G" : "g");
    mobLine(g, kx, ky, fx, fy, far ? "G" : "g");
  });
  const antenna = (base, ang, bend, c) => {
    let [x, y] = base, a = ang;
    for (let i = 0; i < 7; i++) {
      const nx = x + Math.cos(a * Math.PI / 180) * 1.9, ny = y + Math.sin(a * Math.PI / 180) * 1.9;
      mobLine(g, x, y, nx, ny, c); x = nx; y = ny; a += bend;
    }
  };
  const hd = P.headDx || 0;

  drawLegs(true);
  antenna(T(26.6 + hd, 23.6), (P.antFar ?? P.ant) + 10, P.bend, "A");

  const body = new Set(["d", "m", "l", "h", "p", "k", "w"]);
  const [bx, by] = T(14, 24.2);
  mobEllipse(g, bx, by, 9.6, 4.3, P.tilt || 0, (nx, ny) =>
    Math.abs(ny + 0.25) < 0.07 && nx < 0.7 && nx > -0.8 ? "w" : ny < -0.5 ? (nx > -0.3 && nx < 0.45 ? "h" : "l") : ny < 0.15 ? "m" : "d");
  const [px, py] = T(22.4, 23.3);
  mobEllipse(g, px, py, 3.9, 3.3, P.tilt || 0, (nx, ny) => (Math.hypot(nx, ny) > 0.6 && ny < 0.45 ? "p" : ny > 0.4 ? "m" : "d"));
  const [hx, hy] = T(26.3 + hd, 25.6);
  mobEllipse(g, hx, hy, 2.2, 2.5, P.tilt || 0, () => "k");
  mobOutline(g, body);
  const [ex, ey] = T(26.9 + hd, 24.6);
  mobPut(g, ex, ey, "e");
  if (P.mand) {
    const [mx, my] = T(28.6 + hd, 26.6);
    mobPut(g, mx, my, "o");
    if (P.mand > 1) { mobPut(g, mx + 0.8, my - 0.9, "o"); mobPut(g, mx + 0.8, my + 0.9, "o"); }
  }
  const [cx, cy] = T(4.6, 23.4);
  mobLine(g, cx, cy, cx - 1.8, cy - 1, "g");

  drawLegs(false);
  antenna(T(27.6 + hd, 23.8), P.ant, P.bend, "a");

  if (P.flash) for (const row of g) row.forEach((c, x) => { if (c && c !== "e") row[x] = "f"; });
  return g;
}

/** Barata de costas, pernas para cima mexendo. */
function roachDead(f) {
  const g = mobBlank();
  const body = new Set(["d", "m", "l", "b", "k", "p"]);
  mobEllipse(g, 15, 26, 9.6, 4, 0, (nx, ny) => (ny < 0.1 ? (Math.floor((nx + 1) * 5) % 2 ? "b" : "l") : "d"));
  mobEllipse(g, 24, 26.5, 3.6, 3, 0, (nx, ny) => (ny < 0 ? "p" : "d"));
  mobEllipse(g, 27.6, 27, 2, 2.2, 0, () => "k");
  mobOutline(g, body);
  const w = [0, 1, 0, -1][f % 4];
  [[20, 1], [15, -1], [10, 1]].forEach(([x, s], i) => {
    const kx = x + (i - 1) * 1.5 + s * w, ky = 18.5;
    mobLine(g, x, 22.5, kx, ky, "g");
    mobLine(g, kx, ky, kx + (i - 1) * 1.6 - s * w, 16 + (i % 2), "g");
    mobLine(g, x + 1.5, 22.5, kx + 1.5, ky + 0.5, "G");
  });
  mobLine(g, 29, 26, 31, 28.5, "a");
  mobLine(g, 29, 27, 31, 30, "A");
  return g;
}

const tripod = (f) => (i, far) => {
  const phase = f * Math.PI / 2 + ((i % 2 === 0) !== far ? 0 : Math.PI);
  return { swing: 2.2 * Math.sin(phase), lift: Math.max(0, Math.cos(phase)) * 1.3 };
};

const MOB_ANIMS = {
  barata: {
    idle:    { label: "Parada",    frames: 4, fps: 6,  pose: f => roachGrid({ ant: -74 + 8 * Math.sin(f * Math.PI / 2), antFar: -66 + 8 * Math.cos(f * Math.PI / 2), bend: 7 }) },
    run:     { label: "Correndo",  frames: 4, fps: 14, pose: f => roachGrid({ ant: -58 + (f % 2) * 5, antFar: -50, bend: 5, legs: tripod(f) }) },
    windup:  { label: "Empinando", frames: 4, fps: 12, pose: f => roachGrid({ tilt: -0.2, ant: f % 2 ? -92 : -62, antFar: f % 2 ? -64 : -90, bend: 7, mand: 1,
                                                                              legs: (i) => ({ swing: i === 0 ? 1.5 : 0, lift: i === 0 ? 2.2 : 0 }) }) },
    charge:  { label: "Investida", frames: 2, fps: 16, pose: f => roachGrid({ tilt: 0.05, dy: 0.5, ant: -172, antFar: -176, bend: 2,
                                                                              legs: (i) => ({ swing: f ? -3.2 : -1.6, lift: 0 }) }) },
    bite:    { label: "Mordida",   frames: 3, fps: 12, pose: f => roachGrid({ tilt: 0.04, headDx: [1, 2, 0.5][f], mand: [1, 2, 1][f], ant: -66, bend: 7 }) },
    hurt:    { label: "Dano",      frames: 2, fps: 12, pose: f => roachGrid({ ant: -84, bend: 5, flash: f === 0 }) },
    dead:    { label: "Derrotada", frames: 4, fps: 8,  pose: f => roachDead(f) }
  }
};

/* ---------- Mariposa (#M02, spec 030) ----------
 * De lado, voando para a direita; a esquerda é o espelho. Asas com ocelo dourado,
 * antenas plumosas, pó das asas e queda girando.
 */
MOB_PAL.mariposa = {
  o: "#140d12", // contorno
  b: "#4a3326", // corpo
  B: "#6e4c38", // corpo claro
  F: "#8f6d52", // pelo do tórax
  w: "#6d5a7e", // asa (cinza-arroxeada)
  W: "#4a3d59", // asa escura / asa do outro lado
  L: "#9a8ab0", // borda clara da asa
  g: "#e0b04a", // ocelo dourado
  G: "#6b3f1a", // miolo do ocelo
  r: "#ffe08a", // ocelo acendendo (aviso do mergulho)
  a: "#dcd2bb", // antena plumosa
  A: "#a89c84", // antena do outro lado
  e: "#050302", // olho
  d: "#f3e3a0", // pó
  D: "#fff7d1", // pó brilhando
  f: "#f2ecff"  // piscando (dano)
};

/* Pose da mariposa:
 * flap (-1 asas no alto, 0 abertas, 1 lá embaixo), fold (1 = asas dobradas para trás, mergulho),
 * rot (rad, positivo = nariz para baixo), dx/dy (deslocamento), glow (ocelos acesos),
 * dust (0..1, nuvem saindo das asas), flash, ant (ângulo das antenas, graus). */
function mothGrid(P) {
  const g = mobBlank();
  const C = [15.5 + (P.dx || 0), 19 + (P.dy || 0)];
  const rot = P.rot || 0;
  const T = (x, y) => {
    const dx = x - 15.5, dy = y - 19, c = Math.cos(rot), s = Math.sin(rot);
    return [C[0] + dx * c - dy * s, C[1] + dx * s + dy * c];
  };
  const flap = P.flap ?? 0;
  const fold = P.fold || 0;
  // Ângulo da asa a partir do ombro: -105° (alto) .. +55° (baixo); dobrada aponta para trás (~200°).
  const open = -25 + flap * 80;
  const wingDeg = open * (1 - fold) + 195 * fold;
  const wing = (deg, len, wide, shoulder, main, edge, eyes) => {
    const a = (deg * Math.PI) / 180 + rot;
    const [sx, sy] = T(shoulder[0], shoulder[1]);
    // Asa de trás (menor, abre um pouco mais para trás) e asa da frente, larga e triangular.
    const hb = a - 0.55 * (1 - fold) + 0.25 * fold;
    mobEllipse(g, sx + Math.cos(hb) * len * 0.36, sy + Math.sin(hb) * len * 0.36, len * 0.42, wide * 0.8, hb, (nx, ny) => (nx > 0.55 ? edge : main));
    const cx = sx + Math.cos(a) * len * 0.5, cy = sy + Math.sin(a) * len * 0.5;
    mobEllipse(g, cx, cy, len * 0.56, wide, a, (nx, ny) => (nx > 0.6 || ny * (1 - nx * 0.4) < -0.8 ? edge : main));
    if (eyes) {
      const ox = Math.round(sx + Math.cos(a) * len * 0.6), oy = Math.round(sy + Math.sin(a) * len * 0.6);
      const ring = P.glow ? "r" : "g";
      for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) mobPut(g, ox + i, oy + j, ring);
      mobPut(g, ox, oy, "G");
    }
  };
  const antenna = (base, deg, c) => {
    let [x, y] = base, a = deg;
    for (let i = 0; i < 5; i++) {
      const nx = x + Math.cos((a * Math.PI) / 180 + rot) * 1.8, ny = y + Math.sin((a * Math.PI) / 180 + rot) * 1.8;
      mobLine(g, x, y, nx, ny, c);
      // plumas: um pixel de cada lado no meio da antena
      if (i === 2 || i === 3) mobPut(g, nx + Math.cos(((a - 90) * Math.PI) / 180 + rot), ny + Math.sin(((a - 90) * Math.PI) / 180 + rot), c);
      x = nx; y = ny; a += 9;
    }
  };

  // Asa do outro lado: aparece atrás, um pouco defasada.
  wing(wingDeg - 22, 11, 5, [13.5, 17.2], "W", "W", false);

  const body = new Set(["b", "B", "F", "w", "W", "L"]);
  // Abdômen felpudo (atrás) + tórax + cabeça.
  const [ax, ay] = T(10, 20);
  mobEllipse(g, ax, ay, 6.2, 2.9, rot - 0.08, (nx, ny) => (ny < -0.3 ? "B" : Math.floor((nx + 1) * 4) % 2 ? "b" : "B"));
  const [tx, ty] = T(16.5, 18.8);
  mobEllipse(g, tx, ty, 3.4, 3.1, rot, (nx, ny) => (ny < 0 ? "F" : "B"));
  const [hx, hy] = T(20.6, 18.6);
  mobEllipse(g, hx, hy, 2, 2.1, rot, () => "b");

  // Asa da frente, com o ocelo.
  wing(wingDeg, 12.5, 5.6, [14, 17], "w", "L", true);
  mobOutline(g, body);

  const [ex, ey] = T(21.4, 18.1);
  mobPut(g, ex, ey, "e");
  const ant = P.ant ?? -60;
  antenna(T(20.6, 16.9), ant - 8, "A");
  antenna(T(21.4, 17.1), ant, "a");
  // Perninhas penduradas.
  const [lx, ly] = T(16, 21.6);
  mobLine(g, lx, ly, lx + 1.5, ly + 2.2, "o");
  mobLine(g, lx - 2, ly, lx - 1.2, ly + 2.4, "o");

  if (P.dust) {
    const n = Math.round(10 * P.dust);
    for (let i = 0; i < n; i++) {
      const px = 8 + ((i * 7) % 15) + (P.dust > 0.6 ? i % 3 : 0);
      const py = 22 + ((i * 5) % 9) * P.dust;
      mobPut(g, px, py, i % 3 ? "d" : "D");
    }
  }
  if (P.glow) {
    // brilhinhos em volta das asas no aviso do mergulho
    [[5, 6], [26, 8], [4, 14], [27, 4]].forEach(([x, y], i) => { if ((i + (P.glow | 0)) % 2) mobPut(g, x, y, "D"); });
  }
  if (P.flash) for (const row of g) row.forEach((c, x) => { if (c && c !== "e") row[x] = "f"; });
  return g;
}

/** Mariposa caída de costas, asas fechadas, antenas tremendo. */
function mothDead(f) {
  if (f < 2) return mothGrid({ flap: -0.9, rot: f ? 2.2 : 1.0, dy: f ? 3 : 0, ant: -40 });
  const g = mobBlank();
  const body = new Set(["b", "B", "w", "W", "L"]);
  mobEllipse(g, 15, 27.5, 10, 2.6, 0, (nx, ny) => (ny < 0 ? "w" : "W"));
  mobEllipse(g, 14, 25.2, 7, 2.4, 0, (nx) => (Math.floor((nx + 1) * 4) % 2 ? "b" : "B"));
  mobEllipse(g, 22, 25, 2, 2, 0, () => "b");
  mobOutline(g, body);
  mobPut(g, 12, 27, "g"); mobPut(g, 13, 27, "g");
  const w = f === 2 ? 0 : 1;
  mobLine(g, 23, 23.5, 27, 20 + w, "a");
  mobLine(g, 22, 23.5, 25, 19.5 - w, "A");
  mobLine(g, 14, 23, 13 + w, 19.5, "o");
  mobLine(g, 17, 23, 18 - w, 19.8, "o");
  return g;
}

MOB_ANIMS.mariposa = {
  idle:   { label: "Pairando",   frames: 4, fps: 6,  pose: f => mothGrid({ flap: [-0.9, -0.2, 0.5, -0.2][f], dy: [0, -1, 0, 1][f], ant: -62 + (f % 2) * 6 }) },
  run:    { label: "Voando",     frames: 4, fps: 14, pose: f => mothGrid({ flap: [-1, 0, 1, 0][f], rot: 0.12, ant: -32 }) },
  windup: { label: "Mira",       frames: 4, fps: 12, pose: f => mothGrid({ flap: f % 2 ? -1 : -0.75, glow: 1 + f, dy: -1, ant: -78 }) },
  charge: { label: "Mergulho",   frames: 2, fps: 16, pose: f => mothGrid({ fold: 1, rot: 0.42, dx: f, ant: -170 }) },
  bite:   { label: "Pó das Asas", frames: 3, fps: 12, pose: f => mothGrid({ flap: [-1, 0.9, -0.6][f], dust: [0.3, 0.7, 1][f], ant: -60 }) },
  hurt:   { label: "Dano",       frames: 2, fps: 12, pose: f => mothGrid({ flap: 0.4, rot: -0.2, flash: f === 0, ant: -90 }) },
  dead:   { label: "Derrotada",  frames: 4, fps: 8,  pose: f => mothDead(f) }
};

const mirrorGrid = (g) => g.map(row => [...row].reverse());

/** MOB_FRAMES[id][anim_right|anim_left] = quadros. */
const MOB_FRAMES = {};
for (const [id, anims] of Object.entries(MOB_ANIMS)) {
  MOB_FRAMES[id] = {};
  for (const [a, A] of Object.entries(anims)) {
    const frames = [...Array(A.frames)].map((_, f) => A.pose(f));
    MOB_FRAMES[id][`${a}_right`] = frames;
    MOB_FRAMES[id][`${a}_left`] = frames.map(mirrorGrid);
  }
}

function drawMobSprite(canvas, grid, pal, ox = 0) {
  const ctx = canvas.getContext("2d");
  if (!ox) ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < MOB_N; y++) for (let x = 0; x < MOB_N; x++) {
    const c = grid[y][x];
    if (!c) continue;
    ctx.fillStyle = pal[c] || "#ff00ff";
    ctx.fillRect(ox + x, y, 1, 1);
  }
}
