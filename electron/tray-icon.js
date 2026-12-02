'use strict';

// ====================================================================
//  菜单栏像素频谱 + 像素小精灵
//  8 段音量 → 18×18pt 的模板图（@2x 36×36）。模板图只用 alpha，
//  macOS 会自动按浅色/深色菜单栏反色，不会出现浅底上看不清的琥珀色。
//  高度按 3px 一档量化，缩到菜单栏尺寸后仍是像素颗粒而不是糊成渐变。
//
//  精灵是 11×11 的八分音符（与应用图标同一枚），在频谱上方随低频跳动：
//  快歌蹦得快、深夜频道闭眼打盹。它只占用频谱上方的空白，不遮住柱子。
// ====================================================================

const W = 36;
const H = 36;
const BARS = 8;
const BAR_W = 3;
const GAP = 1;
const MAX_H = 24;
const BASE = 2; // 暂停时保留下来的基线高度

// 11×11 八分音符，1 = 实心。与 app/web/icon.svg 的 #note 同一形状。
// 前 6 行是符尾 / 符干，后 5 行是符头；眼睛在符头第 1 行挖两格。
const NOTE = [
  '00000111100',
  '00000011000',
  '00000010000',
  '00000010000',
  '00000010000',
  '00000010000',
  '00000111000',
  '00001111110',
  '00001111110',
  '00000111100',
  '00000000000',
];

/**
 * @param {number[]|null} bands 8 个 0–1 的分段音量；null 表示未在播放
 * @param {{night?:boolean, blink?:boolean}} opts 深夜 / 眨眼姿态
 * @returns {{buffer: Buffer, width: number, height: number}}
 */
function renderTrayBitmap(bands, opts = {}) {
  const buffer = Buffer.alloc(W * H * 4); // BGRA，模板图只看 alpha
  const put = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    buffer[i] = 255;
    buffer[i + 1] = 255;
    buffer[i + 2] = 255;
    buffer[i + 3] = 255;
  };

  const totalW = BARS * BAR_W + (BARS - 1) * GAP;
  const left = Math.floor((W - totalW) / 2);
  const floorY = H - 5; // 让 8 段柱体在 18pt 方框里视觉垂直居中

  for (let i = 0; i < BARS; i++) {
    let height = BASE;
    if (bands) {
      const v = Math.max(0, Math.min(1, Number(bands[i]) || 0));
      height = BASE + Math.round((v * (MAX_H - BASE)) / 3) * 3;
      height = Math.max(BASE, Math.min(MAX_H, height));
    }
    const x = left + i * (BAR_W + GAP);
    for (let y = 0; y < height; y++) {
      for (let w = 0; w < BAR_W; w++) put(x + w, floorY - y);
    }
  }

  drawSprite(put, bands, opts);
  return { buffer, width: W, height: H };
}

/**
 * 精灵画在频谱上方：12×12 的格子，音符点阵放大 1 倍 + 1px 边距。
 * 跳动按低频能量量化成 0/2/4 三档，深夜频道只跳 0/2 两档。
 * 深夜时符头挖两格「闭眼」，眨眼时再挖成一条横线。
 */
function drawSprite(put, bands, opts) {
  const night = !!opts.night;
  const blink = !!opts.blink;
  const low = bands ? Math.max(0, Math.min(1, (Number(bands[0]) || 0) * 0.5 + (Number(bands[1]) || 0) * 0.35 + (Number(bands[2]) || 0) * 0.15)) : 0;
  const hop = bands ? (low > 0.66 ? (night ? 2 : 4) : low > 0.33 ? 2 : 0) : 0;
  const ox = 12; // (36 - 12) / 2
  const oy = 1 - hop; // 顶部留 1px，跳起时整体上移

  for (let y = 0; y < NOTE.length; y++) {
    const row = NOTE[y];
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '1') continue;
      // 符头第一行挖两格当眼睛：平日留白=睁眼，深夜补成横线=闭眼
      const isEye = (y === 7 && (x === 4 || x === 7));
      if (isEye && !night) continue;
      put(ox + x, oy + y);
    }
  }
  // 深夜闭眼：把符头第一行连成一条横线（x=3..8），两端本来是空的也要补上
  if (night) {
    for (let x = 3; x <= 8; x++) put(ox + x, oy + 7);
  }
}

module.exports = { renderTrayBitmap, W, H, BARS, NOTE };
