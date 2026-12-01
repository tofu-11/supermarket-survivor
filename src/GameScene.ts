import Phaser from 'phaser';
import type { Profile } from './profiles';
import {
  makeCanvas, drawGuard, drawEnemy, ENEMY_KEYS, ENEMY_SIZE, drawPeso, PESO_KEYS, PESO_SIZE,
  drawBullet, drawPellet, drawBaton, drawFloorTile, drawShelf, drawExitSign, drawHeart, drawGlow, drawVignette,
} from './art';

const W = 960, H = 540;
const WORLD = 2600;
const FONT = 'Courier New, monospace';

type WId = 'pistol' | 'baton' | 'shotgun';
interface WState { id: WId; lvl: number; dmg: number; rate: number; cd: number; range: number; count: number; pierce: number; arc: number; spread: number; specials: Record<string, number>; }
interface Enemy { s: Phaser.GameObjects.Image; tier: number; hp: number; maxHp: number; speed: number; dmg: number; r: number; flash: number; }
interface Bullet { s: Phaser.GameObjects.Image; vx: number; vy: number; dmg: number; life: number; pierce: number; hit: Set<Enemy>; }
interface Peso { s: Phaser.GameObjects.Image; value: number; bob: number; }
interface Heal { s: Phaser.GameObjects.Image; g: Phaser.GameObjects.Image; bob: number; }
interface Option { key: string; title: string; desc: string; tag: string; apply: () => void; }

const ENEMY_BASE = [
  { hp: 10, speed: 62, dmg: 5, r: 15 },
  { hp: 24, speed: 78, dmg: 8, r: 17 },
  { hp: 42, speed: 66, dmg: 11, r: 20 },
  { hp: 90, speed: 56, dmg: 16, r: 24 },
  { hp: 220, speed: 50, dmg: 26, r: 34 },
];
const PESO_VALUE = [1, 5, 10, 20];
const WEAPON_NAMES: Record<WId, string> = { pistol: "Guard's Pistol", baton: 'Baton', shotgun: 'Shotgun' };

export class GameScene extends Phaser.Scene {
  private profile!: Profile;
  private px = 0; private py = 0; private hp = 100; private maxHp = 100;
  private speedMul = 1; private invuln = 0; private dashT = 0; private dashCd = 0; private dashDir = { x: 1, y: 0 };
  private facing = 1; private walkT = 0;
  private time_s = 0; private kills = 0; private pesosTotal = 0; private pesoProgress = 0; private pesoThreshold = 10; private buffsTaken = 0;
  private pendingBuffs = 0; private choosing = false; private dead = false;
  private weapons: Record<string, WState> = {};
  private enemies: Enemy[] = []; private bullets: Bullet[] = []; private pesos: Peso[] = []; private heals: Heal[] = []; private healAcc = 0; private emLights: Phaser.GameObjects.Image[] = []; private glow!: Phaser.GameObjects.Image;
  private spawnAcc = 0; private pesoAcc = 0;
  private player!: Phaser.GameObjects.Image;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private hud!: { hp: Phaser.GameObjects.Graphics; txt: Phaser.GameObjects.Text; weap: Phaser.GameObjects.Text; dash: Phaser.GameObjects.Text };
  private stick = { active: false, ox: 0, oy: 0, dx: 0, dy: 0 };
  private stickGfx!: Phaser.GameObjects.Graphics;
  private choiceObjs: Phaser.GameObjects.GameObject[] = [];
  private choiceOpts: Option[] = [];

  constructor() { super('Game'); }

  init(data: { profile: Profile }) { this.profile = data.profile; }

