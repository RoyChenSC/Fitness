'use strict';

const VERSION = '1.8.3';

/* ================= 設定與資料 ================= */
const STORAGE_KEY = 'workout-log-v1';
const BACKUP_KEY = 'workout-last-backup';
const SNOOZE_KEY = 'workout-backup-snooze';

// 運動項目：cat 類別，parts 主要使用的部位
// v1.8 起只記重訓（跑步改用專門的 App）；舊項目（old）留著讓匯入與舊資料不出錯，但不顯示、不列入統計與建議
// id 不能改（舊紀錄靠 id 對應）
const TYPES = [
  { id: 'easy_run', name: '輕鬆跑', emoji: '🏃', cat: 'cardio', parts: ['lower'], run: true, old: true },
  { id: 'tempo', name: '節奏／間歇跑', emoji: '⚡', cat: 'cardio', parts: ['lower'], run: true, old: true },
  { id: 'long_run', name: '長距離跑', emoji: '🛣️', cat: 'cardio', parts: ['lower'], run: true, old: true },
  // 重訓分成胸／背／肩／臂／腿 5 個部位（使用者指定）＋腹肌
  { id: 'chest', name: '胸', emoji: '🏋️', cat: 'strength', parts: ['chest'] },
  { id: 'back', name: '背', emoji: '🧗', cat: 'strength', parts: ['back'] },
  { id: 'shoulder', name: '肩', emoji: '🙆', cat: 'strength', parts: ['shoulder'] },
  { id: 'arm', name: '臂', emoji: '💪', cat: 'strength', parts: ['arm'] },
  { id: 'leg', name: '腿', emoji: '🦵', cat: 'strength', parts: ['lower'] },
  { id: 'core', name: '腹肌／核心', emoji: '🧱', cat: 'strength', parts: ['core'] },
  { id: 'push', name: '胸＋肩', emoji: '💪', cat: 'strength', parts: ['chest', 'shoulder', 'arm'], old: true },
  { id: 'pull', name: '背＋後肩', emoji: '🧗', cat: 'strength', parts: ['back'], old: true },
  { id: 'pullup', name: '引體向上', emoji: '🙌', cat: 'strength', parts: ['back'], old: true },
  { id: 'lower', name: '腿部重訓', emoji: '🦵', cat: 'strength', parts: ['lower'], old: true },
  { id: 'upper', name: '上半身重訓', emoji: '🙆', cat: 'strength', parts: ['chest', 'shoulder', 'back'], old: true },
  { id: 'full', name: '全身重訓', emoji: '🏋️', cat: 'strength', parts: ['chest', 'shoulder', 'back', 'lower', 'core'], old: true },
  { id: 'run', name: '跑步', emoji: '👟', cat: 'cardio', parts: ['lower'], run: true, old: true },
  { id: 'walk', name: '快走', emoji: '🚶', cat: 'cardio', parts: [], old: true },
  { id: 'bike', name: '騎車', emoji: '🚴', cat: 'cardio', parts: ['lower'], old: true },
  { id: 'swim', name: '游泳', emoji: '🏊', cat: 'cardio', parts: ['shoulder', 'back'], old: true },
  { id: 'hiit', name: 'HIIT', emoji: '🔥', cat: 'cardio', parts: ['lower', 'core'], old: true },
  { id: 'jumprope', name: '跳繩', emoji: '🪢', cat: 'cardio', parts: ['lower'], old: true },
  { id: 'hike', name: '登山', emoji: '⛰️', cat: 'cardio', parts: ['lower'], old: true },
  { id: 'ball', name: '球類', emoji: '🏀', cat: 'cardio', parts: ['lower'], old: true },
  { id: 'yoga', name: '瑜伽', emoji: '🧘', cat: 'flex', parts: [], old: true },
  { id: 'stretch', name: '伸展', emoji: '🤸', cat: 'flex', parts: [], old: true },
  { id: 'other', name: '其他', emoji: '✨', cat: 'cardio', parts: [], old: true },
];
const TYPE = Object.fromEntries(TYPES.map((t) => [t.id, t]));
const PARTS = { chest: '胸', shoulder: '肩', back: '背', arm: '臂', lower: '腿', core: '核心' };
// v1.0 的痠痛部位「上半身」→ 胸、肩、背
const LEGACY_PART = { upper: ['chest', 'shoulder', 'back'] };
const normParts = (arr) => [...new Set((arr || []).flatMap((p) => LEGACY_PART[p] || [p]).filter((p) => PARTS[p]))];
// 每個部位至少休息幾天才再練（48 小時；核心 24 小時）
const PART_REST = { chest: 2, shoulder: 2, back: 2, arm: 2, lower: 2, core: 1 };
const RPE = [
  { v: 1, label: '輕鬆', hint: '可以輕鬆聊天，幾乎不喘' },
  { v: 2, label: '中等', hint: '會喘、流汗，但還能說完整句子' },
  { v: 3, label: '吃力', hint: '很喘，只能說幾個字；重訓：最後 1–3 下很難完成' },
];
const FEELS = [
  { v: 1, emoji: '🤒', label: '不舒服' },
  { v: 2, emoji: '😮‍💨', label: '很累' },
  { v: 3, emoji: '🙂', label: '普通' },
  { v: 4, emoji: '😊', label: '不錯' },
  { v: 5, emoji: '🤩', label: '精神好' },
];
// 每個部位每週練幾次（使用者指定：胸、背、肩各 2 次，腿 1 次；臂 v1.8.3 起 2 次）；腹肌 3 次
// 最多連續練幾天就排休息
const WEEKLY = { chest: 2, back: 2, shoulder: 2, arm: 2, legs: 1, core: 3 };
const MAX_STREAK = 6;
// 重訓動作庫：sets 組數、reps 次數、rest 組間休息、load 是否記重量（0 = 徒手）
// 組間休息：大重量複合動作 2–3 分、其他複合 90–120 秒、單關節 60–90 秒、腹肌 45–60 秒
// （Singer 2024 統合分析：超過 60 秒較有利增肌，90 秒以上差異不大；大重量需要較長休息）
const X = (n, sets, reps, rest, load = true) => ({ n, sets, reps, rest, load });
const EX = {
  chest: [X('臥推', 4, '6–10', '2–3 分'), X('啞鈴臥推', 4, '8–12', '90–120 秒'), X('上胸臥推', 4, '8–12', '90–120 秒'),
    X('下胸臥推', 4, '8–12', '90–120 秒'), X('飛鳥夾胸', 4, '12–15', '60–90 秒')],
  back: [X('引體向上', 4, '5–10', '2 分', false), X('滑輪下拉', 4, '8–12', '90–120 秒'), X('背部下拉', 4, '8–12', '90–120 秒'),
    X('T槓划船', 4, '8–12', '90–120 秒')],
  shoulder: [X('肩部推舉機', 4, '8–12', '90–120 秒'), X('肩部側舉機', 4, '12–20', '60–90 秒'), X('後三角機（反向飛鳥）', 4, '12–20', '60–90 秒')],
  arm: [X('二頭肌訓練', 4, '10–15', '60–90 秒'), X('三頭肌訓練', 4, '10–15', '60–90 秒')],
  leg: [X('深蹲', 4, '4–6', '3 分'), X('大腿內外側', 4, '12–15', '60–90 秒'), X('小腿訓練', 4, '12–15', '60 秒')],
  // 以下是 v1.7 以前的項目，只供編輯舊紀錄
  push: [X('臥推', 4, '6–10', '2–3 分'), X('上斜 30° 啞鈴臥推', 4, '8–12', '90–120 秒'), X('坐姿啞鈴肩推', 4, '8–12', '90–120 秒'),
    X('側平舉', 4, '12–20', '60–90 秒'), X('繩索飛鳥', 4, '12–15', '60–90 秒'), X('過頭繩索三頭伸展', 4, '10–15', '60–90 秒'),
    X('上斜啞鈴彎舉', 4, '10–15', '60–90 秒')],
  pull: [X('滑輪下拉', 4, '6–12', '2 分'), X('單臂啞鈴划船', 4, '8–12', '90–120 秒'), X('臉拉', 4, '12–20', '60–90 秒'),
    X('側平舉', 4, '12–20', '60–90 秒'), X('啞鈴彎舉', 4, '10–15', '60–90 秒')],
  lower: [X('深蹲', 4, '4–6', '3 分'), X('羅馬尼亞硬舉', 4, '6–8', '2–3 分'), X('保加利亞分腿蹲', 4, '8–10', '90–120 秒'), X('站姿提踵', 4, '12–15', '60 秒')],
  core: [X('懸吊抬腿', 4, '10–15', '45–60 秒'), X('健腹輪', 4, '8–12', '60 秒', false), X('負重繩索捲腹', 4, '10–15', '45–60 秒')],
  upper: [X('臥推', 4, '6–10', '2–3 分'), X('槓鈴划船', 4, '8–12', '90–120 秒'), X('坐姿啞鈴肩推', 4, '8–12', '90–120 秒'), X('側平舉', 4, '12–20', '60–90 秒')],
  full: [X('深蹲', 4, '5–8', '2–3 分'), X('臥推', 4, '6–10', '2–3 分'), X('槓鈴划船', 4, '8–12', '90–120 秒'), X('側平舉', 4, '12–20', '60–90 秒')],
};
// 第一次做某個動作時的起始重量（kg，之後自動帶入上次）；0 = 徒手
const W0 = { 臥推: 40, '上斜 30° 啞鈴臥推': 14, 坐姿啞鈴肩推: 12, 側平舉: 6, 繩索飛鳥: 10, 過頭繩索三頭伸展: 15, 滑輪下拉: 40, 單臂啞鈴划船: 20,
  臉拉: 15, 啞鈴彎舉: 10, 上斜啞鈴彎舉: 8, 深蹲: 50, 羅馬尼亞硬舉: 50, 保加利亞分腿蹲: 10, 站姿提踵: 40, 負重繩索捲腹: 30, 槓鈴划船: 40, 負重引體向上: 5,
  啞鈴臥推: 14, 上胸臥推: 30, 下胸臥推: 30, 飛鳥夾胸: 25, 背部下拉: 40, T槓划船: 30, 肩部推舉機: 20, 肩部側舉機: 15,
  二頭肌訓練: 10, 三頭肌訓練: 15, 大腿內外側: 30, 小腿訓練: 40, '後三角機（反向飛鳥）': 15 };
