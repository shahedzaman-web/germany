/**
 * Germany Master's Programme Tracker — app.js
 * Card/grid UI. Font Awesome icons. localStorage auto-save.
 * Fixed: filter/sort persistence across re-renders.
 */
import { sheets, metadata } from './Germany_Masters_Programme_Database.js';

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */
const STORAGE_KEY = 'germany-masters-tracker-v4';
const THEME_KEY = 'germany-masters-theme';

const SORT_KEYS = ['status', 'deadline', 'uni', 'prog', 'ielts', 'method', 'grade'];

const STATUS = {
  applied: { label: 'Applied', icon: 'fa-circle-check', order: 1, badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200', dot: 'bg-emerald-500', border: 'border-l-emerald-500', selectBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200' },
  progress: { label: 'In Progress', icon: 'fa-hourglass-half', order: 2, badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200', dot: 'bg-amber-500', border: 'border-l-amber-500', selectBg: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200' },
  todo: { label: 'To Do', icon: 'fa-circle', order: 3, badge: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200', dot: 'bg-slate-400', border: 'border-l-slate-300 dark:border-l-slate-600', selectBg: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
  ineligible: { label: 'Not Eligible', icon: 'fa-circle-xmark', order: 4, badge: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200', dot: 'bg-red-500', border: 'border-l-red-500', selectBg: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200' },
  rejected: { label: 'Rejected', icon: 'fa-ban', order: 5, badge: 'bg-red-200 text-red-900 dark:bg-red-800 dark:text-red-100', dot: 'bg-red-700', border: 'border-l-red-700', selectBg: 'bg-red-200 text-red-900 dark:bg-red-800 dark:text-red-100' },
  duplicate: { label: 'Duplicate', icon: 'fa-clone', order: 6, badge: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200', dot: 'bg-violet-500', border: 'border-l-violet-500', selectBg: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200' }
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

/* ------------------------------------------------------------------ */
/* Data normalisation                                                  */
/* ------------------------------------------------------------------ */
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
    _id: row.recordId || ('R' + Math.random().toString(36).slice(2, 8)),
    _status: deriveStatus(row),
    _method: deriveMethod(row)
  };
}

/* ------------------------------------------------------------------ */
/* State + persistence                                                 */
/* ------------------------------------------------------------------ */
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
        state.records = parsed.records;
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

/* ------------------------------------------------------------------ */
/* Utilities                                                           */
/* ------------------------------------------------------------------ */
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
/**
 * Extract numeric German-grade threshold from gradeSelectionCriteria text.
 * Returns 999 when the text expresses no numeric requirement
 * ("No minimum", "No strict 2.5", "TBD", "Competitive", etc.).
 */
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

/* ------------------------------------------------------------------ */
/* Portal helpers                                                      */
/* ------------------------------------------------------------------ */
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

