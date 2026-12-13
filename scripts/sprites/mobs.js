/* ---------- Mobs: sprites 32x32 gerados por código (spec 007) ----------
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