// 動作清單：預設動作庫＋使用者自訂（data.exMod[type] = { add: [新增的動作名稱], del: [移除的預設動作] }）
const EX_NEW = (n) => X(n, 4, '8–12', '60–90 秒');
const exFor = (type) => {
  const m = (data.exMod && data.exMod[type]) || {};
  const del = new Set(m.del || []);
  return [...(EX[type] || []).filter((o) => !del.has(o.n)), ...(m.add || []).map(EX_NEW)].map((o) => ({ ...o }));
};
// 匯入／讀取時清理自訂清單
function cleanExMod(x) {
  const o = {};
  if (!x || typeof x !== 'object') return o;
  TYPES.filter((t) => t.cat === 'strength').forEach(({ id }) => {
    const m = x[id];
    if (!m || typeof m !== 'object') return;
    const names = new Set((EX[id] || []).map((e) => e.n));
    const add = [...new Set((Array.isArray(m.add) ? m.add : []).map((n) => String(n).trim().slice(0, 30)).filter((n) => n && !names.has(n)))].slice(0, 20);
    const del = [...new Set((Array.isArray(m.del) ? m.del : []).filter((n) => names.has(n)))];
    if (add.length || del.length) o[id] = { add, del };
  });
  return o;
}
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const blank = () => ({ entries: {}, days: 6, pullGoal: 20, pullOn: true, situpGoal: 50, situpOn: true, exMod: {}, ver: 3 });

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (d && typeof d.entries === 'object') {
      Object.values(d.entries).forEach((e) => { if (e && e.sore) e.sore = normParts(e.sore); });
      return { entries: d.entries, days: d.days >= 2 && d.days <= 7 ? d.days : 6, pullGoal: d.pullGoal >= 1 && d.pullGoal <= 100 ? d.pullGoal : 20, pullOn: d.pullOn !== false,
        situpGoal: d.situpGoal >= 1 && d.situpGoal <= 150 ? d.situpGoal : 50, situpOn: d.situpOn !== false, exMod: cleanExMod(d.exMod), ver: 3 };
    }
  } catch (e) { /* 資料損毀或無法讀取時從空白開始 */ }
  return blank();
}

// 清理一筆紀錄（匯入時使用）
function cleanEntry(e) {
  const o = {
    sessions: (Array.isArray(e.sessions) ? e.sessions : [])
      .filter((s) => TYPE[s.type] && s.min > 0)
      .map((s) => {
        const x = { id: String(s.id || uid()), type: s.type, min: Math.min(600, Math.round(s.min)), rpe: [1, 2, 3].includes(s.rpe) ? s.rpe : 2, note: String(s.note || '').slice(0, 60) };
        if (s.km > 0 && s.km <= 300) x.km = Math.round(s.km * 100) / 100;
        if (s.light) x.light = true;
        if (Array.isArray(s.ex)) {
          x.ex = s.ex.filter((o) => o && o.n).slice(0, 20).map((o) => ({ n: String(o.n).slice(0, 30), sets: Math.min(20, Math.max(1, Math.round(o.sets) || 1)),
            reps: String(o.reps || '').slice(0, 20), rest: String(o.rest || '').slice(0, 20), load: !!o.load,
            w: Math.min(500, Math.max(0, +o.w || 0)), r: Math.min(200, Math.max(0, Math.round(o.r) || 0)), done: Math.min(20, Math.max(0, Math.round(o.done) || 0)) }));
        }
        return x;
      }),
    sore: normParts(Array.isArray(e.sore) ? e.sore : []),
    t: Number(e.t) || Date.now(),
  };
  if (e.feel >= 1 && e.feel <= 5) o.feel = Math.round(e.feel);
  if (e.pullMax >= 0 && e.pullMax <= 100) o.pullMax = Math.round(e.pullMax);
  if (e.situpMax >= 0 && e.situpMax <= 150) o.situpMax = Math.round(e.situpMax);
  if (e.weight >= 30 && e.weight <= 250) o.weight = Math.round(e.weight * 10) / 10;
  if (e.waist >= 40 && e.waist <= 200) o.waist = Math.round(e.waist * 10) / 10;
  if (e.sleep >= 0 && e.sleep <= 14) o.sleep = Math.round(e.sleep);
  if (e.rhr >= 30 && e.rhr <= 120) o.rhr = Math.round(e.rhr);
  return o;
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); return true; }
  catch (e) { toast('儲存失敗，請檢查儲存空間'); return false; }
}

