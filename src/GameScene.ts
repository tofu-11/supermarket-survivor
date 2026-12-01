import Phaser from 'phaser';
import type { Profile } from './profiles';
import {
  makeCanvas, drawGuard, drawEnemy, ENEMY_KEYS, ENEMY_SIZE, drawPeso, PESO_KEYS, PESO_SIZE,
  drawBullet, drawPellet, drawBaton, drawFloorTile, drawShelf, drawExitSign, drawHeart, drawGlow, drawVignette, drawKnife, drawSword, drawGrenade, drawMolotov, drawPan,
} from './art';

import { audio } from './audio';

const W = 960, H = 540;
const WORLD = 2600;
const FONT = 'Courier New, monospace';

type WId = 'pistol' | 'baton' | 'shotgun' | 'knives' | 'sword' | 'grenade' | 'molotov' | 'pan';
interface WState { id: WId; lvl: number; dmg: number; rate: number; cd: number; range: number; count: number; pierce: number; arc: number; spread: number; radius: number; dur: number; specials: Record<string, number>; }
interface Enemy { s: Phaser.GameObjects.Image; tier: number; hp: number; maxHp: number; speed: number; dmg: number; r: number; flash: number; }
interface Bullet { s: Phaser.GameObjects.Image; vx: number; vy: number; dmg: number; life: number; pierce: number; hit: Set<Enemy>; }
interface Peso { s: Phaser.GameObjects.Image; value: number; bob: number; }
interface Lob { s: Phaser.GameObjects.Image; sx: number; sy: number; tx: number; ty: number; t: number; dur: number; kind: 'grenade' | 'molotov'; w: WState; }
interface Fire { x: number; y: number; r: number; life: number; tick: number; dmg: number; g: Phaser.GameObjects.Image; }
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
const WEAPON_NAMES: Record<WId, string> = { pistol: "Guard's Pistol", baton: 'Baton', shotgun: 'Shotgun', knives: 'Throwing Knives', sword: 'Sword', grenade: 'Grenades', molotov: 'Molotovs', pan: 'Frying Pans' };
const WEAPON_DESC: Record<WId, string> = {
  pistol: '', baton: 'Melee swing. Hits everything in a wide arc.', shotgun: 'Spread of pellets. Brutal up close.',
  knives: 'Fast piercing knives thrown at the nearest enemy.', sword: 'Long, heavy slash with great reach.',
  grenade: 'Lobbed at enemies, explodes in an area.', molotov: 'Leaves a pool of fire that burns for seconds.', pan: 'Pans orbit you and clobber anything close.',
};
const MAX_WEAPONS = 6;

export class GameScene extends Phaser.Scene {
  private profile!: Profile;
  private px = 0; private py = 0; private hp = 100; private maxHp = 100;
  private speedMul = 1; private invuln = 0; private dashT = 0; private dashCd = 0; private dashDir = { x: 1, y: 0 };
  private facing = 1; private walkT = 0;
  private time_s = 0; private kills = 0; private pesosTotal = 0; private pesoProgress = 0; private pesoThreshold = 10; private buffsTaken = 0;
  private pendingBuffs = 0; private choosing = false; private dead = false;
  private weapons: Record<string, WState> = {};
  private enemies: Enemy[] = []; private bullets: Bullet[] = []; private pesos: Peso[] = []; private heals: Heal[] = []; private lobs: Lob[] = []; private fires: Fire[] = []; private panGfx: Phaser.GameObjects.Image[] = []; private panAng = 0; private panHit = new Map<Enemy, number>(); private paused = false; private pauseObjs: Phaser.GameObjects.GameObject[] = []; private muteTxt!: Phaser.GameObjects.Text; private healAcc = 0; private emLights: Phaser.GameObjects.Image[] = []; private glow!: Phaser.GameObjects.Image;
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
    this.enemies = []; this.bullets = []; this.pesos = []; this.heals = []; this.lobs = []; this.fires = []; this.panGfx = []; this.panAng = 0; this.panHit = new Map(); this.paused = false; this.pauseObjs = []; this.healAcc = 0; this.emLights = []; this.spawnAcc = 0; this.pesoAcc = 0; this.choiceObjs = [];
    this.weapons = { pistol: this.newWeapon('pistol') };
    const q = new URLSearchParams(location.search); // ?start=MINUTES jumps ahead (testing / demo)
    if (q.get('start')) this.time_s = Number(q.get('start')) * 60;
    (q.get('give') ?? '').split(',').filter(Boolean).forEach((id) => { if (id in WEAPON_NAMES) this.weapons[id] = this.newWeapon(id as WId); }); // testing: ?give=grenade,molotov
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
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,SHIFT,ONE,TWO,THREE,P,ESC,M') as Record<string, Phaser.Input.Keyboard.Key>;

