// All pixel art is drawn procedurally onto small canvases (no external assets).
import type { Profile } from './profiles';

type Ctx = CanvasRenderingContext2D;
export function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}
const R = (g: Ctx, col: string, x: number, y: number, w: number, h: number) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt)));
  const r = f(n >> 16), gg = f((n >> 8) & 255), b = f(n & 255);
  return `rgb(${r},${gg},${b})`;
}

// 16x16 guard. frame 0/1 = walk bob.
export function drawGuard(g: Ctx, p: Pick<Profile, 'gender' | 'color' | 'hat'>, frame = 0): void {
  const uni = p.color, dark = shade(p.color, -40), skin = '#f1c27d';
  const hair = p.gender === 'female' ? '#5a3418' : '#2a1a10';
  const bob = frame ? 1 : 0;
  // legs
  R(g, '#1c1f2a', 5, 12, 2, 3 + (frame ? 0 : 1)); R(g, '#1c1f2a', 9, 12, 2, 3 + (frame ? 1 : 0));
  R(g, '#000', 5, 15, 2, 1); R(g, '#000', 9, 15, 2, 1);
  // torso
  R(g, uni, 4, 7 + bob, 8, 6); R(g, dark, 4, 12 + bob, 8, 1);
  R(g, '#e8e8e8', 7, 8 + bob, 2, 1); // collar
  R(g, '#ffd447', 9, 9 + bob, 2, 2); // badge
  R(g, '#3a2a1a', 4, 11 + bob, 8, 1); // belt
  R(g, uni, 3, 8 + bob, 1, 4); R(g, uni, 12, 8 + bob, 1, 4); // arms
  R(g, skin, 3, 12 + bob, 1, 1); R(g, skin, 12, 12 + bob, 1, 1);
  // head
  R(g, skin, 5, 2 + bob, 6, 5);
  R(g, '#111', 6, 4 + bob, 1, 1); R(g, '#111', 9, 4 + bob, 1, 1);
  // hair
  if (p.gender === 'female') {
    R(g, hair, 4, 2 + bob, 8, 2); R(g, hair, 4, 4 + bob, 1, 5); R(g, hair, 11, 4 + bob, 1, 5);
  } else {
    R(g, hair, 5, 2 + bob, 6, 1); R(g, hair, 5, 3 + bob, 1, 1); R(g, hair, 10, 3 + bob, 1, 1);
  }
  if (p.hat) {
    R(g, dark, 4, 0 + bob, 8, 3); R(g, '#111', 4, 3 + bob, 8, 1); R(g, '#ffd447', 7, 1 + bob, 2, 1);
  }
}

// ---------- enemies (tiers I-V) ----------
export const ENEMY_KEYS = ['e1', 'e2', 'e3', 'e4', 'e5'];
function eyes(g: Ctx, x: number, y: number, gap: number) {
  R(g, '#fff', x, y, 2, 2); R(g, '#fff', x + gap, y, 2, 2);
  R(g, '#d00', x + 1, y + 1, 1, 1); R(g, '#d00', x + gap, y + 1, 1, 1);
  R(g, '#000', x - 1, y - 1, 3, 1); R(g, '#000', x + gap, y - 1, 3, 1);
}
export function drawEnemy(tier: number, g: Ctx): void {
  switch (tier) {
    case 0: { // apple 12x12
      R(g, '#5a3a1a', 5, 0, 1, 2); R(g, '#3fa34d', 6, 1, 3, 1);
      R(g, '#c0392b', 2, 2, 8, 8); R(g, '#c0392b', 1, 4, 10, 4); R(g, '#e2564a', 3, 3, 2, 2);
      R(g, '#8e2a20', 3, 10, 6, 1);
      eyes(g, 3, 5, 4); break;
    }
    case 1: { // bread loaf 14x12
      R(g, '#b9772e', 1, 3, 12, 8); R(g, '#d99a4a', 2, 2, 10, 2); R(g, '#8c5a1f', 1, 10, 12, 1);
      R(g, '#e8b86a', 3, 3, 2, 1); R(g, '#e8b86a', 7, 3, 2, 1);
      eyes(g, 3, 5, 5); R(g, '#5a2d0c', 5, 9, 4, 1); break;
    }
    case 2: { // milk carton 14x16
      R(g, '#f4f4f4', 3, 3, 8, 12); R(g, '#3b82d6', 3, 9, 8, 4); R(g, '#cfd8e3', 3, 1, 8, 2);
      R(g, '#e9eef5', 4, 0, 6, 1); R(g, '#9aa7b8', 11, 3, 1, 12);
      eyes(g, 4, 5, 4); R(g, '#fff', 6, 10, 2, 1); break;
    }
    case 3: { // pineapple 16x18
      R(g, '#2f9e44', 5, 0, 2, 3); R(g, '#2f9e44', 7, 1, 2, 2); R(g, '#2f9e44', 9, 0, 2, 3); R(g, '#2f9e44', 6, 2, 4, 2);
      R(g, '#e8a317', 3, 4, 10, 12); R(g, '#f6c445', 4, 5, 8, 10);
      for (let y = 5; y < 15; y += 3) for (let x = 4; x < 12; x += 3) R(g, '#b9770e', x, y, 1, 1);
      eyes(g, 5, 7, 4); R(g, '#7a1f10', 6, 12, 4, 2); break;
    }
    default: { // shopping cart 22x20 (boss tier)
      R(g, '#9aa3ad', 3, 4, 17, 9); R(g, '#c8d0d8', 3, 4, 17, 1);
      for (let x = 5; x < 20; x += 3) R(g, '#6b747d', x, 5, 1, 7);
      R(g, '#6b747d', 3, 12, 17, 1);
      R(g, '#9aa3ad', 0, 2, 4, 1); R(g, '#9aa3ad', 0, 2, 1, 4);
      R(g, '#222', 5, 15, 3, 3); R(g, '#222', 16, 15, 3, 3);
      R(g, '#6b747d', 6, 13, 1, 2); R(g, '#6b747d', 17, 13, 1, 2);
      // angry red eyes + teeth
      R(g, '#fff', 8, 6, 3, 3); R(g, '#fff', 13, 6, 3, 3); R(g, '#d00', 9, 7, 1, 2); R(g, '#d00', 14, 7, 1, 2);
      R(g, '#000', 7, 5, 4, 1); R(g, '#000', 13, 5, 4, 1);
      R(g, '#3a0a0a', 8, 10, 8, 2); R(g, '#fff', 9, 10, 1, 1); R(g, '#fff', 11, 10, 1, 1); R(g, '#fff', 13, 10, 1, 1);
    }
  }
}
export const ENEMY_SIZE: [number, number][] = [[12, 12], [14, 12], [14, 16], [16, 18], [22, 20]];