/* ================= 工具函式 ================= */
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const todayKey = () => keyOf(new Date());
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const shortDate = (k) => { const d = parseKey(k); return `${d.getMonth() + 1}/${d.getDate()}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const round5 = (n) => Math.max(5, Math.round(n / 5) * 5);
const catColor = (c) => `var(--c-${c})`;
// 只看重訓（舊的跑步、有氧、伸展紀錄留在資料裡，但不顯示、不列入統計與建議）
const sessionsOf = (k) => ((data.entries[k] && data.entries[k].sessions) || []).filter((s) => TYPE[s.type].cat === 'strength');
const totalMin = (k) => sessionsOf(k).reduce((a, s) => a + s.min, 0);
const isActive = (k) => sessionsOf(k).length > 0;
const isTraining = isActive;
// 訓練負荷：時間 × 強度
const loadOf = (s) => s.min * [0, 1, 2, 3.5][s.rpe];
// 這筆重訓算哪幾個部位的課表（舊項目換算成新部位）
function kindsOf(s) {
  switch (s.type) {
    case 'chest': return ['chest'];
    case 'back': return ['back'];
    case 'shoulder': return ['shoulder'];
    case 'arm': return ['arm'];
    case 'leg': return ['legs'];
    case 'core': return ['core'];
    case 'push': return ['chest', 'shoulder', 'arm'];
    case 'pull': return ['back'];
    case 'pullup': return ['pullup'];
    case 'lower': return ['legs'];
    case 'upper': return ['chest', 'shoulder', 'back'];
    case 'full': return ['chest', 'shoulder', 'back', 'legs', 'core'];
    default: return [];
  }
}
function mainSession(k) { return [...sessionsOf(k)].sort((a, b) => b.min - a.min)[0]; }

/* ================= 狀態 ================= */
let data = load();
let curDate = todayKey();
let lastToday = curDate;
let calMonth = startOfMonth(new Date());
let range = 30;
let currentTab = 'today';
let editing = null;   // 正在編輯的運動 { id?, type, min, rpe, note, km? }

function relLabel(k) {
  const t = todayKey();
  if (k === t) return '今天';
  if (k === addDays(t, -1)) return '昨天';
  if (k === addDays(t, -2)) return '前天';
  return `星期${WEEK[parseKey(k).getDay()]}`;
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

/* ================= 建議引擎 =================
 * 依「目標日前一天為止」的紀錄計算目標日要練什麼。全部是固定規則，畫面上會列出理由。
 * 不舒服 → 休息；很累、狀態偏低、連續練太多天、近 7 天負荷暴增、本週天數已達標 → 休息恢復
 * 其餘：recommendLift()（胸、背、肩各 2 次，臂、腿各 1 次，腹肌 3 次；每天最多 1 個大肌群＋1 個小肌群）
 */
function recentStats(target) {
  const last = addDays(target, -1);
  const s = { last, active: 0, load7: 0, load28: 0, hard: false, partDays: {}, kindDays: {}, kindCnt: {} };
  for (let i = 0; i < 28; i++) {
    const k = addDays(last, -i);
    sessionsOf(k).forEach((x) => {
      s.load28 += loadOf(x);
      if (i < 7) s.load7 += loadOf(x);
      if (i === 0 && (x.rpe === 3 || loadOf(x) >= 120)) s.hard = true;
      TYPE[x.type].parts.forEach((p) => { if (s.partDays[p] == null) s.partDays[p] = i + 1; });
      kindsOf(x).forEach((kd) => {
        if (s.kindDays[kd] == null) s.kindDays[kd] = i + 1;
        if (i < 7) s.kindCnt[kd] = (s.kindCnt[kd] || 0) + 1;
      });
    });
    if (i < 7 && isActive(k)) s.active++;
  }
  let streak = 0;
  while (isActive(addDays(last, -streak)) && streak < 60) streak++;
  s.streak = streak;
  // 急慢性負荷比（ACWR）：近 7 天平均 ÷ 近 28 天平均；只用開始記錄以後的天數當分母，避免剛開始用時被低估
  const first = Object.keys(data.entries).filter(isActive).sort()[0];
  s.hist = first && first <= last ? Math.min(28, Math.round((parseKey(last) - parseKey(first)) / 864e5) + 1) : 0;
  s.ratio = s.hist >= 14 && s.load28 > 0 ? (s.load7 / 7) / (s.load28 / s.hist) : 0;
  const e = data.entries[last];
  s.feel = e && e.feel;
  s.sore = new Set(normParts(e && e.sore));
  // 睡眠、安靜心跳：目標日早上若已記錄就用它（早上打開 App，今天的建議會跟著更新），否則用前一天的
  const am = data.entries[target] || {};
  s.sleep = am.sleep != null ? am.sleep : e && e.sleep;
  s.rhr = am.rhr != null ? am.rhr : e && e.rhr;
  const rhrs = [];
  for (let i = 1; i <= 28; i++) { const x = data.entries[addDays(last, -i)]; if (x && x.rhr) rhrs.push(x.rhr); }
  rhrs.sort((a, b) => a - b);
  s.rhrBase = rhrs.length >= 5 ? rhrs[Math.floor(rhrs.length / 2)] : null;   // 近 4 週的中位數當基準
  s.lowFeel7 = 0;
  for (let i = 0; i < 7; i++) { const x = data.entries[addDays(last, -i)]; if (x && x.feel && x.feel <= 2) s.lowFeel7++; }
  // 週期：從第一筆重訓起算第幾週；每 4 週的最後一週是減量週
  s.week = first ? Math.floor((parseKey(target) - parseKey(first)) / 864e5 / 7) : 0;
  s.deload = s.week >= 3 && s.week % 4 === 3;
  return s;
}

// 準備度：0 良好、1 普通（減量、不做高強度）、2 偏低（恢復日）
// 睡眠 6 小時以下表現明顯下降（Craven 2022 統合分析）；安靜心跳比平常高很多常代表還沒恢復
function readiness(s) {
  const notes = [];
  let lv = 0;
  const up = (n, msg) => { lv = Math.max(lv, n); notes.push(msg); };
  if (s.sleep != null && s.sleep < 5) up(2, `只睡 ${s.sleep} 小時，睡眠不足時肌力和耐力表現都會明顯下降`);
  else if (s.sleep != null && s.sleep <= 6) up(1, `睡 ${s.sleep} 小時（6 小時以下），表現會打折：減量、不做高強度`);
  if (s.rhr && s.rhrBase) {
    const d = s.rhr - s.rhrBase;
    if (d >= 10) up(2, `安靜心跳 ${s.rhr}，比平常（${s.rhrBase}）高 ${d} 下，可能還沒恢復或快生病`);
    else if (d >= 7) up(1, `安靜心跳比平常高 ${d} 下，強度先放低`);
  }
  if (s.feel === 3 && s.sore.size >= 2) up(1, '好幾個部位痠痛，整體減量');
  if (s.lowFeel7 >= 3) up(1, '這週有 3 天以上覺得很累，提前減量');
  const great = lv === 0 && s.feel === 5 && (s.sleep == null || s.sleep >= 7) && !s.sore.size;
  return { lv, notes, great };
}
const partNames = (arr) => arr.map((p) => PARTS[p]).join('、');

function recommend(target) {
  const s = recentStats(target);
  if (s.feel === 1) {
    return { kind: 'rest', badge: '🛌', title: '好好休息', items: [],
      reasons: ['前一天身體不舒服，先休息、睡飽、補充水分', '恢復後再從較輕的重量開始；症狀持續請就醫'] };
  }
  const r = readiness(s);
  // 是否該休息
  let recover = '';
  if (s.feel === 2) recover = '前一天覺得很累';
  else if (r.lv === 2) recover = r.notes[0];
  else if (s.streak >= MAX_STREAK) recover = `已經連續練了 ${s.streak} 天`;
  // 紀錄滿 14 天才判斷；近 7 天負荷超過平常的 1.5 倍，受傷風險明顯增加
  else if (s.ratio > 1.5) recover = '這週的訓練量比過去 4 週平均多 50% 以上';
  else if (s.active >= data.days && s.streak >= 1) recover = `近 7 天已練 ${s.active} 天，達到每週 ${data.days} 天的目標`;
  if (recover) {
    const why = [recover + '，讓身體恢復一下'];
    if (s.sore.size) why.push(`${partNames([...s.sore])}痠痛，多休息、輕鬆活動就好`);
    why.push('肌肉是在休息時長出來的');
    return { kind: 'rest', badge: '🌿', title: '休息恢復日', items: [], reasons: why, tag: r.lv === 2 ? '狀態偏低' : '' };
  }
  return recommendLift(target, s, r);
}

/* ----- 次數目標：引體向上、仰臥起坐（可在設定頁決定是否列入目標） ----- */
const TESTS = {
  pull: { name: '引體向上', key: 'pullMax', on: 'pullOn', goal: 'pullGoal', def: 20, max: 100, ex: '引體向上測驗', unit: '一次拉' },
  situp: { name: '仰臥起坐', key: 'situpMax', on: 'situpOn', goal: 'situpGoal', def: 50, max: 150, ex: '仰臥起坐測驗', unit: '1 分鐘' },
};
const testOn = (t) => data[TESTS[t].on] !== false;
const testGoal = (t) => data[TESTS[t].goal] || TESTS[t].def;
// 目標日之前最近一次的最大次數測驗 { k, v }
function lastTest(t, before) {
  const key = TESTS[t].key;
  const k = Object.keys(data.entries).filter((x) => x < before && data.entries[x][key] != null).sort().pop();
  return k ? { k, v: data.entries[k][key] } : null;
}
function bestTest(t) {
  const key = TESTS[t].key;
  return Object.values(data.entries).reduce((m, e) => (e[key] != null && e[key] > m ? e[key] : m), -1);
}
// 仰臥起坐（1 分鐘屈膝）：腹肌日先做，每組約最大次數 65%、3 組；達標後 2 組維持
function situpEx(M, test) {
  const L = [];
  if (test) L.push(X('仰臥起坐測驗', 1, '1 分鐘', '2 分', false));
  if (M == null) return L.length ? L : [X('仰臥起坐', 3, '能做幾下做幾下', '60 秒', false)];
  if (M < testGoal('situp')) L.push(X('仰臥起坐', 3, String(Math.max(5, Math.round(M * .65))), '60 秒', false));
  else L.push(X('仰臥起坐', 2, String(Math.round(M * .5)), '60 秒', false));
  return L;
}
// 依目前最大次數 M 排引體向上課表：多組、不力竭的次最大量累積總次數；做不到 1 下先練離心；十幾下以後加負重
function pullupEx(M, test, onPullDay) {
  const goal = testGoal('pull');
  const L = [];
  if (test) L.push(X('引體向上測驗', 1, '到力竭', '3 分', false));
  if (M == null) return L.length ? L : [X('引體向上', 4, '能做幾下做幾下', '2 分', false)];
  if (M === 0) L.push(X('離心引體（5 秒放下）', 5, '3', '90 秒', false), X('懸吊', 3, '20–30 秒', '60 秒', false), X('彈力帶輔助引體', 2, '6–8', '90 秒', false));
  else if (M < 5) L.push(X('引體向上', 8, String(Math.max(1, Math.ceil(M / 2))), '90 秒', false), X('離心引體（5 秒放下）', 3, '3', '90 秒', false));
  else if (M < 12) L.push(X('引體向上', 6, String(Math.round(M * .6)), '90–120 秒', false));
  else if (M < goal) {
    if (onPullDay) L.push(X('負重引體向上', 4, '5', '2–3 分'), X('引體向上', 2, String(Math.round(M * .6)), '2 分', false));
    else L.push(X('引體向上', 5, String(Math.round(M * .7)), '90 秒', false));
  } else L.push(X('負重引體向上', 4, '5', '2–3 分'));
  return L;
}

/* ----- 重訓課表 ----- */
// 胸、背每次只排 3 個動作（使用者決定，控制每週組數）：第 1 個（胸＝臥推、背＝引體向上）每次都做，其餘輪流 2 個，
// 從上一次做過的動作的下一個開始，例：胸 啞鈴臥推＋上胸臥推 → 下胸臥推＋飛鳥夾胸 → …；背 滑輪下拉＋背部下拉 → T槓划船＋滑輪下拉 → 背部下拉＋T槓划船
const ROTATE = { chest: 2, back: 2 };
function rotateEx(type, target) {
  const list = exFor(type);
  const n = ROTATE[type];
  if (!n || list.length <= n + 1) return list;
  const [main, ...rest] = list;
  let start = 0;
  const keys = Object.keys(data.entries).filter((k) => k < target).sort().reverse();
  for (const k of keys) {
    const prev = sessionsOf(k).find((x) => x.type === type && x.ex && x.ex.length);
    if (!prev) continue;
    const used = new Set(rest.map((o, i) => (prev.ex.some((x) => x.n === o.n) ? i : -1)).filter((i) => i >= 0));
    // 上次排到的最後一個（它的下一個沒做過）→ 這次從它的下一個開始
    const end = [...used].find((i) => !used.has((i + 1) % rest.length));
    if (end != null) start = (end + 1) % rest.length;
    break;
  }
  return [main, ...Array.from({ length: n }, (_, i) => rest[(start + i) % rest.length])];
}
function recommendLift(target, s, r) {
  const W = WEEKLY;
  const ld = s.kindDays;
  const cnt = (k) => s.kindCnt[k] || 0;
  const since = (k, n) => ld[k] == null || ld[k] >= n;   // 距離上次至少 n 天
  const free = (parts) => parts.every((p) => !s.sore.has(p));
  const items = [];
  const why = [];
  // 今天的狀態與訓練週期：決定明天要不要減量
  const easyDay = r.lv === 1;                           // 狀態普通
  let tag = '';
  if (s.deload) { tag = '減量週'; why.push('每 4 週安排 1 週減量（量減半、頻率不變），讓身體吸收前 3 週的訓練，長期才不會累積疲勞或受傷'); }
  if (easyDay) { tag = tag || '狀態普通 · 已減量'; r.notes.forEach((n) => why.push(n)); }
  else if (r.great && !s.deload) tag = '狀態很好';

  // 1. 部位：每天最多 1 個大肌群（胸、背、腿）＋ 1 個小肌群（肩、臂），控制單次時間
  // 本週還差比較多次的先排；一樣多時照胸 → 背 → 腿、肩 → 臂；同一部位間隔 48 小時（腿 72 小時）
  const LIFT = { chest: ['chest', 'chest'], back: ['back', 'back'], leg: ['legs', 'lower'], shoulder: ['shoulder', 'shoulder'], arm: ['arm', 'arm'] };   // [課表種類, 部位]
  const LMIN = { chest: 45, back: 45, leg: 45, shoulder: 40, arm: 30 };
  const gap = (t) => W[LIFT[t][0]] - cnt(LIFT[t][0]);
  const ok = (t) => gap(t) > 0 && free([LIFT[t][1]]) && since(LIFT[t][0], t === 'leg' ? 3 : 2) && (t !== 'back' || since('pullup', 2));   // 舊的引體向上專項也算練到背
  const pick = (arr) => arr.filter(ok).sort((a, b) => gap(b) - gap(a))[0];
  const lifts = [pick(['chest', 'back', 'leg']), pick(['shoulder', 'arm'])].filter(Boolean);
  const liftRpe = s.hard || easyDay || s.deload ? 2 : 3;
  lifts.forEach((t) => {
    items.push({ type: t, min: LMIN[t], rpe: liftRpe, ...(ROTATE[t] ? { ex: rotateEx(t, target) } : {}) });
    const n = cnt(LIFT[t][0]);
    if (t === 'chest') {
      why.push(`大胸肌：胸每週練 2 次（近 7 天 ${n} 次）；每次 3 個動作：臥推＋其他動作輪流 2 個，一週 2 次全部練到`);
      why.push('上胸臥推用約 30° 上斜；超過 45° 會變成主要練到前肩');
    } else if (t === 'back') why.push(`背每週練 2 次（近 7 天 ${n} 次）；每次 3 個動作：引體向上＋其他動作輪流 2 個，讓背更寬，也平衡胸推的姿勢`);
    else if (t === 'leg') why.push(`腿每週練 1 次：深蹲為主，再加大腿內外側與小腿（近 7 天 ${n} 次）`);
    else if (t === 'shoulder') why.push(`寬肩：肩每週練 2 次，肩膀寬度主要靠側三角肌，側舉機要做足量；後三角機讓肩膀更寬、也避免圓肩（近 7 天 ${n} 次）`);
    else if (t === 'arm') why.push(`臂每週練 2 次：二頭、三頭直接訓練，每週各約 8 組；胸、背、肩的動作也會練到手臂（近 7 天 ${n} 次）`);
  });
  if (s.hard && lifts.length) why.push('前一天比較吃力，強度先放中等');

  // 2. 引體向上：排在背日（每週 2 次），每 2 週測一次最大次數
  const dueOf = (t) => { const x = lastTest(t, target); return { M: x ? x.v : null, due: (!x || Math.round((parseKey(target) - parseKey(x.k)) / 864e5) >= 14) && !easyDay }; };
  const backItem = items.find((i) => i.type === 'back');
  if (backItem && testOn('pull')) {   // 未列入目標時，背日照一般動作
    const goal = testGoal('pull');
    const { M, due } = dueOf('pull');
    backItem.ex = [...pullupEx(M, due, true), ...backItem.ex.filter((o) => o.n !== '引體向上')];
    why.push(M == null ? `引體向上 ${goal} 下：先測一次最大次數，課表才能依程度安排`
      : M >= goal ? `引體向上已達 ${goal} 下目標，維持即可` : `引體向上 ${goal} 下：目前 ${M} 下，還差 ${goal - M} 下；背日先練引體向上`);
    if (M != null && M < goal) why.push(M === 0 ? '還拉不起來時，離心引體（慢慢放下）比彈力帶輔助更有效' : '多組、不力竭的次數累積，比每次拚到力竭更能增加最大次數');
    else if (due && M != null) why.push('距離上次測驗已 2 週，先測最大次數');
  }

  // 3. 腹肌：每週 3 次、間隔 48 小時，要負重漸進；有仰臥起坐目標時先練仰臥起坐
  if (cnt('core') < W.core && free(['core']) && since('core', 2)) {
    const item = { type: 'core', min: 20, rpe: 2 };
    items.push(item);
    why.push(`冰塊腹肌：腹肌每週 3 次、要負重漸進（近 7 天 ${cnt('core')} 次）；但要看得到，體脂約需 10–12%，飲食更關鍵`);
    if (testOn('situp')) {
      const sg = testGoal('situp');
      const su = dueOf('situp');
      item.ex = [...situpEx(su.M, su.due), ...exFor('core')];
      item.min = 25;
      why.push(su.M == null ? `仰臥起坐 1 分鐘 ${sg} 下：先測一次 1 分鐘最多幾下，課表才能依程度安排`
        : su.M >= sg ? `仰臥起坐已達 1 分鐘 ${sg} 下目標，維持即可`
        : `仰臥起坐 1 分鐘 ${sg} 下：目前 ${su.M} 下，還差 ${sg - su.M} 下；腹肌日先做 3 組、每組約最大次數 65%`);
      if (su.due && su.M != null) why.push('距離上次仰臥起坐測驗已 2 週，先測 1 分鐘最多次數');
    }
  }
  const sore = [...s.sore];
  if (sore.length) why.push(`${partNames(sore)}痠痛，相關部位先避開`);

  // 依狀態調整：組數直接改好（減量週減半、狀態普通每個動作少 1 組）
  const note = s.deload ? '減量週：組數已減半，重量不變' : easyDay ? '狀態普通：每個動作已少 1 組，重量不變'
    : r.great ? '狀態很好：主項可以加一點重量' : '';
  items.forEach((i) => {
    i.ex = (i.ex || exFor(i.type)).map((o) => (/測驗/.test(o.n) ? o : { ...o, sets: s.deload ? Math.ceil(o.sets / 2) : easyDay ? Math.max(1, o.sets - 1) : o.sets }));
    if (note) i.note = note;
    if (s.deload || easyDay) i.min = round5(i.min * (s.deload ? .6 : .75));
  });

  if (!items.length) {
    return { kind: 'rest', badge: '🌿', title: '休息恢復日', items: [], tag,
      reasons: ['本週的課表大致都完成了，或相關部位還在恢復', '好好休息，讓身體吸收訓練'] };
  }
  return { kind: 'train', badge: TYPE[items[0].type].emoji, title: items.map((i) => TYPE[i.type].name).join(' ＋ '), items, reasons: why, tag };
}

// 動作表格：名稱｜組數×次數｜組間休息
function exTable(ex) {
  return `<div class="ext">${ex.map((o) => `<span class="n">${esc(o.n)}</span><span class="sr">${o.sets}×${esc(o.reps)}</span><span class="rt">⏱ ${esc(o.rest)}</span>`).join('')}</div>`;
}
// full：明天建議卡片顯示動作內容
function planItemsHtml(p, full) {
  return p.items.map((i) => {
    const t = TYPE[i.type];
    let body = '';
    if (full) {
      const ex = i.ex || exFor(i.type);
      body = (i.note ? `<div class="pnote">${esc(i.note)}</div>` : '') + (ex.length ? exTable(ex) : '');
    }
    return `<div class="plan-item${body ? ' has-det' : ''}"><span class="em">${t.emoji}</span>
      <span class="name">${t.name}<small>${RPE[i.rpe - 1].label}</small></span>
      <span class="min">${i.min} 分</span>${body ? `<div class="pbody">${body}</div>` : ''}</div>`;
  }).join('');
}

/* ================= 今天 ================= */
$('#feels').innerHTML = FEELS.map((f) => `
  <button class="feel" data-v="${f.v}" style="--c:var(--f${f.v})" aria-pressed="false">
    <span class="face">${f.emoji}</span><span class="lbl">${f.label}</span>
  </button>`).join('');
$('#sore').innerHTML = Object.entries(PARTS).map(([k, v]) => `<button class="chip" data-p="${k}">${v}</button>`).join('');

function ensureEntry() {
  if (!data.entries[curDate]) data.entries[curDate] = { sessions: [], sore: [], t: Date.now() };
  return data.entries[curDate];
}
// 這天沒有任何內容時刪掉，避免留下空紀錄
function tidy(k) {
  const e = data.entries[k];
  if (e && !e.sessions.length && !e.feel && !(e.sore && e.sore.length) && e.pullMax == null && e.situpMax == null && e.weight == null && e.waist == null && e.sleep == null && !e.rhr) delete data.entries[k];
}
function touch() {
  const e = data.entries[curDate];
  if (e) e.t = Date.now();
  tidy(curDate);
  persist();
  renderToday();
}

function renderToday() {
  const e = data.entries[curDate];
  const d = parseKey(curDate);
  const isToday = curDate === todayKey();
  $('#dayLabel').textContent = relLabel(curDate);
  $('#dateLabel').textContent = `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · 星期${WEEK[d.getDay()]}`;
  $('#nextDay').disabled = curDate >= todayKey();
  $('#sessTitle').textContent = isToday ? '今天做了什麼' : '那天做了什麼';

  $$('#feels .feel').forEach((b) => {
    const on = !!e && e.feel === +b.dataset.v;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
  });
  const sore = new Set(e && e.sore ? e.sore : []);
  $$('#sore .chip').forEach((b) => b.classList.toggle('on', sore.has(b.dataset.p)));
  $$('#sleep .chip').forEach((b) => b.classList.toggle('on', !!e && e.sleep === +b.dataset.h));
  setNum($('#rhrVal'), e && e.rhr ? e.rhr : null);
  // 準備度：今天的狀態會用來排明天
  const rs = recentStats(addDays(curDate, 1));
  const rv = readiness(rs);
  const lvl = rs.feel === 1 || rs.feel === 2 || rv.lv === 2 ? 2 : rv.lv;
  const RL = [['良好', 'var(--c-flex)', '明天照計畫'], ['普通', 'var(--f4)', '明天減量'], ['偏低', 'var(--c-cardio)', '明天恢復']];
  $('#ready').innerHTML = `<span class="tag" style="--c:${RL[lvl][1]}">${rv.great ? '很好' : RL[lvl][0]} · ${rv.great ? '明天可加量' : RL[lvl][2]}</span>`;

  const ss = sessionsOf(curDate);
  $('#sessions').innerHTML = ss.length ? ss.map((s) => {
    const t = TYPE[s.type];
    return `<button class="sess" data-id="${s.id}" style="--c:${catColor(t.cat)}">
      <span class="em">${t.emoji}</span>
      <span class="body"><span class="name">${t.name}</span>
        <span class="meta">${s.ex && s.ex.length ? exSummary(s.ex) : '重訓'} · ${RPE[s.rpe - 1].label}${s.note ? ' · ' + esc(s.note) : ''}</span></span>
      <span class="min">${s.min}<small>分</small></span></button>`;
  }).join('') : `<div class="empty">${isToday ? '今天還沒有運動紀錄' : '這天沒有運動紀錄'}</div>`;

  // 這天還沒運動：顯示這天的建議，可一鍵記錄
  const tp = $('#todayPlan');
  if (!ss.length) {
    const p = recommend(curDate);
    tp.hidden = false;
    tp.innerHTML = `<span class="plan-badge">${p.badge}</span>
      <span class="txt">${isToday ? '今天' : '這天'}的建議<b>${esc(p.title)}</b></span>
      ${p.items.length ? '<button class="pill-btn" id="usePlan">照做，記錄</button>' : ''}`;
  } else tp.hidden = true;

  // 下一天的建議
  const next = addDays(curDate, 1);
  const p = recommend(next);
  $('#nextPlan').innerHTML = `
    <div class="plan-head"><span class="plan-badge">${p.badge}</span>
      <div><div class="k">${next === addDays(todayKey(), 1) ? '明天' : next === todayKey() ? '今天' : shortDate(next) + ' '}建議${p.tag ? ` <span class="plan-tag">${esc(p.tag)}</span>` : ''}</div>
      <div class="t">${esc(p.title)}</div></div></div>
    <div class="plan-items">${planItemsHtml(p, true)}</div>
    <details class="plan-why-d"><summary>為什麼這樣排</summary><ul class="plan-why">${p.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></details>`;

  $('#saveStatus').textContent = e ? `已儲存 · ${fmtTime(e.t)}` : '運動完記下來，建議會自動更新';
  $('#deleteEntry').hidden = !e;
  renderTestCard('pull', e);
  renderTestCard('situp', e);
  renderBackupTip();
}

/* ----- 引體向上／仰臥起坐測驗卡片 ----- */
function renderTestCard(t, e) {
  const T = TESTS[t];
  $(`#${t}Card`).hidden = !testOn(t);
  if (!testOn(t)) return;
  const goal = testGoal(t);
  const best = bestTest(t);
  setNum($(`#${t}Val`), e && e[T.key] != null ? e[T.key] : null);
  $(`#${t}GoalLbl`).textContent = goal;
  $(`#${t}Best`).textContent = best >= 0 ? `${best} 下` : '尚未測驗';
  $(`#${t}Bar`).style.width = `${Math.min(100, Math.max(0, best) / goal * 100)}%`;
  const pt = lastTest(t, addDays(curDate, 1));
  const days = pt ? Math.round((parseKey(curDate) - parseKey(pt.k)) / 864e5) : null;
  $(`#${t}Hint`).textContent = best >= goal ? `已達成 ${goal} 下！🎉 每 2 週測一次維持`
    : pt == null ? (t === 'pull' ? '充分暖身後，標準動作（手臂伸直、下巴過槓）做 1 組到力竭，記下次數'
      : '屈膝約 90°、雙手抱胸，起身到手肘碰大腿再躺回，計時 1 分鐘記下次數')
    : days >= 14 ? `上次測驗是 ${days} 天前，該再測一次了` : `上次測驗：${shortDate(pt.k)}，${pt.v} 下；建議每 2 週測一次`;
}
// 數字一律用鍵盤輸入（使用者決定）：點一下跳出數字鍵盤、內容全選可直接改；打完按 Enter 或點別處就儲存
// 清空＝刪除這個數值；超出範圍會提示並還原
const setNum = (el, v) => { if (document.activeElement !== el) el.value = v == null ? '' : v; };
function numField(sel, get, set, lo, hi, dec) {
  const el = $(sel);
  el.addEventListener('focus', () => el.select());
  el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') el.blur(); });
  el.addEventListener('change', () => {
    const raw = el.value.trim();
    const v = dec ? Math.round(+raw * 10) / 10 : Math.round(+raw);
    if (raw !== '' && !(v >= lo && v <= hi)) { toast(`請輸入 ${lo}–${hi}`); const c = get(); el.value = c == null ? '' : c; return; }
    set(raw === '' ? null : v);
    touch();
  });
}
Object.entries(TESTS).forEach(([t, T]) => numField(`#${t}Val`, () => { const e = data.entries[curDate]; return e && e[T.key] != null ? e[T.key] : null; }, (v) => {
  const e = ensureEntry();
  if (v == null) { delete e[T.key]; return; }
  const prev = Math.max(-1, ...Object.entries(data.entries).filter(([k]) => k !== curDate).map(([, x]) => (x[T.key] != null ? x[T.key] : -1)));
  e[T.key] = v;
  if (v > prev && prev >= 0) toast(`新紀錄！${v} 下 💪`);
}, 0, T.max));

$('#feels').addEventListener('click', (ev) => {
  const b = ev.target.closest('.feel');
  if (!b) return;
  const e = ensureEntry();
  const v = +b.dataset.v;
  if (e.feel === v) delete e.feel; else e.feel = v;
  touch();
});
$('#sleep').innerHTML = [4, 5, 6, 7, 8, 9].map((h) => `<button class="chip" data-h="${h}">${h === 4 ? '≤4' : h === 9 ? '9+' : h}</button>`).join('');
$('#sleep').addEventListener('click', (ev) => {
  const b = ev.target.closest('.chip');
  if (!b) return;
  const e = ensureEntry();
  if (e.sleep === +b.dataset.h) delete e.sleep; else e.sleep = +b.dataset.h;
  touch();
});
numField('#rhrVal', () => { const e = data.entries[curDate]; return e && e.rhr ? e.rhr : null; }, (v) => {
  const e = ensureEntry();
  if (v == null) delete e.rhr; else e.rhr = v;
}, 30, 120);
$('#sore').addEventListener('click', (ev) => {
  const b = ev.target.closest('.chip');
  if (!b) return;
  const e = ensureEntry();
  const set = new Set(e.sore || []);
  set.has(b.dataset.p) ? set.delete(b.dataset.p) : set.add(b.dataset.p);
  e.sore = [...set];
  touch();
});
$('#sessions').addEventListener('click', (ev) => {
  const b = ev.target.closest('.sess');
  if (!b) return;
  const s = sessionsOf(curDate).find((x) => x.id === b.dataset.id);
  if (s) openSheet({ ...s });
});
$('#addSession').addEventListener('click', () => openSheet(null));
$('#todayPlan').addEventListener('click', (ev) => {
  if (!ev.target.closest('#usePlan')) return;
  const p = recommend(curDate);
  const e = ensureEntry();
  p.items.forEach((i) => {
    const s = { id: uid(), type: i.type, min: i.min, rpe: i.rpe, note: '' };
    s.ex = fillEx(i.ex || exFor(i.type)).map((o) => ({ ...o, done: o.sets }));
    if (/減量/.test(p.tag || '')) s.light = true;
    e.sessions.push(s);
  });
  touch();
  toast(`已記錄 ${p.items.length} 項運動，可點一下修改`);
});
$('#prevDay').addEventListener('click', () => { curDate = addDays(curDate, -1); renderToday(); });
$('#nextDay').addEventListener('click', () => { if (curDate < todayKey()) { curDate = addDays(curDate, 1); renderToday(); } });
$('#deleteEntry').addEventListener('click', () => {
  if (!confirm(`確定要清除 ${shortDate(curDate)} 的所有紀錄嗎？`)) return;
  delete data.entries[curDate];
  persist();
  renderToday();
  toast('已清除');
});

/* ----- 新增／編輯運動 ----- */
// 舊項目不顯示；編輯舊紀錄時才顯示它自己的按鈕（renderSheet）
$('#typeGrid').innerHTML = TYPES.filter((t) => t.cat === 'strength').map((t) =>
  `<button class="type" data-t="${t.id}" style="--c:${catColor(t.cat)}"${t.old ? ' hidden' : ''}><span class="em">${t.emoji}</span>${t.name}</button>`).join('');
$('#minQuick').innerHTML = [10, 20, 30, 45, 60].map((m) => `<button class="chip" data-m="${m}">${m}</button>`).join('');
$('#rpeSeg').innerHTML = RPE.map((r) => `<button data-v="${r.v}">${r.label}</button>`).join('');

// 上一次做這個動作的重量與次數（自動帶入，不用手打）
function lastEx(n) {
  const keys = Object.keys(data.entries).filter((k) => k <= curDate).sort().reverse();
  for (const k of keys) {
    for (const s of sessionsOf(k)) {
      const o = (s.ex || []).find((x) => x.n === n && x.done > 0);
      if (o && !(k === curDate && editing && s.id === editing.id)) return { ...o, light: !!s.light };
    }
  }
  return null;
}
const wStep = (w) => (w >= 20 ? 2.5 : 1);
const hiRep = (reps) => { const m = String(reps).match(/(\d+)\D*$/); return m ? +m[1] : 0; };
// 帶入上次的重量與次數；上次每組都完成、次數達到上限 → 自動加重（漸進超負荷）
function fillEx(list) {
  return list.map((o) => {
    const l = lastEx(o.n);
    // 第一次做：次數預設 8 下（使用者設定）；以秒計或指定次數的動作（懸吊、引體向上分級）照課表
    const r0 = /–/.test(o.reps) && !/秒/.test(o.reps) ? 8 : parseInt(o.reps, 10) || 0;
    const x = { ...o, w: l ? l.w || 0 : (o.load ? W0[o.n] || 0 : 0), r: l ? l.r : r0, done: 0 };
    const tk = Object.keys(TESTS).find((t) => TESTS[t].ex === o.n);
    if (tk) { const pt = lastTest(tk, addDays(curDate, 1)); x.r = pt ? pt.v : 0; }
    // 減量週、賽前減量、狀態普通時組數較少，做完也不算達標
    if (l && !l.light && o.load && l.w > 0 && l.done >= l.sets && l.r >= hiRep(o.reps)) { x.w = l.w + wStep(l.w); x.r = parseInt(o.reps, 10) || x.r; x.up = true; }
    return x;
  });
}
function exSummary(ex) {
  const done = ex.reduce((a, o) => a + Math.min(o.done || 0, o.sets), 0);
  const tot = ex.reduce((a, o) => a + o.sets, 0);
  const top = ex.find((o) => o.load && o.w > 0);
  return `${done}/${tot} 組${top ? ` · ${top.n} ${top.w}kg×${top.r}` : ''}`;
}
// 這天的建議裡如果有同一種重訓，用它的動作（含引體向上程度、減量後的組數）
function planEx(type) {
  const p = recommend(curDate);
  const it = p.items.find((i) => i.type === type);
  return it ? { ex: it.ex || exFor(type), min: it.min } : { ex: rotateEx(type, curDate), min: null };
}

function openSheet(s) {
  // 新增時預設用最常做的項目
  const last = Object.keys(data.entries).sort().reverse().map(mainSession).find(Boolean);
  editing = s ? JSON.parse(JSON.stringify(s)) : { type: last && !TYPE[last.type].old ? last.type : 'chest', min: last ? last.min : 45, rpe: 2, note: '' };
  if (!s) prepEx(true);
  $('#sheetTitle').textContent = s ? '編輯重訓' : '新增重訓';
  $('#sheetDelete').hidden = !s;
  $('#sMin').value = editing.min || '';
  $('#sNote').value = editing.note || '';
  renderSheet();
  $('#sheet').hidden = false;
}
// 選了重訓項目時準備動作清單
function prepEx(setMin) {
  const pe = planEx(editing.type);
  editing.ex = fillEx(pe.ex);
  if (setMin) { editing.min = pe.min || 45; $('#sMin').value = editing.min; }
}
function renderEx() {
  const ex = editing.ex || [];
  $('#exBox').hidden = !editing.ex;
  $('#exList').innerHTML = ex.map((o, i) => `<div class="exr" data-i="${i}">
    <div class="exr-top"><b>${esc(o.n)}</b>${o.up ? '<span class="up">⬆ 加重</span>' : ''}<span class="rt">${o.sets}×${esc(o.reps)} · ⏱ ${esc(o.rest)}</span><button class="exr-del" data-del="1" aria-label="移除這個動作">×</button></div>
    <div class="exr-ctl">
      ${o.load ? `<label class="nf"><input class="num-in" data-k="w" type="number" inputmode="decimal" step="any" min="0" max="500" value="${o.w || ''}" placeholder="徒手" aria-label="重量"><span>kg</span></label>` : ''}
      <label class="nf"><input class="num-in" data-k="r" type="number" inputmode="numeric" min="0" max="200" value="${o.r}" aria-label="次數"><span>${/秒/.test(o.reps) ? '秒' : '下'}</span></label>
      <span class="sets">${Array.from({ length: o.sets }, (_, k) => `<button class="set${k < (o.done || 0) ? ' on' : ''}" data-s="${k}">${k + 1}</button>`).join('')}</span>
    </div></div>`).join('');
  // 胸、背每次只排 3 個動作：其餘的列在下面，想做再點一下加入（只加這次，不改之後的輪流）
  const more = ROTATE[editing.type] ? exFor(editing.type).slice(1).filter((o) => !ex.some((x) => x.n === o.n)) : [];
  $('#exMore').hidden = !more.length;
  $('#exMore').innerHTML = more.length ? `<span class="ex-more-k">這次沒排到</span>${more.map((o) => `<button class="chip" data-more="${esc(o.n)}">＋ ${esc(o.n)}</button>`).join('')}` : '';
}
$('#exMore').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-more]');
  if (!b) return;
  const o = exFor(editing.type).find((x) => x.n === b.dataset.more);
  if (!o || editing.ex.some((x) => x.n === o.n)) return;
  editing.ex.push(fillEx([o])[0]);
  renderEx();
  toast(`已加入「${o.n}」`);
});
function renderSheet() {
  renderEx();
  $$('#typeGrid .type').forEach((b) => {
    const on = b.dataset.t === editing.type;
    b.classList.toggle('on', on);
    if (TYPE[b.dataset.t].old) b.hidden = !on;
  });
  $$('#rpeSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.v === editing.rpe));
  $('#rpeHint').textContent = RPE[editing.rpe - 1].hint;
}
// 新增／移除動作：這次的清單馬上改，之後同一個項目的課表也會記住
function exModOf(type) {
  data.exMod = data.exMod || {};
  return (data.exMod[type] = data.exMod[type] || { add: [], del: [] });
}
function tidyExMod(type) { const m = data.exMod[type]; if (m && !m.add.length && !m.del.length) delete data.exMod[type]; }
function addEx(name) {
  const n = String(name).trim().slice(0, 30);
  if (!n) return;
  const type = editing.type;
  if (editing.ex.some((o) => o.n === n)) { toast('清單裡已經有這個動作'); return; }
  editing.ex.push(fillEx([(EX[type] || []).find((o) => o.n === n) || EX_NEW(n)])[0]);
  const m = exModOf(type);
  if ((EX[type] || []).some((o) => o.n === n)) m.del = m.del.filter((x) => x !== n);
  else if (!m.add.includes(n)) m.add.push(n);
  tidyExMod(type);
  persist();
  renderEx();
  toast(`已加入「${n}」，之後的課表都會有`);
}
function removeEx(i) {
  const type = editing.type;
  const n = editing.ex[i].n;
  editing.ex.splice(i, 1);
  const m = exModOf(type);
  if (m.add.includes(n)) m.add = m.add.filter((x) => x !== n);
  else if ((EX[type] || []).some((o) => o.n === n) && !m.del.includes(n)) m.del.push(n);
  tidyExMod(type);
  persist();
  renderEx();
  toast(`已移除「${n}」（設定頁可還原）`);
}
$('#exAdd').addEventListener('click', () => { addEx($('#exNew').value); $('#exNew').value = ''; });
$('#exNew').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); addEx($('#exNew').value); $('#exNew').value = ''; } });
const closeSheet = () => { $('#sheet').hidden = true; editing = null; };
$('#typeGrid').addEventListener('click', (ev) => { const b = ev.target.closest('.type'); if (b && b.dataset.t !== editing.type) { editing.type = b.dataset.t; prepEx(true); renderSheet(); } });
// 重量、次數：打字時直接更新（不重畫，游標才不會跑掉）；空白當 0，超出範圍不收
$('#exList').addEventListener('input', (ev) => {
  const inp = ev.target.closest('.num-in');
  if (!inp) return;
  const row = inp.closest('.exr');
  const o = editing.ex[+row.dataset.i];
  const k = inp.dataset.k;
  const v = k === 'w' ? Math.round(+inp.value * 10) / 10 : Math.round(+inp.value);
  if (!(v >= 0 && v <= (k === 'w' ? 500 : 200))) return;
  o[k] = v;
  if (k === 'w' && o.up) { delete o.up; const u = row.querySelector('.up'); if (u) u.remove(); }
});
$('#exList').addEventListener('focusin', (ev) => { if (ev.target.classList.contains('num-in')) ev.target.select(); });
$('#exList').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.classList.contains('num-in')) ev.target.blur(); });
$('#exList').addEventListener('click', (ev) => {
  const row = ev.target.closest('.exr');
  if (!row || ev.target.closest('input')) return;
  const o = editing.ex[+row.dataset.i];
  if (ev.target.closest('[data-del]')) { removeEx(+row.dataset.i); return; }
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.s != null) { const k = +b.dataset.s; o.done = (o.done || 0) === k + 1 ? k : k + 1; }   // 點第幾組＝完成到第幾組；再點一次取消
  renderEx();
});
$('#rpeSeg').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { editing.rpe = +b.dataset.v; renderSheet(); } });
$('#minQuick').addEventListener('click', (ev) => { const b = ev.target.closest('.chip'); if (b) $('#sMin').value = b.dataset.m; });
$('#sheetCancel').addEventListener('click', closeSheet);
$('#sheet').addEventListener('click', (ev) => { if (ev.target.id === 'sheet') closeSheet(); });
$('#sheetSave').addEventListener('click', () => {
  const min = Math.round(+$('#sMin').value);
  if (!(min > 0 && min <= 600)) { toast('請輸入 1–600 分鐘'); $('#sMin').focus(); return; }
  const e = ensureEntry();
  const s = { id: editing.id || uid(), type: editing.type, min, rpe: editing.rpe, note: $('#sNote').value.trim().slice(0, 60) };
  if (editing.ex && editing.ex.length) {
    s.ex = editing.ex.map(({ up, ...o }) => o);
    if (/減量/.test(recommend(curDate).tag || '')) s.light = true;
    // 引體向上／仰臥起坐測驗做完 → 自動記成這天的最大次數
    Object.values(TESTS).forEach((T) => { const t = s.ex.find((o) => o.n === T.ex && o.done > 0); if (t) e[T.key] = Math.min(T.max, t.r); });
  }
  const i = e.sessions.findIndex((x) => x.id === s.id);
  if (i >= 0) e.sessions[i] = s; else e.sessions.push(s);
  closeSheet();
  touch();
  toast('已儲存');
});
$('#sheetDelete').addEventListener('click', () => {
  const e = data.entries[curDate];
  if (e) e.sessions = e.sessions.filter((x) => x.id !== editing.id);
  closeSheet();
  touch();
  toast('已刪除');
});

