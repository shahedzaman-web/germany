/**
 * Germany Master's Programme Tracker — app.js
 * Imports from ./Germany_Masters_Programme_Database.js (ES module)
 * Renders full UI with Tailwind utility classes.
 */
import { sheets, metadata } from './Germany_Masters_Programme_Database.js';

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */
const STORAGE_KEY = 'germany-masters-tracker-v1';
const THEME_KEY   = 'germany-masters-theme';

const STATUS = {
  applied:    { label:'Applied',     badge:'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200', dot:'bg-emerald-500', order:1 },
  progress:   { label:'In Progress', badge:'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',       dot:'bg-amber-500',   order:2 },
  todo:       { label:'To Do',       badge:'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',       dot:'bg-slate-400',   order:3 },
  ineligible: { label:'Not Eligible',badge:'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',               dot:'bg-red-500',     order:4 },
  rejected:   { label:'Rejected',    badge:'bg-red-200 text-red-900 dark:bg-red-800 dark:text-red-100',               dot:'bg-red-700',     order:5 },
  duplicate:  { label:'Duplicate',   badge:'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',   dot:'bg-purple-500',  order:6 }
};

const TIER_ORDER = { 'Tier 1':1, 'Tier 2':2, 'Tier 3':3, 'Tier 4':4, 'Tier 5':5, 'Applied':6, 'Skip':7, 'Recheck':8 };
const TIER_BADGE = {
  'Tier 1':'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200',
  'Tier 2':'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-200',
  'Tier 3':'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200',
  'Tier 4':'bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-200',
  'Tier 5':'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  'Applied':'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200',
  'Skip':'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
  'Recheck':'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-200'
};

const METHOD_LABEL = { portal:'Portal', 'uni-assist':'uni-assist', 'vpd-portal':'VPD + Portal', consortium:'Consortium', direct:'Direct' };
const METHOD_BADGE = {
  portal:      'bg-blue-50 text-blue-700 dark:bg-blue-900 dark:text-blue-200',
  'uni-assist':'bg-purple-50 text-purple-700 dark:bg-purple-900 dark:text-purple-200',
  'vpd-portal':'bg-cyan-50 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-200',
  consortium:  'bg-orange-50 text-orange-700 dark:bg-orange-900 dark:text-orange-200',
  direct:      'bg-emerald-50 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200'
};

/* ------------------------------------------------------------------ */
/* Data normalisation                                                  */
/* ------------------------------------------------------------------ */
let rawRows = [];
try {
  rawRows = (sheets?.programmesMaster?.rows) || [];
} catch (e) { console.error('Failed to read sheets.programmesMaster.rows', e); }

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
  filters: { search:'', statuses:[], tier:'', method:'', intake:'' },
  view: 'table',
  selected: new Set(),
  editId: null,
  detailId: null
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.records)) {
        state.records = parsed.records;
        if (parsed.sort) state.sort = parsed.sort;
        return;
      }
    }
  } catch (e) { /* ignore */ }
  state.records = rawRows.map(normalize);
  saveState();
}
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      records: state.records,
      sort: state.sort
    }));
  } catch (e) { /* ignore quota */ }
}

/* ------------------------------------------------------------------ */
/* Utilities                                                           */
/* ------------------------------------------------------------------ */
const $  = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));

