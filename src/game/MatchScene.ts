import Phaser from "phaser";
import { mobAttackSoundId, playSfx, REMOTE_SFX_GAIN, ROACH_SFX_GAIN, type NetSfxId } from "../audio/sounds";
import { SpecialSound, specialForOpening } from "../audio/specialSound";
import { MURALHA_S, NINHADA_S, SURTO_S, TRES_S } from "../combat/CatFighter";
import type { FloorItem } from "../combat/items";
import { jumpStats } from "../data/moves";
import { Litter, type KittenCat } from "../match/kittens";
import { moveIn, type Move } from "../data/moves";
import { CLASSES, getCharacter } from "../data/characters";
import { catDerived } from "../data/dex";
import { CAT_SPAWNS, furniture, LEVEL_Z, ROACH_ENTRIES, TILE, type Point } from "../data/house";
import { getMob, type MobId } from "../data/mobs";
import { BELL_DETECTION_BONUS, BELL_MAX_SPEED, BELL_TAG_R, type BellEvent, type BellState } from "../match/bell";
import {
  clockLabel,
  ENTRY_NAMES,
  hordes,
  hordeStatus,
  leftToSpawn,
  makePlan,
  phaseAt,
  TOTAL_ROACHES,
  totalSpawns,
  warningAt,
  wavesText,
  type EntryId,
  type HordeStatus,
  type NightPhase,
  type NightPlan,
} from "../match/night";
import { highlightPointsBase, Scoreboard, type ScoreJSON } from "../match/score";
import { MatchSim, type Bite, type SimAction, type SimCat } from "../match/sim";
import type { WhimState, WhimSummary } from "../match/whims";
import type { MatchChannel, NetItem, NetMess } from "../net/MatchChannel";
import { CATS, type CatId } from "../net/MatchService";
import { PositionSender } from "../net/positionSender";
import type { PosUpdate, RoomChannel, RoomPlayer } from "../net/RoomChannel";
import { floatText } from "./effects";
import type { HouseMapOptions } from "./HouseMap";
import type { HdHooks } from "./hd/HdLighting";
import { RemoteCat } from "./RemoteCat";
import { toNet, type PropEvent } from "./houseProps";
import { NetRoach, type RoachSink } from "./NetRoach";
import { puff } from "./scene";
import type { ScratchPost } from "./ScratchPost";
import type { Target } from "./targets";
import { CORALINE_LAND_HEAL, TrainingScene, type TrainingData } from "./TrainingScene";

export interface MatchData extends TrainingData {
  match: MatchChannel;
  /** Multiplayer: canal da sala (posições e integrantes). Sem ele, noite solo. */
  room: RoomChannel | null;
  uid: string;
  /** Começo da partida, ms (relógio do servidor). */
  startsAt: number;
  /** Relógio do servidor, ms. */
  clock: () => number;
  /** A noite acabou (o anfitrião marcou o fim). */
  onEnded?: () => void;
  /**
   * Patente (tier 1 a 7) deste jogador na fila da partida (spec 030). Só a do anfitrião
   * vale: ela vai no plano da noite e decide os mobs.
   */
  tier?: number;
}

export interface HighlightHudRow {
  uid: string;
  cat: CatId;
  username: string;
  points: number;
  hasBell: boolean;
  isMe: boolean;
}

/** O que o HUD da partida mostra. */
export interface MatchHud {
  phase: NightPhase;
  clock: string;
  points: number;
  killed: number;
  total: number;
  alive: number;
  warning: { text: string; secs: number } | null;
  hordes: { hour: string; text: string; status: HordeStatus }[];
  /** Desmaiado: s até voltar. */
  faintLeft: number | null;
  host: boolean;
  ended: boolean;
  /** Spec 024: rivalidade ao vivo (multiplayer) e Caprichos. */
  solo: boolean;
  highlights: HighlightHudRow[];
  bell: BellState | null;
  bellToast: string | null;
  whim: (WhimState & { secsLeft: number; progressPct: number }) | null;
}

/** Desmaiado: volta depois de tanto tempo, s. */
export const FAINT_S = 5;
/** Estado das baratas e placar: a cada tanto, ms. */
const SNAP_EVERY_MS = 125;
const SCORE_EVERY_MS = 250;
/** Duração de cada especial de 10 s, para o zumbido dos aliados. */
const SPECIAL_S: Record<string, number> = {
  "muralha-de-pelos": MURALHA_S,
  "tres-da-manha": TRES_S,
  "tempestade-de-pelos": moveIn("nezuko", "especial").ticks ?? 3,
  "surto-laranja": SURTO_S,
  "ninhada-em-acao": NINHADA_S,
};

/**
 * A partida (spec 009): a sala de noite com os 3 gatos e as hordas de baratas. Reaproveita
 * todo o combate do treino; muda quem decide as baratas (o anfitrião, pela MatchSim) e o
 * que vai pela rede (posições, golpes, ataques, bagunça e placar).
 */