/* ------------------------------------------------------------------ */
/* Badge helpers                                                       */
/* ------------------------------------------------------------------ */
function statusBadge(id) {
  const s = STATUS[id];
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

/* ------------------------------------------------------------------ */
/* Filtering / sorting                                                 */
/* ------------------------------------------------------------------ */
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
      r.portalLinkNotesVerificationStatus, r.uniAssistVpdRoute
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

/* ------------------------------------------------------------------ */
/* Render — shell                                                      */
/* ------------------------------------------------------------------ */
function renderApp() {
  const app = document.getElementById('app');
  if (!app) return;
  app.innerHTML = `
    ${renderHeader()}
    <main class="max-w-[1600px] mx-auto px-4 pb-16 pt-5 space-y-4">
      ${renderProgress()}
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

/**
 * Re-apply filter/sort values from state after a full re-render
 * (fixes dropdowns appearing empty and sort reverting to first option).
 */
function restoreControlValues() {
  const search = $('#search');
  if (search) search.value = state.filters.search || '';
  const method = $('#filterMethod');
  if (method) method.value = state.filters.method || '';
  const intake = $('#filterIntake');
  if (intake) intake.value = state.filters.intake || '';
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
  const applied = state.records.filter(r => r._status === 'applied').length;
  const progress = state.records.filter(r => r._status === 'progress').length;
  const todo = state.records.filter(r => r._status === 'todo').length;
  const inel = state.records.filter(r => r._status === 'ineligible').length;
  return `
    <header class="sticky top-0 z-30 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800">
      <div class="max-w-[1600px] mx-auto px-4 h-16 flex items-center gap-3">
        <div class="flex items-center gap-3 min-w-0">
        <a href="./index.html" class="flex items-center gap-2">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-sky-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/30 flex-none">
            <i class="fa-solid fa-graduation-cap text-lg"></i>
          </div>
          </a>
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
          <div class="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/40 border border-emerald-200 dark:border-emerald-800">
            <i class="fa-solid fa-circle-check text-emerald-600 dark:text-emerald-400 text-xs"></i>
            <span class="text-xs font-bold text-emerald-700 dark:text-emerald-300">${applied}</span>
            <span class="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">applied</span>
          </div>
          <div class="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-800">
            <i class="fa-solid fa-hourglass-half text-amber-600 dark:text-amber-400 text-xs"></i>
            <span class="text-xs font-bold text-amber-700 dark:text-amber-300">${progress}</span>
            <span class="text-[10px] text-amber-600 dark:text-amber-400 font-medium">in progress</span>
          </div>
          <div class="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <i class="fa-solid fa-circle text-slate-400 text-[8px]"></i>
            <span class="text-xs font-bold text-slate-700 dark:text-slate-300">${todo}</span>
            <span class="text-[10px] text-slate-500 dark:text-slate-400 font-medium">to do</span>
          </div>
          <div class="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-900/40 border border-red-200 dark:border-red-800">
            <i class="fa-solid fa-circle-xmark text-red-600 dark:text-red-400 text-xs"></i>
            <span class="text-xs font-bold text-red-700 dark:text-red-300">${inel}</span>
            <span class="text-[10px] text-red-600 dark:text-red-400 font-medium">ineligible</span>
          </div>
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

function renderProgress() {
  const actionable = state.records.filter(r => ['applied', 'progress', 'todo'].includes(r._status));
  const counts = { applied: 0, progress: 0, todo: 0 };
  actionable.forEach(r => { counts[r._status] = (counts[r._status] || 0) + 1; });
  const total = actionable.length || 1;
  const pct = Math.round(counts.applied / total * 100);
  return `
    <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
      <div class="flex items-center justify-between mb-3">
        <div class="flex items-center gap-2">
          <i class="fa-solid fa-chart-line text-indigo-500"></i>
          <h2 class="font-bold text-sm">Application Progress</h2>
        </div>
        <span class="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">${pct}<span class="text-sm opacity-60">%</span></span>
      </div>
      <div class="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex mb-2">
        <div class="bg-emerald-500 h-full transition-all duration-700 ease-out" style="width:${(counts.applied / total * 100)}%"></div>
        <div class="bg-amber-500 h-full transition-all duration-700 ease-out" style="width:${(counts.progress / total * 100)}%"></div>
        <div class="bg-slate-300 dark:bg-slate-600 h-full transition-all duration-700 ease-out" style="width:${(counts.todo / total * 100)}%"></div>
      </div>
      <div class="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
        <span class="inline-flex items-center gap-1.5"><i class="fa-solid fa-circle text-[7px] text-emerald-500"></i><b class="text-slate-900 dark:text-white">${counts.applied}</b> submitted</span>
        <span class="inline-flex items-center gap-1.5"><i class="fa-solid fa-circle text-[7px] text-amber-500"></i><b class="text-slate-900 dark:text-white">${counts.progress}</b> in progress</span>
        <span class="inline-flex items-center gap-1.5"><i class="fa-solid fa-circle text-[7px] text-slate-400"></i><b class="text-slate-900 dark:text-white">${counts.todo}</b> to do</span>
        <span class="ml-auto text-slate-500">of <b class="text-slate-900 dark:text-white">${actionable.length}</b> actionable</span>
      </div>
    </div>
  `;
}

function renderToolbar() {
  return `
    <div class="flex flex-wrap items-center gap-2">
      <div class="relative flex-1 min-w-[220px] max-w-md">
        <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
        <input id="search" type="search" placeholder="Search university, programme, portal, requirement…" autocomplete="off"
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
        <button id="saveBtn" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors" title="Force save to browser localStorage">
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

/* ------------------------------------------------------------------ */
/* Render — content                                                    */
/* ------------------------------------------------------------------ */
function renderContent() {
  const el = $('#content');
  const countEl = $('#resultCount');
  if (!el) return;
  const list = filteredSorted();
  if (countEl) {
    const total = state.records.length;
    const shown = list.length;
    const bits = [];
    if (shown !== total) bits.push(`<b class="text-slate-900 dark:text-white">${shown}</b> of ${total}`);
    else bits.push(`all <b class="text-slate-900 dark:text-white">${total}</b>`);
    countEl.innerHTML = `<i class="fa-solid fa-${shown !== total ? 'filter' : 'layer-group'} text-[10px]"></i>Showing ${bits[0]} programmes`;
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
    const st = STATUS[r._status];
    const dcls = dateColor(r.deadlineDate);
    const di = dateIcon(r.deadlineDate);
    const pill = daysPill(r.deadlineDate);
    const primaryPortal = r.primaryApplicationPortalUrl ? portalChip(r.primaryApplicationPortalUrl, portalName(r)) : '';
    const secondPortal = r.universityPortalUrlSecondStageIfSeparate ? portalChip(r.universityPortalUrlSecondStageIfSeparate, hostLabel(r.universityPortalUrlSecondStageIfSeparate)) : '';

    return `
      <article data-id="${esc(r._id)}" class="card-anim group relative bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-200 cursor-pointer overflow-hidden" style="animation-delay:${Math.min(idx * 8, 120)}ms">
        <div class="absolute left-0 top-0 bottom-0 w-1 ${st.dot}"></div>
        <div class="px-4 pt-4 pb-3">
          <div class="flex items-center justify-between gap-2 mb-3">
            <div class="flex items-center gap-2 min-w-0">${statusBadge(r._status)}</div>
            <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <button data-act="edit" title="Edit" class="w-7 h-7 rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center justify-center transition-colors">
                <i class="fa-solid fa-pen text-[10px]"></i>
              </button>
              <button data-act="delete" title="Delete" class="w-7 h-7 rounded-md hover:bg-red-50 dark:hover:bg-red-900/30 text-slate-400 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center transition-colors">
                <i class="fa-solid fa-trash text-[10px]"></i>
              </button>
            </div>
          </div>
          <div class="mb-3">
            <div class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 line-clamp-2 leading-tight">${esc(r.university || '—')}</div>
            <h3 class="text-base font-bold leading-snug line-clamp-2 text-slate-900 dark:text-white">${esc(r.programmeTrack || '—')}</h3>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 mb-3">
            ${methodBadge(r._method)}
            ${primaryPortal}
            ${secondPortal}
          </div>
          <div class="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold ${dcls}">
              <i class="fa-solid ${di} text-[10px]"></i>
              ${fmtDate(r.deadlineDate)}
            </span>
            ${pill ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${pill.cls}">${pill.text}</span>` : ''}
          </div>
          <div class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            <div class="flex items-center gap-1.5 min-w-0">
              <i class="fa-solid fa-language text-slate-400 text-[10px] w-3 flex-none"></i>
              <span class="text-slate-500 dark:text-slate-400 flex-none">IELTS</span>
              <span class="truncate">${ieltsBadge(r.englishLanguageRequirement)}</span>
            </div>
            <div class="flex items-center gap-1.5 min-w-0">
              <i class="fa-solid fa-comment text-slate-400 text-[10px] w-3 flex-none"></i>
              <span class="text-slate-500 dark:text-slate-400 flex-none">Lang</span>
              <span class="font-medium truncate text-slate-700 dark:text-slate-200">${esc(r.languageOfInstruction || '—')}</span>
            </div>
            <div class="flex items-center gap-1.5 min-w-0">
              <i class="fa-solid fa-award text-slate-400 text-[10px] w-3 flex-none"></i>
              <span class="text-slate-500 dark:text-slate-400 flex-none">Grade</span>
              <span class="font-medium truncate text-slate-700 dark:text-slate-200">${esc(r.gradeSelectionCriteria || '—')}</span>
            </div>
            <div class="flex items-center gap-1.5 min-w-0">
              <i class="fa-solid fa-calendar-days text-slate-400 text-[10px] w-3 flex-none"></i>
              <span class="text-slate-500 dark:text-slate-400 flex-none">Intake</span>
              <span class="font-medium truncate text-slate-700 dark:text-slate-200">${esc(r.intakeSemester || '—')}</span>
            </div>
          </div>
        </div>
        ${r.nextActionFromSource ? `
          <div class="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30">
            <div class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
              <i class="fa-solid fa-arrow-right text-indigo-500 text-[9px] mr-1"></i>
              <b class="text-slate-900 dark:text-white">Next:</b> ${esc(r.nextActionFromSource)}
            </div>
          </div>
        ` : ''}
      </article>`;
  }).join('');
  return `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">${cards}</div>`;
}

/* ------------------------------------------------------------------ */
/* Modals                                                              */
/* ------------------------------------------------------------------ */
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
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">Notes / assessment</label>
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
    <div id="detailModal" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div class="modal-anim bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden border border-slate-200 dark:border-slate-800">
        <div class="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="detailTitle" class="text-base font-bold flex items-center gap-2 min-w-0">
            <i class="fa-solid fa-graduation-cap text-indigo-500 flex-none"></i>
            <span class="truncate">Programme detail</span>
          </h2>
          <button id="detailCloseX" class="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 flex-none">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div id="detailBody" class="p-6 overflow-y-auto max-h-[calc(90vh-140px)]"></div>
        <div class="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <button id="detailClose" class="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">Close</button>
          <button id="detailEdit" class="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-500/30 transition-colors">
            <i class="fa-solid fa-pen text-[10px]"></i>Edit
          </button>
        </div>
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
  $('#fStatus').value = record?._status || 'todo';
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
  if (!modal) return;
  state.detailId = record._id;
  $('#detailTitle').innerHTML = `<i class="fa-solid fa-graduation-cap text-indigo-500 flex-none"></i><span class="truncate">${esc(record.university)} — ${esc(record.programmeTrack)}</span>`;

  const field = (label, val, opts = {}) => {
    const { icon = '', full = false, html = false } = opts;
    const content = (val && String(val).trim() && !/^—$/.test(String(val)))
      ? (html ? val : esc(val))
      : '<span class="text-slate-400">—</span>';
    return `<div class="${full ? 'sm:col-span-2' : ''}">
      <dt class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
        ${icon ? `<i class="fa-solid ${icon} text-[9px]"></i>` : ''}${label}
      </dt>
      <dd class="text-xs text-slate-900 dark:text-slate-100 leading-relaxed">${content}</dd>
    </div>`;
  };

  const urlField = (label, url, icon) => {
    if (!url) return '';
    return `<div class="sm:col-span-2">
      <dt class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
        <i class="fa-solid ${icon} text-[9px]"></i>${label}
      </dt>
      <dd>
        <a href="${esc(url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:underline break-all font-medium">
          <i class="fa-solid fa-arrow-up-right-from-square text-[9px] flex-none"></i>
          <span>${esc(url)}</span>
        </a>
      </dd>
    </div>`;
  };

  const linkBtn = (url, label) => {
    if (!url) return '';
    return `<a href="${esc(url)}" target="_blank" rel="noopener"
      class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors">
      <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
      <span>${esc(label)}</span>
    </a>`;
  };

  $('#detailBody').innerHTML = `
    <div class="space-y-5">
      <div>
        <h3 class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-2">
          <i class="fa-solid fa-circle-info text-indigo-500"></i>Overview
        </h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          ${field('Status', statusBadge(record._status), { html: true })}
          ${field('Application method', methodBadge(record._method), { html: true })}
          ${field('Portal / system', record.portalSystem, { icon: 'fa-globe' })}
          ${field('Intake', record.intakeSemester, { icon: 'fa-calendar-days' })}
          ${field('Deadline', fmtDate(record.deadlineDate), { icon: 'fa-calendar' })}
          ${field('Last checked', record.lastChecked, { icon: 'fa-clock-rotate-left' })}
        </div>
      </div>

      <div class="pt-5 border-t border-slate-200 dark:border-slate-800">
        <h3 class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-2">
          <i class="fa-solid fa-link text-indigo-500"></i>Application Portals
        </h3>
        ${record.primaryApplicationPortalUrl || record.universityPortalUrlSecondStageIfSeparate ? `
          <div class="flex flex-wrap gap-2 mb-3">
            ${linkBtn(record.primaryApplicationPortalUrl, portalName(record) + ' — primary portal')}
            ${linkBtn(record.universityPortalUrlSecondStageIfSeparate, hostLabel(record.universityPortalUrlSecondStageIfSeparate) + ' — second stage')}
          </div>
        ` : ''}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          ${field('Portal system', record.portalSystem, { icon: 'fa-globe' })}
          ${field('uni-assist / VPD route', record.uniAssistVpdRoute, { icon: 'fa-file-shield' })}
          ${urlField('Primary application portal URL', record.primaryApplicationPortalUrl, 'fa-arrow-up-right-from-square')}
          ${urlField('Second stage / university portal URL', record.universityPortalUrlSecondStageIfSeparate, 'fa-arrow-right-to-bracket')}
          ${urlField('Official programme URL', record.officialProgrammeUrl, 'fa-graduation-cap')}
          ${urlField('Additional application URL', record.additionalOfficialApplicationUrl, 'fa-file-lines')}
          ${field('Verification status', record.verificationStatus, { full: true, icon: 'fa-shield-halved' })}
          ${record.portalLinkNotesVerificationStatus ? `
            <div class="sm:col-span-2">
              <dt class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
                <i class="fa-solid fa-circle-info text-[9px]"></i>Portal verification notes
              </dt>
              <dd class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 rounded-lg p-2.5">
                ${esc(record.portalLinkNotesVerificationStatus)}
              </dd>
            </div>
          ` : ''}
        </div>
      </div>

      <div class="pt-5 border-t border-slate-200 dark:border-slate-800">
        <h3 class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-2">
          <i class="fa-solid fa-clipboard-check text-indigo-500"></i>Requirements
        </h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          ${field('IELTS / English', record.englishLanguageRequirement, { icon: 'fa-language' })}
          ${field('Language of instruction', record.languageOfInstruction, { icon: 'fa-comment' })}
          ${field('Grade / selection', record.gradeSelectionCriteria, { icon: 'fa-award' })}
          ${field('Fee / tuition', record.tuitionSemesterCosts, { icon: 'fa-euro-sign' })}
          ${field('Academic requirement', record.subjectPrerequisitesCreditThresholds, { full: true, icon: 'fa-book' })}
        </div>
      </div>

      <div class="pt-5 border-t border-slate-200 dark:border-slate-800">
        <h3 class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-2">
          <i class="fa-solid fa-list-check text-indigo-500"></i>Notes
        </h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          ${field('Next step', record.nextActionFromSource, { full: true, icon: 'fa-arrow-right' })}
          ${field('Eligibility risks / caveats', record.eligibilityRisksKeyCaveats, { full: true, icon: 'fa-triangle-exclamation' })}
        </div>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}
function closeDetail() {
  const modal = $('#detailModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  state.detailId = null;
}

/* ------------------------------------------------------------------ */
/* Populate selects                                                    */
/* ------------------------------------------------------------------ */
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

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */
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
    saveState();
    updateSortDirIcon();
    renderContent();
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
  }
}

/* ------------------------------------------------------------------ */
/* Export / import / reset                                             */
/* ------------------------------------------------------------------ */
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
      state.records = data.records.map(r => ({
        ...r,
        _id: r._id || 'I' + Math.random().toString(36).slice(2, 9),
        _status: r._status || 'todo',
        _method: r._method || 'portal'
      }));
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

/* ------------------------------------------------------------------ */
/* Init                                                                */
/* ------------------------------------------------------------------ */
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