function esc(s) {
  return String(s ?? '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function isoToday() { return new Date().toISOString().slice(0,10); }
function daysUntil(d) {
  if (!d || d === 'Not confirmed' || !/^\d{4}-\d{2}-\d{2}/.test(d)) return null;
  const t = new Date(d + 'T00:00:00').getTime();
  if (isNaN(t)) return null;
  return Math.round((t - new Date(isoToday()+'T00:00:00').getTime()) / 86400000);
}
function dateColor(d) {
  const n = daysUntil(d);
  if (n === null) return 'text-slate-500 dark:text-slate-400';
  if (n < 0)  return 'text-red-600 dark:text-red-400 font-semibold';
  if (n <= 30) return 'text-amber-600 dark:text-amber-400 font-semibold';
  return 'text-emerald-600 dark:text-emerald-400 font-semibold';
}
function fmtDate(d) {
  if (!d || d === 'Not confirmed') return '—';
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return d;
  const dt = new Date(d + 'T00:00:00');
  if (isNaN(dt.getTime())) return d;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${dt.getDate()} ${months[dt.getMonth()]} ${dt.getFullYear()}`;
}
function ieltsNum(s) {
  if (!s) return 99;
  const m = String(s).match(/\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : 99;
}
function toast(msg, kind='ok') {
  const el = document.createElement('div');
  const base = 'fixed bottom-4 right-4 z-[100] px-4 py-3 rounded-lg shadow-lg text-sm font-medium transition-all duration-300 max-w-xs';
  const styles = kind === 'warn'
    ? 'bg-red-600 text-white'
    : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900';
  el.className = `${base} ${styles}`;
  el.textContent = msg;
  el.style.opacity = '0';
  el.style.transform = 'translateY(8px)';
  document.body.appendChild(el);
  requestAnimationFrame(() => {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
  });
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 300);
  }, 2200);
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
      r.portalSystem, r.applicationRoute, r.intakeSemester
    ].join(' ').toLowerCase();
    if (!hay.includes(s)) return false;
  }
  if (f.statuses.length && !f.statuses.includes(r._status)) return false;
  if (f.tier && r.sourcePriority !== f.tier) return false;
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
      case 'status':   av = STATUS[a._status]?.order ?? 99; bv = STATUS[b._status]?.order ?? 99; break;
      case 'tier':     av = TIER_ORDER[a.sourcePriority] ?? 99; bv = TIER_ORDER[b.sourcePriority] ?? 99; break;
      case 'uni':      av = (a.university || '').toLowerCase(); bv = (b.university || '').toLowerCase(); break;
      case 'prog':     av = (a.programmeTrack || '').toLowerCase(); bv = (b.programmeTrack || '').toLowerCase(); break;
      case 'deadline': av = a.deadlineDate || '9999'; bv = b.deadlineDate || '9999'; break;
      case 'ielts':    av = ieltsNum(a.englishLanguageRequirement); bv = ieltsNum(b.englishLanguageRequirement); break;
      case 'method':   av = a._method; bv = b._method; break;
      default:         av = String(a[key] || '').toLowerCase(); bv = String(b[key] || '').toLowerCase();
    }
    if (av < bv) return -1 * mul;
    if (av > bv) return  1 * mul;
    return (a.programmeTrack || '').localeCompare(b.programmeTrack || '');
  });
  return copy;
}

/* ------------------------------------------------------------------ */
/* UI — Header / Progress / Toolbar                                    */
/* ------------------------------------------------------------------ */
function renderApp() {
  const app = document.getElementById('app');
  if (!app) return;
  app.innerHTML = `
    ${renderHeader()}
    ${renderProgress()}
    ${renderToolbar()}
    ${renderChips()}
    ${renderBulkBar()}
    <main class="max-w-[1600px] mx-auto px-4 pb-16">
      <div id="content"></div>
    </main>
    ${renderEditModal()}
    ${renderDetailModal()}
  `;
  renderContent();
  wireGlobalEvents();
}

function renderHeader() {
  const total = state.records.length;
  const applied = state.records.filter(r => r._status === 'applied').length;
  const inel = state.records.filter(r => r._status === 'ineligible').length;
  return `
    <header class="sticky top-0 z-30 bg-white/90 dark:bg-slate-800/90 backdrop-blur border-b border-slate-200 dark:border-slate-700">
      <div class="max-w-[1600px] mx-auto px-4 h-16 flex items-center gap-4">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white font-bold text-lg">G</div>
          <div>
            <div class="font-bold text-sm sm:text-base leading-tight">Germany Master's Tracker</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400">${total} programmes · snapshot ${esc(metadata?.snapshotDate || '')}</div>
          </div>
        </div>
        <div class="ml-auto flex items-center gap-2">
          <div class="hidden sm:flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700">
            <span class="text-xs text-slate-500 dark:text-slate-400">Total</span>
            <span class="text-sm font-bold text-indigo-600 dark:text-indigo-400">${total}</span>
          </div>
          <div class="hidden sm:flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/50">
            <span class="text-xs text-emerald-700 dark:text-emerald-300">Applied</span>
            <span class="text-sm font-bold text-emerald-600 dark:text-emerald-400">${applied}</span>
          </div>
          <div class="hidden sm:flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-900/50">
            <span class="text-xs text-red-700 dark:text-red-300">Ineligible</span>
            <span class="text-sm font-bold text-red-600 dark:text-red-400">${inel}</span>
          </div>
          <button id="themeBtn" class="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center" title="Toggle theme">🌓</button>
        </div>
      </div>
    </header>
  `;
}

function renderProgress() {
  const actionable = state.records.filter(r => ['applied','progress','todo'].includes(r._status));
  const counts = { applied:0, progress:0, todo:0 };
  actionable.forEach(r => { counts[r._status] = (counts[r._status] || 0) + 1; });
  const total = actionable.length || 1;
  const pct = Math.round(counts.applied / total * 100);
  return `
    <div class="max-w-[1600px] mx-auto px-4 pt-4">
      <div class="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm">
        <div class="flex items-center justify-between mb-2 text-sm">
          <span class="font-semibold"><b class="text-indigo-600 dark:text-indigo-400">${counts.applied}</b> of <b>${total}</b> actionable applications submitted · ${counts.progress} in progress · ${counts.todo} to do</span>
          <span class="font-bold text-indigo-600 dark:text-indigo-400">${pct}%</span>
        </div>
        <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden flex">
          <div class="bg-emerald-500 h-full transition-all duration-500" style="width:${(counts.applied/total*100)}%"></div>
          <div class="bg-amber-500 h-full transition-all duration-500" style="width:${(counts.progress/total*100)}%"></div>
          <div class="bg-slate-300 dark:bg-slate-500 h-full transition-all duration-500" style="width:${(counts.todo/total*100)}%"></div>
        </div>
        <div class="flex flex-wrap gap-3 mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span class="flex items-center gap-1"><i class="w-2 h-2 rounded-full bg-emerald-500"></i>Applied</span>
          <span class="flex items-center gap-1"><i class="w-2 h-2 rounded-full bg-amber-500"></i>In Progress</span>
          <span class="flex items-center gap-1"><i class="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-500"></i>To Do</span>
        </div>
      </div>
    </div>
  `;
}

function renderToolbar() {
  return `
    <div class="max-w-[1600px] mx-auto px-4 pt-4 flex flex-wrap items-center gap-2">
      <div class="relative flex-1 min-w-[220px] max-w-md">
        <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
        <input id="search" type="search" placeholder="Search university, programme, requirement…" 
          class="w-full pl-9 pr-9 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <kbd class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded px-1.5 py-0.5">/</kbd>
      </div>
      <select id="filterTier" class="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500">
        <option value="">All tiers</option>
      </select>
      <select id="filterMethod" class="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500">
        <option value="">All methods</option>
      </select>
      <select id="filterIntake" class="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500">
        <option value="">All intakes</option>
      </select>
      <select id="sortSelect" class="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500">
        <option value="status">Sort: Status → Programme</option>
        <option value="tier">Sort: Tier</option>
        <option value="deadline">Sort: Deadline</option>
        <option value="uni">Sort: University</option>
        <option value="prog">Sort: Programme</option>
        <option value="ielts">Sort: IELTS</option>
        <option value="method">Sort: Method</option>
      </select>
      <div class="ml-auto flex gap-2 flex-wrap">
        <button id="addBtn" class="px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm">+ Add</button>
        <button id="viewBtn" class="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">⊞ View</button>
        <button id="exportBtn" class="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">↓ Export</button>
        <button id="importBtn" class="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">↑ Import</button>
        <input id="importFile" type="file" accept="application/json" class="hidden" />
        <button id="resetBtn" class="px-3 py-2 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30">Reset</button>
      </div>
    </div>
  `;
}

function renderChips() {
  const counts = {};
  state.records.forEach(r => { counts[r._status] = (counts[r._status] || 0) + 1; });
  const chips = Object.entries(STATUS).map(([id, s]) => {
    const on = state.filters.statuses.includes(id);
    return `<button data-chip="${id}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${on ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-200' : 'border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-500'}">
      <i class="w-2 h-2 rounded-full ${s.dot}"></i>
      ${s.label}
      <span class="opacity-70">${counts[id] || 0}</span>
    </button>`;
  }).join('');
  return `<div class="max-w-[1600px] mx-auto px-4 pt-3 flex flex-wrap gap-1.5">${chips}</div>`;
}

function renderBulkBar() {
  if (!state.selected.size) return '';
  return `
    <div class="max-w-[1600px] mx-auto px-4 pt-3 flex items-center gap-2 flex-wrap">
      <span class="text-xs font-semibold text-slate-600 dark:text-slate-300"><b>${state.selected.size}</b> selected:</span>
      <select id="bulkStatus" class="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800">
        <option value="">Mark as…</option>
        ${Object.entries(STATUS).map(([id, s]) => `<option value="${id}">${s.label}</option>`).join('')}
      </select>
      <button id="bulkClear" class="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">Clear</button>
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* UI — Content (table / cards)                                        */
/* ------------------------------------------------------------------ */
function filteredSorted() {
  return sortList(state.records.filter(matches));
}

function renderContent() {
  const el = document.getElementById('content');
  if (!el) return;
  const list = filteredSorted();
  if (!list.length) {
    el.innerHTML = `
      <div class="text-center py-16 text-slate-500 dark:text-slate-400">
        <div class="text-5xl mb-3 opacity-40">📭</div>
        <div class="text-base font-semibold mb-1">No programmes match</div>
        <div class="text-sm">Try a different search or clear filters.</div>
      </div>`;
    return;
  }
  if (state.view === 'table') {
    el.innerHTML = renderTable(list);
  } else {
    el.innerHTML = renderCards(list);
  }
}

function renderTable(list) {
  const th = (key, label, extra='') => {
    const active = state.sort.key === key;
    const arrow = active ? (state.sort.dir === 'asc' ? '▴' : '▾') : '▾';
    return `<th data-sort="${key}" class="px-2 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider ${active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'} cursor-pointer hover:text-indigo-600 ${extra}">${label} <span class="opacity-50 ml-0.5">${arrow}</span></th>`;
  };
  const rows = list.map(r => {
    const st = STATUS[r._status];
    const tierCls = TIER_BADGE[r.sourcePriority] || 'bg-slate-100 text-slate-600';
    const methodCls = METHOD_BADGE[r._method] || METHOD_BADGE.portal;
    const dcls = dateColor(r.deadlineDate);
    const sel = state.selected.has(r._id);
    return `
      <tr data-id="${esc(r._id)}" class="border-b border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/30 ${sel ? 'bg-indigo-50 dark:bg-indigo-900/20' : ''}">
        <td class="px-2 py-2 text-center">
          <input type="checkbox" data-act="check" ${sel ? 'checked' : ''} class="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer" />
        </td>
        <td class="px-2 py-2">
          <select data-act="status" class="text-[10px] font-bold px-1.5 py-0.5 rounded border-0 cursor-pointer ${st.badge}">
            ${Object.entries(STATUS).map(([id, s]) => `<option value="${id}" ${r._status===id?'selected':''}>${s.label}</option>`).join('')}
          </select>
        </td>
        <td class="px-2 py-2 max-w-[160px] text-xs font-semibold leading-snug">${esc(r.university || '—')}</td>
        <td class="px-2 py-2 max-w-[180px] text-xs font-medium leading-snug">${esc(r.programmeTrack || '—')}</td>
        <td class="px-2 py-2"><span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${tierCls}">${esc(r.sourcePriority || '—')}</span></td>
        <td class="px-2 py-2"><span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${methodCls}">${METHOD_LABEL[r._method]}</span></td>
        <td class="px-2 py-2 text-xs ${dcls} whitespace-nowrap">${fmtDate(r.deadlineDate)}</td>
        <td class="px-2 py-2 text-xs">${esc(r.englishLanguageRequirement || '—')}</td>
        <td class="px-2 py-2 text-xs">${esc(r.languageOfInstruction || '—')}</td>
        <td class="px-2 py-2 text-xs">${esc(r.gradeSelectionCriteria || '—')}</td>
        <td class="px-2 py-2 text-xs"><div class="line-clamp-2 max-w-[220px]">${esc(r.subjectPrerequisitesCreditThresholds || '—')}</div></td>
        <td class="px-2 py-2 text-xs">${esc(r.intakeSemester || '—')}</td>
        <td class="px-2 py-2 text-right whitespace-nowrap">
          <button data-act="edit" title="Edit" class="w-6 h-6 rounded border border-slate-200 dark:border-slate-600 hover:border-indigo-500 hover:text-indigo-600 text-xs">✎</button>
          <button data-act="delete" title="Delete" class="w-6 h-6 rounded border border-slate-200 dark:border-slate-600 hover:border-red-500 hover:text-red-600 text-xs ml-1">🗑</button>
        </td>
      </tr>`;
  }).join('');
  return `
    <div class="mt-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-xs min-w-[1400px]">
          <thead class="bg-slate-50 dark:bg-slate-700/50 border-b border-slate-200 dark:border-slate-700">
            <tr>
              <th class="w-8 px-2 py-2.5 text-center"><input type="checkbox" id="checkAll" class="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer" /></th>
              ${th('status','Status')}
              ${th('uni','University')}
              ${th('prog','Programme')}
              ${th('tier','Tier')}
              ${th('method','Method')}
              ${th('deadline','Deadline')}
              ${th('ielts','IELTS / English')}
              <th class="px-2 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Language</th>
              <th class="px-2 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Grade req</th>
              <th class="px-2 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Academic req</th>
              <th class="px-2 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Intake</th>
              <th class="px-2 py-2.5 text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Actions</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderCards(list) {
  const cards = list.map(r => {
    const st = STATUS[r._status];
    const tierCls = TIER_BADGE[r.sourcePriority] || 'bg-slate-100 text-slate-600';
    const methodCls = METHOD_BADGE[r._method] || METHOD_BADGE.portal;
    const dcls = dateColor(r.deadlineDate);
    const sel = state.selected.has(r._id);
    return `
      <div data-id="${esc(r._id)}" class="bg-white dark:bg-slate-800 rounded-xl border ${sel ? 'border-indigo-500' : 'border-slate-200 dark:border-slate-700'} p-3 shadow-sm hover:shadow transition">
        <div class="flex items-start gap-2 mb-2">
          <input type="checkbox" data-act="check" ${sel ? 'checked' : ''} class="mt-0.5 w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer" />
          <div class="flex-1 min-w-0">
            <div class="text-xs font-bold leading-tight truncate">${esc(r.university)}</div>
            <div class="text-sm font-semibold leading-tight mt-0.5">${esc(r.programmeTrack)}</div>
          </div>
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${st.badge}">${st.label}</span>
        </div>
        <div class="flex flex-wrap gap-1 mb-2">
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${tierCls}">${esc(r.sourcePriority)}</span>
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${methodCls}">${METHOD_LABEL[r._method]}</span>
        </div>
        <div class="text-xs space-y-1">
          <div class="flex justify-between"><span class="text-slate-500">Deadline</span><span class="${dcls}">${fmtDate(r.deadlineDate)}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">IELTS</span><span class="font-semibold">${esc(r.englishLanguageRequirement || '—')}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Language</span><span class="font-semibold">${esc(r.languageOfInstruction || '—')}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Grade</span><span class="font-semibold">${esc(r.gradeSelectionCriteria || '—')}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Intake</span><span class="font-semibold">${esc(r.intakeSemester || '—')}</span></div>
        </div>
        ${r.nextActionFromSource ? `<div class="mt-2 text-[11px] bg-slate-50 dark:bg-slate-700/50 rounded p-2 text-slate-600 dark:text-slate-300 line-clamp-2"><b>Next:</b> ${esc(r.nextActionFromSource)}</div>` : ''}
      </div>`;
  }).join('');
  return `<div class="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${cards}</div>`;
}

/* ------------------------------------------------------------------ */
/* Modals                                                              */
/* ------------------------------------------------------------------ */
function renderEditModal() {
  return `
    <div id="editModal" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-black/50">
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5">
        <h2 id="editTitle" class="text-lg font-bold mb-4">Edit programme</h2>
        <input type="hidden" id="editId" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">University *</label><input id="fUni" type="text" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Programme *</label><input id="fProg" type="text" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Status</label><select id="fStatus" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm">${Object.entries(STATUS).map(([id, s]) => `<option value="${id}">${s.label}</option>`).join('')}</select></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Tier / priority</label><select id="fTier" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm"><option>Tier 1</option><option>Tier 2</option><option>Tier 3</option><option>Tier 4</option><option>Tier 5</option><option>Applied</option><option>Skip</option><option>Recheck</option></select></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Method</label><select id="fMethod" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm">${Object.entries(METHOD_LABEL).map(([id, l]) => `<option value="${id}">${l}</option>`).join('')}</select></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Deadline</label><input id="fDeadline" type="date" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Intake</label><input id="fIntake" type="text" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" placeholder="Summer 2027" /></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">IELTS / English</label><input id="fIelts" type="text" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Language</label><input id="fLanguage" type="text" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Grade requirement</label><input id="fGrade" type="text" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
          <div><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Fee / tuition</label><input id="fFee" type="text" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
          <div class="sm:col-span-2"><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Next step</label><input id="fNext" type="text" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
          <div class="sm:col-span-2"><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Notes / assessment</label><textarea id="fNotes" rows="3" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm"></textarea></div>
          <div class="sm:col-span-2"><label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Official URL</label><input id="fUrl" type="url" class="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm" /></div>
        </div>
        <div class="flex justify-end gap-2 mt-4">
          <button id="cancelEdit" class="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">Cancel</button>
          <button id="saveEdit" class="px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white">Save</button>
        </div>
      </div>
    </div>
  `;
}

function renderDetailModal() {
  return `
    <div id="detailModal" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-black/50">
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-5">
        <h2 id="detailTitle" class="text-lg font-bold mb-3">Programme detail</h2>
        <div id="detailBody" class="text-sm space-y-3"></div>
        <div class="flex justify-end gap-2 mt-4">
          <button id="detailClose" class="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">Close</button>
          <button id="detailEdit" class="px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white">Edit</button>
        </div>
      </div>
    </div>
  `;
}

function openEdit(record) {
  const modal = document.getElementById('editModal');
  if (!modal) return;
  state.editId = record ? record._id : null;
  $('#editTitle').textContent = record ? 'Edit programme' : 'New programme';
  $('#editId').value = record ? record._id : '';
  $('#fUni').value = record?.university || '';
  $('#fProg').value = record?.programmeTrack || '';
  $('#fStatus').value = record?._status || 'todo';
  $('#fTier').value = record?.sourcePriority || 'Tier 1';
  $('#fMethod').value = record?._method || 'portal';
  $('#fDeadline').value = (/^\d{4}-\d{2}-\d{2}/.test(record?.deadlineDate || '') ? record.deadlineDate.slice(0,10) : '');
  $('#fIntake').value = record?.intakeSemester || '';
  $('#fIelts').value = record?.englishLanguageRequirement || '';
  $('#fLanguage').value = record?.languageOfInstruction || '';
  $('#fGrade').value = record?.gradeSelectionCriteria || '';
  $('#fFee').value = record?.tuitionSemesterCosts || '';
  $('#fNext').value = record?.nextActionFromSource || '';
  $('#fNotes').value = record?.eligibilityRisksKeyCaveats || '';
  $('#fUrl').value = record?.officialProgrammeUrl || '';
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => $('#fUni').focus(), 50);
}

function closeEdit() {
  const modal = document.getElementById('editModal');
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
    sourcePriority: $('#fTier').value,
    _method: $('#fMethod').value,
    deadlineDate: $('#fDeadline').value || 'Not confirmed',
    intakeSemester: $('#fIntake').value.trim(),
    englishLanguageRequirement: $('#fIelts').value.trim(),
    languageOfInstruction: $('#fLanguage').value.trim(),
    gradeSelectionCriteria: $('#fGrade').value.trim(),
    tuitionSemesterCosts: $('#fFee').value.trim(),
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
      subjectArea: '',
      degree: 'Master of Science (M.Sc.)',
      applicationRoute: '',
      portalSystem: '',
      uniAssistVpdRoute: '',
      entryDegreeRequirement: '',
      subjectPrerequisitesCreditThresholds: '',
      germanLanguageRequirement: '',
      greOtherTests: '',
      durationEcts: '',
      applicationProcessingFee: '',
      programmeSpecificDocumentsListed: '',
      candidateFitRelevance: '',
      applicationStatus: $('#fStatus').value,
      additionalOfficialApplicationUrl: null,
      verificationStatus: 'Manually added',
      sourceRecordIdS: '',
      originalSourceStatusNotes: '',
      lastChecked: isoToday()
    });
  }
  saveState();
  renderApp();
  closeEdit();
  toast(id ? 'Updated' : 'Added');
}

