/**
 * Germany Master's Programme Tracker — app.js
 * Card/grid UI. Font Awesome icons. localStorage auto-save.
 * Adds Overview card at top (stats + clickable filter tiles).
 */
import { sheets, metadata } from './Germany_Masters_Programme_Database.js';

const STORAGE_KEY = 'germany-masters-tracker-v4';
const THEME_KEY = 'germany-masters-theme';
const SORT_KEYS = ['status', 'deadline', 'uni', 'prog', 'ielts', 'method', 'grade'];

const STATUS = {
  applied: { label: 'Applied', icon: 'fa-circle-check', order: 1, badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200', dot: 'bg-emerald-500', border: 'border-l-emerald-500', selectBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200' },
  progress: { label: 'In Progress', icon: 'fa-hourglass-half', order: 2, badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200', dot: 'bg-amber-500', border: 'border-l-amber-500', selectBg: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200' },
  todo: { label: 'To Do', icon: 'fa-circle', order: 3, badge: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200', dot: 'bg-slate-400', border: 'border-l-slate-300 dark:border-l-slate-600', selectBg: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
  ineligible: { label: 'Not Eligible', icon: 'fa-circle-xmark', order: 4, badge: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200', dot: 'bg-red-500', border: 'border-l-red-500', selectBg: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200' },
  rejected: { label: 'Rejected', icon: 'fa-ban', order: 5, badge: 'bg-red-200 text-red-900 dark:bg-red-800 dark:text-red-100', dot: 'bg-red-700', border: 'border-l-red-700', selectBg: 'bg-red-200 text-red-900 dark:bg-red-800 dark:text-red-100' },
  'not-applying': { label: 'Not Applying', icon: 'fa-circle-minus', order: 6, badge: 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-300', dot: 'bg-stone-500', border: 'border-l-stone-500', selectBg: 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-300' }
};

const METHOD_LABEL = { portal: 'Portal', 'uni-assist': 'uni-assist', 'vpd-portal': 'VPD + Portal', consortium: 'Consortium', direct: 'Direct' };
const METHOD_ICON = { portal: 'fa-globe', 'uni-assist': 'fa-building-columns', 'vpd-portal': 'fa-file-shield', consortium: 'fa-handshake', direct: 'fa-envelope' };
const METHOD_BADGE = {
  portal: 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'uni-assist': 'bg-purple-50 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  'vpd-portal': 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
  consortium: 'bg-orange-50 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  direct: 'bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300'
};

/* ---------------- data normalisation ---------------- */
let rawRows = [];
try { rawRows = (sheets?.programmesMaster?.rows) || []; }
catch (e) { console.error('Failed to read data module:', e); }

function deriveStatus(r) {
  const s = (r.applicationStatus || '').toLowerCase();
  const p = r.sourcePriority || '';
  if (s.startsWith('applied')) return 'applied';
  if (s.includes('closed')) return 'ineligible';
  if (p === 'Skip') return 'ineligible';
  if (p === 'Applied') return 'applied';
  return 'todo';
}
function deriveMethod(r) {
  const route = (r.applicationRoute || '').toLowerCase();
  if (route.includes('uni-assist') && route.includes('vpd')) return 'vpd-portal';
  if (route.includes('uni-assist')) return 'uni-assist';
  if (route.includes('consortium')) return 'consortium';
  if (route.includes('faculty') || route.includes('department')) return 'direct';
  if (route.includes('portal')) return 'portal';
  return 'portal';
}
function normalize(row) {
  return {
    ...row,
    note: row.note || '',
    _id: row.recordId || ('R' + Math.random().toString(36).slice(2, 8)),
    _status: deriveStatus(row),
    _method: deriveMethod(row)
  };
}

/* ---------------- state + persistence ---------------- */
const state = {
  records: [],
  sort: { key: 'status', dir: 'asc' },
  filters: { search: '', statuses: [], method: '', intake: '' },
  editId: null,
  detailId: null,
  lastSavedAt: null,
  autoSaveEnabled: true
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.records)) {
        state.records = parsed.records.map(r => {
          const rec = { note: '', ...r };
          if (rec._status === 'duplicate') rec._status = 'ineligible';
          if (!STATUS[rec._status]) rec._status = 'todo';
          return rec;
        });
        if (parsed.sort && SORT_KEYS.includes(parsed.sort.key)) state.sort = parsed.sort;
        state.lastSavedAt = parsed.savedAt || null;
        return;
      }
    }
  } catch (e) { console.warn('Failed to load saved state:', e); }
  state.records = rawRows.map(normalize);
  saveState();
}

function saveState(silent = true) {
  if (!state.autoSaveEnabled && silent) return false;
  try {
    const payload = { savedAt: Date.now(), records: state.records, sort: state.sort };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    state.lastSavedAt = payload.savedAt;
    refreshSaveIndicator();
    if (!silent) toast('Saved to browser');
    return true;
  } catch (e) {
    const msg = /quota/i.test(e.message) ? 'Storage full — export JSON to backup' : 'Save failed: ' + e.message;
    toast(msg, 'warn');
    return false;
  }
}

function refreshSaveIndicator() {
  const el = document.getElementById('saveStatus');
  if (!el) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || '';
    const kb = (new Blob([raw]).size / 1024).toFixed(1);
    const ago = state.lastSavedAt ? timeAgo(state.lastSavedAt) : 'not saved';
    el.innerHTML = `
      <i class="fa-solid fa-floppy-disk text-emerald-500 text-[10px]"></i>
      <span class="hidden sm:inline">${ago}</span>
      <span class="hidden lg:inline text-slate-400 dark:text-slate-500">· ${kb} KB</span>
    `;
  } catch (e) {
    el.innerHTML = '<i class="fa-solid fa-triangle-exclamation text-amber-500"></i>';
  }
}

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 10) return 'Saved just now';
  if (s < 60) return `Saved ${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `Saved ${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `Saved ${h}h ago`;
  return `Saved ${Math.floor(h / 24)}d ago`;
}