/* ================= 日曆 ================= */
function renderCalendar() {
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  $('#calTitle').textContent = `${y} 年 ${m + 1} 月`;
  const now = new Date();
  $('#calNext').disabled = y > now.getFullYear() || (y === now.getFullYear() && m >= now.getMonth());
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const t = todayKey();
  let html = WEEK.map((w) => `<div class="wd">${w}</div>`).join('');
  for (let i = 0; i < first; i++) html += '<div></div>';
  for (let d = 1; d <= days; d++) {
    const k = keyOf(new Date(y, m, d));
    const s = mainSession(k);
    const cls = ['day', s ? 'has' : '', k === t ? 'today' : ''].join(' ');
    html += s
      ? `<button class="${cls}" data-k="${k}" style="--c:${catColor('strength')}"><span class="n">${d}</span><span class="e">${TYPE[s.type].emoji}</span><span class="m">${totalMin(k)}′</span></button>`
      : `<button class="${cls}" data-k="${k}" ${k > t ? 'disabled' : ''}><span class="n">${d}</span></button>`;
  }
  $('#calGrid').innerHTML = html;

  const keys = Object.keys(data.entries).filter((k) => k.startsWith(`${y}-${pad(m + 1)}`) && isActive(k)).sort().reverse();
  const tot = keys.reduce((a, k) => a + totalMin(k), 0);
  $('#monthSum').textContent = keys.length ? `本月重訓 ${keys.length} 天，共 ${tot} 分鐘` : '';
  $('#monthList').innerHTML = keys.length ? keys.map((k) => `
    <button class="entry" data-k="${k}">
      <span class="date">${shortDate(k)}<small>星期${WEEK[parseKey(k).getDay()]}</small></span>
      <span class="body">${sessionsOf(k).map((s) => `<span>${TYPE[s.type].emoji} ${TYPE[s.type].name} ${s.min}′</span>`).join('')}</span>
      <span class="tot">${totalMin(k)}′</span>
    </button>`).join('') : '<div class="empty">這個月還沒有運動紀錄</div>';
}
function openDay(k) { curDate = k; switchTab('today'); }
$('#calGrid').addEventListener('click', (ev) => { const b = ev.target.closest('.day'); if (b && !b.disabled) openDay(b.dataset.k); });
$('#monthList').addEventListener('click', (ev) => { const b = ev.target.closest('.entry'); if (b) openDay(b.dataset.k); });
$('#calPrev').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); });
$('#calNext').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); });