// ---------- pesos ----------
export const PESO_KEYS = ['p1', 'p5', 'p10', 'p20'];
export const PESO_SIZE: [number, number][] = [[8, 8], [9, 9], [10, 10], [16, 9]];
export function drawPeso(tier: number, g: Ctx): void {
  const coin = (cx: number, r: number, rim: string, mid: string) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = x * x + y * y;
      if (d <= r * r) R(g, d > (r - 1.2) * (r - 1.2) ? rim : mid, cx + x, cx + y, 1, 1);
    }
    R(g, '#fff8', cx - 1, cx - 1, 1, 1);
    R(g, rim, cx - 1, cx, 3, 1); R(g, rim, cx, cx - 1, 1, 3); // tiny peso mark
  };
  if (tier === 0) coin(4, 3.6, '#9ea4ab', '#d5dade');
  else if (tier === 1) coin(4, 4.2, '#b8860b', '#e2b53a');
  else if (tier === 2) coin(5, 4.8, '#c9cdd2', '#e0b030');
  else { // 20 peso bill (orange)
    R(g, '#e8872e', 0, 0, 16, 9); R(g, '#f6b26b', 1, 1, 14, 7); R(g, '#c0651c', 0, 0, 16, 1); R(g, '#c0651c', 0, 8, 16, 1);
    R(g, '#e8872e', 6, 2, 4, 5); R(g, '#fff', 7, 3, 2, 3); R(g, '#c0651c', 2, 3, 2, 3); R(g, '#c0651c', 12, 3, 2, 3);
  }
}

