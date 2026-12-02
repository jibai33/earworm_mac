/* 闻曲 · 时间戳书签
   把「这一秒」记进事件流（type=bookmark, meta.position），复用同步码与磁带档案。
   浮层列出书签，点一条就跳到那一秒。所有数据都来自本机服务。 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = (p, o) => (window.EW ? window.EW.api(p, o) : fetch(p, o).then(r => r.json()));
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const esc = (s) => String(s || '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  let items = [];
  let loaded = false;
  let key = '';

  function mask() { return $('bm-mask'); }
  function panel() { return $('bm-panel'); }

  function open() {
    const m = mask();
    if (!m) return;
    m.hidden = false;
    document.body.classList.add('modal-open');
    render();
    if (!loaded) load();
  }
  function close() {
    const m = mask();
    if (!m) return;
    m.hidden = true;
    document.body.classList.remove('modal-open');
  }

  async function load() {
    loaded = true;
    const status = $('bm-status');
    if (status) status.textContent = '正在翻书签…';
    try {
      // 画像同步码从 taste.js 拿；没有就先 bootstrap 一枚，书签才有归处
      key = window.Taste && Taste.getSyncKey ? Taste.getSyncKey() : '';
      if (!key && window.Taste && Taste.bootstrap) {
        const b = await Taste.bootstrap();
        key = b && b.syncKey;
      }
      const d = await api(`/api/taste/bookmarks?syncKey=${encodeURIComponent(key || '')}`);
      items = Array.isArray(d.bookmarks) ? d.bookmarks : [];
      render();
    } catch (e) {
      if (status) status.textContent = '读不到书签：' + e.message;
    }
  }

  function render() {
    const list = $('bm-list');
    const status = $('bm-status');
    if (!list) return;
    if (!items.length) {
      list.innerHTML = '';
      if (status) status.textContent = loaded ? '还没有书签。听歌时点播放条的 ⚑，记下这一秒。' : '正在翻书签…';
      return;
    }
    if (status) status.textContent = `共 ${items.length} 条 · 点一条跳到那一秒`;
    list.innerHTML = items.map((b, i) => {
      const s = b.song || {};
      const label = PROVIDER[s.provider] || s.provider || '音乐';
      return `<button class="bm-row" type="button" data-i="${i}">
        <span class="bm-idx">${String(i + 1).padStart(2, '0')}</span>
        <span class="bm-meta">
          <span class="bm-name">${esc(s.name || '未命名')}</span>
          <span class="bm-artist">${esc(s.artist || '未知歌手')} · ${esc(label)}</span>
        </span>
        <span class="bm-time">${fmt(b.position)}</span>
      </button>`;
    }).join('');
    list.querySelectorAll('.bm-row').forEach((row) => {
      row.addEventListener('click', () => jump(Number(row.dataset.i)));
    });
  }

  const PROVIDER = { netease: '云村', qq: 'QQ 音乐', qishui: '汽水', xy: '小宇宙' };

  function jump(i) {
    const b = items[i];
    if (!b) return;
    const EW = window.EW;
    if (!EW) return;
    const song = b.song;
    const cur = EW.current();
    if (cur && String(cur.id) === String(song.id) && cur.provider === song.provider) {
      EW.seekTo(b.position);
      EW.toast(`已跳到 ${fmt(b.position)}`);
    } else {
      EW.playAt([song], 0, b.position);
      EW.toast(`已跳到 ${fmt(b.position)} · ${song.name}`);
    }
    close();
  }

  /** 记下当前这一秒。没有在播就给提示，不写空书签。 */
  async function mark() {
    const EW = window.EW;
    const cur = EW && EW.current();
    const audio = $('audio');
    if (!cur || !audio) { EW && EW.toast && EW.toast('先播放一首歌，再记书签', true); return; }
    const pos = Math.floor(audio.currentTime || 0);
    if (!window.Taste || !Taste.track) { EW.toast('画像模块未就绪，稍后再试', true); return; }
    try {
      Taste.track('bookmark', {
        song: { id: cur.id, name: cur.name, artist: cur.artist, provider: cur.provider, cover: cur.cover },
        meta: { position: pos, context: 'bookmark' },
      });
      await Taste.flush(true);
      EW.toast(`已记下 ${cur.name} · ${fmt(pos)}`);
      loaded = false; // 下次打开重新拉
      if (!mask().hidden) load();
    } catch (e) {
      EW.toast('书签写入失败：' + e.message, true);
    }
  }

  function commands() {
    return [
      { t: '记下这一秒（书签）', g: '⚑', run: mark },
      { t: '打开时间戳书签', g: '▤', run: open },
    ];
  }

  function bind() {
    const m = mask();
    if (!m) return;
    m.addEventListener('click', (e) => { if (e.target === m) close(); });
    const x = $('bm-close');
    if (x) x.addEventListener('click', close);
    const add = $('bm-add');
    if (add) add.addEventListener('click', mark);
    const refresh = $('bm-refresh');
    if (refresh) refresh.addEventListener('click', () => { loaded = false; load(); });
    const bar = $('bar-bookmark');
    if (bar) bar.addEventListener('click', mark);
  }

  document.addEventListener('DOMContentLoaded', bind);
  window.Bookmark = { open, close, mark, load, commands, debug: () => ({ items: items.slice(), loaded, key }) };
})();