/* ================= 統計 ================= */
function renderStats() {
  const t = todayKey();
  const keys = Array.from({ length: range }, (_, i) => addDays(t, i - range + 1));
  const act = keys.filter(isActive);
  const tot = act.reduce((a, k) => a + totalMin(k), 0);
  let streak = 0;
  let k0 = isActive(t) ? t : addDays(t, -1);
  while (isActive(k0)) { streak++; k0 = addDays(k0, -1); }
  $('#kpis').innerHTML = `
    <div class="kpi"><div class="v">${act.length}<small>天</small></div><div class="k">運動天數</div></div>
    <div class="kpi"><div class="v">${tot >= 600 ? (tot / 60).toFixed(1) + '<small>小時</small>' : tot + '<small>分</small>'}</div><div class="k">總時間</div></div>
    <div class="kpi"><div class="v">${streak}<small>天</small></div><div class="k">連續運動</div></div>`;

  // 長條圖：每天重訓分鐘數
  const W = 340, H = 150, L = 26, B = 18, top = 8;
  const max = Math.max(30, ...keys.map(totalMin));
  const yMax = Math.ceil(max / 30) * 30;
  const bw = (W - L) / keys.length;
  const y = (v) => top + (H - top - B) * (1 - v / yMax);
  let svg = '';
  [0, yMax / 2, yMax].forEach((v) => { svg += `<line class="grid" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${v}</text>`; });
  keys.forEach((k, i) => {
    const m = totalMin(k);
    if (m) svg += `<rect x="${L + i * bw + bw * .15}" y="${y(m)}" width="${Math.max(1.5, bw * .7)}" height="${y(0) - y(m)}" rx="${Math.min(3, bw * .25)}" style="fill:${catColor('strength')}"/>`;
  });
  const step = range === 7 ? 1 : range === 30 ? 7 : 30;
  keys.forEach((k, i) => { if ((keys.length - 1 - i) % step === 0) svg += `<text class="axis" x="${L + i * bw + bw / 2}" y="${H - 4}" text-anchor="middle">${shortDate(k)}</text>`; });
  $('#chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}">${svg}</svg>`;

  // 近 7 天進度（含今天）
  const s = recentStats(addDays(t, 1));
  const row = (name, v, goal, unit, c) => `<div class="goal-row"><span>${name}</span>
    <div class="bar"><i style="width:${Math.min(100, v / goal * 100)}%;--c:${c}"></i></div>
    <span class="cnt">${Math.round(v)} / ${goal} ${unit}</span></div>`;
  const kc = (k) => s.kindCnt[k] || 0;
  $('#weekGoal').innerHTML = row('天數', s.active, data.days, '天', 'var(--accent)')
    + [['胸', 'chest'], ['背', 'back'], ['肩', 'shoulder'], ['臂', 'arm'], ['腿', 'legs'], ['腹肌', 'core']]
      .map(([n, k]) => row(n, kc(k), WEEKLY[k], '次', catColor('strength'))).join('');

  // 部位恢復
  const rest = PART_REST;
  $('#recovery').innerHTML = Object.entries(PARTS).map(([p, n]) => {
    const d = s.partDays[p];
    const sore = s.sore.has(p);
    const ok = !sore && (d == null || d >= rest[p]);
    return `<div class="rec-row"><span class="name">${n}</span>
      <span class="meta">${d == null ? '4 週內沒練' : d === 1 ? '今天練過' : `${d - 1} 天前練過`}${sore ? '・痠痛' : ''}</span>
      <span class="tag" style="--c:${ok ? 'var(--c-flex)' : 'var(--c-cardio)'}">${ok ? '可以練' : '恢復中'}</span></div>`;
  }).join('');

  // 引體向上／仰臥起坐紀錄（全部測驗，最近 8 次）
  Object.entries(TESTS).forEach(([t, T]) => {
    $(`#${t}StatsCard`).hidden = !testOn(t);
    const goal = testGoal(t);
    const tests = Object.keys(data.entries).filter((k) => data.entries[k][T.key] != null).sort().slice(-8);
    $(`#${t}Stats`).innerHTML = tests.length ? tests.map((k) => {
      const v = data.entries[k][T.key];
      return `<div class="goal-row"><span>${shortDate(k)}</span>
        <div class="bar"><i style="width:${Math.min(100, v / goal * 100)}%;--c:${catColor('strength')}"></i></div>
        <span class="cnt">${v} / ${goal} 下</span></div>`;
    }).join('') : `<div class="empty">還沒有測驗紀錄，到「今天」頁記下${t === 'pull' ? '最多能拉幾下' : ' 1 分鐘最多幾下'}</div>`;
  });

  // 項目統計
  const m = {};
  keys.forEach((k) => sessionsOf(k).forEach((x) => { m[x.type] = m[x.type] || { n: 0, min: 0 }; m[x.type].n++; m[x.type].min += x.min; }));
  const list = Object.entries(m).sort((a, b) => b[1].min - a[1].min);
  $('#typeStats').innerHTML = list.length ? list.map(([id, v]) => `<div class="type-row">
    <span>${TYPE[id].emoji}</span><span class="name">${TYPE[id].name}</span>
    <span class="meta">${v.n} 次 · ${v.min} 分</span></div>`).join('') : '<div class="empty">這段期間還沒有紀錄</div>';
}

$('#rangeSeg').addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  range = +b.dataset.r;
  $$('#rangeSeg button').forEach((x) => x.classList.toggle('on', x === b));
  renderStats();
});

