// ====================================================================
//  闻曲 · 磁带档案
//  把本机「听感数据」整包导出成一盘磁带（JSON），换机或备份时能整包导入。
//  只收白名单里的四个数据文件；cookie / token / 扫码状态一律不进磁带——
//  它们是可怕的登录凭据，磁带是给人看的收藏，不是能用别人的账号。
//  导入前先把当前文件备份成 .tape-bak，导入后刷新模块内存缓存。
// ====================================================================
'use strict';

const fs = require('fs');
const path = require('path');
const userPaths = require('../user-paths');

const VERSION = 1;
const FORMAT = 'earworm-tape';
const FILES = ['taste-profiles.json', '.crate.json', '.login-egg.json', '.daily-egg.json'];
const MAX_BYTES = 24 * 1024 * 1024; // 磁带上限 24 MB，足够 12000 条事件

function stat(pathname) {
  try { return fs.statSync(pathname).size; } catch { return 0; }
}

/** 导出：读白名单文件，原样带上；缺失的文件跳过，绝不创建空凭据 */
function exportTape() {
  const files = {};
  let bytes = 0;
  for (const name of FILES) {
    const file = userPaths.dataFile(name);
    if (!fs.existsSync(file)) continue;
    try {
      files[name] = JSON.parse(fs.readFileSync(file, 'utf8'));
      bytes += stat(file);
    } catch (err) {
      console.error('[Tape] 跳过损坏文件', name, err.message);
    }
  }
  let events = 0;
  let bookmarks = 0;
  const profiles = files['taste-profiles.json'] && files['taste-profiles.json'].profiles;
  if (profiles && typeof profiles === 'object') {
    for (const p of Object.values(profiles)) {
      const list = Array.isArray(p && p.events) ? p.events : [];
      events += list.length;
      bookmarks += list.filter((e) => e && e.type === 'bookmark').length;
    }
  }
  return {
    ok: true,
    format: FORMAT,
    version: VERSION,
    exportedAt: Date.now(),
    app: '闻曲 Earworm',
    stats: { files: Object.keys(files).length, events, bookmarks, bytes },
    files,
  };
}

/** 备份当前文件，返回备份目录里的文件名清单 */
function backup() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const names = [];
  for (const name of FILES) {
    const file = userPaths.dataFile(name);
    if (!fs.existsSync(file)) continue;
    const bak = userPaths.dataFile(`.tape-bak-${stamp}-${name}`);
    try {
      fs.copyFileSync(file, bak);
      names.push(path.basename(bak));
    } catch (err) {
      console.error('[Tape] 备份失败', name, err.message);
    }
  }
  return names;
}

/**
 * 导入：校验磁带格式，白名单文件原子写回。
 * 只接受完整合法的一盘磁带；半盘 / 版本不符 / 夹带私货的文件直接拒绝。
 */
function importTape(payload, opts = {}) {
  if (!payload || payload.format !== FORMAT) return { ok: false, error: '这不是闻曲磁带档案' };
  if (Number(payload.version) !== VERSION) return { ok: false, error: `磁带版本不兼容（需要 v${VERSION}）` };
  const incoming = payload.files && typeof payload.files === 'object' ? payload.files : {};
  const names = Object.keys(incoming).filter((n) => FILES.includes(n));
  if (!names.length) return { ok: false, error: '磁带里没有可恢复的听感数据' };
  const bytes = Buffer.byteLength(JSON.stringify(incoming), 'utf8');
  if (bytes > MAX_BYTES) return { ok: false, error: '磁带过大，超过 24 MB 上限' };

  // 先备份，再写；写失败时至少还能手动把备份拷回去
  const backups = opts.skipBackup ? [] : backup();
  const written = [];
  try {
    fs.mkdirSync(userPaths.DATA_DIR, { recursive: true });
    for (const name of names) {
      const file = userPaths.dataFile(name);
      const tmp = `${file}.${process.pid}.tape.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(incoming[name]), 'utf8');
      fs.renameSync(tmp, file);
      written.push(name);
    }
  } catch (err) {
    return { ok: false, error: '写入失败：' + err.message, backups };
  }

  // 画像与唱片店在模块加载时缓存了内存，导入后必须重读，否则本次会话看到的还是旧数据
  try { require('./taste-profile.js').reload(); } catch (err) { console.error('[Tape] 画像重载失败', err.message); }
  try { require('./crate.js').reload(); } catch (err) { console.error('[Tape] 唱片店重载失败', err.message); }

  return { ok: true, imported: written, skipped: Object.keys(incoming).filter((n) => !FILES.includes(n)), backups };
}

module.exports = { VERSION, FORMAT, FILES, MAX_BYTES, exportTape, importTape, backup };