  create() {
    // reset state (scene object is reused between runs)
    this.px = WORLD / 2; this.py = WORLD / 2; this.hp = this.maxHp = 100; this.speedMul = 1; this.invuln = 0; this.dashT = 0; this.dashCd = 0;
    this.time_s = 0; this.kills = 0; this.pesosTotal = 0; this.pesoProgress = 0; this.pesoThreshold = 10; this.buffsTaken = 0;
    this.pendingBuffs = 0; this.choosing = false; this.dead = false;
    this.enemies = []; this.bullets = []; this.pesos = []; this.heals = []; this.healAcc = 0; this.emLights = []; this.spawnAcc = 0; this.pesoAcc = 0; this.choiceObjs = [];
    this.weapons = { pistol: this.newWeapon('pistol') };
    const q = new URLSearchParams(location.search); // ?start=MINUTES jumps ahead (testing / demo)
    if (q.get('start')) this.time_s = Number(q.get('start')) * 60;
    if (q.get('heal')) this.healAcc = 21.5;
    if (q.get('buffs')) this.pendingBuffs = Number(q.get('buffs'));

    this.makeTextures();
    const floor = this.add.tileSprite(0, 0, WORLD, WORLD, 'floor').setOrigin(0, 0).setDepth(0);
    floor.setTileScale(2, 2);
    for (let i = 0; i < 46; i++) {
      const x = Phaser.Math.Between(80, WORLD - 80), y = Phaser.Math.Between(80, WORLD - 80);
      if (Math.hypot(x - WORLD / 2, y - WORLD / 2) < 260) continue;
      this.add.image(x, y, 'shelf').setScale(3).setDepth(1).setAlpha(0.9);
    }
    // moonlight pools from high windows
    for (let i = 0; i < 16; i++) {
      const x = Phaser.Math.Between(150, WORLD - 150), y = Phaser.Math.Between(150, WORLD - 150);
      this.add.image(x, y, 'glowW').setScale(Phaser.Math.FloatBetween(2.2, 3.4), Phaser.Math.FloatBetween(1.4, 2.4)).setDepth(2).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55);
    }
    // wall band + neon exit signs + emergency lights along the edge
    const wall = this.add.graphics().setDepth(3);
    wall.fillStyle(0x0b0e16, 1);
    wall.fillRect(0, 0, WORLD, 48); wall.fillRect(0, WORLD - 48, WORLD, 48); wall.fillRect(0, 0, 48, WORLD); wall.fillRect(WORLD - 48, 0, 48, WORLD);
    wall.fillStyle(0x1f2638, 1);
    wall.fillRect(0, 44, WORLD, 4); wall.fillRect(0, WORLD - 48, WORLD, 4); wall.fillRect(44, 0, 4, WORLD); wall.fillRect(WORLD - 48, 0, 4, WORLD);
    for (let i = 1; i < 7; i++) {
      const t = (i * WORLD) / 7;
      const spots: [number, number, number][] = [[t, 24, 0], [t, WORLD - 24, 0], [24, t, 1], [WORLD - 24, t, 1]];
      spots.forEach(([x, y, vert], k) => {
        if ((i + k) % 2 === 0) {
          this.add.image(x, y, 'glowG').setScale(2.4).setDepth(4).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
          this.add.image(x, y, 'exit').setScale(vert ? 2.2 : 3).setDepth(5);
        } else {
          const l = this.add.image(x, y, 'glowR').setScale(2).setDepth(4).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
          this.emLights.push(l);
          this.tweens.add({ targets: l, alpha: 0.05, duration: 900 + k * 150, yoyo: true, repeat: -1 });
        }
      });
    }
    this.player = this.add.image(this.px, this.py, 'guard0').setScale(3).setDepth(50);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD, WORLD);
    cam.startFollow(this.player, true, 0.12, 0.12);
    this.glow = this.add.image(this.px, this.py, 'glowP').setScale(3.2).setDepth(49).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55); // guard's flashlight halo
    this.add.image(0, 0, 'vig').setOrigin(0, 0).setScrollFactor(0).setDepth(90);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,SHIFT,ONE,TWO,THREE') as Record<string, Phaser.Input.Keyboard.Key>;

    const t = (x: number, y: number, size: number, color = '#fff') =>
      this.add.text(x, y, '', { fontFamily: FONT, fontSize: size + 'px', color, stroke: '#000', strokeThickness: 4 }).setScrollFactor(0).setDepth(100);
    this.hud = { hp: this.add.graphics().setScrollFactor(0).setDepth(100), txt: t(16, 38, 18), weap: t(16, H - 64, 14, '#cfe8ff'), dash: t(W - 190, H - 30, 16, '#9fd3ff') };
    this.stickGfx = this.add.graphics().setScrollFactor(0).setDepth(99);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.choosing || this.dead) return;
      if (p.x > W - 150 && p.y > H - 120) { this.tryDash(); return; }
      this.stick = { active: true, ox: p.x, oy: p.y, dx: 0, dy: 0 };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.stick.active) return;
      const dx = p.x - this.stick.ox, dy = p.y - this.stick.oy, d = Math.hypot(dx, dy), m = Math.min(d, 50);
      this.stick.dx = d > 6 ? (dx / d) * (m / 50) : 0; this.stick.dy = d > 6 ? (dy / d) * (m / 50) : 0;
    });
    const up = () => { this.stick.active = false; this.stick.dx = this.stick.dy = 0; };
    this.input.on('pointerup', up); this.input.on('pointerupoutside', up);

    this.add.text(W / 2, 14, 'WASD / arrows to move  -  SPACE to dash  -  you auto-fire at the nearest enemy', { fontFamily: FONT, fontSize: '13px', color: '#fff', stroke: '#000', strokeThickness: 3 })
      .setOrigin(0.5).setScrollFactor(0).setDepth(100).setAlpha(0.8);
    this.tweens.add({ targets: this.children.list.filter((o) => o instanceof Phaser.GameObjects.Text && (o as Phaser.GameObjects.Text).text.startsWith('WASD')), alpha: 0, delay: 6000, duration: 1500 });
  }

  // ---------- textures ----------
  private makeTextures() {
    const add = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
      if (this.textures.exists(key)) this.textures.remove(key);
      const [c, g] = makeCanvas(w, h); draw(g); this.textures.addCanvas(key, c);
    };
    for (let f = 0; f < 2; f++) add('guard' + f, 16, 16, (g) => drawGuard(g, this.profile, f));
    ENEMY_KEYS.forEach((k, i) => add(k, ENEMY_SIZE[i][0], ENEMY_SIZE[i][1], (g) => drawEnemy(i, g)));
    PESO_KEYS.forEach((k, i) => add(k, PESO_SIZE[i][0], PESO_SIZE[i][1], (g) => drawPeso(i, g)));
    add('bullet', 4, 2, drawBullet); add('pellet', 3, 3, drawPellet); add('baton', 14, 5, drawBaton);
    add('floor', 32, 32, drawFloorTile); add('exit', 24, 10, drawExitSign); add('heart', 12, 9, drawHeart);
    add('glowW', 256, 256, (g) => drawGlow(g, 256, '150,185,255')); add('glowG', 128, 128, (g) => drawGlow(g, 128, '57,255,106'));
    add('glowR', 128, 128, (g) => drawGlow(g, 128, '255,50,50')); add('glowP', 128, 128, (g) => drawGlow(g, 128, '255,225,170')); add('vig', W, H, (g) => drawVignette(g, W, H)); add('shelf', 48, 16, drawShelf);
  }

  // ---------- weapons & buffs ----------
  private newWeapon(id: WId): WState {
    const base = {
      pistol: { dmg: 8, rate: 2.2, range: 460, count: 1, pierce: 0, arc: 0, spread: 0 },
      baton: { dmg: 18, rate: 1.1, range: 85, count: 1, pierce: 0, arc: 140, spread: 0 },
      shotgun: { dmg: 5, rate: 0.9, range: 320, count: 5, pierce: 0, arc: 0, spread: 38 },
    }[id];
    return { id, lvl: 1, cd: 0, specials: {}, ...base };
  }

  private buildOptions(): Option[] {
    const opts: Option[] = [];
    (['baton', 'shotgun'] as WId[]).forEach((id) => {
      if (!this.weapons[id]) opts.push({ key: 'new-' + id, title: WEAPON_NAMES[id], tag: 'NEW WEAPON', desc: id === 'baton' ? 'Melee swing. Hits everything in a wide arc.' : 'Spread of pellets. Brutal up close.', apply: () => { this.weapons[id] = this.newWeapon(id); } });
    });
    Object.values(this.weapons).forEach((w) => {
      const tag = `${WEAPON_NAMES[w.id].toUpperCase()} Lv${w.lvl}`;
      opts.push({ key: w.id + '-dmg', title: 'Damage +25%', tag, desc: `${WEAPON_NAMES[w.id]} hits harder.`, apply: () => { w.dmg *= 1.25; w.lvl++; } });
      opts.push({ key: w.id + '-rate', title: 'Fire Rate +20%', tag, desc: `${WEAPON_NAMES[w.id]} attacks faster.`, apply: () => { w.rate *= 1.2; w.lvl++; } });
      const cap = (k: string) => (w.specials[k] ?? 0) < 4;
      const sp = (k: string) => { w.specials[k] = (w.specials[k] ?? 0) + 1; w.lvl++; };
      if (w.id === 'pistol') {
        if (cap('multi')) opts.push({ key: 'pistol-multi', title: 'Twin Shot +1', tag, desc: 'Fire one extra bullet per shot.', apply: () => { w.count++; sp('multi'); } });
        if (cap('pierce')) opts.push({ key: 'pistol-pierce', title: 'Piercing Rounds +1', tag, desc: 'Bullets go through one more enemy.', apply: () => { w.pierce++; sp('pierce'); } });
      } else if (w.id === 'baton') {
        if (cap('reach')) opts.push({ key: 'baton-reach', title: 'Long Baton +20%', tag, desc: 'Swing reaches further.', apply: () => { w.range *= 1.2; sp('reach'); } });
        if (cap('arc')) opts.push({ key: 'baton-arc', title: 'Wide Swing +40deg', tag, desc: 'Wider arc, more targets.', apply: () => { w.arc = Math.min(360, w.arc + 40); sp('arc'); } });
      } else {
        if (cap('pellets')) opts.push({ key: 'shotgun-pellets', title: 'More Pellets +2', tag, desc: 'Two extra pellets per blast.', apply: () => { w.count += 2; sp('pellets'); } });
        if (cap('range')) opts.push({ key: 'shotgun-range', title: 'Choke +20% range', tag, desc: 'Pellets travel further.', apply: () => { w.range *= 1.2; sp('range'); } });
      }
    });
    opts.push({ key: 'speed', title: 'Running Shoes +10%', tag: 'PASSIVE', desc: 'Move faster.', apply: () => { this.speedMul *= 1.1; } });
    opts.push({ key: 'hp', title: 'Vitamins +25 max HP', tag: 'PASSIVE', desc: 'More health, and heal 25.', apply: () => { this.maxHp += 25; this.hp = Math.min(this.maxHp, this.hp + 25); } });
    return opts;
  }

  private showChoice() {
    this.choosing = true;
    const pool = Phaser.Utils.Array.Shuffle(this.buildOptions());
    // prefer new weapons so they show up early
    pool.sort((a, b) => (a.tag === 'NEW WEAPON' ? -1 : 0) - (b.tag === 'NEW WEAPON' ? -1 : 0) + (Math.random() - 0.5) * 0.9);
    this.choiceOpts = pool.slice(0, 3);
    const o = this.choiceObjs;
    const dim = this.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0, 0).setScrollFactor(0).setDepth(200);
    o.push(dim);
    o.push(this.add.text(W / 2, 70, 'CHOOSE A BUFF', { fontFamily: FONT, fontSize: '30px', color: '#ffd447', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5).setScrollFactor(0).setDepth(201));
    this.choiceOpts.forEach((opt, i) => {
      const x = W / 2 + (i - 1) * 290, y = H / 2 + 10;
      const isNew = opt.tag === 'NEW WEAPON';
      const card = this.add.rectangle(x, y, 260, 230, 0x1a2233).setStrokeStyle(4, isNew ? 0xffd447 : 0x4a5a80).setScrollFactor(0).setDepth(201).setInteractive({ useHandCursor: true });
      card.on('pointerover', () => card.setStrokeStyle(4, 0xffffff));
      card.on('pointerout', () => card.setStrokeStyle(4, isNew ? 0xffd447 : 0x4a5a80));
      card.on('pointerup', () => this.pick(i));
      o.push(card);
      const mk = (yy: number, s: string, size: number, col: string, wrap = 230) =>
        o.push(this.add.text(x, yy, s, { fontFamily: FONT, fontSize: size + 'px', color: col, align: 'center', wordWrap: { width: wrap } }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(202));
      mk(y - 100, `[${i + 1}]`, 16, '#9fd3ff');
      mk(y - 70, opt.tag, 13, isNew ? '#ffd447' : '#9fd3ff');
      mk(y - 40, opt.title, 22, '#ffffff');
      mk(y + 20, opt.desc, 15, '#cdd6e8');
    });
  }

  private pick(i: number) {
    if (!this.choosing) return;
    this.choiceOpts[i].apply();
    this.choiceObjs.forEach((g) => g.destroy());
    this.choiceObjs = [];
    this.choosing = false;
    this.pendingBuffs--;
  }

  private collectPeso(v: number) {
    this.pesosTotal += v; this.pesoProgress += v;
    while (this.pesoProgress >= this.pesoThreshold) {
      this.pesoProgress -= this.pesoThreshold;
      this.buffsTaken++;
      this.pesoThreshold = 10 + 5 * this.buffsTaken; // 10, 15, 20, 25...
      this.pendingBuffs++;
    }
  }

  // ---------- spawning ----------
  private pickWeighted(w: number[]): number {
    const tot = w.reduce((a, b) => a + b, 0); let r = Math.random() * tot;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
    return 0;
  }
  private enemyWeights(): number[] {
    const m = this.time_s / 60;
    if (m < 2) return [90, 10, 0, 0, 0];
    if (m < 4) return [60, 30, 10, 0, 0];
    if (m < 6) return [30, 35, 25, 10, 0];
    if (m < 8) return [10, 25, 30, 25, 10];
    return [0, 10, 25, 35, 30];
  }
  private pesoWeights(): number[] {
    const m = this.time_s / 60;
    return [Math.max(10, 80 - 8 * m), Math.min(35, 20 + 2 * m), Math.min(30, 4 * m), Math.min(25, 2.5 * m)];
  }
  private spawnEnemy() {
    const tier = this.pickWeighted(this.enemyWeights());
    const m = this.time_s / 60, b = ENEMY_BASE[tier];
    const a = Math.random() * Math.PI * 2, d = 520 + Math.random() * 120;
    const x = Phaser.Math.Clamp(this.px + Math.cos(a) * d, 60, WORLD - 60), y = Phaser.Math.Clamp(this.py + Math.sin(a) * d, 60, WORLD - 60);
    const s = this.add.image(x, y, ENEMY_KEYS[tier]).setScale(3).setDepth(10 + tier);
    const hp = b.hp * (1 + 0.18 * m);
    this.enemies.push({ s, tier, hp, maxHp: hp, speed: b.speed * Math.min(1.4, 1 + 0.03 * m), dmg: b.dmg * (1 + 0.06 * m), r: b.r, flash: 0 });
  }
  private spawnHeal() {
    const a = Math.random() * Math.PI * 2, d = 160 + Math.random() * 420;
    const x = Phaser.Math.Clamp(this.px + Math.cos(a) * d, 80, WORLD - 80), y = Phaser.Math.Clamp(this.py + Math.sin(a) * d, 80, WORLD - 80);
    const s = this.add.image(x, y, 'heart').setScale(3.2).setDepth(6);
    const g = this.add.image(x, y, 'glowR').setScale(0.9).setDepth(5).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8);
    this.heals.push({ s, g, bob: 0 });
  }
  private spawnPeso() {
    const tier = this.pickWeighted(this.pesoWeights());
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 480;
    const x = Phaser.Math.Clamp(this.px + Math.cos(a) * d, 70, WORLD - 70), y = Phaser.Math.Clamp(this.py + Math.sin(a) * d, 70, WORLD - 70);
    const s = this.add.image(x, y, PESO_KEYS[tier]).setScale(2.6).setDepth(5);
    this.pesos.push({ s, value: PESO_VALUE[tier], bob: Math.random() * 6 });
  }

  // ---------- combat ----------
  private nearest(maxD: number): Enemy | null {
    let best: Enemy | null = null, bd = maxD;
    for (const e of this.enemies) { const d = Math.hypot(e.s.x - this.px, e.s.y - this.py) - e.r; if (d < bd) { bd = d; best = e; } }
    return best;
  }
  private damage(e: Enemy, dmg: number) {
    e.hp -= dmg; e.flash = 0.08; e.s.setAlpha(0.5);
  }
  private fire(w: WState, dt: number) {
    w.cd -= dt;
    if (w.cd > 0) return;
    const t = this.nearest(w.range);
    if (!t) return;
    w.cd = 1 / w.rate;
    const ang = Math.atan2(t.s.y - this.py, t.s.x - this.px);
    if (w.id === 'baton') {
      const sw = this.add.image(this.px, this.py, 'baton').setOrigin(0, 0.5).setScale(4).setDepth(60);
      const half = Phaser.Math.DegToRad(w.arc / 2);
      sw.rotation = ang - half;
      this.tweens.add({ targets: sw, rotation: ang + half, duration: 160, onComplete: () => sw.destroy() });
      for (const e of this.enemies) {
        const dx = e.s.x - this.px, dy = e.s.y - this.py, d = Math.hypot(dx, dy);
        if (d - e.r > w.range) continue;
        let da = Math.atan2(dy, dx) - ang; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) <= half || d < e.r + 20) this.damage(e, w.dmg);
      }
      return;
    }
    const spreadRad = Phaser.Math.DegToRad(w.id === 'shotgun' ? w.spread : 9 * (w.count - 1));
    const speed = w.id === 'shotgun' ? 520 : 700;
    for (let i = 0; i < w.count; i++) {
      const f = w.count === 1 ? 0 : i / (w.count - 1) - 0.5;
      const a = ang + f * spreadRad + (w.id === 'shotgun' ? (Math.random() - 0.5) * 0.12 : 0);
      const s = this.add.image(this.px, this.py, w.id === 'shotgun' ? 'pellet' : 'bullet').setScale(3).setDepth(55);
      s.rotation = a;
      this.bullets.push({ s, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: w.dmg, life: w.range / speed, pierce: w.pierce, hit: new Set() });
    }
  }

  private tryDash() {
    if (this.dashCd > 0 || this.dead || this.choosing) return;
    this.dashT = 0.18; this.dashCd = 3; this.invuln = Math.max(this.invuln, 0.3);
  }

  private gameOver() {
    if (this.dead) return;
    this.dead = true;
    const stats = { seconds: this.time_s, pesos: this.pesosTotal, kills: this.kills, profileId: this.profile.id };
    const dim = this.add.rectangle(0, 0, W, H, 0x300000, 0.7).setOrigin(0, 0).setScrollFactor(0).setDepth(200);
    const mm = Math.floor(this.time_s / 60), ss = Math.floor(this.time_s % 60).toString().padStart(2, '0');
    const T = (y: number, s: string, size: number, col: string) => this.add.text(W / 2, y, s, { fontFamily: FONT, fontSize: size + 'px', color: col, stroke: '#000', strokeThickness: 5, align: 'center' }).setOrigin(0.5).setScrollFactor(0).setDepth(201);
    T(150, 'SHIFT OVER', 48, '#ff6b5e');
    T(215, `${this.profile.name} survived ${mm}:${ss}`, 22, '#fff');
    T(255, `Pesos: P${this.pesosTotal}   Kills: ${this.kills}`, 20, '#ffd447');
    const mkBtn = (y: number, label: string, cb: () => void) => {
      const r = this.add.rectangle(W / 2, y, 280, 48, 0xffd447).setScrollFactor(0).setDepth(201).setInteractive({ useHandCursor: true });
      this.add.text(W / 2, y, label, { fontFamily: FONT, fontSize: '20px', color: '#1a1a1a' }).setOrigin(0.5).setScrollFactor(0).setDepth(202);
      r.on('pointerup', cb);
    };
    mkBtn(340, 'PLAY AGAIN', () => this.game.events.emit('ss-again', stats));
    mkBtn(400, 'MENU', () => this.game.events.emit('ss-menu', stats));
    this.game.events.emit('ss-run-ended', stats);
  }

  // ---------- main loop ----------
  update(_t: number, delta: number) {
    const dt = Math.min(delta / 1000, 0.05);
    if (this.dead) return;
    this.drawHud();
    if (this.choosing) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.pick(0);
      else if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.pick(1);
      else if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) this.pick(2);
      return;
    }
    if (this.pendingBuffs > 0) { this.showChoice(); return; }

    this.time_s += dt;
    const k = this.keys;
    let mx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0) + this.stick.dx;
    let my = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0) + this.stick.dy;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (ml > 0.05) { this.dashDir = { x: mx / Math.max(ml, 1), y: my / Math.max(ml, 1) }; }
    if (Phaser.Input.Keyboard.JustDown(k.SPACE) || Phaser.Input.Keyboard.JustDown(k.SHIFT)) this.tryDash();
    this.dashCd = Math.max(0, this.dashCd - dt);
    let sp = 190 * this.speedMul;
    if (this.dashT > 0) { this.dashT -= dt; mx = this.dashDir.x; my = this.dashDir.y; const dl = Math.hypot(mx, my) || 1; mx /= dl; my /= dl; sp *= 3.6; }
    this.px = Phaser.Math.Clamp(this.px + mx * sp * dt, 64, WORLD - 64);
    this.py = Phaser.Math.Clamp(this.py + my * sp * dt, 64, WORLD - 64);
    if (Math.abs(mx) > 0.1) this.facing = mx > 0 ? 1 : -1;
    this.walkT += dt * (ml > 0.05 ? 1 : 0);
    this.player.setPosition(this.px, this.py).setTexture('guard' + (Math.floor(this.walkT / 0.16) % 2)).setScale(3 * this.facing, 3);
    this.invuln = Math.max(0, this.invuln - dt);
    this.player.setAlpha(this.invuln > 0 ? (Math.floor(this.invuln * 20) % 2 ? 0.4 : 1) : 1);

    // spawns
    const m = this.time_s / 60;
    this.spawnAcc += dt * Math.min(9, 1.3 + 0.55 * m);
    while (this.spawnAcc >= 1 && this.enemies.length < 240) { this.spawnAcc -= 1; this.spawnEnemy(); }
    this.spawnAcc = Math.min(this.spawnAcc, 3);
    this.pesoAcc += dt;
    if (this.pesoAcc > 0.28 && this.pesos.length < 70) { this.pesoAcc = 0; this.spawnPeso(); }

    // health pickups: flat, scarce spawn (one every ~22s, max 2 on the map)
    this.healAcc += dt;
    if (this.healAcc > 22 && this.heals.length < 2) { this.healAcc = 0; this.spawnHeal(); }

    // weapons
    Object.values(this.weapons).forEach((w) => this.fire(w, dt));

    // bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.s.x += b.vx * dt; b.s.y += b.vy * dt; b.life -= dt;
      let remove = b.life <= 0;
      if (!remove) for (const e of this.enemies) {
        if (b.hit.has(e)) continue;
        if (Math.hypot(e.s.x - b.s.x, e.s.y - b.s.y) < e.r + 4) {
          this.damage(e, b.dmg); b.hit.add(e);
          if (b.pierce-- <= 0) { remove = true; break; }
        }
      }
      if (remove) { b.s.destroy(); this.bullets.splice(i, 1); }
    }

    // enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) { e.s.destroy(); this.enemies.splice(i, 1); this.kills++; continue; }
      const dx = this.px - e.s.x, dy = this.py - e.s.y, d = Math.hypot(dx, dy) || 1;
      e.s.x += (dx / d) * e.speed * dt; e.s.y += (dy / d) * e.speed * dt;
      e.s.setScale(dx > 0 ? 3 : -3, 3);
      if (e.flash > 0) { e.flash -= dt; if (e.flash <= 0) e.s.setAlpha(1); }
      if (d < e.r + 12 && this.invuln <= 0) {
        this.hp -= e.dmg; this.invuln = 0.6;
        this.cameras.main.shake(90, 0.004);
        if (this.hp <= 0) { this.hp = 0; this.gameOver(); return; }
      }
    }

    for (let i = this.heals.length - 1; i >= 0; i--) {
      const h = this.heals[i]; h.bob += dt * 3; h.s.setScale(3.2 + Math.sin(h.bob) * 0.25);
      if (Math.hypot(h.s.x - this.px, h.s.y - this.py) < 30) {
        if (this.hp < this.maxHp) { this.hp = Math.min(this.maxHp, this.hp + 25); h.s.destroy(); h.g.destroy(); this.heals.splice(i, 1); }
      }
    }
    this.glow.setPosition(this.px, this.py);

    // pesos
    for (let i = this.pesos.length - 1; i >= 0; i--) {
      const p = this.pesos[i];
      p.bob += dt * 4; p.s.y += Math.sin(p.bob) * 0.15;
      const d = Math.hypot(p.s.x - this.px, p.s.y - this.py);
      if (d < 70) { const f = (1 - d / 70) * 260 * dt; p.s.x += ((this.px - p.s.x) / (d || 1)) * f; p.s.y += ((this.py - p.s.y) / (d || 1)) * f; }
      if (d < 26) { this.collectPeso(p.value); p.s.destroy(); this.pesos.splice(i, 1); }
    }
  }

  private drawHud() {
    const g = this.hud.hp; g.clear();
    g.fillStyle(0x000000, 0.6).fillRect(14, 12, 224, 22);
    g.fillStyle(0xc0392b, 1).fillRect(16, 14, 220 * (this.hp / this.maxHp), 18);
    const fill = this.pesoProgress / this.pesoThreshold;
    g.fillStyle(0x000000, 0.6).fillRect(14, 70, 224, 10);
    g.fillStyle(0xffd447, 1).fillRect(16, 72, 220 * fill, 6);
    const mm = Math.floor(this.time_s / 60), ss = Math.floor(this.time_s % 60).toString().padStart(2, '0');
    this.hud.txt.setText(`HP ${Math.ceil(this.hp)}/${this.maxHp}   ${mm}:${ss}\nP${this.pesosTotal}  next buff ${this.pesoProgress}/${this.pesoThreshold}   kills ${this.kills}`);
    this.hud.txt.setY(36).setFontSize(14).setLineSpacing(2);
    this.hud.weap.setText(Object.values(this.weapons).map((w) => `${WEAPON_NAMES[w.id]} Lv${w.lvl}`).join('  |  ')).setY(H - 56);
    this.hud.dash.setText(this.dashCd > 0 ? `DASH ${this.dashCd.toFixed(1)}s` : 'DASH [SPACE]').setColor(this.dashCd > 0 ? '#888' : '#9fd3ff');
    const s = this.stickGfx; s.clear();
    if (this.stick.active) {
      s.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.stick.ox, this.stick.oy, 50);
      s.fillStyle(0xffffff, 0.35).fillCircle(this.stick.ox + this.stick.dx * 50, this.stick.oy + this.stick.dy * 50, 20);
    }
  }
}