/* ================= 設定 ================= */
$('#daysSeg').innerHTML = [2, 3, 4, 5, 6].map((d) => `<button data-d="${d}">${d} 天</button>`).join('');
function renderSettings() {
  Object.keys(TESTS).forEach((t) => {
    if (document.activeElement !== $(`#${t}GoalInput`)) $(`#${t}GoalInput`).value = testGoal(t);
    $(`#${t}On`).checked = testOn(t);
    $(`#${t}GoalRow`).hidden = !testOn(t);
  });
  const mods = Object.entries(data.exMod || {});
  $('#exModList').innerHTML = mods.length ? mods.map(([t, m]) => `<div class="exmod-row"><div><b>${TYPE[t].emoji} ${TYPE[t].name}</b>
      ${m.add.length ? `<div class="hint">新增：${m.add.map(esc).join('、')}</div>` : ''}${m.del.length ? `<div class="hint">移除：${m.del.map(esc).join('、')}</div>` : ''}</div>
      <button class="text-btn" data-reset="${t}">還原預設</button></div>`).join('')
    : '<div class="hint">在「新增重訓」的動作清單裡按 × 移除、或在下方輸入名稱新增動作，之後同一個部位的課表都會記住</div>';
  $$('#daysSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.d === data.days));
  $('#daysHint').textContent = data.days >= 5 ? '達到天數後，建議會排休息'
    : `這份課表每週約需 5 天；練 ${data.days} 天時，部分部位會排不到（先排本週還差最多次的部位）`;
  const n = Object.keys(data.entries).filter(isActive).length;
  $('#statsLine').textContent = `共 ${n} 天重訓紀錄 · 版本 ${VERSION}`;
  const lb = lastBackup();
  $('#exportSub').textContent = lb ? `上次備份：${daysAgo(lb)}` : '尚未備份過';
}
Object.entries(TESTS).forEach(([t, T]) => {
  $(`#${t}GoalInput`).addEventListener('change', () => {
    const v = Math.round(+$(`#${t}GoalInput`).value);
    if (v >= 1 && v <= T.max) { data[T.goal] = v; persist(); toast(`${T.name}目標：${T.unit} ${v} 下`); }
    renderSettings();
  });
  $(`#${t}On`).addEventListener('change', () => {
    data[T.on] = $(`#${t}On`).checked;
    persist();
    renderAll();
    toast(data[T.on] ? `已列入目標：${T.name}` : `已取消${T.name}目標，課表不再安排專項`);
  });
});
$('#exModList').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-reset]');
  if (!b) return;
  delete data.exMod[b.dataset.reset];
  persist();
  renderSettings();
  toast(`已還原「${TYPE[b.dataset.reset].name}」的預設動作`);
});
$('#daysSeg').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { data.days = +b.dataset.d; persist(); renderSettings(); } });