export class MatchScene extends TrainingScene {
  private md!: MatchData;
  private readonly net = new Map<string, NetRoach>();
  private readonly remotes = new Map<string, { cat: RemoteCat; player: RoomPlayer }>();
  private readonly early = new Map<string, PosUpdate>();
  private members: RoomPlayer[] = [];
  private hostUid: string | null = null;
  private plan: NightPlan | null = null;
  private sim: MatchSim | null = null;
  private becoming = false;
  private claiming = false;
  private score: ScoreJSON | null = null;
  private sender = new PositionSender();
  private faintAt: number | null = null;
  private lastSnap = 0;
  private lastScore = 0;
  private scoreKey = "";
  private ended = false;
  private endSent = false;
  private myChinelo = false;
  private lastPhase: NightPhase = "prep";
  private lastHorde = -1;
  private offs: (() => void)[] = [];
  private markers!: Phaser.GameObjects.Graphics;
  private markerTexts = new Map<EntryId, Phaser.GameObjects.Text>();
  private arrows = new Map<EntryId, Phaser.GameObjects.Text>();
  private bellState: BellState | null = null;
  private whimState: WhimState | null = null;
  private bellKey = "";
  private whimKey = "";
  private bellGfx!: Phaser.GameObjects.Graphics;
  private bellImmuneText!: Phaser.GameObjects.Text;
  private lastBellEventAt = -1;
  private bellToast: { text: string; until: number } | null = null;
  private lastBellFloatAt = 0;

  constructor() {
    super("match");
  }

  init(data: TrainingData): void {
    super.init(data);
    this.md = data as MatchData;
    this.net.clear();
    this.remotes.clear();
    this.early.clear();
    this.members = [];
    this.hostUid = null;
    this.plan = null;
    this.sim = null;
    this.becoming = false;
    this.claiming = false;
    this.score = null;
    this.sender = new PositionSender();
    this.faintAt = null;
    this.ended = false;
    this.endSent = false;
    this.myChinelo = false;
    this.lastPhase = "prep";
    this.lastHorde = -1;
    this.offs = [];
    this.markerTexts.clear();
    this.arrows.clear();
  }

  // ---------- Pontos de extensão do treino ----------

  /** Holofote (spec 028): o meu gato e um foco menor, no tom da classe, em cada aliado à vista. */
  protected hdHooks(): HdHooks {
    return {
      ...super.hdHooks(),
      allies: () =>
        [...this.remotes.values()]
          .filter(({ cat }) => cat.sprite.visible && cat.sprite.alpha >= 0.99 && !cat.fainted)
          .map(({ cat, player }) => ({ x: cat.sprite.x, y: cat.sprite.y, color: parseInt(CLASSES[getCharacter(player.character).class].color.slice(1), 16) })),
    };
  }

  protected houseOptions(): HouseMapOptions {
    // TV pelo relógio do servidor: todos veem a mesma luz.
    return { eventTime: () => this.md.clock() / 1000, mess: true, night: true, log: (h) => this.log(h) };
  }

  protected startPoint(): Point {
    return this.spawnOf(this.data_.characterId);
  }

  protected makePosts(): ScratchPost[] {
    return [];
  }