function openDetail(record) {
  if (!record) return;
  const modal = document.getElementById('detailModal');
  if (!modal) return;
  state.detailId = record._id;
  $('#detailTitle').textContent = `${record.university} — ${record.programmeTrack}`;
  const st = STATUS[record._status];
  const rows = [
    ['Status', `<span class="px-2 py-0.5 rounded text-xs font-bold ${st.badge}">${st.label}</span>`, true],
    ['Tier', record.sourcePriority, true],
    ['Method', METHOD_LABEL[record._method], true],
    ['Portal', record.portalSystem, true],
    ['Intake', record.intakeSemester, true],
    ['Deadline', fmtDate(record.deadlineDate) + (record.deadlineDate && record.deadlineDate !== 'Not confirmed' ? ` (${record.deadlineDate})` : ''), true],
    ['Grade req', record.gradeSelectionCriteria, true],
    ['IELTS / English', record.englishLanguageRequirement, true],
    ['Language', record.languageOfInstruction, true],
    ['Fee / tuition', record.tuitionSemesterCosts, true],
    ['Academic requirement', record.subjectPrerequisitesCreditThresholds, false],
    ['Next step', record.nextActionFromSource, false],
    ['Notes', record.eligibilityRisksKeyCaveats, false],
    ['Verification', record.verificationStatus, true],
    ['Last checked', record.lastChecked, true]
  ].map(([label, val, half]) => `
    <div class="${half ? 'sm:col-span-1' : 'sm:col-span-2'}">
      <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">${esc(label)}</div>
      <div class="text-xs text-slate-900 dark:text-slate-100">${val ? esc(val) : '—'}</div>
    </div>
  `).join('');
  const url = record.officialProgrammeUrl ? `<div class="sm:col-span-2"><div class="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">Official source</div><a href="${esc(record.officialProgrammeUrl)}" target="_blank" rel="noopener" class="text-xs text-indigo-600 dark:text-indigo-400 hover:underline break-all">${esc(record.officialProgrammeUrl)}</a></div>` : '';
  $('#detailBody').innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${rows}${url}</div>`;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeDetail() {
  const modal = document.getElementById('detailModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  state.detailId = null;
}

/* ------------------------------------------------------------------ */
/* Populate selects                                                    */
/* ------------------------------------------------------------------ */
function populateFilterSelects() {
  const tierSel = $('#filterTier');
  if (tierSel) {
    tierSel.innerHTML = '<option value="">All tiers</option>' +
      Object.keys(TIER_ORDER).map(t => `<option value="${t}">${t}</option>`).join('');
  }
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
/* Event wiring                                                        */
/* ------------------------------------------------------------------ */
function wireGlobalEvents() {
  // Theme
  $('#themeBtn')?.addEventListener('click', () => {
    const cur = document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', !cur);
    try { localStorage.setItem(THEME_KEY, !cur ? 'dark' : 'light'); } catch (e) {}
  });

  // Search
  $('#search')?.addEventListener('input', e => {
    state.filters.search = e.target.value;
    renderContent();
  });

  // Filters
  $('#filterTier')?.addEventListener('change', e => { state.filters.tier = e.target.value; renderContent(); });
  $('#filterMethod')?.addEventListener('change', e => { state.filters.method = e.target.value; renderContent(); });
  $('#filterIntake')?.addEventListener('change', e => { state.filters.intake = e.target.value; renderContent(); });
  $('#sortSelect')?.addEventListener('change', e => {
    state.sort.key = e.target.value; state.sort.dir = 'asc'; saveState(); renderContent();
  });

  // Status chips
  $$('[data-chip]').forEach(chip => {
    chip.addEventListener('click', () => {
      const id = chip.dataset.chip;
      const idx = state.filters.statuses.indexOf(id);
      if (idx === -1) state.filters.statuses.push(id);
      else state.filters.statuses.splice(idx, 1);
      renderApp();
    });
  });

  // Add / view / export / import / reset
  $('#addBtn')?.addEventListener('click', () => openEdit(null));
  $('#viewBtn')?.addEventListener('click', () => {
    state.view = state.view === 'table' ? 'cards' : 'table';
    renderContent();
  });
  $('#exportBtn')?.addEventListener('click', exportJSON);
  $('#importBtn')?.addEventListener('click', () => $('#importFile')?.click());
  $('#importFile')?.addEventListener('change', e => {
    if (e.target.files?.[0]) { importJSON(e.target.files[0]); e.target.value = ''; }
  });
  $('#resetBtn')?.addEventListener('click', resetAll);

  // Bulk
  $('#bulkStatus')?.addEventListener('change', e => {
    const v = e.target.value;
    if (!v) return;
    state.selected.forEach(id => {
      const r = state.records.find(x => x._id === id);
      if (r) r._status = v;
    });
    saveState();
    state.selected.clear();
    renderApp();
    toast(`Marked ${state.selected.size} as ${STATUS[v].label}`);
  });
  $('#bulkClear')?.addEventListener('click', () => {
    state.selected.clear();
    renderContent();
    $('#bulkBar')?.remove();
  });

  // Edit modal
  $('#saveEdit')?.addEventListener('click', saveEdit);
  $('#cancelEdit')?.addEventListener('click', closeEdit);
  $('#editModal')?.addEventListener('click', e => { if (e.target.id === 'editModal') closeEdit(); });

  // Detail modal
  $('#detailClose')?.addEventListener('click', closeDetail);
  $('#detailEdit')?.addEventListener('click', () => {
    const r = state.records.find(x => x._id === state.detailId);
    closeDetail();
    if (r) openEdit(r);
  });
  $('#detailModal')?.addEventListener('click', e => { if (e.target.id === 'detailModal') closeDetail(); });

  // Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeEdit(); closeDetail(); }
    if (e.key === '/' && !['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) {
      e.preventDefault();
      $('#search')?.focus();
    }
  });

  // Delegated: content clicks
  const content = $('#content');
  if (content) {
    content.addEventListener('click', e => {
      const tr = e.target.closest('[data-id]');
      if (!tr) return;
      const id = tr.dataset.id;

      const actEl = e.target.closest('[data-act]');
      if (actEl) {
        const act = actEl.dataset.act;
        if (act === 'check') {
          if (actEl.checked) state.selected.add(id);
          else state.selected.delete(id);
          renderBulkBar();
          tr.classList.toggle('bg-indigo-50', actEl.checked);
          tr.classList.toggle('dark:bg-indigo-900/20', actEl.checked);
          return;
        }
        if (act === 'edit') {
          e.stopPropagation();
          openEdit(state.records.find(r => r._id === id));
          return;
        }
        if (act === 'delete') {
          e.stopPropagation();
          if (confirm('Delete this record?')) {
            state.records = state.records.filter(r => r._id !== id);
            state.selected.delete(id);
            saveState();
            renderApp();
            toast('Deleted');
          }
          return;
        }
      }
      // Click on row/card → detail
      if (!e.target.closest('select, button, input')) {
        openDetail(state.records.find(r => r._id === id));
      }
    });

    // Delegated: status select change
    content.addEventListener('change', e => {
      const sel = e.target.closest('select[data-act="status"]');
      if (!sel) return;
      const tr = sel.closest('[data-id]');
      const r = state.records.find(x => x._id === tr.dataset.id);
      if (r) { r._status = sel.value; saveState(); renderApp(); toast('Status updated'); }
    });

    // Delegated: sort header
    content.addEventListener('click', e => {
      const th = e.target.closest('th[data-sort]');
      if (!th) return;
      const k = th.dataset.sort;
      if (state.sort.key === k) state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
      else { state.sort.key = k; state.sort.dir = 'asc'; }
      saveState();
      renderContent();
    });

    // Check all
    content.addEventListener('change', e => {
      if (e.target.id === 'checkAll') {
        const list = filteredSorted();
        if (e.target.checked) list.forEach(r => state.selected.add(r._id));
        else list.forEach(r => state.selected.delete(r._id));
        renderContent();
        renderBulkBar();
      }
    });
  }
}

/* ------------------------------------------------------------------ */
/* Export / import / reset                                             */
/* ------------------------------------------------------------------ */
function exportJSON() {
  const blob = new Blob([JSON.stringify({
    exportedAt: new Date().toISOString(),
    records: state.records,
    sort: state.sort
  }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `germany-masters-${isoToday()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Exported ${state.records.length} records`);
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
      if (data.sort) state.sort = data.sort;
      saveState();
      renderApp();
      toast(`Imported ${state.records.length} records`);
    } catch (e) {
      toast('Invalid JSON file', 'warn');
    }
  };
  reader.readAsText(file);
}

function resetAll() {
  if (!confirm('Reset to seed data? All your edits will be lost.')) return;
  state.records = rawRows.map(normalize);
  state.sort = { key: 'status', dir: 'asc' };
  state.filters = { search:'', statuses:[], tier:'', method:'', intake:'' };
  state.selected.clear();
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
    else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
}

function init() {
  initTheme();
  loadState();
  renderApp();
  populateFilterSelects();
  // Sync sort select to state
  const sortSel = $('#sortSelect');
  if (sortSel) sortSel.value = state.sort.key;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}