/* ----- 備份 ----- */
function lastBackup() { try { return Number(localStorage.getItem(BACKUP_KEY)) || 0; } catch (e) { return 0; } }
function daysAgo(t) { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? '今天' : `${d} 天前`; }
function renderBackupTip() {
  const keys = Object.keys(data.entries).sort();
  let snooze = 0;
  try { snooze = Number(localStorage.getItem(SNOOZE_KEY)) || 0; } catch (e) { /* 忽略 */ }
  const since = lastBackup() || (keys.length ? parseKey(keys[0]).getTime() : Date.now());
  const days = Math.floor((Date.now() - since) / 864e5);
  const show = keys.length > 0 && days >= 30 && Date.now() > snooze && curDate === todayKey();
  $('#backupTip').hidden = !show;
  if (show) $('#backupTipText').textContent = lastBackup() ? `已經 ${days} 天沒備份了` : '還沒備份過紀錄';
}
async function exportData() {
  const json = JSON.stringify({ app: 'workout-log', version: 1, exported: new Date().toISOString(), ...data }, null, 2);
  const name = `運動日記備份-${todayKey()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  const done = () => { try { localStorage.setItem(BACKUP_KEY, String(Date.now())); } catch (e) { /* 忽略 */ } renderSettings(); renderBackupTip(); };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); done(); toast('已匯出'); }
    catch (e) { if (e.name !== 'AbortError') toast('匯出失敗'); }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  done();
  toast('已下載備份檔');
}
$('#btnExport').addEventListener('click', exportData);
$('#tipBackup').addEventListener('click', exportData);
$('#tipLater').addEventListener('click', () => { try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + 7 * 864e5)); } catch (e) { /* 忽略 */ } renderBackupTip(); });
$('#btnImport').addEventListener('click', () => $('#importFile').click());
$('#importFile').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || typeof d.entries !== 'object') throw new Error('格式錯誤');
    let n = 0;
    Object.entries(d.entries).forEach(([k, e]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !e) return;
      const c = cleanEntry(e);
      const cur = data.entries[k];
      if (cur) {
        // 合併：同一筆（id 相同）不重複加入
        const ids = new Set(cur.sessions.map((s) => s.id));
        c.sessions.forEach((s) => { if (!ids.has(s.id)) cur.sessions.push(s); });
        if (c.feel && !cur.feel) cur.feel = c.feel;
        cur.sore = [...new Set([...(cur.sore || []), ...c.sore])];
      } else data.entries[k] = c;
      n++;
    });
    if (d.days >= 2 && d.days <= 7) data.days = d.days;
    if (d.pullGoal >= 1 && d.pullGoal <= 100) data.pullGoal = d.pullGoal;
    if (d.situpGoal >= 1 && d.situpGoal <= 150) data.situpGoal = d.situpGoal;
    if (typeof d.pullOn === 'boolean') data.pullOn = d.pullOn;
    if (typeof d.situpOn === 'boolean') data.situpOn = d.situpOn;
    if (d.exMod && typeof d.exMod === 'object') data.exMod = cleanExMod(d.exMod);
    persist();
    renderAll();
    toast(`已匯入 ${n} 天的紀錄`);
  } catch (e) { toast('無法讀取這個檔案'); }
});
$('#btnClear').addEventListener('click', () => {
  if (!confirm('確定要清除所有運動紀錄嗎？此動作無法復原，建議先匯出備份。')) return;
  data = blank();
  persist();
  renderAll();
  toast('已清除所有資料');
});

/* ================= 分頁 ================= */
const RENDER = { today: renderToday, calendar: renderCalendar, stats: renderStats, guide: () => {}, settings: renderSettings };
function switchTab(tab) {
  currentTab = tab;
  $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
  if (tab === 'calendar') calMonth = startOfMonth(parseKey(curDate));
  RENDER[tab]();
  window.scrollTo(0, 0);
}
function renderAll() { RENDER[currentTab](); }
$$('.tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

// 跨日後重新開啟 App：自動回到新的今天
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = todayKey();
  if (t !== lastToday) { if (curDate === lastToday) curDate = t; lastToday = t; renderAll(); }
});

/* ================= 安裝引導 ================= */
// iPhone 不允許網頁自己加入主畫面，只能把步驟放在畫面上教；預覽用：網址加 ?guide=safari／safari26／line／chrome
const SHARE_SVG = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/></svg>';
const MENU_SVG = '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h9"/></svg>';
const APP_URL = 'https://roychensc.github.io/Fitness/';

function initInstallGuide() {
  const ua = navigator.userAgent;
  const params = new URLSearchParams(location.search);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const ios = /iPhone|iPod/.test(ua);
  const isLine = /\bLine\//.test(ua);
  const inApp = isLine || /FBAN|FBAV|Instagram|MicroMessenger/.test(ua);
  const ver = Number((ua.match(/Version\/(\d+)/) || [])[1]) || 0;
  let mode = params.get('guide');
  if (!mode) {
    if (standalone || !ios) return;
    let later = false;
    try { later = sessionStorage.getItem('workout-guide-later') === '1'; } catch (e) { /* 略過 */ }
    if (later) return;
    mode = inApp ? 'line' : /CriOS|EdgiOS|FxiOS/.test(ua) ? 'chrome' : ver >= 26 ? 'safari26' : 'safari';
  }

  // LINE：自動改用 Safari 開（LINE 看到 openExternalBrowser=1 會用外部瀏覽器），只試一次避免一直重新整理
  if (mode === 'line' && isLine && !params.has('openExternalBrowser')) {
    let tried = false;
    try { tried = sessionStorage.getItem('workout-ext-tried') === '1'; sessionStorage.setItem('workout-ext-tried', '1'); } catch (e) { tried = true; }
    if (!tried) { location.replace(APP_URL + '?openExternalBrowser=1'); return; }
  }

  const STEPS = {
    line: ['點畫面<b>右上角或右下角的「⋯」</b>', '選<b>「用 Safari 開啟」</b>或<b>「以瀏覽器開啟」</b>', '打開後，照畫面的說明加到桌面'],
    // Chrome／Edge／Firefox（iOS 16.4 起也能加入主畫面）
    chrome: [`點網址旁邊的${SHARE_SVG}<b>「分享」</b>`, '往上滑，點<b>「加入主畫面」</b>', '點右上角<b>「新增」</b>或<b>「加入」</b>'],
    safari: [`點最下面中間的${SHARE_SVG}<b>「分享」</b>`, '往上滑，點<b>「加入主畫面」</b>', '點右上角<b>「新增」</b>'],
    // Safari 26：網址列左邊的「☰」是選單（有些設定是右下角的「⋯」）
    safari26: [`點下面網址<b>左邊的${MENU_SVG}</b><small>沒有的話，點右下角「⋯」</small>`, `點${SHARE_SVG}<b>「分享」</b>`, '往上滑，點<b>「加入主畫面」</b>', '點右上角<b>「新增」</b>或<b>「加入」</b>'],
  };
  if (!STEPS[mode]) return;
  const notSafari = mode === 'line' || mode === 'chrome';
  $('#igTitle').innerHTML = notSafari ? '請改用 Safari 打開' : '把運動日記<br>放到手機桌面';
  $('#igSteps').innerHTML = STEPS[mode].map((t) => `<li><span>${t}</span></li>`).join('');
  $('#igSafari').hidden = !notSafari;
  $('#igLead').hidden = !notSafari;
  const arrow = $('#igArrow');
  arrow.setAttribute('class', 'ig-arrow ' + (mode === 'safari' ? 'center' : 'menu'));   // SVG 不能用 className
  arrow.toggleAttribute('hidden', notSafari);   // LINE、Chrome 的按鈕位置不固定，不畫箭頭
  $('#installGuide').hidden = false;

  $('#igLater').addEventListener('click', () => {
    $('#installGuide').hidden = true;
    try { sessionStorage.setItem('workout-guide-later', '1'); } catch (e) { /* 略過 */ }
  });
}

renderToday();
initInstallGuide();
// 請瀏覽器盡量不要自動清除本機資料
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