// ---------- projectiles / weapons ----------
export function drawBullet(g: Ctx) { R(g, '#ffe27a', 0, 0, 4, 2); R(g, '#fff', 3, 0, 1, 2); }
export function drawPellet(g: Ctx) { R(g, '#ffb347', 0, 0, 3, 3); R(g, '#fff3', 0, 0, 1, 1); }
export function drawBaton(g: Ctx) { R(g, '#222', 0, 1, 14, 3); R(g, '#555', 1, 1, 11, 1); R(g, '#111', 0, 0, 4, 5); }
export function drawFloorTile(g: Ctx) { // dark 32x32 floor (2x2 checker w/ grout)
  R(g, '#2a3040', 0, 0, 32, 32); R(g, '#242a38', 0, 0, 16, 16); R(g, '#242a38', 16, 16, 16, 16);
  R(g, '#171b26', 0, 0, 32, 1); R(g, '#171b26', 0, 0, 1, 32); R(g, '#171b26', 0, 16, 32, 1); R(g, '#171b26', 16, 0, 1, 32);
  R(g, '#343c50', 3, 3, 2, 1); R(g, '#343c50', 22, 24, 2, 1);
}
export function drawShelf(g: Ctx) { // decorative shelf 48x16, dimmed
  R(g, '#4a3422', 0, 0, 48, 16); R(g, '#33231a', 0, 14, 48, 2); R(g, '#5f4530', 0, 0, 48, 2);
  const cols = ['#8a3a30', '#2f5f98', '#a88a30', '#2a7a3c', '#a8662a', '#6a3a80'];
  for (let i = 0; i < 8; i++) { R(g, cols[i % 6], 2 + i * 6, 3, 4, 6); R(g, '#ffffff22', 2 + i * 6, 3, 1, 6); }
  R(g, '#33231a', 0, 10, 48, 1);
  for (let i = 0; i < 8; i++) R(g, cols[(i + 3) % 6], 2 + i * 6, 11, 4, 3);
}
export function drawExitSign(g: Ctx) { // 24x10 neon green EXIT sign
  R(g, '#0b2a14', 0, 0, 24, 10); R(g, '#39ff6a', 0, 0, 24, 1); R(g, '#39ff6a', 0, 9, 24, 1); R(g, '#39ff6a', 0, 0, 1, 10); R(g, '#39ff6a', 23, 0, 1, 10);
  const L = (x: number, rows: string[]) => rows.forEach((r, y) => [...r].forEach((c, i) => { if (c === '#') R(g, '#8dffac', x + i, 2 + y, 1, 1); }));
  L(3, ['###', '#..', '##.', '#..', '###']); L(8, ['#.#', '#.#', '.#.', '#.#', '#.#']); L(13, ['###', '.#.', '.#.', '.#.', '###']); L(18, ['###', '.#.', '.#.', '.#.', '.#.']);
}
export function drawHeart(g: Ctx) { // 12x11 first-aid heart pickup
  const rows = ['.####..####.', '#hhhh##rrrr#', '#hrrrrrrrrr#', '#rrrrrrrrrr#', '.#rrrrrrrr#.', '..#rrrrrr#..', '...#rrrr#...', '....#rr#....', '.....##.....'];
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') R(g, '#fff', x, y, 1, 1); else if (c === 'r') R(g, '#e5304a', x, y, 1, 1); else if (c === 'h') R(g, '#ff8a9a', x, y, 1, 1); }));
  R(g, '#fff', 5, 3, 2, 4); R(g, '#fff', 4, 4, 4, 2);
}
export function drawGlow(g: Ctx, size: number, rgb: string) { // soft radial light
  const c = size / 2, gr = g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, `rgba(${rgb},0.55)`); gr.addColorStop(0.5, `rgba(${rgb},0.18)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
}
export function drawVignette(g: Ctx, w: number, h: number) {
  const gr = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.95);
  gr.addColorStop(0, 'rgba(4,6,14,0)'); gr.addColorStop(1, 'rgba(4,6,14,0.55)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

// ---------- extra weapons ----------
export function drawKnife(g: Ctx) { R(g, '#e8eef5', 0, 1, 7, 1); R(g, '#b9c3cf', 1, 2, 5, 1); R(g, '#e8eef5', 6, 0, 1, 1); R(g, '#6b4a2a', 7, 0, 3, 3); R(g, '#222', 7, 0, 1, 3); }
export function drawSword(g: Ctx) { // origin at hilt (left), blade to the right
  R(g, '#5a3a20', 0, 2, 5, 3); R(g, '#e0b030', 5, 0, 2, 7); R(g, '#e8eef5', 7, 2, 14, 3); R(g, '#fff', 7, 2, 14, 1); R(g, '#9aa7b8', 7, 4, 14, 1); R(g, '#e8eef5', 21, 3, 1, 1);
}
export function drawGrenade(g: Ctx) { R(g, '#5b7a35', 1, 3, 6, 7); R(g, '#6f9442', 2, 3, 2, 6); R(g, '#3d5223', 1, 9, 6, 1); R(g, '#9aa3ad', 3, 1, 3, 2); R(g, '#e0b030', 6, 0, 1, 2); R(g, '#222', 3, 5, 3, 1); }
export function drawMolotov(g: Ctx) {
  R(g, '#3f8f4f', 1, 4, 5, 7); R(g, '#6bc17b', 2, 5, 1, 5); R(g, '#3f8f4f', 2, 2, 3, 3); R(g, '#e8d7a0', 3, 1, 1, 1);
  R(g, '#ffd447', 3, 0, 1, 1); R(g, '#ff8a1e', 2, 0, 1, 1); R(g, '#ff8a1e', 4, 0, 1, 1); R(g, '#d8d2c0', 2, 6, 3, 3);
}
export function drawPan(g: Ctx) { // origin near circle centre (5,5), handle to the right
  for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { const d = (x - 5) ** 2 + (y - 5) ** 2; if (d <= 25) R(g, d > 16 ? '#15171c' : '#3a3f4b', x, y, 1, 1); }
  R(g, '#6b4a2a', 11, 4, 6, 3); R(g, '#9aa3ad', 3, 3, 2, 1);
}
