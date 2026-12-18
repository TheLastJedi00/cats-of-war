/* ---------- Mariposa (#M02): sprites 32x32 gerados por código (spec 030) ----------
 * Mariposa de lado, voando para a direita; a esquerda é o espelho.
 * Usa os helpers de scripts/sprites/mobs.js (mobBlank, mobPut, mobLine, mobEllipse, mobOutline, mirrorGrid).
 * Na execução da spec (task 1.3), este bloco vai para scripts/sprites/mobs.js, antes do laço que monta MOB_FRAMES;
 * aqui no preview ele roda depois e registra MOB_FRAMES.mariposa sozinho.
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

MOB_FRAMES.mariposa = {};
for (const [a, A] of Object.entries(MOB_ANIMS.mariposa)) {
  const frames = [...Array(A.frames)].map((_, f) => A.pose(f));
  MOB_FRAMES.mariposa[`${a}_right`] = frames;
  MOB_FRAMES.mariposa[`${a}_left`] = frames.map(mirrorGrid);
}
