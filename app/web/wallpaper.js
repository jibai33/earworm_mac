/* 闻曲 · 像素壁纸
   把今天的听感画成一张 1440×900 的像素桌面：今日签短句、30 天热度、
   今日一曲，全部本机数据。存 PNG 用 a.download；设桌面走桌面版的
   ewDesktop.setWallpaper（浏览器里没有这个桥，就只给存图）。 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = (p, o) => (window.EW ? window.EW.api(p, o) : fetch(p, o).then(r => r.json()));
  const esc = (s) => String(s || '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  const W = 1440, H = 900;
  const C = {
    bg: '#08090c', panel: '#0e1014', line: '#2b323d',
    amber: '#e6b06a', amberHi: '#f4cf9a', txt: '#eae4d6', dim: '#8d93a0',
    green: '#7fb069', red: '#c85a5a',
  };
  const FONT = '"Ark Pixel 12", "PingFang SC", monospace';
  let data = null;
  let drawing = false;

  function mask() { return $('wp-mask'); }
  function open() {
    const m = mask();
    if (!m) return;
    m.hidden = false;
    document.body.classList.add('modal-open');
    refresh();
  }
  function close() {
    const m = mask();
    if (!m) return;
    m.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function dayStr() {
    const d = new Date();
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }

  async function refresh() {
    const status = $('wp-status');
    if (status) status.textContent = '正在取今天的听感…';
    try {
      const key = (window.Taste && Taste.getSyncKey && Taste.getSyncKey()) || '';
      const qs = key ? `?syncKey=${encodeURIComponent(key)}` : '';
      const [daily, heat, sign] = await Promise.all([
        api(`/api/taste/daily${qs}`),
        api(`/api/taste/heat${qs}`),
        api('/api/daily/status'),
      ]);
      const levels = Array.isArray(heat.heat) ? heat.heat : (Array.isArray(heat.days) ? heat.days : []);
      data = {
        day: dayStr(),
        line: (daily && daily.line) || (sign && sign.line) || '今天先挂上第一张',
        song: daily && daily.song ? daily.song : null,
        note: daily && daily.note ? daily.note : '',
        streak: (sign && sign.streak) || 0,
        levels: levels.map((h) => Number(h && (h.level != null ? h.level : h.count)) || 0),
      };
      draw();
      if (status) status.textContent = '今天的壁纸已经画好，可以存图或设为桌面';
    } catch (e) {
      if (status) status.textContent = '取数据失败：' + e.message;
    }
  }

  /* ---------- 绘制：全部是当前数据，不用随机数 ---------- */
  function draw() {
    if (drawing) return;
    const cv = $('wp-canvas');
    if (!cv) return;
    drawing = true;
    try {
      cv.width = W; cv.height = H;
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      try { document.fonts.load(`24px ${FONT}`); } catch { /* ignore */ }

      c.fillStyle = C.bg; c.fillRect(0, 0, W, H);
      grid(c);
      frame(c);

      const d = data || { day: dayStr(), line: '今天先挂上第一张', song: null, streak: 0, levels: [] };
      header(c, d);
      note(c, 120, 150, 6);
      quote(c, d.line);
      heat(c, d.levels);
      todaySong(c, d.song);
      footer(c, d.streak);
    } finally {
      drawing = false;
    }
  }

  function grid(c) {
    c.fillStyle = '#12151b';
    for (let y = 0; y < H; y += 24) for (let x = 0; x < W; x += 24) c.fillRect(x, y, 1, 1);
  }
  function frame(c) {
    c.strokeStyle = C.line; c.lineWidth = 4;
    c.strokeRect(48, 48, W - 96, H - 96);
    c.strokeStyle = C.amber; c.lineWidth = 2;
    c.strokeRect(54, 54, W - 108, H - 108);
  }
  function text(c, s, x, y, size, color) {
    c.font = `${size}px ${FONT}`;
    c.fillStyle = color || C.txt;
    c.fillText(String(s || ''), x, y);
  }
  function wrap(c, s, maxW) {
    const out = [];
    let row = '';
    for (const ch of String(s || '')) {
      if (c.measureText(row + ch).width > maxW && row) { out.push(row); row = ch; }
      else row += ch;
    }
    if (row) out.push(row);
    return out;
  }

  function header(c, d) {
    text(c, 'EARWORM', 120, 128, 48, C.amber);
    text(c, '闻曲 · 听曲知雅意', 120, 168, 24, C.dim);
    text(c, d.day, W - 400, 128, 36, C.txt);
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    text(c, `LOCAL ${hh}:${mm} · 本机听感`, W - 400, 168, 24, C.dim);
    c.fillStyle = C.line; c.fillRect(120, 200, W - 240, 2);
  }

  // 11×11 八分音符，和 icon.svg / 菜单栏同一枚，放大 scale 倍
  function note(c, x, y, scale) {
    const rows = [
      '00000111100', '00000011000', '00000010000', '00000010000', '00000010000', '00000010000',
      '00000111000', '00001111110', '00001111110', '00000111100', '00000000000',
    ];
    c.fillStyle = C.amber;
    for (let r = 0; r < rows.length; r++) {
      for (let col = 0; col < rows[r].length; col++) {
        if (rows[r][col] === '1') c.fillRect(x + col * scale, y + r * scale, scale, scale);
      }
    }
  }

  function quote(c, line) {
    const boxY = 330;
    c.fillStyle = C.panel; c.fillRect(120, boxY, W - 240, 190);
    c.strokeStyle = C.line; c.lineWidth = 2; c.strokeRect(120, boxY, W - 240, 190);
    c.fillStyle = C.amber; c.fillRect(120, boxY, 6, 190);
    c.font = `36px ${FONT}`;
    const rows = wrap(c, line, W - 380).slice(0, 3);
    rows.forEach((row, i) => text(c, row, 170, boxY + 66 + i * 48, 36, C.txt));
  }

  function heat(c, levels) {
    const y = 580;
    text(c, '最近 30 天', 120, y - 16, 24, C.dim);
    const arr = levels.slice(-30);
    const size = 26, gap = 8, startX = 120;
    for (let i = 0; i < 30; i++) {
      const lv = Math.max(0, Math.min(3, Number(arr[i]) || 0));
      c.fillStyle = lv === 0 ? '#222831' : [C.amber, C.amberHi, '#fff3df'][lv - 1] || C.amber;
      c.fillRect(startX + i * (size + gap), y, size, size);
      c.strokeStyle = C.line; c.lineWidth = 1;
      c.strokeRect(startX + i * (size + gap) + 0.5, y + 0.5, size, size);
    }
  }

  function todaySong(c, song) {
    const x = 120, y = 680;
    c.fillStyle = C.panel; c.fillRect(x, y, W - 240, 120);
    c.strokeStyle = C.line; c.lineWidth = 2; c.strokeRect(x, y, W - 240, 120);
    if (song && song.name) {
      note(c, x + 26, y + 34, 5);
      text(c, '今日一曲', x + 96, y + 40, 24, C.amber);
      text(c, song.name, x + 96, y + 84, 36, C.txt);
      text(c, `${song.artist || ''} · ${providerLabel(song.provider)}`, W - 470, y + 84, 24, C.dim);
    } else {
      text(c, '今日一曲', x + 26, y + 40, 24, C.amber);
      text(c, '去听一首，明天这里就有属于你的一曲。', x + 26, y + 84, 24, C.dim);
    }
  }
  function providerLabel(p) { return { netease: '云村', qq: 'QQ 音乐', qishui: '汽水', xy: '小宇宙' }[p] || p || ''; }

  function footer(c, streak) {
    c.fillStyle = C.line; c.fillRect(120, H - 140, W - 240, 2);
    text(c, `连续听歌 ${streak || 0} 天 · 所有数据只在本机`, 120, H - 100, 24, C.dim);
    text(c, 'EARWORM · LOCAL ONLY', W - 470, H - 100, 24, C.amber);
  }

  /* ---------- 导出 ---------- */
  function canvas() { return $('wp-canvas'); }

  function savePNG() {
    const cv = canvas();
    if (!cv || !cv.width) return;
    const a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = `闻曲像素壁纸-${data ? data.day : dayStr()}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    const status = $('wp-status');
    if (status) status.textContent = '已存到下载文件夹';
  }

  async function setDesktop() {
    const cv = canvas();
    const status = $('wp-status');
    if (!cv || !cv.width) return;
    const bridge = window.ewDesktop;
    if (!bridge || !bridge.setWallpaper) {
      if (status) status.textContent = '浏览器版没有「设为桌面」；请存 PNG 后手动设置。';
      return;
    }
    if (status) status.textContent = '正在设为桌面…';
    try {
      const r = await bridge.setWallpaper(cv.toDataURL('image/png'));
      if (r && r.ok) {
        if (status) status.textContent = '已设为桌面壁纸：' + r.path;
      } else {
        if (status) status.textContent = (r && r.error ? r.error : '设置失败') + ' · PNG 已留在本地，可手动设为壁纸';
      }
    } catch (e) {
      if (status) status.textContent = '设置失败：' + e.message + ' · 请存 PNG 后手动设置';
    }
  }

  function commands() {
    return [
      { t: '生成像素壁纸', g: '▧', run: open },
    ];
  }

  function bind() {
    const m = mask();
    if (!m) return;
    m.addEventListener('click', (e) => { if (e.target === m) close(); });
    const x = $('wp-close'); if (x) x.addEventListener('click', close);
    const save = $('wp-save'); if (save) save.addEventListener('click', savePNG);
    const desk = $('wp-desktop'); if (desk) desk.addEventListener('click', setDesktop);
    const again = $('wp-refresh'); if (again) again.addEventListener('click', refresh);
  }

  document.addEventListener('DOMContentLoaded', bind);
  window.Wallpaper = { open, close, refresh, draw, savePNG, setDesktop, commands, debug: () => ({ data, drawing }) };
})();