    const t = (x: number, y: number, size: number, color = '#fff') =>
      this.add.text(x, y, '', { fontFamily: FONT, fontSize: size + 'px', color, stroke: '#000', strokeThickness: 4 }).setScrollFactor(0).setDepth(100);
    this.hud = { hp: this.add.graphics().setScrollFactor(0).setDepth(100), txt: t(16, 38, 18), weap: t(16, H - 64, 14, '#cfe8ff'), dash: t(W - 190, H - 30, 16, '#9fd3ff') };
    const pb = this.add.text(W - 14, 12, '|| PAUSE', { fontFamily: FONT, fontSize: '16px', color: '#cfe8ff', stroke: '#000', strokeThickness: 4 }).setOrigin(1, 0).setScrollFactor(0).setDepth(100).setInteractive({ useHandCursor: true });
    pb.on('pointerup', () => this.togglePause());
    this.muteTxt = this.add.text(W - 14, 36, '', { fontFamily: FONT, fontSize: '12px', color: '#9fb0c8', stroke: '#000', strokeThickness: 3 }).setOrigin(1, 0).setScrollFactor(0).setDepth(100);
    audio.unlock(); audio.setMusic(true); audio.setIntensity(0);
    this.stickGfx = this.add.graphics().setScrollFactor(0).setDepth(99);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.choosing || this.dead || this.paused) return;
      if (p.x > W - 120 && p.y < 60) return;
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
    add('knife', 10, 3, drawKnife); add('sword', 22, 7, drawSword); add('grenade', 8, 10, drawGrenade); add('molotov', 7, 11, drawMolotov); add('pan', 17, 11, drawPan);
    add('glowO', 128, 128, (g) => drawGlow(g, 128, '255,140,30'));
    add('bullet', 4, 2, drawBullet); add('pellet', 3, 3, drawPellet); add('baton', 14, 5, drawBaton);
    add('floor', 32, 32, drawFloorTile); add('exit', 24, 10, drawExitSign); add('heart', 12, 9, drawHeart);
    add('glowW', 256, 256, (g) => drawGlow(g, 256, '150,185,255')); add('glowG', 128, 128, (g) => drawGlow(g, 128, '57,255,106'));
    add('glowR', 128, 128, (g) => drawGlow(g, 128, '255,50,50')); add('glowP', 128, 128, (g) => drawGlow(g, 128, '255,225,170')); add('vig', W, H, (g) => drawVignette(g, W, H)); add('shelf', 48, 16, drawShelf);
  }

  // ---------- weapons & buffs ----------
  private newWeapon(id: WId): WState {
    const z = { count: 1, pierce: 0, arc: 0, spread: 0, radius: 0, dur: 0 };
    const base: Record<WId, Partial<WState> & { dmg: number; rate: number; range: number }> = {
      pistol: { dmg: 8, rate: 2.2, range: 460 },
      baton: { dmg: 18, rate: 1.1, range: 85, arc: 140 },
      shotgun: { dmg: 5, rate: 0.9, range: 320, count: 5, spread: 38 },
      knives: { dmg: 11, rate: 1.7, range: 400, count: 1, pierce: 1 },
      sword: { dmg: 34, rate: 0.75, range: 125, arc: 110 },
      grenade: { dmg: 42, rate: 0.5, range: 420, radius: 95 },
      molotov: { dmg: 9, rate: 0.4, range: 400, radius: 70, dur: 3.5 },
      pan: { dmg: 12, rate: 1, range: 78, count: 2 },
    };
    return { id, lvl: 1, cd: 0, specials: {}, ...z, ...base[id] };
  }

  private buildOptions(): Option[] {
    const opts: Option[] = [];
    if (Object.keys(this.weapons).length < MAX_WEAPONS) {
      (['baton', 'shotgun', 'knives', 'sword', 'grenade', 'molotov', 'pan'] as WId[]).forEach((id) => {
        if (!this.weapons[id]) opts.push({ key: 'new-' + id, title: WEAPON_NAMES[id], tag: 'NEW WEAPON', desc: WEAPON_DESC[id], apply: () => { this.weapons[id] = this.newWeapon(id); } });
      });
    }
    type Sp = [string, string, string, (w: WState) => void];
    const SPECIALS: Record<WId, Sp[]> = {
      pistol: [['multi', 'Twin Shot +1', 'Fire one extra bullet per shot.', (w) => { w.count++; }], ['pierce', 'Piercing Rounds +1', 'Bullets go through one more enemy.', (w) => { w.pierce++; }]],
      baton: [['reach', 'Long Baton +20%', 'Swing reaches further.', (w) => { w.range *= 1.2; }], ['arc', 'Wide Swing +40deg', 'Wider arc, more targets.', (w) => { w.arc = Math.min(360, w.arc + 40); }]],
      shotgun: [['pellets', 'More Pellets +2', 'Two extra pellets per blast.', (w) => { w.count += 2; }], ['range', 'Choke +20% range', 'Pellets travel further.', (w) => { w.range *= 1.2; }]],
      knives: [['count', 'Extra Knife +1', 'Throw one more knife per volley.', (w) => { w.count++; }], ['pierce', 'Razor Edge +1', 'Knives pierce one more enemy.', (w) => { w.pierce++; }]],
      sword: [['reach', 'Longer Blade +20%', 'Slash reaches further.', (w) => { w.range *= 1.2; }], ['arc', 'Sweeping Slash +50deg', 'Cut a much wider arc.', (w) => { w.arc = Math.min(360, w.arc + 50); }]],
      grenade: [['radius', 'Bigger Blast +20%', 'Larger explosion radius.', (w) => { w.radius *= 1.2; }], ['count', 'Extra Grenade +1', 'Lob one more grenade per throw.', (w) => { w.count++; }]],
      molotov: [['radius', 'Bigger Fire +25%', 'Fire pool covers more ground.', (w) => { w.radius *= 1.25; }], ['dur', 'Longer Burn +1.5s', 'Flames last longer.', (w) => { w.dur += 1.5; }]],
      pan: [['count', 'Extra Pan +1', 'Another pan joins the orbit.', (w) => { w.count++; }], ['orbit', 'Wider Orbit +20%', 'Pans swing further out.', (w) => { w.range *= 1.2; }]],
    };
    Object.values(this.weapons).forEach((w) => {
      const tag = `${WEAPON_NAMES[w.id].toUpperCase()} Lv${w.lvl}`;
      opts.push({ key: w.id + '-dmg', title: 'Damage +25%', tag, desc: `${WEAPON_NAMES[w.id]} hits harder.`, apply: () => { w.dmg *= 1.25; w.lvl++; } });
      opts.push({ key: w.id + '-rate', title: w.id === 'pan' ? 'Spin Speed +20%' : 'Fire Rate +20%', tag, desc: w.id === 'pan' ? 'Pans orbit faster and hit more often.' : `${WEAPON_NAMES[w.id]} attacks faster.`, apply: () => { w.rate *= 1.2; w.lvl++; } });
      SPECIALS[w.id].forEach(([k, title, desc, fn]) => {
        if ((w.specials[k] ?? 0) < 4) opts.push({ key: w.id + '-' + k, title, tag, desc, apply: () => { fn(w); w.specials[k] = (w.specials[k] ?? 0) + 1; w.lvl++; } });
      });
    });
    opts.push({ key: 'speed', title: 'Running Shoes +10%', tag: 'PASSIVE', desc: 'Move faster.', apply: () => { this.speedMul *= 1.1; } });
    opts.push({ key: 'hp', title: 'Vitamins +25 max HP', tag: 'PASSIVE', desc: 'More health, and heal 25.', apply: () => { this.maxHp += 25; this.hp = Math.min(this.maxHp, this.hp + 25); } });
    return opts;
  }

  private showChoice() {
    this.choosing = true; audio.play('buff');
    const pool = Phaser.Utils.Array.Shuffle(this.buildOptions());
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
    audio.play('pick');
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
    e.hp -= dmg; e.flash = 0.08; e.s.setAlpha(0.5); audio.play('hit');
  }
  private explodeAt(x: number, y: number, w: WState) {
    audio.play('explode');
    const c = this.add.circle(x, y, w.radius, 0xffa03a, 0.65).setDepth(58).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: c, scale: { from: 0.3, to: 1 }, alpha: 0, duration: 380, onComplete: () => c.destroy() });
    this.cameras.main.shake(120, 0.006);
    for (const e of this.enemies) if (Math.hypot(e.s.x - x, e.s.y - y) - e.r < w.radius) this.damage(e, w.dmg);
  }
  private lob(w: WState, tx: number, ty: number) {
    const dist = Math.hypot(tx - this.px, ty - this.py);
    const s = this.add.image(this.px, this.py, w.id === 'grenade' ? 'grenade' : 'molotov').setScale(3).setDepth(60);
    this.lobs.push({ s, sx: this.px, sy: this.py, tx, ty, t: 0, dur: 0.35 + dist / 900, kind: w.id as 'grenade' | 'molotov', w });
    audio.play('throw');
  }
  private fire(w: WState, dt: number) {
    if (w.id === 'pan') return;
    w.cd -= dt;
    if (w.cd > 0) return;
    const t = this.nearest(w.range);
    if (!t) return;
    w.cd = 1 / w.rate;
    const ang = Math.atan2(t.s.y - this.py, t.s.x - this.px);
    if (w.id === 'baton' || w.id === 'sword') {
      const sw = this.add.image(this.px, this.py, w.id).setOrigin(0, 0.5).setScale(w.id === 'sword' ? 4.5 : 4).setDepth(60);
      const half = Phaser.Math.DegToRad(w.arc / 2);
      sw.rotation = ang - half;
      this.tweens.add({ targets: sw, rotation: ang + half, duration: 160, onComplete: () => sw.destroy() });
      audio.play('swing');
      for (const e of this.enemies) {
        const dx = e.s.x - this.px, dy = e.s.y - this.py, d = Math.hypot(dx, dy);
        if (d - e.r > w.range) continue;
        let da = Math.atan2(dy, dx) - ang; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) <= half || d < e.r + 20) this.damage(e, w.dmg);
      }
      return;
    }
    if (w.id === 'grenade' || w.id === 'molotov') {
      const inRange = this.enemies.filter((e) => Math.hypot(e.s.x - this.px, e.s.y - this.py) < w.range);
      for (let i = 0; i < w.count; i++) {
        const e = i === 0 ? t : inRange[Math.floor(Math.random() * inRange.length)] ?? t;
        this.lob(w, e.s.x + (i ? (Math.random() - 0.5) * 60 : 0), e.s.y + (i ? (Math.random() - 0.5) * 60 : 0));
      }
      return;
    }
    const sh = w.id === 'shotgun', kn = w.id === 'knives';
    const spreadRad = Phaser.Math.DegToRad(sh ? w.spread : kn ? 7 * (w.count - 1) : 9 * (w.count - 1));
    const speed = sh ? 520 : kn ? 650 : 700;
    audio.play(sh ? 'shotgun' : kn ? 'knife' : 'pistol');
    for (let i = 0; i < w.count; i++) {
      const f = w.count === 1 ? 0 : i / (w.count - 1) - 0.5;
      const a = ang + f * spreadRad + (sh ? (Math.random() - 0.5) * 0.12 : 0);
      const s = this.add.image(this.px, this.py, sh ? 'pellet' : kn ? 'knife' : 'bullet').setScale(3).setDepth(55);
      s.rotation = a;
      this.bullets.push({ s, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: w.dmg, life: w.range / speed, pierce: w.pierce, hit: new Set() });
    }
  }

  private updatePans(dt: number) {
    const w = this.weapons.pan;
    if (!w) return;
    while (this.panGfx.length < w.count) this.panGfx.push(this.add.image(this.px, this.py, 'pan').setOrigin(5 / 17, 0.5).setScale(2.6).setDepth(56));
    this.panAng += dt * 2.6 * w.rate;
    this.panGfx.forEach((g, i) => {
      const a = this.panAng + (i * Math.PI * 2) / this.panGfx.length;
      g.setPosition(this.px + Math.cos(a) * w.range, this.py + Math.sin(a) * w.range); g.rotation = a;
      for (const e of this.enemies) {
        if (Math.hypot(e.s.x - g.x, e.s.y - g.y) < e.r + 14 && (this.panHit.get(e) ?? 0) <= this.time_s) {
          this.damage(e, w.dmg); this.panHit.set(e, this.time_s + 0.4 / Math.sqrt(w.rate)); audio.play('pan');
        }
      }
    });
  }

  private updateLobs(dt: number) {
    for (let i = this.lobs.length - 1; i >= 0; i--) {
      const l = this.lobs[i]; l.t += dt;
      const k = Math.min(1, l.t / l.dur);
      l.s.x = l.sx + (l.tx - l.sx) * k; l.s.y = l.sy + (l.ty - l.sy) * k - Math.sin(Math.PI * k) * 70; l.s.rotation += dt * 12;
      if (k >= 1) {
        l.s.destroy(); this.lobs.splice(i, 1);
        if (l.kind === 'grenade') this.explodeAt(l.tx, l.ty, l.w);
        else {
          audio.play('glass');
          const g = this.add.image(l.tx, l.ty, 'glowO').setScale((l.w.radius * 2.4) / 128).setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
          this.tweens.add({ targets: g, alpha: { from: 0.95, to: 0.55 }, duration: 160, yoyo: true, repeat: -1 });
          this.fires.push({ x: l.tx, y: l.ty, r: l.w.radius, life: l.w.dur, tick: 0, dmg: l.w.dmg, g });
        }
      }
    }
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.life -= dt; f.tick -= dt;
      if (Math.random() < dt * 14) { // flame flicker particles
        const p = this.add.rectangle(f.x + (Math.random() - 0.5) * f.r * 1.5, f.y + (Math.random() - 0.5) * f.r * 1.2, 6, 6, Math.random() < 0.5 ? 0xffd447 : 0xff6a1a).setDepth(57);
        this.tweens.add({ targets: p, y: p.y - 26, alpha: 0, duration: 450, onComplete: () => p.destroy() });
      }
      if (f.tick <= 0) { f.tick = 0.4; for (const e of this.enemies) if (Math.hypot(e.s.x - f.x, e.s.y - f.y) - e.r < f.r) this.damage(e, f.dmg); }
      if (f.life <= 0) { this.tweens.killTweensOf(f.g); f.g.destroy(); this.fires.splice(i, 1); }
    }
  }

  // ---------- pause ----------
  private togglePause() {
    if (this.dead || this.choosing) return;
    audio.play('pause');
    if (this.paused) {
      this.paused = false; this.pauseObjs.forEach((o) => o.destroy()); this.pauseObjs = []; this.tweens.resumeAll(); audio.setMusic(true);
      return;
    }
    this.paused = true; this.stick.active = false; this.stick.dx = this.stick.dy = 0; this.tweens.pauseAll(); audio.setMusic(false);
    const o = this.pauseObjs;
    o.push(this.add.rectangle(0, 0, W, H, 0x000000, 0.7).setOrigin(0, 0).setScrollFactor(0).setDepth(300));
    o.push(this.add.text(W / 2, 120, 'PAUSED', { fontFamily: FONT, fontSize: '48px', color: '#ffd447', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setScrollFactor(0).setDepth(301));
    const btn = (y: number, label: () => string, cb: (t: Phaser.GameObjects.Text) => void) => {
      const r = this.add.rectangle(W / 2, y, 300, 46, 0x3b4a6b).setScrollFactor(0).setDepth(301).setInteractive({ useHandCursor: true });
      const t = this.add.text(W / 2, y, label(), { fontFamily: FONT, fontSize: '20px', color: '#fff' }).setOrigin(0.5).setScrollFactor(0).setDepth(302);
      r.on('pointerup', () => cb(t)); o.push(r, t);
    };
    btn(220, () => 'RESUME  [P]', () => this.togglePause());
    btn(280, () => (audio.muted ? 'SOUND: OFF  [M]' : 'SOUND: ON  [M]'), (t) => { audio.toggleMute(); t.setText(audio.muted ? 'SOUND: OFF  [M]' : 'SOUND: ON  [M]'); });
    btn(340, () => 'QUIT TO MENU', () => { audio.setMusic(false); this.game.events.emit('ss-menu', {}); });
  }

  private tryDash() {
    if (this.dashCd > 0 || this.dead || this.choosing) return;
    audio.play('dash'); this.dashT = 0.18; this.dashCd = 3; this.invuln = Math.max(this.invuln, 0.3);
  }

  private gameOver() {
    if (this.dead) return;
    this.dead = true; audio.setMusic(false); audio.play('gameover');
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
    if (Phaser.Input.Keyboard.JustDown(this.keys.M)) audio.toggleMute();
    if (Phaser.Input.Keyboard.JustDown(this.keys.P) || Phaser.Input.Keyboard.JustDown(this.keys.ESC)) this.togglePause();
    if (this.paused) return;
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
    if (this.pesoAcc > Math.max(0.3, 0.8 - 0.07 * m) && this.pesos.length < Math.min(70, 30 + 6 * m)) { this.pesoAcc = 0; this.spawnPeso(); }

    // health pickups: flat, scarce spawn (one every ~22s, max 2 on the map)
    this.healAcc += dt;
    if (this.healAcc > 22 && this.heals.length < 2) { this.healAcc = 0; this.spawnHeal(); }

    // weapons
    Object.values(this.weapons).forEach((w) => this.fire(w, dt));
    this.updatePans(dt); this.updateLobs(dt);
    audio.setIntensity(Math.min(1, m / 8));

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
      if (e.hp <= 0) { e.s.destroy(); this.enemies.splice(i, 1); this.kills++; this.panHit.delete(e); audio.play('kill'); continue; }
      const dx = this.px - e.s.x, dy = this.py - e.s.y, d = Math.hypot(dx, dy) || 1;
      e.s.x += (dx / d) * e.speed * dt; e.s.y += (dy / d) * e.speed * dt;
      e.s.setScale(dx > 0 ? 3 : -3, 3);
      if (e.flash > 0) { e.flash -= dt; if (e.flash <= 0) e.s.setAlpha(1); }
      if (d < e.r + 12 && this.invuln <= 0) {
        this.hp -= e.dmg; this.invuln = 0.6; audio.play('hurt');
        this.cameras.main.shake(90, 0.004);
        if (this.hp <= 0) { this.hp = 0; this.gameOver(); return; }
      }
    }

    for (let i = this.heals.length - 1; i >= 0; i--) {
      const h = this.heals[i]; h.bob += dt * 3; h.s.setScale(3.2 + Math.sin(h.bob) * 0.25);
      if (Math.hypot(h.s.x - this.px, h.s.y - this.py) < 30) {
        if (this.hp < this.maxHp) { this.hp = Math.min(this.maxHp, this.hp + 25); audio.play('heal'); h.s.destroy(); h.g.destroy(); this.heals.splice(i, 1); }
      }
    }
    this.glow.setPosition(this.px, this.py);

    // pesos
    for (let i = this.pesos.length - 1; i >= 0; i--) {
      const p = this.pesos[i];
      p.bob += dt * 4; p.s.y += Math.sin(p.bob) * 0.15;
      const d = Math.hypot(p.s.x - this.px, p.s.y - this.py);
      if (d < 70) { const f = (1 - d / 70) * 260 * dt; p.s.x += ((this.px - p.s.x) / (d || 1)) * f; p.s.y += ((this.py - p.s.y) / (d || 1)) * f; }
      if (d < 26) { this.collectPeso(p.value); audio.play('coin'); p.s.destroy(); this.pesos.splice(i, 1); }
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
    const wl = Object.values(this.weapons).map((w) => `${WEAPON_NAMES[w.id]} Lv${w.lvl}`); this.hud.weap.setText(wl.slice(0, 3).join('  |  ') + (wl.length > 3 ? '\n' + wl.slice(3).join('  |  ') : '')).setY(H - (wl.length > 3 ? 70 : 56));
    this.muteTxt.setText(audio.muted ? '[M] sound off  [P] pause' : '[M] sound on  [P] pause');
    this.hud.dash.setText(this.dashCd > 0 ? `DASH ${this.dashCd.toFixed(1)}s` : 'DASH [SPACE]').setColor(this.dashCd > 0 ? '#888' : '#9fd3ff');
    const s = this.stickGfx; s.clear();
    if (this.stick.active) {
      s.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.stick.ox, this.stick.oy, 50);
      s.fillStyle(0xffffff, 0.35).fillCircle(this.stick.ox + this.stick.dx * 50, this.stick.oy + this.stick.dy * 50, 20);
    }
  }
}