  protected ready(): void {
    this.player.fighter.minHp = 0;
    this.player.onJump = (bounced) => this.md.match.sendSfx(bounced ? "jump_bounce" : "jump", this.t());
    this.room.onSlip = () => this.md.match.sendSfx("slip", this.t());
    this.markers = this.add.graphics().setDepth(9600);
    this.bellGfx = this.add.graphics().setDepth(10005);
    this.bellImmuneText = this.label("", "#ffd166").setDepth(10006).setVisible(false);
    for (const e of ROACH_ENTRIES) {
      const id = e.id as EntryId;
      this.markerTexts.set(id, this.label("", "#ffd166").setDepth(10003));
      this.arrows.set(id, this.label("", "#ffd166").setScrollFactor(0).setDepth(10004));
    }
    this.connect();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.offs.splice(0).forEach((off) => off());
      for (const s of this.allySpecials.values()) s.cancel();
    });
    this.log(`<b>${this.player.char.name}</b> na sala. Anoitecendo: as baratas começam a entrar às 00:00.`);
    this.data_.onReady?.();
  }

  protected locked(): boolean {
    return this.faintAt !== null || this.ended;
  }

  protected override maxSpeed(): number | null {
    if (this.bellState?.active && !this.bellState.finished && this.bellState.holder === this.md.uid) {
      return BELL_MAX_SPEED;
    }
    return null;
  }

  protected override onMoveFired(move: Move): void {
    // Spec 024: tapa de gato (Patada ou golpe físico de perto) tenta roubar o Guizo do portador.
    if (!this.md.room || !this.bellState?.active || this.bellState.finished) return;
    if (!this.bellState.holder || this.bellState.holder === this.md.uid) return;
    if (move.slot !== "padrao" && !move.physical) return;
    const target = this.remotes.get(this.bellState.holder);
    if (!target) return;
    if (Math.hypot(target.cat.at.x - this.player.x, target.cat.at.y - this.player.y) <= BELL_TAG_R + 12) {
      this.act({ type: "tag" });
    }
  }

  protected crush(r: Target, now: number): void {
    // Só quem derrubou o chinelo conta as baratas esmagadas (os outros só veem cair).
    if (this.myChinelo && r instanceof NetRoach) {
      r.crush(999, now);
      floatText(this, r.x, r.y - 28, "CHINELADA! +25", "#ffd166", true);
    }
  }

  /** Zumbido e fim do especial de cada aliado, mais baixos (spec 015). A rede manda só a abertura. */
  private readonly allySpecials = new Map<string, SpecialSound>();

  private onAllySpecial(uid: string, id: NetSfxId): void {
    const move = specialForOpening(id);
    if (!move) return;
    const seconds = SPECIAL_S[move] ?? 10;
    let s = this.allySpecials.get(uid);
    if (!s) {
      // O zumbido fica com a prioridade baixa da partitura; o fim, como os outros golpes dos aliados.
      s = new SpecialSound((sid) => playSfx(sid, sid.endsWith("_loop") ? { gain: REMOTE_SFX_GAIN } : { gain: REMOTE_SFX_GAIN, priority: 4 }));
      this.allySpecials.set(uid, s);
    }
    s.start(move, this.now(), seconds);
  }

  protected override onAttackSfx(id: NetSfxId, transpose = 0): void {
    playSfx(id, { transpose });
    this.md.match.sendSfx(id, this.t());
  }

  // ---------- Coraline pela rede (spec 027) ----------

  protected override itemNow(): number {
    return this.t();
  }

  protected override ownerUid(): string {
    return this.md.uid;
  }

  protected override onItemDropped(i: FloorItem): void {
    this.md.match.sendItem({ id: i.id, k: i.kind, v: i.v, x: i.x, y: i.y, l: i.level as 0 | 1 | 2, t: i.t });
  }

  protected override onItemGone(i: FloorItem): void {
    if (i.owner === this.md.uid) this.md.match.removeItem(i.id);
  }

  /** Comer pela rede: só o primeiro que marcar o item come. */
  protected override eatItem(item: FloorItem): void {
    this.eating.add(item.id);
    void this.md.match.takeItem(item.id).then((ok) => {
      this.eating.delete(item.id);
      if (!ok) return;
      this.items.take(item.id, this.md.uid);
      this.applyEat(item);
      this.md.match.sendSfx("item_comer", this.t());
    });
  }

  /** Itens de todos: aparecem, somem e, quando alguém come um item meu, ganho Energia. */
  private onNetItem(id: string, i: NetItem | null): void {
    if (!i) {
      this.items.remove(id);
      return;
    }
    this.items.add({ id, owner: i.uid, kind: i.k, v: i.v, x: i.x, y: i.y, level: i.l, t: i.t, by: i.by ?? null });
    if (i.by && i.uid === this.md.uid && i.by !== this.md.uid && !this.fed.has(id)) {
      this.fed.add(id);
      this.player.fighter.fedAlly();
      this.log(`<b>${this.nameOf(i.by)}</b> comeu ${i.k === "caca" ? "a sua caça" : "o seu petisco"}: +4 de Energia.`);
    }
  }

  protected override kittenCats(): KittenCat[] {
    const p = this.player;
    const cats: KittenCat[] = [{ uid: this.md.uid, x: p.x, y: p.y, level: p.level, fainted: this.faintAt !== null }];
    for (const { cat, player } of this.remotes.values()) cats.push({ uid: player.uid, x: cat.at.x, y: cat.at.y, level: cat.currentLevel, fainted: cat.fainted });
    return cats;
  }

  /** Na partida o anfitrião aplica as patadas dos filhotes; aqui é só desenho. */
  protected override kittensStrike(): boolean {
    return false;
  }

  protected override summonKittens(now: number): void {
    this.act({ type: "summon" });
    super.summonKittens(now);
  }

  protected override purrSources(): { x: number; y: number }[] {
    const out = super.purrSources().filter(() => this.faintAt === null);
    for (const { cat, player } of this.remotes.values()) if (player.character === "coraline" && !cat.fainted) out.push({ x: cat.at.x, y: cat.at.y });
    return out;
  }

  /** Som de um aliado: a Ninhada dele aparece aqui também, e o pouso da Coraline cura quem está perto. */
  private onAllyAction(uid: string, s: NetSfxId, t: number): void {
    const who = this.remotes.get(uid)?.player;
    if (!who) return;
    if (s === "atk_ninhada_em_acao") this.addLitter(new Litter(uid, t, this.kittenCats()));
    if ((s === "jump" || s === "jump_bounce") && who.character === "coraline")
      this.time.delayedCall(jumpStats("coraline").airMs, () => this.healFrom(CORALINE_LAND_HEAL, `pouso da ${who.username}`));
  }

  protected onProps(ev: PropEvent[]): void {
    const beforePct = this.map.mess.pct;
    super.onProps(ev);
    const deltaPct = this.map.mess.pct - beforePct;
    if (deltaPct > 0) this.act({ type: "mess_pts", pct: deltaPct });
    for (const e of toNet(ev)) {
      if (e.k === "chin") this.myChinelo = true;
      this.md.match.sendMess({ ...e, t: this.t() });
    }
    if (ev.some((e) => e.type === "chinelada_land")) {
      // Spec 024: se o chinelo cair sobre o portador do Guizo, derruba o Guizo.
      if (this.myChinelo && this.bellState?.holder) {
        const land = ev.find((e) => e.type === "chinelada_land") as { type: "chinelada_land"; at?: Point } | undefined;
        if (land?.at) {
          const holderPos =
            this.bellState.holder === this.md.uid
              ? { x: this.player.x, y: this.player.y }
              : this.remotes.get(this.bellState.holder)?.cat.at;
          if (holderPos && Math.hypot(holderPos.x - land.at.x, holderPos.y - land.at.y) <= 40) {
            this.act({ type: "slipper_hit", targetUid: this.bellState.holder });
          }
        }
      }
      this.myChinelo = false;
    }
  }

  protected updateRoaches(now: number, dt: number): void {
    for (const [id, r] of this.net) {
      const bleed = r.update(now, dt);
      if (bleed) this.hitPost(r, bleed, { flat: true, keepCamo: true, crit: false });
      if (r.faded(now)) {
        r.destroy();
        this.net.delete(id);
      }
    }
    this.roaches = [...this.net.values()];
  }

  // ---------- Tempo e estado ----------

  /** Tempo da partida, s (relógio do servidor). */
  t(): number {
    return (this.md.clock() - this.md.startsAt) / 1000;
  }

  get isHost(): boolean {
    return this.sim !== null;
  }

  hud(): MatchHud {
    const t = this.t();
    const plan = this.plan;
    const s = Scoreboard.from(this.score);
    const warn = plan ? warningAt(plan, t) : null;
    const st = plan ? hordeStatus(plan, t) : [];
    const solo = !this.md.room;

    const highlights: HighlightHudRow[] = solo
      ? []
      : this.members
          .filter((m) => Boolean(m.character))
          .map((m) => ({
            uid: m.uid,
            cat: m.character,
            username: m.username,
            points: highlightPointsBase(s.byCat[m.character]),
            hasBell: Boolean(this.bellState?.active && !this.bellState.finished && this.bellState.holder === m.uid),
            isMe: m.uid === this.md.uid,
          }))
          .sort((a, b) => b.points - a.points || (b.hasBell ? 1 : 0) - (a.hasBell ? 1 : 0));

    let whim: MatchHud["whim"] = null;
    if (this.whimState) {
      const w = this.whimState;
      const secsLeft = w.phase === "warn" ? Math.max(1, Math.ceil(w.startsAt - t)) : Math.max(0, Math.ceil(w.endsAt - t));
      const span = Math.max(1, w.endsAt - w.startsAt);
      const progressPct = w.phase === "warn" ? 100 : Math.max(0, Math.min(100, ((w.endsAt - t) / span) * 100));
      whim = { ...w, secsLeft, progressPct };
    }

    const nowMs = performance.now();
    const bellToast = this.bellToast && nowMs < this.bellToast.until ? this.bellToast.text : null;

    return {
      phase: phaseAt(t),
      clock: clockLabel(t),
      points: s.points,
      killed: s.killed,
      total: plan ? totalSpawns(plan) : TOTAL_ROACHES,
      alive: [...this.net.values()].filter((r) => r.alive).length,
      warning: warn ? { text: `${clockLabel(warn.horde.at)} — ${wavesText(warn.horde.waves)}`, secs: warn.secs } : null,
      hordes: plan ? hordes(plan).map((h, i) => ({ hour: clockLabel(h.at), text: wavesText(h.waves), status: st[i] })) : [],
      faintLeft: this.faintAt === null ? null : Math.max(0, Math.ceil(FAINT_S - (this.now() - this.faintAt))),
      host: this.isHost,
      ended: this.ended,
      solo,
      highlights,
      bell: this.bellState,
      bellToast,
      whim,
    };
  }

  /** Placar final e quem jogou com cada gato (para o resultado). */
  result(): {
    score: ScoreJSON;
    players: Partial<Record<CatId, string>>;
    messPct: number;
    solo: boolean;
    myCat: CatId;
    seed: number;
    whimsCompleted: WhimSummary[];
    totalMobs: number;
  } {
    const players: Partial<Record<CatId, string>> = { [this.player.char.id as CatId]: this.data_.playerName };
    for (const { player } of this.remotes.values()) players[player.character] = player.username;
    for (const p of this.members) players[p.character] = p.username;
    return {
      score: Scoreboard.from(this.score).toJSON(),
      players,
      messPct: this.map.mess.pct,
      solo: !this.md.room,
      myCat: this.player.char.id as CatId,
      seed: this.plan?.seed ?? 1,
      whimsCompleted: this.sim ? [...this.sim.whims.completed] : [],
      totalMobs: this.plan ? totalSpawns(this.plan) : TOTAL_ROACHES,
    };
  }

  // ---------- Rede ----------

  private connect(): void {
    const m = this.md.match;
    this.offs.push(
      m.onHost((h) => {
        this.hostUid = h;
        this.checkHost();
      }),
      m.onPlan((p) => {
        if (p) {
          this.plan = p;
          if (this.hostUid === this.md.uid) this.startSim();
        } else if (this.hostUid === this.md.uid) void m.setPlan(this.newPlan());
      }),
      m.onRoach((id, s) => this.onRoachSnap(id, s)),
      m.onScore((s) => (this.score = s)),
      m.onBell?.((b) => this.onBellUpdate(b)) ?? (() => {}),
      m.onWhim?.((w) => (this.whimState = w)) ?? (() => {}),
      m.onBites((b) => this.onBite(b)),
      m.onMess((e) => this.onNetMess(e)),
      // Golpes dos aliados: mais baixos e um pouco menos prioritários que os do próprio gato.
      m.onSfx((e) => {
        playSfx(e.s, { gain: REMOTE_SFX_GAIN, priority: 4 });
        this.onAllySpecial(e.uid, e.s);
        this.onAllyAction(e.uid, e.s, e.t);
      }),
      m.onItems((id, i) => this.onNetItem(id, i)),
      m.onEnded((e) => {
        if (!e || this.ended) return;
        this.ended = true;
        this.log("<b>Amanheceu!</b> A noite acabou.");
        this.md.onEnded?.();
      }),
    );
    const room = this.md.room;
    if (room) {
      this.offs.push(
        room.onPlayers((ps) => {
          this.members = ps;
          this.syncRemotes(ps);
          this.checkHost();
        }),
        room.onPosition((uid, pos) => {
          if (!pos) return;
          const r = this.remotes.get(uid);
          if (r) r.cat.push(pos, performance.now());
          else this.early.set(uid, pos);
        }),
      );
    } else {
      this.members = [{ uid: this.md.uid, username: this.data_.playerName, character: this.player.char.id as CatId, ready: true, joinedAt: 0 }];
      this.checkHost();
    }
  }

  /** Sem anfitrião (ou ele saiu da sala): o integrante mais antigo assume. */
  private checkHost(): void {
    const me = this.md.uid;
    const ids = this.members.map((p) => p.uid);
    if (!ids.includes(me)) return;
    if (this.hostUid === me) {
      if (!this.plan) void this.md.match.setPlan(this.newPlan());
      else this.startSim();
      return;
    }
    if (this.sim) {
      // Outro assumiu (não devia acontecer com as regras); larga a simulação.
      this.sim = null;
      this.becoming = false;
    }
    const free = this.hostUid === null || !ids.includes(this.hostUid);
    if (free && ids[0] === me && !this.claiming) {
      this.claiming = true;
      void this.md.match.claimHost(ids).finally(() => (this.claiming = false));
    }
  }

  /** Sorteio da noite com a patente do anfitrião (spec 030: do tier 2 em diante, mariposas). */
  private newPlan(): NightPlan {
    return makePlan(Math.floor(Math.random() * 2 ** 31), this.md.tier ?? 1);
  }

  /** Vira anfitrião: continua do último estado publicado (ou começa a noite). */
  private startSim(): void {
    if (this.sim || this.becoming || !this.plan) return;
    this.becoming = true;
    const plan = this.plan;
    void this.md.match.loadRoaches().then(({ t, roaches }) => {
      if (this.hostUid !== this.md.uid) {
        this.becoming = false;
        return;
      }
      const resumed = Object.keys(roaches).length > 0 || this.score !== null;
      const solo = !this.md.room;
      this.sim = resumed
        ? MatchSim.resume(plan, t, roaches, this.score, { solo, bell: this.bellState })
        : new MatchSim(plan, -Infinity, undefined, { solo });
      this.offs.push(this.md.match.onActions((a) => this.sim?.apply(a, this.t())));
      if (resumed) this.log("Você assumiu os mobs (o anfitrião saiu).");
    });
  }

  private sink: RoachSink = {
    hit: (id, dmg, chinelo) => this.act({ type: "hit", roach: id, dmg, chinelo }),
    status: (id, status, secs) => this.act({ type: "status", roach: id, status, secs }),
    push: (id, dx, dy, px) => this.act({ type: "push", roach: id, dx, dy, px }),
  };

  /** Ação deste jogador: o anfitrião aplica na hora; os outros mandam pela rede. */
  private act(a: DistributiveOmit<SimAction, "uid" | "cat">): void {
    const full = { ...a, uid: this.md.uid, cat: this.player.char.id as CatId } as SimAction;
    if (this.sim) this.sim.apply(full, this.t());
    else this.md.match.sendAction(full);
  }

  private onRoachSnap(id: string, s: Parameters<NetRoach["receive"]>[0] | null): void {
    const now = this.now();
    const r = this.net.get(id);
    if (!s) {
      r?.vanish(now);
      return;
    }
    if (r) r.receive(s, now);
    else if (s.s !== "dead" && s.s !== "gone") this.net.set(id, new NetRoach(this, id, getMob(s.m ?? "barata"), s, this.map, this.sink));
  }

  /** Mordida ou investida de uma barata no gato deste jogador. */
  private onBite(b: Bite): void {
    if (this.faintAt !== null || this.ended) return;
    const roach = this.net.get(b.roach);
    if (b.kind === "dodge") {
      floatText(this, this.player.x, this.player.y - 46, "ESQUIVA! +5", "#5fd38d", true);
      return;
    }
    // Spec 030: Pó das Asas — o gato decide tontura, imunidade e Muralha (DustGuard).
    if (b.kind === "dust") {
      this.dustStun(this.now(), b.stun);
      return;
    }
    const mob: MobId = roach?.mob.id ?? (b.roach.includes("-m") ? "mariposa" : "barata");
    const attack = mob === "mariposa" ? "mergulho" : b.kind === "bite" ? "mordida" : "investida";
    const atkSfx = mobAttackSoundId(mob, attack);
    if (atkSfx) playSfx(atkSfx, { gain: ROACH_SFX_GAIN });
    const knock = b.kind === "charge" && b.dir ? { dir: b.dir, px: b.knockback ?? 0 } : undefined;
    const dmg = this.hurtPlayer(b.base, roach, knock);
    if (b.kind === "charge") this.log(`<b>${mob === "mariposa" ? "Investida Rasante" : "Investida"}</b>: ${dmg} de dano.`);
  }

  /** Bagunça de outro jogador: aplica e desenha. */
  private onNetMess(e: NetMess): void {
    const now = this.now();
    const who = this.members.find((p) => p.uid === e.uid)?.username ?? "Alguém";
    this.map.handle(this.map.props.applyNet(e, now), now, who);
  }

  private syncRemotes(players: RoomPlayer[]): void {
    const me = this.md.uid;
    for (const p of players) {
      if (p.uid === me) continue;
      const r = this.remotes.get(p.uid);
      if (r) {
        r.player = p;
        r.cat.setName(p.username);
        r.cat.setCharacter(p.character);
        continue;
      }
      const cat = new RemoteCat(this, p.uid, p.username, p.character, this.spawnOf(p.character), this.map);
      const early = this.early.get(p.uid);
      if (early) cat.push(early, performance.now());
      this.early.delete(p.uid);
      this.remotes.set(p.uid, { cat, player: p });
    }
    for (const [uid, r] of this.remotes) {
      if (players.some((p) => p.uid === uid)) continue;
      r.cat.remove();
      this.remotes.delete(uid);
      this.log(`<b>${r.player.username}</b> saiu. A noite continua.`);
    }
  }

  // ---------- Quadro ----------

  update(time: number, delta: number): void {
    super.update(time, delta);
    const now = this.now();
    for (const s of this.allySpecials.values()) s.update(now);
    const dt = delta / 1000;
    const p = this.player;
    const f = p.fighter;

    // Desmaio: 5 s parado, depois volta na frente da toca com o HP cheio.
    if (f.fainted && this.faintAt === null && !this.ended) {
      this.faintAt = now;
      this.act({ type: "faint" });
      floatText(this, p.x, p.y - 44, "Desmaiou!", "#f26368", true);
      this.log(`<b>${p.char.name}</b> desmaiou. Volta em ${FAINT_S} s.`);
    }
    if (this.faintAt !== null) {
      p.sprite.setAlpha(0.45);
      if (now - this.faintAt >= FAINT_S) {
        this.faintAt = null;
        f.revive();
        const s = this.startPoint();
        puff(this, p.x, p.y - 10);
        p.body.x = s.x;
        p.body.y = s.y;
        p.body.level = 0;
        p.render();
        this.log(`<b>${p.char.name}</b> voltou.`);
      }
    }

    // Posição (com HP; camuflada ou invisível conta como escondida para os outros).
    if (this.md.room) {
      const st = p.state;
      const pos = this.sender.next({ ...st, hidden: st.hidden || f.fromCamo(now), hp: Math.max(0, Math.ceil(f.hp)) }, performance.now());
      if (pos) this.md.room.sendPosition(pos).catch(() => {});
      const pnow = performance.now();
      for (const r of this.remotes.values()) r.cat.update(pnow, dt);
    }

    // Spec 024: segurar o Guizo impede esconder/camuflar e mostra "+3/s" a cada segundo.
    if (this.bellState?.active && !this.bellState.finished && this.bellState.holder === this.md.uid) {
      this.room.reveal(now);
      f.camo = false;
      if (now - this.lastBellFloatAt >= 1) {
        this.lastBellFloatAt = now;
        floatText(this, p.x, p.y - 48 - p.z, "+3/s", "#ffd166", true);
      }
    }

    this.hostStep(now, dt);
    this.nightEvents();
    this.drawMarkers();
    this.drawBell();
  }

  /** Anfitrião: um passo da simulação e o que vai pela rede. */
  private hostStep(now: number, dt: number): void {
    const sim = this.sim;
    if (!sim) return;
    const t = this.t();
    const res = sim.step(t, dt, this.simCats(now), this.map.roachWorld(now));
    for (const b of res.bites) {
      if (b.to === this.md.uid) this.onBite(b);
      else this.md.match.sendBite(b);
    }
    // Faíscas da TV caída: choque nas baratas (sem dono).
    if (this.map.mess.tvBroken)
      for (const r of sim.roaches()) {
        const ai = sim.roach(r.id);
        if (!ai || ai.level !== 0) continue;
        const zap = this.map.sparkAt(ai, now);
        if (zap) sim.zap(r.id, zap.damage, zap.stunMs / 1000, t);
      }
    const ms = performance.now();
    if (ms - this.lastSnap >= SNAP_EVERY_MS) {
      this.lastSnap = ms;
      const snap = sim.snapshot();
      if (Object.keys(snap.set).length || snap.removed.length) void this.md.match.sendRoaches(snap).catch(() => {});
    }
    const key = JSON.stringify(sim.score.toJSON());
    if (key !== this.scoreKey && ms - this.lastScore >= SCORE_EVERY_MS) {
      this.scoreKey = key;
      this.lastScore = ms;
      void this.md.match.sendScore(sim.score.toJSON()).catch(() => {});
    }
    if (sim.bell) {
      const bJson = sim.bell.toJSON();
      const bKey = JSON.stringify({ h: bJson.holder, a: bJson.active, f: bJson.finished, i: bJson.immuneUntil, x: Math.round(bJson.x), y: Math.round(bJson.y), e: bJson.lastEvent?.at });
      if (bKey !== this.bellKey) {
        this.bellKey = bKey;
        this.onBellUpdate(bJson);
        void this.md.match.sendBell?.(bJson).catch(() => {});
      }
    }
    const wJson = sim.whims.snapshot();
    const wKey = JSON.stringify(wJson);
    if (wKey !== this.whimKey) {
      this.whimKey = wKey;
      this.whimState = wJson;
      void this.md.match.sendWhim?.(wJson).catch(() => {});
    }
    if (sim.ended && !this.endSent) {
      this.endSent = true;
      void this.md.match
        .sendRoaches(sim.snapshot())
        .then(() => this.md.match.sendScore(sim.score.toJSON()))
        .then(() => this.md.match.end())
        .catch(() => {});
    }
  }

  /** Os gatos como a simulação os vê. */
  private simCats(now: number): SimCat[] {
    const p = this.player;
    const f = p.fighter;
    const st = this.room.state;
    const [pcx, pcy] = furniture("planta").circle!;
    const shake = now < this.map.shakeUntil ? { x: pcx * TILE, y: pcy * TILE } : null;
    const cats: SimCat[] = [
      {
        uid: this.md.uid,
        cat: p.char.id as CatId,
        x: p.x,
        y: p.y,
        level: f.jumping ? p.jumpFrom : p.level,
        detection: catDerived(p.char).detection * (st.shade ? 0.5 : 1),
        hidden: f.fromCamo(now) || p.hidden,
        airborne: f.airborne,
        fainted: this.faintAt !== null,
        shake,
        inPlant: st.plant,
      },
    ];
    for (const { cat, player } of this.remotes.values())
      cats.push({
        uid: player.uid,
        cat: player.character,
        x: cat.at.x,
        y: cat.at.y,
        level: cat.currentLevel,
        detection: catDerived(getCharacter(player.character)).detection,
        hidden: cat.isHidden,
        airborne: cat.at.z > 0,
        fainted: cat.fainted,
      });
    return cats;
  }

  /** Avisos no registro: anoiteceu, horda entrando, amanheceu. */
  private nightEvents(): void {
    const t = this.t();
    const phase = phaseAt(t);
    if (phase !== this.lastPhase) {
      this.lastPhase = phase;
      if (phase === "dawn") this.log("<b>04:00</b>: amanheceu. Os mobs fogem.");
    }
    if (!this.plan) return;
    const h = hordes(this.plan).filter((x) => x.at <= t).pop();
    if (h && h.index !== this.lastHorde) {
      this.lastHorde = h.index;
      this.log(`<b>${clockLabel(h.at)}</b>: ${wavesText(h.waves)}.`);
    }
  }

  /** Marcador pulsando em cada entrada que está soltando baratas e seta na borda se ela está fora da tela. */
  private drawMarkers(): void {
    const g = this.markers;
    g.clear();
    const t = this.t();
    const left = this.plan ? leftToSpawn(this.plan, t) : {};
    const warn = this.plan ? warningAt(this.plan, t) : null;
    const soon = new Set(warn ? warn.horde.waves.map((w) => w.entry) : []);
    const cam = this.cameras.main;
    const view = cam.worldView;
    const pulse = 0.5 + 0.5 * Math.sin(this.now() * 8);
    for (const e of ROACH_ENTRIES) {
      const id = e.id as EntryId;
      const n = left[id] ?? 0;
      const active = n > 0 || soon.has(id);
      const text = this.markerTexts.get(id)!;
      const arrow = this.arrows.get(id)!;
      if (!active) {
        text.setVisible(false);
        arrow.setVisible(false);
        continue;
      }
      const label = n > 0 ? `${ENTRY_NAMES[id]} ×${n}` : `${ENTRY_NAMES[id]}!`;
      g.lineStyle(2, 0xffd166, 0.5 + 0.4 * pulse).strokeCircle(e.at.x, e.at.y, 14 + pulse * 6);
      g.fillStyle(0xf26368, 0.25 + 0.2 * pulse).fillCircle(e.at.x, e.at.y, 10);
      text.setText(label).setPosition(Math.round(e.at.x), Math.round(e.at.y - 18)).setVisible(true);
      const inside = view.contains(e.at.x, e.at.y);
      arrow.setVisible(!inside);
      if (!inside) {
        // Seta na borda da tela apontando para a entrada.
        const cx = view.centerX;
        const cy = view.centerY;
        const ang = Math.atan2(e.at.y - cy, e.at.x - cx);
        // Distância até a borda, em px da tela; objetos fixos na tela também passam pelo zoom.
        const w = cam.width / 2 - 90;
        const h = cam.height / 2 - 50;
        const k = Math.min(Math.abs(w / Math.cos(ang)), Math.abs(h / Math.sin(ang))) / cam.zoom;
        const glyph = Math.abs(Math.cos(ang)) > Math.abs(Math.sin(ang)) ? (Math.cos(ang) > 0 ? "▶" : "◀") : Math.sin(ang) > 0 ? "▼" : "▲";
        arrow
          .setText(`${glyph} ${label}`)
          .setPosition(cam.width / 2 + Math.cos(ang) * k, cam.height / 2 + Math.sin(ang) * k)
          .setAlpha(0.6 + 0.4 * pulse);
      }
    }
  }

  private nameOf(uid?: string): string {
    if (!uid) return "Alguém";
    if (uid === this.md.uid) return this.data_.playerName;
    return this.members.find((m) => m.uid === uid)?.username ?? this.remotes.get(uid)?.player.username ?? "Alguém";
  }

  private onBellUpdate(b: BellState | null): void {
    this.bellState = b;
    const ev: BellEvent | null | undefined = b?.lastEvent;
    if (!ev || ev.at === this.lastBellEventAt) return;
    this.lastBellEventAt = ev.at;
    let text: string | null = null;
    if (ev.kind === "spawn") text = "O Guizo Dourado surgiu sobre a mesa!";
    else if (ev.kind === "pickup") text = `${this.nameOf(ev.by)} pegou o Guizo Dourado!`;
    else if (ev.kind === "steal") text = `${this.nameOf(ev.by)} roubou o Guizo de ${this.nameOf(ev.from)} com um tapa de gato!`;
    else if (ev.kind === "drop_faint") text = `${this.nameOf(ev.from)} desmaiou e derrubou o Guizo!`;
    else if (ev.kind === "drop_slipper") text = `Chinelada! ${this.nameOf(ev.from)} derrubou o Guizo!`;
    else if (ev.kind === "finish") text = `${this.nameOf(ev.by)} terminou a noite com o Guizo (+40)!`;
    if (text) this.bellToast = { text, until: performance.now() + 3600 };
  }

  /** Spec 024: desenha o Guizo Dourado no chão/mesa ou sobre o portador (com anel tracejado +40 px). */
  private drawBell(): void {
    const g = this.bellGfx;
    g.clear();
    const b = this.bellState;
    if (!b || !b.active || b.finished) {
      this.bellImmuneText.setVisible(false);
      return;
    }

    const now = this.now();
    const t = this.t();
    let bx = b.x;
    let by = b.y - LEVEL_Z[b.level] - 8;
    const swing = Math.sin(now * 10) * 3;

    if (b.holder) {
      const isMe = b.holder === this.md.uid;
      const pos = isMe ? { x: this.player.x, y: this.player.y, z: this.player.z } : this.remotes.get(b.holder)?.cat.at;
      if (!pos) {
        this.bellImmuneText.setVisible(false);
        return;
      }
      bx = pos.x + swing;
      by = pos.y - pos.z - 40;

      // Anel tracejado mostrando o raio de detecção aumentado (+40 px) ao redor do portador.
      const baseDet = isMe
        ? catDerived(this.player.char).detection
        : catDerived(getCharacter(b.holderCat ?? "chico")).detection;
      const r = baseDet + BELL_DETECTION_BONUS;
      g.lineStyle(1.5, 0xffd166, 0.45);
      const segs = 28;
      for (let i = 0; i < segs; i += 2) {
        const a0 = (i / segs) * Math.PI * 2 + now * 0.4;
        const a1 = ((i + 1) / segs) * Math.PI * 2 + now * 0.4;
        g.beginPath();
        g.arc(pos.x, pos.y, r, a0, a1);
        g.strokePath();
      }

      const immLeft = b.immuneUntil - t;
      if (immLeft > 0) {
        this.bellImmuneText
          .setText(`imune ${Math.ceil(immLeft)} s`)
          .setPosition(Math.round(pos.x), Math.round(by - 10))
          .setVisible(true);
      } else {
        this.bellImmuneText.setVisible(false);
      }
    } else {
      by += Math.sin(now * 6) * 3;
      this.bellImmuneText.setVisible(false);
      g.lineStyle(2, 0xffd166, 0.4).strokeCircle(bx, by + 2, 11 + Math.sin(now * 6) * 2);
    }

    // Ícone do Guizo Dourado em pixel art simples
    g.fillStyle(0xffd166, 1).fillCircle(bx, by, 6);
    g.lineStyle(1.5, 0x6b4400, 1).strokeCircle(bx, by, 6);
    g.fillStyle(0x6b4400, 1).fillRect(bx - 4, by + 1, 8, 1.5);
    g.fillStyle(0xfff4c2, 1).fillCircle(bx - 2, by - 2, 1.5);
  }

  private spawnOf(id: string): Point {
    return CAT_SPAWNS[Math.max(0, CATS.indexOf(id as CatId))];
  }

  private label(text: string, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, text, { fontFamily: "VT323", fontSize: "14px", color, stroke: "#0b0a14", strokeThickness: 3, resolution: 4 })
      .setOrigin(0.5, 1);
  }
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