/* ---------------- utilities ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function isoToday() { return new Date().toISOString().slice(0, 10); }
function daysUntil(d) {
  if (!d || d === 'Not confirmed' || !/^\d{4}-\d{2}-\d{2}/.test(d)) return null;
  const t = new Date(d + 'T00:00:00').getTime();
  if (isNaN(t)) return null;
  return Math.round((t - new Date(isoToday() + 'T00:00:00').getTime()) / 86400000);
}
function dateColor(d) {
  const n = daysUntil(d);
  if (n === null) return 'text-slate-400 dark:text-slate-500';
  if (n < 0) return 'text-red-600 dark:text-red-400';
  if (n <= 30) return 'text-amber-600 dark:text-amber-400';
  return 'text-slate-700 dark:text-slate-200';
}
function dateIcon(d) {
  const n = daysUntil(d);
  if (n === null) return 'fa-calendar-xmark';
  if (n < 0) return 'fa-triangle-exclamation';
  if (n <= 30) return 'fa-clock';
  return 'fa-calendar';
}
function daysPill(d) {
  const n = daysUntil(d);
  if (n === null) return null;
  if (n < 0) return { text: `${Math.abs(n)}d overdue`, cls: 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300' };
  if (n === 0) return { text: 'Today', cls: 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300' };
  if (n <= 30) return { text: `in ${n}d`, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300' };
  if (n <= 90) return { text: `in ${Math.round(n / 30)}mo`, cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
  return { text: `in ${Math.round(n / 30)}mo`, cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
}
function fmtDate(d) {
  if (!d || d === 'Not confirmed') return '—';
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return d;
  const dt = new Date(d + 'T00:00:00');
  if (isNaN(dt.getTime())) return d;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${dt.getDate()} ${months[dt.getMonth()]} ${dt.getFullYear()}`;
}
function ieltsNum(s) {
  if (!s) return null;
  const m = String(s).match(/\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}
function gradeNum(s) {
  if (!s) return 999;
  const str = String(s).trim();
  if (/no\s+(minimum|strict|fixed|numeric|cutoff|admission|upper|min)/i.test(str)) return 999;
  if (/\btbd\b/i.test(str)) return 999;
  if (/\bcompetitive\b/i.test(str)) return 999;
  if (/\bnot\s+stated\b/i.test(str)) return 999;
  if (/\babove-average\b/i.test(str)) return 999;
  const m = str.match(/\d+(?:[.,]\d+)?/);
  if (!m) return 999;
  return parseFloat(m[0].replace(',', '.'));
}
function toast(msg, kind = 'ok') {
  const el = document.createElement('div');
  const base = 'fixed bottom-5 right-5 z-[100] px-4 py-3 rounded-xl shadow-2xl text-sm font-semibold flex items-center gap-2 toast-anim';
  const styles = kind === 'warn' ? 'bg-red-600 text-white' : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900';
  const icon = kind === 'warn' ? 'fa-circle-exclamation' : 'fa-circle-check';
  el.className = `${base} ${styles}`;
  el.innerHTML = `<i class="fa-solid ${icon}"></i><span>${esc(msg)}</span>`;
  document.body.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0'; el.style.transform = 'translateY(8px)'; el.style.transition = 'all 250ms';
    setTimeout(() => el.remove(), 300);
  }, 2200);
}

/* ---------------- portal helpers ---------------- */
function hostLabel(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '');
    const parts = h.split('.');
    return parts.length >= 2 ? parts[parts.length - 2].replace(/^(uni-|tu-|fh-|hs-)/, '') : h;
  } catch { return 'Portal'; }
}
function portalName(r) {
  const ps = (r.portalSystem || '').trim();
  const isGeneric = /^(university portal|portal|hu application|heidelberg|freiburg portal|jgu applicant portal|tu dortmund portal)$/i.test(ps);
  if (ps && !isGeneric) return ps;
  try { return new URL(r.primaryApplicationPortalUrl).hostname.replace(/^www\./, ''); }
  catch { return 'Portal'; }
}
function portalChip(url, label) {
  if (!url) return '';
  const display = label || hostLabel(url);
  return `<a href="${esc(url)}" target="_blank" rel="noopener" title="${esc(url)}"
    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors max-w-[160px]">
    <i class="fa-solid fa-arrow-up-right-from-square text-[7px] opacity-70 flex-none"></i>
    <span class="truncate">${esc(display)}</span>
  </a>`;
}

/* ---------------- badge helpers ---------------- */
function statusBadge(id) {
  const s = STATUS[id] || STATUS.todo;
  return `<span class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold ${s.badge}">
    <i class="fa-solid ${s.icon} text-[9px] opacity-90"></i>${s.label}
  </span>`;
}
function methodBadge(m) {
  return `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold ${METHOD_BADGE[m] || METHOD_BADGE.portal}">
    <i class="fa-solid ${METHOD_ICON[m] || 'fa-globe'} text-[9px] opacity-80"></i>${METHOD_LABEL[m] || 'Portal'}
  </span>`;
}
function ieltsBadge(val) {
  if (!val || /^tbd$/i.test(val)) return `<span class="text-slate-400">—</span>`;
  const num = ieltsNum(val);
  if (num === null) return `<span class="text-slate-600 dark:text-slate-300 font-medium">${esc(val)}</span>`;
  if (num >= 6.5) return `<span class="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400"><i class="fa-solid fa-check text-[8px]"></i>${esc(val)}</span>`;
  if (num >= 6.0) return `<span class="font-bold text-amber-600 dark:text-amber-400">${esc(val)}</span>`;
  return `<span class="font-bold text-red-600 dark:text-red-400">${esc(val)}</span>`;
}

/* ---------------- filtering / sorting ---------------- */
function matches(r) {
  const f = state.filters;
  if (f.search) {
    const s = f.search.toLowerCase();
    const hay = [
      r.university, r.programmeTrack, r.subjectArea, r.gradeSelectionCriteria,
      r.languageOfInstruction, r.englishLanguageRequirement, r.tuitionSemesterCosts,
      r.nextActionFromSource, r.eligibilityRisksKeyCaveats, r.sourcePriority,
      r.portalSystem, r.applicationRoute, r.intakeSemester,
      r.primaryApplicationPortalUrl, r.universityPortalUrlSecondStageIfSeparate,
      r.portalLinkNotesVerificationStatus, r.uniAssistVpdRoute,
      r.note
    ].join(' ').toLowerCase();
    if (!hay.includes(s)) return false;
  }
  if (f.statuses.length && !f.statuses.includes(r._status)) return false;
  if (f.method && r._method !== f.method) return false;
  if (f.intake && r.intakeSemester !== f.intake) return false;
  return true;
}
function sortList(arr) {
  const { key, dir } = state.sort;
  const mul = dir === 'asc' ? 1 : -1;
  const copy = arr.slice();
  copy.sort((a, b) => {
    let av, bv;
    switch (key) {
      case 'status': av = STATUS[a._status]?.order ?? 99; bv = STATUS[b._status]?.order ?? 99; break;
      case 'uni': av = (a.university || '').toLowerCase(); bv = (b.university || '').toLowerCase(); break;
      case 'prog': av = (a.programmeTrack || '').toLowerCase(); bv = (b.programmeTrack || '').toLowerCase(); break;
      case 'deadline': av = (a.deadlineDate && a.deadlineDate !== 'Not confirmed') ? a.deadlineDate : '9999'; bv = (b.deadlineDate && b.deadlineDate !== 'Not confirmed') ? b.deadlineDate : '9999'; break;
      case 'ielts': av = ieltsNum(a.englishLanguageRequirement) ?? 99; bv = ieltsNum(b.englishLanguageRequirement) ?? 99; break;
      case 'grade': av = gradeNum(a.gradeSelectionCriteria); bv = gradeNum(b.gradeSelectionCriteria); break;
      case 'method': av = a._method; bv = b._method; break;
      default: av = String(a[key] || '').toLowerCase(); bv = String(b[key] || '').toLowerCase();
    }
    if (av < bv) return -1 * mul;
    if (av > bv) return 1 * mul;
    return (a.programmeTrack || '').localeCompare(b.programmeTrack || '');
  });
  return copy;
}
function filteredSorted() { return sortList(state.records.filter(matches)); }

/* ---------------- render shell ---------------- */
function renderApp() {
  const app = document.getElementById('app');
  if (!app) return;
  app.innerHTML = `
    ${renderHeader()}
    <main class="max-w-[1600px] mx-auto px-4 pb-16 pt-5 space-y-4">
      ${renderOverview()}
      ${renderToolbar()}
      ${renderStatusPills()}
      <div id="resultCount" class="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-2"></div>
      <div id="content"></div>
    </main>
    ${renderEditModal()}
    ${renderDetailModal()}
  `;
  populateFilters();
  restoreControlValues();
  renderContent();
  refreshSaveIndicator();
  wireEvents();
}

function restoreControlValues() {
  const search = $('#search'); if (search) search.value = state.filters.search || '';
  const method = $('#filterMethod'); if (method) method.value = state.filters.method || '';
  const intake = $('#filterIntake'); if (intake) intake.value = state.filters.intake || '';
  const sort = $('#sortSelect');
  if (sort) {
    const opt = sort.querySelector(`option[value="${state.sort.key}"]`);
    sort.value = opt ? state.sort.key : 'status';
  }
  updateSortDirIcon();
}

function updateSortDirIcon() {
  const icon = $('#sortDirIcon');
  if (!icon) return;
  const asc = state.sort.dir === 'asc';
  icon.className = `fa-solid ${asc ? 'fa-arrow-down-short-wide' : 'fa-arrow-up-wide-short'} text-xs`;
  const btn = $('#sortDirBtn');
  if (btn) btn.title = asc ? 'Ascending — click to reverse' : 'Descending — click to reverse';
}

