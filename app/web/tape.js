/* 闻曲 · 磁带档案
   整包导出 / 导入本机听感数据：画像、事件、书签、唱片店、两个彩蛋状态。
   不含任何登录凭据。导入前服务端会自动备份当前数据。 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = (p, o) => (window.EW ? window.EW.api(p, o) : fetch(p, o).then(r => r.json()));

  let tape = null;
  const LABEL = {
    'taste-profiles.json': '听感画像 · 事件 · 书签',
    '.crate.json': '隐藏唱片店',
    '.login-egg.json': '登录彩蛋',
    '.daily-egg.json': '今日签',
  };

  function mask() { return $('tp-mask'); }
  function open() {
    const m = mask();
    if (!m) return;
    m.hidden = false;
    document.body.classList.add('modal-open');
    load();
  }
  function close() {
    const m = mask();
    if (!m) return;
    m.hidden = true;
    document.body.classList.remove('modal-open');
  }

  async function load() {
    const status = $('tp-status');
    if (status) status.textContent = '正在盘点磁带…';
    try {
      tape = await api('/api/tape/export');
      render();
      if (status) status.textContent = tape.stats && tape.stats.bytes
        ? `本机听感数据共 ${formatBytes(tape.stats.bytes)} · 导出后是一个 JSON 文件`
        : '还没有可导出的听感数据，先听几首歌吧';
    } catch (e) {
      if (status) status.textContent = '盘点失败：' + e.message;
    }
  }
  function formatBytes(n) {
    n = Number(n) || 0;
    return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  }

  function render() {
    const box = $('tp-files');
    if (!box || !tape) return;
    const files = tape.files || {};
    const names = Object.keys(files);
    if (!names.length) { box.innerHTML = '<div class="tp-empty">还没有数据文件</div>'; return; }
    box.innerHTML = names.map((n) => `
      <div class="tp-file">
        <span class="tp-mark">▣</span>
        <span class="tp-name">${LABEL[n] || n}</span>
        <span class="tp-size">${formatBytes(JSON.stringify(files[n]).length)}</span>
      </div>`).join('');
  }

  function exportTape() {
    if (!tape) return;
    const blob = new Blob([JSON.stringify(tape, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const d = new Date();
    const tag = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    a.download = `闻曲磁带-${tag}.tape.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    const status = $('tp-status');
    if (status) status.textContent = '磁带已存到下载文件夹';
  }

  async function importFile(file) {
    if (!file) return;
    const status = $('tp-status');
    let payload;
    try {
      payload = JSON.parse(await file.text());
    } catch (e) {
      if (status) status.textContent = '这不是有效的磁带文件（JSON 解析失败）';
      return;
    }
    const ok = window.confirm('导入磁带会覆盖当前的听感数据。\n当前数据会先自动备份。确定继续吗？');
    if (!ok) return;
    if (status) status.textContent = '正在恢复磁带…';
    try {
      const r = await api('/api/tape/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!r.ok) { if (status) status.textContent = '导入失败：' + (r.error || '未知错误'); return; }
      if (status) status.textContent = `已恢复 ${r.imported.length} 个文件` + (r.backups && r.backups.length ? ` · 旧数据已备份（${r.backups.length} 份）` : '');
      load();
      document.dispatchEvent(new CustomEvent('ew:tape-imported'));
    } catch (e) {
      if (status) status.textContent = '导入失败：' + e.message;
    }
  }

  function commands() { return [{ t: '磁带档案（导出 / 导入）', g: '▣', run: open }]; }

  function bind() {
    const m = mask();
    if (!m) return;
    m.addEventListener('click', (e) => { if (e.target === m) close(); });
    const x = $('tp-close'); if (x) x.addEventListener('click', close);
    const exp = $('tp-export'); if (exp) exp.addEventListener('click', exportTape);
    const file = $('tp-file');
    const pick = $('tp-import');
    if (pick && file) pick.addEventListener('click', () => file.click());
    if (file) file.addEventListener('change', () => { importFile(file.files && file.files[0]); file.value = ''; });
  }

  document.addEventListener('DOMContentLoaded', bind);
  window.Tape = { open, close, load, exportTape, importFile, commands, debug: () => ({ tape }) };
})();