function renderHeader() {
  const total = state.records.length;
  return `
    <header class="sticky top-0 z-30 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800">
      <div class="max-w-[1600px] mx-auto px-4 h-16 flex items-center gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-sky-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/30 flex-none">
            <i class="fa-solid fa-graduation-cap text-lg"></i>
          </div>
          <div class="min-w-0">
            <h1 class="font-bold text-sm sm:text-base leading-tight truncate">Germany Master's Tracker</h1>
            <div class="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <i class="fa-solid fa-database text-[9px]"></i>
              <span>${total} programmes</span>
              <span class="opacity-50">·</span>
              <span>${esc(metadata?.snapshotDate || '—')}</span>
            </div>
          </div>
        </div>
        <div class="ml-auto flex items-center gap-2">
          <div id="saveStatus" class="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-400 cursor-help">
            <i class="fa-solid fa-floppy-disk text-emerald-500 text-[10px]"></i>
            <span>Saved</span>
          </div>
          <button id="themeBtn" class="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors" title="Toggle theme" aria-label="Toggle theme">
            <i class="fa-solid fa-moon dark:hidden"></i>
            <i class="fa-solid fa-sun hidden dark:inline"></i>
          </button>
        </div>
      </div>
    </header>
  `;
}

/* ---------------- NEW: Overview card ---------------- */
function renderOverview() {
  const total = state.records.length;
  const counts = {};
  Object.keys(STATUS).forEach(k => counts[k] = 0);
  state.records.forEach(r => { if (counts[r._status] !== undefined) counts[r._status]++; });

  const tileColors = {
    applied: 'bg-emerald-50/80 dark:bg-emerald-900/25 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300',
    progress: 'bg-amber-50/80 dark:bg-amber-900/25 border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300',
    todo: 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300',
    ineligible: 'bg-red-50/80 dark:bg-red-900/25 border-red-200 dark:border-red-800/50 text-red-700 dark:text-red-300',
    rejected: 'bg-red-100/80 dark:bg-red-900/40 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200',
    'not-applying': 'bg-stone-50 dark:bg-stone-800/40 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
  };

  const tiles = Object.entries(STATUS).map(([id, s]) => {
    const count = counts[id] || 0;
    const on = state.filters.statuses.includes(id);
    return `
      <button data-chip="${id}" class="group rounded-xl border ${tileColors[id]} p-2.5 text-left transition-all hover:shadow-md hover:-translate-y-0.5 ${on ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-900' : ''}">
        <div class="flex items-center gap-2">
          <i class="fa-solid ${s.icon} text-base opacity-90 flex-none"></i>
          <div class="min-w-0">
            <div class="text-base font-extrabold tabular-nums leading-none">${count}</div>
            <div class="text-[9.5px] font-bold uppercase tracking-wide opacity-70 mt-1 truncate">${s.label}</div>
          </div>
        </div>
      </button>
    `;
  }).join('');

  return `
    <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
      <div class="flex items-center gap-3 mb-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/30 flex-none">
          <i class="fa-solid fa-chart-pie text-base"></i>
        </div>
        <div class="min-w-0">
          <div class="text-sm font-bold leading-tight">Overview</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">
            <b class="text-slate-900 dark:text-white">${total}</b> programmes tracked
          </div>
        </div>
      
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-1 md:grid-cols-3 gap-6">
        ${tiles}
      </div>
    </div>
  `;
}

function renderToolbar() {
  return `
    <div class="flex flex-wrap items-center gap-2">
      <div class="relative flex-1 min-w-[220px] max-w-md">
        <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
        <input id="search" type="search" placeholder="Search university, programme, portal, note…" autocomplete="off"
          class="w-full pl-9 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-shadow" />
        <kbd class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 font-mono">/</kbd>
      </div>
      <select id="filterMethod" class="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer">
        <option value="">All methods</option>
      </select>
      <select id="filterIntake" class="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer">
        <option value="">All intakes</option>
      </select>
      <select id="sortSelect" class="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer">
        <option value="status">Sort: Status</option>
        <option value="deadline">Sort: Deadline</option>
        <option value="uni">Sort: University</option>
        <option value="prog">Sort: Programme</option>
        <option value="ielts">Sort: IELTS</option>
        <option value="grade">Sort: Grade</option>
        <option value="method">Sort: Method</option>
      </select>
      <button id="sortDirBtn" class="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors" title="Toggle sort direction">
        <i id="sortDirIcon" class="fa-solid fa-arrow-down-short-wide text-xs"></i>
      </button>
      <div class="ml-auto flex gap-1.5 flex-wrap">
        <button id="addBtn" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-500/30 transition-colors">
          <i class="fa-solid fa-plus text-[10px]"></i>Add
        </button>
        <button id="saveBtn" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors" title="Force save">
          <i class="fa-solid fa-floppy-disk text-xs"></i><span class="hidden sm:inline">Save now</span>
        </button>
        <button id="exportBtn" class="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors" title="Export JSON">
          <i class="fa-solid fa-download text-xs"></i>
        </button>
        <button id="importBtn" class="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors" title="Import JSON">
          <i class="fa-solid fa-upload text-xs"></i>
        </button>
        <input id="importFile" type="file" accept="application/json" class="hidden" />
        <button id="clearStorageBtn" class="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-900/30 text-slate-500 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400 flex items-center justify-center transition-colors" title="Clear browser data">
          <i class="fa-solid fa-broom text-xs"></i>
        </button>
        <button id="resetBtn" class="w-9 h-9 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 flex items-center justify-center transition-colors" title="Reset to seed data">
          <i class="fa-solid fa-rotate-right text-xs"></i>
        </button>
      </div>
    </div>
  `;
}

function renderStatusPills() {
  const counts = {};
  state.records.forEach(r => { counts[r._status] = (counts[r._status] || 0) + 1; });
  const chips = Object.entries(STATUS).map(([id, s]) => {
    const on = state.filters.statuses.includes(id);
    return `<button data-chip="${id}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all
      ${on
        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-200 shadow-sm shadow-indigo-500/20'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-slate-200'}">
      <i class="fa-solid ${s.icon} text-[9px]"></i>
      ${s.label}
      <span class="px-1.5 rounded-full bg-white/60 dark:bg-slate-800/60 tabular-nums">${counts[id] || 0}</span>
    </button>`;
  }).join('');
  return `<div class="flex flex-wrap gap-1.5">${chips}</div>`;
}

/* ---------------- render content ---------------- */
function renderContent() {
  const el = $('#content');
  const countEl = $('#resultCount');
  if (!el) return;
  const list = filteredSorted();
  if (countEl) {
    const total = state.records.length;
    const shown = list.length;
    countEl.innerHTML = shown !== total
      ? `<i class="fa-solid fa-filter text-[10px]"></i>Showing <b class="text-slate-900 dark:text-white">${shown}</b> of ${total} programmes`
      : `<i class="fa-solid fa-layer-group text-[10px]"></i>Showing all <b class="text-slate-900 dark:text-white">${total}</b> programmes`;
  }
  if (!list.length) {
    el.innerHTML = `
      <div class="text-center py-20 px-4">
        <div class="inline-flex w-20 h-20 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center mb-4">
          <i class="fa-solid fa-inbox text-3xl text-slate-400"></i>
        </div>
        <h3 class="text-base font-bold mb-1">No programmes match</h3>
        <p class="text-sm text-slate-500 dark:text-slate-400">Try a different search or clear the filters.</p>
      </div>`;
    return;
  }
  el.innerHTML = renderCards(list);
}


function renderCards(list) {
  const cards = list.map((r, idx) => {
    const st = STATUS[r._status] || STATUS.todo;
    const deadlineText = fmtDate(r.deadlineDate);
    const deadlineTone = dateColor(r.deadlineDate);
    const deadlineIcon = dateIcon(r.deadlineDate);
    const countdown = daysPill(r.deadlineDate);
    const hasNote = Boolean(String(r.note || '').trim());
    const nextAction = String(r.nextActionFromSource || '').trim();
    const university = r.university || 'University not specified';
    const programme = r.programmeTrack || 'Programme not specified';
    const subject = r.subjectArea || r.degree || 'Master’s programme';

    const primaryPortal = r.primaryApplicationPortalUrl
      ? portalChip(r.primaryApplicationPortalUrl, portalName(r))
      : '';
    const secondPortal = r.universityPortalUrlSecondStageIfSeparate
      ? portalChip(
          r.universityPortalUrlSecondStageIfSeparate,
          hostLabel(r.universityPortalUrlSecondStageIfSeparate)
        )
      : '';

    const info = [
      {
        icon: 'fa-language',
        label: 'English requirement',
        value: ieltsBadge(r.englishLanguageRequirement)
      },
      {
        icon: 'fa-comments',
        label: 'Teaching language',
        value: esc(r.languageOfInstruction || 'Not listed')
      },
      {
        icon: 'fa-award',
        label: 'Grade / selection',
        value: esc(r.gradeSelectionCriteria || 'Not listed')
      },
      {
        icon: 'fa-calendar-days',
        label: 'Intake',
        value: esc(r.intakeSemester || 'Not listed')
      }
    ];

    return `
      <article
        data-id="${esc(r._id)}"
        tabindex="0"
        role="group"
        aria-label="${esc(`${programme} at ${university}. Press Enter to view details.`)}"
        class="group relative flex h-full min-h-[390px] flex-col overflow-hidden
          rounded-2xl border border-l-4 ${st.border} border-slate-200/90
          bg-white shadow-sm transition-all duration-200
          hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-lg
          focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500
          focus-visible:ring-offset-2 dark:border-slate-700 dark:bg-slate-900
          dark:hover:border-indigo-700 dark:focus-visible:ring-offset-slate-950
          cursor-pointer card-anim"
        style="animation-delay:${Math.min(idx * 8, 120)}ms"
      >
        <div class="h-1 w-full ${st.dot} opacity-80"></div>

        <div class="flex flex-1 flex-col p-4 sm:p-5">
          <!-- Status and quick actions -->
          <div class="mb-4 flex items-center justify-between gap-3">
            <div class="flex min-w-0 flex-wrap items-center gap-2">
              ${statusBadge(r._status)}
              ${methodBadge(r._method)}
            </div>
            <div class="flex flex-none items-center gap-1">
              <button
                data-act="edit"
                title="Edit application"
                aria-label="Edit application"
                class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400
                  transition-colors hover:bg-indigo-50 hover:text-indigo-600
                  dark:hover:bg-indigo-900/30 dark:hover:text-indigo-300"
              ><i class="fa-solid fa-pen-to-square text-xs"></i></button>
              <button
                data-act="delete"
                title="Delete application"
                aria-label="Delete application"
                class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400
                  transition-colors hover:bg-red-50 hover:text-red-600
                  dark:hover:bg-red-900/30 dark:hover:text-red-300"
              ><i class="fa-solid fa-trash-can text-xs"></i></button>
            </div>
          </div>

          <!-- University and programme identity -->
          <div class="mb-4 min-w-0">
            <div class="mb-2 flex min-w-0 items-center gap-2.5">
              <span class="flex h-9 w-9 flex-none items-center justify-center rounded-xl
                bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100
                dark:bg-indigo-900/30 dark:text-indigo-300 dark:ring-indigo-800/60">
                <i class="fa-solid fa-building-columns text-sm"></i>
              </span>
              <div class="min-w-0">
                <p class="truncate text-xs font-semibold text-slate-600 dark:text-slate-300"
                  title="${esc(university)}">${esc(university)}</p>
                <p class="mt-0.5 truncate text-[10px] font-medium uppercase tracking-[0.12em]
                  text-slate-400 dark:text-slate-500" title="${esc(subject)}">${esc(subject)}</p>
              </div>
            </div>
            <h3 class="line-clamp-2 min-h-[3.25rem] text-[17px] font-bold leading-snug
              tracking-tight text-slate-900 dark:text-white" title="${esc(programme)}">
              ${esc(programme)}
            </h3>
            ${r.intakeSemester ? `
              <div class="mt-2 inline-flex items-center gap-1.5 rounded-full
                bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600
                dark:bg-slate-800 dark:text-slate-300">
                <i class="fa-solid fa-calendar-days text-[9px] text-slate-400"></i>
                ${esc(r.intakeSemester)}
              </div>
            ` : ''}
          </div>

          <!-- Deadline highlight -->
          <div class="mb-4 rounded-xl border border-slate-200 bg-slate-50/90 p-3.5
            dark:border-slate-700 dark:bg-slate-800/60">
            <div class="flex items-center justify-between gap-3">
              <div class="flex min-w-0 items-center gap-3">
                <span class="flex h-10 w-10 flex-none items-center justify-center rounded-xl
                  bg-white text-slate-500 shadow-sm ring-1 ring-slate-200
                  dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600">
                  <i class="fa-solid ${deadlineIcon} ${deadlineTone} text-sm"></i>
                </span>
                <div class="min-w-0">
                  <p class="text-[10px] font-bold uppercase tracking-[0.13em]
                    text-slate-400 dark:text-slate-500">Application deadline</p>
                  <p class="mt-0.5 truncate text-sm font-bold ${deadlineTone}"
                    title="${esc(deadlineText)}">${esc(deadlineText)}</p>
                </div>
              </div>
              ${countdown ? `
                <span class="flex-none rounded-lg px-2.5 py-1.5 text-[10px]
                  font-bold tabular-nums ${countdown.cls}">${esc(countdown.text)}</span>
              ` : `
                <span class="flex-none rounded-lg bg-slate-200/70 px-2.5 py-1.5
                  text-[10px] font-semibold text-slate-500 dark:bg-slate-700
                  dark:text-slate-300">Check date</span>
              `}
            </div>
          </div>

          <!-- Key requirements -->
          <div class="mb-4">
            <div class="mb-2.5 flex items-center justify-between">
              <p class="text-[10px] font-bold uppercase tracking-[0.14em]
                text-slate-400 dark:text-slate-500">Key requirements</p>
              <i class="fa-solid fa-list-check text-xs text-slate-300 dark:text-slate-600"></i>
            </div>
            <div class="grid grid-cols-2 gap-2">
              ${info.map(item => `
                <div class="min-w-0 rounded-xl border border-slate-100 bg-white p-2.5
                  dark:border-slate-800 dark:bg-slate-800/50">
                  <div class="mb-1.5 flex items-center gap-1.5">
                    <i class="fa-solid ${item.icon} flex-none text-[10px] text-indigo-500"></i>
                    <span class="truncate text-[10px] font-medium text-slate-400
                      dark:text-slate-500">${item.label}</span>
                  </div>
                  <div class="line-clamp-2 break-words text-[11px] font-semibold
                    leading-snug text-slate-700 dark:text-slate-200">
                    ${item.value}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- Personal note -->
          ${hasNote ? `
            <div class="mb-3 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3
              dark:border-amber-800/50 dark:bg-amber-900/15">
              <div class="mb-1 flex items-center gap-1.5 text-[10px] font-bold
                uppercase tracking-wider text-amber-700 dark:text-amber-400">
                <i class="fa-solid fa-note-sticky"></i>Your note
              </div>
              <p class="line-clamp-2 text-xs leading-relaxed text-amber-900
                dark:text-amber-100">${esc(r.note)}</p>
            </div>
          ` : ''}

          <!-- Next action -->
          ${nextAction ? `
            <div class="mb-3 flex gap-2.5 rounded-xl bg-indigo-50/80 p-3
              dark:bg-indigo-950/30">
              <span class="flex h-7 w-7 flex-none items-center justify-center rounded-lg
                bg-indigo-100 text-indigo-600 dark:bg-indigo-900/70 dark:text-indigo-300">
                <i class="fa-solid fa-arrow-right text-[10px]"></i>
              </span>
              <div class="min-w-0">
                <p class="mb-0.5 text-[10px] font-bold uppercase tracking-wider
                  text-indigo-600 dark:text-indigo-400">Next action</p>
                <p class="line-clamp-2 text-xs font-medium leading-relaxed
                  text-slate-700 dark:text-slate-200">${esc(nextAction)}</p>
              </div>
            </div>
          ` : ''}

          <!-- Portal links and detail affordance -->
          <div class="mt-auto border-t border-slate-100 pt-3 dark:border-slate-800">
            <div class="flex min-h-6 flex-wrap items-center gap-1.5">
              ${primaryPortal || secondPortal
                ? `${primaryPortal}${secondPortal}`
                : `<span class="text-[10px] text-slate-400 dark:text-slate-500">
                    <i class="fa-solid fa-link mr-1"></i>No portal link added
                  </span>`}
            </div>
            <div class="mt-3 flex items-center justify-between gap-2">
              <span class="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                ${esc(r._id || 'Programme record')}
              </span>
              <span class="inline-flex items-center gap-1.5 text-[11px] font-bold
                text-indigo-600 transition-colors group-hover:text-indigo-700
                dark:text-indigo-400 dark:group-hover:text-indigo-300">
                View full details <i class="fa-solid fa-arrow-right text-[9px]"></i>
              </span>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join('');

  return `
    <div class="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:gap-5 2xl:grid-cols-3">
      ${cards}
    </div>
  `;
}

/* ---------------- modals ---------------- */
function renderEditModal() {
  return `
    <div id="editModal" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div class="modal-anim bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden border border-slate-200 dark:border-slate-800">
        <div class="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="editTitle" class="text-base font-bold flex items-center gap-2">
            <i class="fa-solid fa-pen text-indigo-500"></i>Edit programme
          </h2>
          <button id="cancelEditX" class="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
          <input type="hidden" id="editId" />
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">University *</label>
              <input id="fUni" type="text" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Programme *</label>
              <input id="fProg" type="text" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-amber-700 dark:text-amber-400 mb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <i class="fa-solid fa-note-sticky text-[10px]"></i>Personal note
              </label>
              <textarea id="fNote" rows="2" placeholder="Your own note — e.g. 'ask supervisor about credits', 'verify IELTS score', 'reuse VPD'…" class="w-full px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-900/20 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 resize-vertical"></textarea>
              <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Shown as a sticky-note strip on the card</div>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Status</label>
              <select id="fStatus" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500">
                ${Object.entries(STATUS).map(([id, s]) => `<option value="${id}">${s.label}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Method</label>
              <select id="fMethod" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500">
                ${Object.entries(METHOD_LABEL).map(([id, l]) => `<option value="${id}">${l}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Portal / system</label>
              <input id="fPortalSystem" type="text" placeholder="TUCaN, KLIPS, STiNE…" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Deadline</label>
              <input id="fDeadline" type="date" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Intake</label>
              <input id="fIntake" type="text" placeholder="Summer 2027" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">IELTS / English</label>
              <input id="fIelts" type="text" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Language</label>
              <input id="fLanguage" type="text" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Grade requirement</label>
              <input id="fGrade" type="text" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Fee / tuition</label>
              <input id="fFee" type="text" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div class="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div class="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <i class="fa-solid fa-link text-indigo-500 text-[10px]"></i>Application portals
              </div>
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Primary portal URL</label>
              <input id="fPortalUrl" type="url" placeholder="https://my.uni-assist.de/ or https://www.tucan.tu-darmstadt.de/" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Second stage / university portal URL <span class="normal-case opacity-60 font-normal">(optional)</span></label>
              <input id="fPortalSecond" type="url" placeholder="https://klips2.uni-koeln.de/" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">uni-assist / VPD route</label>
              <input id="fVpdRoute" type="text" placeholder="Yes – VPD via uni-assist, then university portal" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Portal verification notes</label>
              <textarea id="fPortalNotes" rows="2" placeholder="Verification notes about portal route…" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 resize-vertical"></textarea>
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Next step</label>
              <input id="fNext" type="text" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Eligibility risks / caveats</label>
              <textarea id="fNotes" rows="3" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 resize-vertical"></textarea>
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Official programme URL</label>
              <input id="fUrl" type="url" class="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500" />
            </div>
          </div>
        </div>
        <div class="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <button id="cancelEdit" class="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">Cancel</button>
          <button id="saveEdit" class="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-500/30 transition-colors">
            <i class="fa-solid fa-check text-[10px]"></i>Save
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderDetailModal() {
  return `
    <div id="detailModal"
      class="fixed inset-0 z-[60] hidden items-center justify-center
      bg-slate-950/65 backdrop-blur-md p-0 sm:p-4 lg:p-6"
      role="dialog" aria-modal="true" aria-labelledby="detailTitle">

      <div class="modal-anim relative flex w-full max-w-5xl h-full max-h-[96vh]
        sm:h-auto sm:max-h-[92vh] flex-col overflow-hidden
        bg-slate-50 dark:bg-slate-950
        sm:rounded-3xl border border-white/30 dark:border-slate-700
        shadow-2xl shadow-slate-950/30">

        <!-- Modal header -->
        <header class="relative z-10 flex-none border-b border-slate-200
          dark:border-slate-800 bg-white/95 dark:bg-slate-900/95
          backdrop-blur-xl">
          <div class="flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-indigo-600 text-white
                flex items-center justify-center shadow-lg shadow-indigo-600/20 flex-none">
                <i class="fa-solid fa-graduation-cap text-base"></i>
              </div>
              <div class="min-w-0">
                <div class="text-[10px] font-bold uppercase tracking-[.16em]
                  text-indigo-600 dark:text-indigo-400">Programme record</div>
                <h2 id="detailTitle" class="text-sm sm:text-base font-bold
                  text-slate-900 dark:text-white truncate">
                  Programme detail
                </h2>
              </div>
            </div>

            <div class="flex items-center gap-2 flex-none">
              <button id="detailCloseX" type="button"
                class="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700
                bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300
                hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900
                dark:hover:text-white transition-colors"
                title="Close details" aria-label="Close details">
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>
          </div>
        </header>

        <!-- Scrollable detail content -->
        <main id="detailBody"
          class="flex-1 min-h-0 overflow-y-auto overscroll-contain
          px-4 py-5 sm:px-6 sm:py-6 lg:px-8
          bg-slate-50 dark:bg-slate-950">
        </main>

        <!-- Sticky footer -->
        <footer class="relative z-10 flex-none flex items-center justify-between gap-3
          px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800
          bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl">
          <div class="hidden sm:flex items-center gap-2 text-[11px]
            text-slate-400 dark:text-slate-500">
            <i class="fa-solid fa-circle-info"></i>
            <span>Review official sources before applying</span>
          </div>
          <div class="ml-auto flex items-center gap-2">
            <button id="detailClose" type="button"
              class="px-4 py-2.5 text-xs font-semibold rounded-xl
              border border-slate-200 dark:border-slate-700
              text-slate-600 dark:text-slate-300
              hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
              Close
            </button>
            <button id="detailEdit" type="button"
              class="inline-flex items-center gap-2 px-4 py-2.5 text-xs
              font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700
              text-white shadow-lg shadow-indigo-600/20 transition-all
              hover:-translate-y-0.5">
              <i class="fa-solid fa-pen-to-square text-[10px]"></i>
              Edit programme
            </button>
          </div>
        </footer>
      </div>
    </div>
  `;
}


function openEdit(record) {
  const modal = $('#editModal');
  if (!modal) return;
  state.editId = record ? record._id : null;
  $('#editTitle').innerHTML = `<i class="fa-solid fa-pen text-indigo-500"></i>${record ? 'Edit programme' : 'New programme'}`;
  $('#editId').value = record ? record._id : '';
  $('#fUni').value = record?.university || '';
  $('#fProg').value = record?.programmeTrack || '';
  $('#fNote').value = record?.note || '';
  $('#fStatus').value = (record?._status && STATUS[record._status]) ? record._status : 'todo';
  $('#fMethod').value = record?._method || 'portal';
  $('#fPortalSystem').value = record?.portalSystem || '';
  $('#fDeadline').value = (/^\d{4}-\d{2}-\d{2}/.test(record?.deadlineDate || '') ? record.deadlineDate.slice(0, 10) : '');
  $('#fIntake').value = record?.intakeSemester || '';
  $('#fIelts').value = record?.englishLanguageRequirement || '';
  $('#fLanguage').value = record?.languageOfInstruction || '';
  $('#fGrade').value = record?.gradeSelectionCriteria || '';
  $('#fFee').value = record?.tuitionSemesterCosts || '';
  $('#fPortalUrl').value = record?.primaryApplicationPortalUrl || '';
  $('#fPortalSecond').value = record?.universityPortalUrlSecondStageIfSeparate || '';
  $('#fVpdRoute').value = record?.uniAssistVpdRoute || '';
  $('#fPortalNotes').value = record?.portalLinkNotesVerificationStatus || '';
  $('#fNext').value = record?.nextActionFromSource || '';
  $('#fNotes').value = record?.eligibilityRisksKeyCaveats || '';
  $('#fUrl').value = record?.officialProgrammeUrl || '';
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => $('#fUni').focus(), 60);
}
function closeEdit() {
  const modal = $('#editModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  state.editId = null;
}

function saveEdit() {
  const uni = $('#fUni').value.trim();
  const prog = $('#fProg').value.trim();
  if (!uni || !prog) { toast('University and programme are required', 'warn'); return; }
  const id = $('#editId').value;
  const data = {
    university: uni,
    programmeTrack: prog,
    note: $('#fNote').value.trim(),
    _status: $('#fStatus').value,
    _method: $('#fMethod').value,
    portalSystem: $('#fPortalSystem').value.trim(),
    deadlineDate: $('#fDeadline').value || 'Not confirmed',
    intakeSemester: $('#fIntake').value.trim(),
    englishLanguageRequirement: $('#fIelts').value.trim(),
    languageOfInstruction: $('#fLanguage').value.trim(),
    gradeSelectionCriteria: $('#fGrade').value.trim(),
    tuitionSemesterCosts: $('#fFee').value.trim(),
    primaryApplicationPortalUrl: $('#fPortalUrl').value.trim() || null,
    universityPortalUrlSecondStageIfSeparate: $('#fPortalSecond').value.trim() || null,
    uniAssistVpdRoute: $('#fVpdRoute').value.trim(),
    portalLinkNotesVerificationStatus: $('#fPortalNotes').value.trim(),
    nextActionFromSource: $('#fNext').value.trim(),
    eligibilityRisksKeyCaveats: $('#fNotes').value.trim(),
    officialProgrammeUrl: $('#fUrl').value.trim()
  };
  if (id) {
    const r = state.records.find(x => x._id === id);
    if (!r) { toast('Record not found', 'warn'); return; }
    Object.assign(r, data);
  } else {
    state.records.push({
      ...data,
      _id: 'U' + Math.random().toString(36).slice(2, 9),
      recordId: 'NEW',
      subjectArea: '', degree: 'Master of Science (M.Sc.)',
      applicationRoute: '', entryDegreeRequirement: '',
      subjectPrerequisitesCreditThresholds: '', germanLanguageRequirement: '',
      greOtherTests: '', durationEcts: '', applicationProcessingFee: '',
      programmeSpecificDocumentsListed: '', candidateFitRelevance: '',
      applicationStatus: $('#fStatus').value,
      additionalOfficialApplicationUrl: null,
      verificationStatus: 'Manually added',
      sourceRecordIdS: '', originalSourceStatusNotes: '', lastChecked: isoToday()
    });
  }
  closeEdit();
  saveState();
  renderApp();
  toast(id ? 'Programme updated & saved' : 'Programme added & saved');
}

function openDetail(record) {
  if (!record) return;
  const modal = $('#detailModal');
  const body = $('#detailBody');
  if (!modal || !body) return;

  state.detailId = record._id;
  $('#detailTitle').textContent = `${record.university || 'University'} — ${record.programmeTrack || 'Programme'}`;

  const present = value => value !== null && value !== undefined &&
    String(value).trim() !== '' && String(value).trim() !== '—' &&
    !/^tbd$/i.test(String(value).trim());

  const safeUrl = value => {
    if (!present(value)) return '';
    try {
      const parsed = new URL(String(value).trim());
      return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
    } catch {
      return '';
    }
  };

  const sectionTone = {
    indigo: 'bg-indigo-50 dark:bg-indigo-900/25 text-indigo-600 dark:text-indigo-400',
    amber: 'bg-amber-50 dark:bg-amber-900/25 text-amber-600 dark:text-amber-400'
  };

  const section = (icon, title, subtitle, content, accent = 'indigo') => `
    <section class="overflow-hidden rounded-2xl border border-slate-200
      dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
      <div class="flex items-center gap-3 px-4 sm:px-5 py-3.5
        border-b border-slate-100 dark:border-slate-800">
        <div class="w-9 h-9 rounded-xl flex items-center justify-center flex-none
          ${sectionTone[accent] || sectionTone.indigo}">
          <i class="fa-solid ${icon} text-sm"></i>
        </div>
        <div class="min-w-0">
          <h3 class="text-sm font-bold text-slate-900 dark:text-white">${title}</h3>
          ${subtitle ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${subtitle}</p>` : ''}
        </div>
      </div>
      <div class="p-4 sm:p-5">${content}</div>
    </section>`;

  const field = (label, value, icon = '', opts = {}) => {
    const { full = false, emphasis = false, preserve = false } = opts;
    const hasValue = present(value);
    return `
      <div class="${full ? 'sm:col-span-2' : ''} min-w-0 rounded-xl
        border border-slate-100 dark:border-slate-800
        bg-slate-50/80 dark:bg-slate-800/35 p-3.5">
        <dt class="flex items-center gap-1.5 mb-2 text-[10px] font-bold
          uppercase tracking-wider text-slate-400 dark:text-slate-500">
          ${icon ? `<i class="fa-solid ${icon} text-indigo-500"></i>` : ''}
          ${label}
        </dt>
        <dd class="${emphasis ? 'text-sm font-bold' : 'text-xs font-medium'}
          text-slate-800 dark:text-slate-200 leading-relaxed
          ${preserve ? 'whitespace-pre-wrap' : 'break-words'}">
          ${hasValue ? esc(value) : '<span class="text-slate-400 dark:text-slate-600 font-normal">Not provided</span>'}
        </dd>
      </div>`;
  };

  const urlCard = (label, url, icon, description = '') => {
    const href = safeUrl(url);
    if (!href) return '';
    let host = '';
    try { host = new URL(href).hostname.replace(/^www\./, ''); } catch {}
    return `
      <a href="${esc(href)}" target="_blank" rel="noopener noreferrer"
        class="group flex items-start gap-3 rounded-xl border border-slate-200
        dark:border-slate-700 bg-white dark:bg-slate-800/70 p-3.5
        hover:border-indigo-300 dark:hover:border-indigo-700
        hover:bg-indigo-50/50 dark:hover:bg-indigo-900/15 transition-all min-w-0">
        <span class="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-900/40
          text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-none">
          <i class="fa-solid ${icon} text-xs"></i>
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-xs font-bold text-slate-800 dark:text-slate-100
            group-hover:text-indigo-700 dark:group-hover:text-indigo-300">${label}</span>
          ${description ? `<span class="block mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">${description}</span>` : ''}
          <span class="block mt-1 text-[10px] text-slate-400 dark:text-slate-500 truncate">${esc(host)}</span>
        </span>
        <i class="fa-solid fa-arrow-up-right-from-square text-[10px]
          text-slate-400 group-hover:text-indigo-500 mt-1 flex-none"></i>
      </a>`;
  };

  const deadlinePill = daysPill(record.deadlineDate);
  const deadlineTone = dateColor(record.deadlineDate);
  const deadlineText = fmtDate(record.deadlineDate);
  const status = STATUS[record._status] || STATUS.todo;
  const portalCards = [
    urlCard('Primary application portal', record.primaryApplicationPortalUrl,
      'fa-arrow-up-right-from-square', portalName(record)),
    urlCard('Second-stage university portal', record.universityPortalUrlSecondStageIfSeparate,
      'fa-building-columns', 'Separate university application stage'),
    urlCard('Official programme page', record.officialProgrammeUrl,
      'fa-graduation-cap', 'Programme information and admission rules'),
    urlCard('Additional application link', record.additionalOfficialApplicationUrl,
      'fa-file-lines', 'Additional official application resource')
  ].filter(Boolean).join('');

  const noteBlock = present(record.note) ? `
    <div class="rounded-2xl border border-amber-200 dark:border-amber-800/60
      bg-amber-50 dark:bg-amber-950/30 p-4 sm:p-5">
      <div class="flex items-center gap-2 mb-2">
        <span class="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/50
          text-amber-700 dark:text-amber-300 flex items-center justify-center">
          <i class="fa-solid fa-note-sticky text-xs"></i>
        </span>
        <div>
          <div class="text-xs font-bold text-amber-900 dark:text-amber-200">Personal note</div>
          <div class="text-[10px] text-amber-700/70 dark:text-amber-400/70">Private tracker note</div>
        </div>
      </div>
      <p class="text-xs sm:text-sm leading-relaxed text-amber-950
        dark:text-amber-100 whitespace-pre-wrap">${esc(record.note)}</p>
    </div>` : '';

  const nextAction = present(record.nextActionFromSource) ? `
    <div class="rounded-2xl border border-indigo-200 dark:border-indigo-800/60
      bg-indigo-50/70 dark:bg-indigo-950/30 p-4 sm:p-5">
      <div class="flex items-start gap-3">
        <span class="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/60
          text-indigo-700 dark:text-indigo-300 flex items-center justify-center flex-none">
          <i class="fa-solid fa-list-check text-sm"></i>
        </span>
        <div class="min-w-0">
          <div class="text-[10px] font-bold uppercase tracking-wider
            text-indigo-600 dark:text-indigo-400 mb-1">Recommended next action</div>
          <p class="text-sm font-semibold leading-relaxed text-indigo-950
            dark:text-indigo-100 whitespace-pre-wrap">${esc(record.nextActionFromSource)}</p>
        </div>
      </div>
    </div>` : '';

  body.innerHTML = `
    <div class="max-w-4xl mx-auto space-y-4 sm:space-y-5">

      <!-- Programme hero -->
      <section class="relative overflow-hidden rounded-2xl bg-slate-900
        dark:bg-indigo-950 text-white shadow-lg">
        <div class="absolute -right-12 -top-16 w-56 h-56 rounded-full
          bg-indigo-500/20 blur-2xl pointer-events-none"></div>
        <div class="absolute right-20 -bottom-24 w-48 h-48 rounded-full
          bg-sky-400/10 blur-2xl pointer-events-none"></div>
        <div class="relative p-5 sm:p-6">
          <div class="flex flex-wrap items-center gap-2 mb-4">
            ${statusBadge(record._status)}
            ${methodBadge(record._method)}
            ${present(record.intakeSemester) ? `<span class="inline-flex items-center gap-1.5 rounded-lg bg-white/10 border border-white/10 px-2.5 py-1 text-[10px] font-semibold text-white/85"><i class="fa-solid fa-calendar-days text-[9px]"></i>${esc(record.intakeSemester)}</span>` : ''}
          </div>

          <div class="max-w-3xl">
            <div class="text-xs font-semibold text-indigo-200/80 mb-2">
              <i class="fa-solid fa-building-columns mr-1.5"></i>
              ${esc(record.university || 'University not specified')}
            </div>
            <h1 class="text-xl sm:text-2xl lg:text-3xl font-extrabold
              leading-tight tracking-tight text-white">
              ${esc(record.programmeTrack || 'Programme not specified')}
            </h1>
            ${present(record.subjectArea) || present(record.degree) ? `
              <p class="mt-2 text-xs sm:text-sm text-indigo-100/75">
                ${present(record.degree) ? esc(record.degree) : ''}
                ${present(record.degree) && present(record.subjectArea) ? ' · ' : ''}
                ${present(record.subjectArea) ? esc(record.subjectArea) : ''}
              </p>` : ''}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-5">
            <div class="rounded-xl bg-white/10 border border-white/10 p-3">
              <div class="text-[9px] font-bold uppercase tracking-wider text-indigo-200/70 mb-1">Application deadline</div>
              <div class="text-sm font-bold ${deadlineTone}">${esc(deadlineText)}</div>
              ${deadlinePill ? `<div class="mt-1.5 inline-flex rounded-md px-2 py-0.5 text-[9px] font-bold ${deadlinePill.cls}">${deadlinePill.text}</div>` : ''}
            </div>
            <div class="rounded-xl bg-white/10 border border-white/10 p-3">
              <div class="text-[9px] font-bold uppercase tracking-wider text-indigo-200/70 mb-1">Application route</div>
              <div class="text-sm font-bold text-white">${METHOD_LABEL[record._method] || 'Portal'}</div>
              <div class="text-[10px] text-indigo-100/65 mt-1">${esc(record.portalSystem || 'Portal system not specified')}</div>
            </div>
            <div class="rounded-xl bg-white/10 border border-white/10 p-3">
              <div class="text-[9px] font-bold uppercase tracking-wider text-indigo-200/70 mb-1">Verification</div>
              <div class="text-sm font-bold text-white">${esc(record.verificationStatus || 'Not specified')}</div>
              <div class="text-[10px] text-indigo-100/65 mt-1">${present(record.lastChecked) ? `Checked ${esc(record.lastChecked)}` : 'Check date not available'}</div>
            </div>
          </div>
        </div>
      </section>

      ${nextAction}
      ${noteBlock}

      <!-- Application overview -->
      ${section('fa-circle-info', 'Application overview', 'Status, intake and submission route', `
        <dl class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          ${field('Application status', status.label, 'fa-circle-check', { emphasis: true })}
          ${field('Application method', METHOD_LABEL[record._method] || record._method, 'fa-route')}
          ${field('Portal / system', record.portalSystem, 'fa-globe')}
          ${field('Intake semester', record.intakeSemester, 'fa-calendar-days')}
          ${field('Deadline', deadlineText, 'fa-calendar', { emphasis: true })}
          ${field('Last checked', record.lastChecked, 'fa-clock-rotate-left')}
          ${field('Application status from source', record.applicationStatus, 'fa-clipboard-check')}
          ${field('Source priority', record.sourcePriority, 'fa-flag')}
          ${field('Record ID', record.recordId || record._id, 'fa-hashtag')}
        </dl>
      `)}

      <!-- Requirements -->
      ${section('fa-clipboard-check', 'Admission requirements', 'Language, academic profile and selection criteria', `
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${field('IELTS / English requirement', record.englishLanguageRequirement, 'fa-language', { emphasis: true })}
          ${field('Language of instruction', record.languageOfInstruction, 'fa-comments')}
          ${field('German language requirement', record.germanLanguageRequirement, 'fa-language')}
          ${field('Grade / selection criteria', record.gradeSelectionCriteria, 'fa-award', { emphasis: true })}
          ${field('Entry degree requirement', record.entryDegreeRequirement, 'fa-graduation-cap', { full: true })}
          ${field('Subject prerequisites / credit thresholds', record.subjectPrerequisitesCreditThresholds, 'fa-book-open', { full: true, preserve: true })}
          ${field('GRE / other tests', record.greOtherTests, 'fa-file-circle-check')}
          ${field('Duration / ECTS', record.durationEcts, 'fa-hourglass-half')}
          ${field('Candidate fit / relevance', record.candidateFitRelevance, 'fa-user-check', { full: true, preserve: true })}
        </dl>
      `)}

      <!-- Application links -->
      ${section('fa-link', 'Application portals & official links', 'Open the relevant university and application websites', `
        ${portalCards ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${portalCards}</div>` :
          `<div class="rounded-xl border border-dashed border-slate-300 dark:border-slate-700
            p-5 text-center text-xs text-slate-500 dark:text-slate-400">
            <i class="fa-solid fa-link text-lg mb-2 block opacity-40"></i>
            No portal URLs have been added to this record.
          </div>`}
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
          ${field('uni-assist / VPD route', record.uniAssistVpdRoute, 'fa-file-shield', { full: true, preserve: true })}
          ${field('Portal verification notes', record.portalLinkNotesVerificationStatus, 'fa-shield-halved', { full: true, preserve: true })}
        </dl>
      `)}

      <!-- Fees and costs -->
      ${section('fa-euro-sign', 'Fees & study costs', 'Tuition, semester contribution and processing charges', `
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${field('Tuition / semester costs', record.tuitionSemesterCosts, 'fa-euro-sign', { emphasis: true })}
          ${field('Application processing fee', record.applicationProcessingFee, 'fa-receipt')}
        </dl>
      `)}

      <!-- Documents and caveats -->
      ${section('fa-folder-open', 'Documents & eligibility notes', 'Programme-specific documents and important caveats', `
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${field('Programme-specific documents', record.programmeSpecificDocumentsListed, 'fa-file-lines', { full: true, preserve: true })}
          ${field('Eligibility risks / caveats', record.eligibilityRisksKeyCaveats, 'fa-triangle-exclamation', { full: true, preserve: true })}
          ${field('Original source status / notes', record.originalSourceStatusNotes, 'fa-bookmark', { full: true, preserve: true })}
          ${field('Source record reference', record.sourceRecordIdS, 'fa-database')}
        </dl>
      `, 'amber')}

      <!-- Next steps -->
      ${section('fa-list-check', 'Action plan', 'What needs to happen next', `
        <div class="rounded-xl border border-indigo-100 dark:border-indigo-900/60
          bg-indigo-50/50 dark:bg-indigo-950/20 p-4">
          <div class="text-[10px] font-bold uppercase tracking-wider
            text-indigo-600 dark:text-indigo-400 mb-2">Next step</div>
          <p class="text-sm leading-relaxed font-semibold text-slate-800
            dark:text-slate-100 whitespace-pre-wrap">
            ${present(record.nextActionFromSource) ? esc(record.nextActionFromSource) : 'No next action has been recorded.'}
          </p>
        </div>
      `)}
    </div>
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.classList.add('overflow-hidden');
  $('#detailCloseX')?.focus();
}

function closeDetail() {
  const modal = $('#detailModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.body.classList.remove('overflow-hidden');
  state.detailId = null;
}

/* ---------------- populate selects ---------------- */
function populateFilters() {
  const methodSel = $('#filterMethod');
  if (methodSel) {
    methodSel.innerHTML = '<option value="">All methods</option>' +
      Object.entries(METHOD_LABEL).map(([id, l]) => `<option value="${id}">${l}</option>`).join('');
  }
  const intakeSel = $('#filterIntake');
  if (intakeSel) {
    const intakes = [...new Set(state.records.map(r => r.intakeSemester).filter(Boolean))].sort();
    intakeSel.innerHTML = '<option value="">All intakes</option>' +
      intakes.map(i => `<option value="${i}">${esc(i)}</option>`).join('');
  }
}

/* ---------------- events ---------------- */
function wireEvents() {
  $('#themeBtn')?.addEventListener('click', () => {
    const cur = document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', !cur);
    try { localStorage.setItem(THEME_KEY, !cur ? 'dark' : 'light'); } catch (e) { }
  });

  $('#search')?.addEventListener('input', e => { state.filters.search = e.target.value; renderContent(); });
  $('#filterMethod')?.addEventListener('change', e => { state.filters.method = e.target.value; renderContent(); });
  $('#filterIntake')?.addEventListener('change', e => { state.filters.intake = e.target.value; renderContent(); });
  $('#sortSelect')?.addEventListener('change', e => {
    state.sort.key = e.target.value; state.sort.dir = 'asc'; saveState(); renderContent();
  });
  $('#sortDirBtn')?.addEventListener('click', () => {
    state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
    saveState(); updateSortDirIcon(); renderContent();
  });

  $$('[data-chip]').forEach(chip => {
    chip.addEventListener('click', () => {
      const id = chip.dataset.chip;
      const idx = state.filters.statuses.indexOf(id);
      if (idx === -1) state.filters.statuses.push(id);
      else state.filters.statuses.splice(idx, 1);
      renderApp();
    });
  });

  $('#addBtn')?.addEventListener('click', () => openEdit(null));
  $('#saveBtn')?.addEventListener('click', () => { const ok = saveState(false); if (ok) refreshSaveIndicator(); });
  $('#clearStorageBtn')?.addEventListener('click', () => {
    if (!confirm('Clear saved data from browser storage?')) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      state.lastSavedAt = null;
      state.autoSaveEnabled = false;
      refreshSaveIndicator();
      toast('Browser storage cleared');
    } catch (e) { toast('Clear failed: ' + e.message, 'warn'); }
  });
  $('#exportBtn')?.addEventListener('click', exportJSON);
  $('#importBtn')?.addEventListener('click', () => $('#importFile')?.click());
  $('#importFile')?.addEventListener('change', e => { if (e.target.files?.[0]) { importJSON(e.target.files[0]); e.target.value = ''; } });
  $('#resetBtn')?.addEventListener('click', resetAll);

  $('#saveEdit')?.addEventListener('click', saveEdit);
  $('#cancelEdit')?.addEventListener('click', closeEdit);
  $('#cancelEditX')?.addEventListener('click', closeEdit);
  $('#editModal')?.addEventListener('click', e => { if (e.target.id === 'editModal') closeEdit(); });

  $('#detailClose')?.addEventListener('click', closeDetail);
  $('#detailCloseX')?.addEventListener('click', closeDetail);
  $('#detailEdit')?.addEventListener('click', () => {
    const r = state.records.find(x => x._id === state.detailId);
    closeDetail();
    if (r) openEdit(r);
  });
  $('#detailModal')?.addEventListener('click', e => { if (e.target.id === 'detailModal') closeDetail(); });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeEdit(); closeDetail(); }
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
      e.preventDefault(); $('#search')?.focus();
    }
  });

  const content = $('#content');
  if (content) {
    content.addEventListener('click', e => {
      const card = e.target.closest('[data-id]');
      if (!card) return;
      const id = card.dataset.id;
      const actEl = e.target.closest('[data-act]');
      if (actEl) {
        const act = actEl.dataset.act;
        if (act === 'edit') { e.stopPropagation(); openEdit(state.records.find(r => r._id === id)); return; }
        if (act === 'delete') {
          e.stopPropagation();
          if (confirm('Delete this programme?')) {
            state.records = state.records.filter(r => r._id !== id);
            saveState(); renderApp(); toast('Programme deleted');
          }
          return;
        }
      }
      if (e.target.closest('select, button, input, a')) return;
      openDetail(state.records.find(r => r._id === id));
    });

    content.addEventListener('keydown', e => {
      const card = e.target.closest('[data-id]');
      if (!card || e.target !== card || !['Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      const record = state.records.find(r => r._id === card.dataset.id);
      if (record) openDetail(record);
    });
  }
}

/* ---------------- export / import / reset ---------------- */
function exportJSON() {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), records: state.records, sort: state.sort }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `germany-masters-${isoToday()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Exported ${state.records.length} programmes`);
}

function importJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || !Array.isArray(data.records)) throw new Error('Invalid');
      state.records = data.records.map(r => {
        const rec = {
          note: '',
          ...r,
          _id: r._id || 'I' + Math.random().toString(36).slice(2, 9),
          _method: r._method || 'portal'
        };
        rec._status = r._status === 'duplicate' ? 'ineligible' : (r._status || 'todo');
        if (!STATUS[rec._status]) rec._status = 'todo';
        return rec;
      });
      if (data.sort && SORT_KEYS.includes(data.sort.key)) state.sort = data.sort;
      state.autoSaveEnabled = true;
      saveState();
      renderApp();
      toast(`Imported ${state.records.length} programmes`);
    } catch (e) { toast('Invalid JSON file', 'warn'); }
  };
  reader.readAsText(file);
}

function resetAll() {
  if (!confirm('Reset to seed data? All your edits will be lost.')) return;
  state.records = rawRows.map(normalize);
  state.sort = { key: 'status', dir: 'asc' };
  state.filters = { search: '', statuses: [], method: '', intake: '' };
  state.autoSaveEnabled = true;
  saveState();
  renderApp();
  toast('Reset complete');
}

/* ---------------- init ---------------- */
function initTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark') document.documentElement.classList.add('dark');
    else if (saved === 'light') document.documentElement.classList.remove('dark');
    else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) document.documentElement.classList.add('dark');
  } catch (e) { }
}

function init() {
  initTheme();
  loadState();
  renderApp();
  setInterval(refreshSaveIndicator, 30000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}