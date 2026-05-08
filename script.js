/* ================================================================
   BUMI — Building Maintenance Monitoring Integration
   script.js v4.0 — Clean Auth Separation Edition
   ================================================================
   ARSITEKTUR:
   • Saat pertama load: HANYA login page yang ada di DOM.
   • Sidebar, dashboard, form TIDAK dirender sama sekali sebelum login.
   • Setelah login sukses → buildAppShell() inject HTML ke #app-root,
     lalu initDashboard() setup semua elemen dan event listeners.
   • Logout → destroyAppShell() hapus total dari DOM, kembali ke login.
   ================================================================ */

'use strict';

/* ── CONFIG ──────────────────────────────────────────────────── */
const GAS_URL = 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec';

/* ── ROLE DEFINITIONS ────────────────────────────────────────── */
const ROLE_CONFIG = {
  'ipal': {
    label:        'Teknisi IPAL',
    formSection:  'ipal',
    navId:        'nav-ipal',
    formId:       'form-ipal',
    sectionId:    'section-ipal',
    statLabel:    'Total Monitoring IPAL',
    statNormal:   'Status Normal',
    statAttention:'Perlu Perhatian',
    statToday:    'Entry Hari Ini',
    welcomeDesc:  'Pantau dan input data sistem IPAL hari ini.',
    badgeSVG:     `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`,
    quickTitle:   'Input Data Monitoring',
    quickDesc:    'Monitoring IPAL',
    topbarTitle:  'Monitoring IPAL',
    topbarSub:    'Form Input Data Real-Time',
    historyTag:   'Monitoring IPAL',
    accentColor:  'var(--accent)',
  },
  'ac': {
    label:        'Teknisi AC',
    formSection:  'ac',
    navId:        'nav-ac',
    formId:       'form-ac',
    sectionId:    'section-ac',
    statLabel:    'Total Maintenance AC',
    statNormal:   'Perbaikan Berhasil',
    statAttention:'Gangguan Berlanjut',
    statToday:    'Laporan Hari Ini',
    welcomeDesc:  'Catat dan kelola laporan perbaikan AC hari ini.',
    badgeSVG:     `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="7" width="20" height="10" rx="3"/><path d="M6 21V7M18 21V7M12 21V7"/></svg>`,
    quickTitle:   'Input Laporan Maintenance',
    quickDesc:    'Maintenance AC',
    topbarTitle:  'Maintenance AC',
    topbarSub:    'Laporan Perbaikan Unit',
    historyTag:   'Maintenance AC',
    accentColor:  'var(--sky)',
  },
};

/* ── DUMMY USERS ─────────────────────────────────────────────── */
const USERS = [
  { nik: '1111', password: 'ipal123', nama: 'Saepul',  role: 'ipal', avatarLetter: 'S' },
  { nik: '2222', password: 'ac123',   nama: 'Nasikin', role: 'ac',   avatarLetter: 'N' },
];

/* ── STATE ───────────────────────────────────────────────────── */
let currentUser   = null;
let currentRole   = null;
let clockInterval = null;
let sessionStats  = { total: 0, normal: 0, attention: 0, today: 0, history: 0 };
let activityLog   = [];
let attentionLog  = [];
let attentionDate = '';

/* ── DOM HELPERS ─────────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);

/* ── THEME ───────────────────────────────────────────────────── */
const html = document.documentElement;

function initTheme() {
  const saved = localStorage.getItem('bumi-theme') || 'light';
  setTheme(saved);
}

function setTheme(theme) {
  html.setAttribute('data-theme', theme);
  localStorage.setItem('bumi-theme', theme);
  const sunLogin  = $('icon-sun-login');
  const moonLogin = $('icon-moon-login');
  if (sunLogin)  sunLogin.style.display  = theme === 'light' ? 'block' : 'none';
  if (moonLogin) moonLogin.style.display = theme === 'dark'  ? 'block' : 'none';
  const sunApp  = $('icon-sun');
  const moonApp = $('icon-moon');
  if (sunApp)  sunApp.style.display  = theme === 'light' ? 'block' : 'none';
  if (moonApp) moonApp.style.display = theme === 'dark'  ? 'block' : 'none';
}

/* ── CLOCK & DATE ────────────────────────────────────────────── */
function startClock() {
  if (clockInterval) clearInterval(clockInterval);
  updateClock();
  clockInterval = setInterval(updateClock, 1000);
}

function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const timeEl = $('topbar-time');
  if (timeEl) timeEl.textContent = `${hh}:${mm}:${ss}`;
  const dateEl = $('topbar-date');
  if (dateEl) {
    dateEl.textContent = now.toLocaleDateString('id-ID', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
  }
}

function getNowTimestamp() {
  return new Date().toLocaleString('id-ID', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).replace(/\//g, '-');
}

function getTodayDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getCurrentTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi,';
  if (h < 15) return 'Selamat siang,';
  if (h < 18) return 'Selamat sore,';
  return 'Selamat malam,';
}

/* ── SECTION ROUTER ──────────────────────────────────────────── */
function showFormSection(target) {
  if (currentUser && target !== 'dashboard' && target !== currentUser.role) {
    console.warn(`[RBAC] Akses ditolak: Role "${currentUser.role}" tidak dapat mengakses section "${target}"`);
    return;
  }
  document.querySelectorAll('.form-section').forEach(s => s.classList.remove('active-section'));
  $(`section-${target}`)?.classList.add('active-section');
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.remove('active');
    if (n.dataset.target === target) n.classList.add('active');
  });
}

function updateTopbarTitle(title, sub) {
  const titleEl = $('topbar-title');
  const subEl   = $('topbar-sub');
  if (titleEl) titleEl.textContent = title;
  if (subEl)   subEl.textContent   = sub;
}

/* ════════════════════════════════════════════════════════════════
   APP SHELL HTML TEMPLATE
   Dirender ke DOM HANYA setelah login berhasil.
════════════════════════════════════════════════════════════════ */
function getAppShellHTML() {
  return `
  <div id="page-app" class="page active">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-header">
        <div class="sidebar-logo">
          <div class="logo-mark logo-mark-sm">
            <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="20" cy="22" r="13" stroke="url(#sEarth)" stroke-width="1.8" fill="none"/>
              <ellipse cx="20" cy="22" rx="6.5" ry="13" stroke="url(#sEarth)" stroke-width="1.1" fill="none" opacity="0.4"/>
              <line x1="7" y1="22" x2="33" y2="22" stroke="url(#sEarth)" stroke-width="1.1" opacity="0.4"/>
              <rect x="28" y="26" width="16" height="16" rx="2.5" fill="url(#sBuild)"/>
              <rect x="31" y="20" width="4" height="8" rx="1.5" fill="url(#sBuild)"/>
              <rect x="37" y="22" width="4" height="6" rx="1.5" fill="url(#sBuild)"/>
              <rect x="30" y="29" width="3" height="3" rx="0.8" fill="white" opacity="0.7"/>
              <rect x="35" y="29" width="3" height="3" rx="0.8" fill="white" opacity="0.7"/>
              <rect x="34" y="34" width="4" height="8" rx="1" fill="white" opacity="0.55"/>
              <defs>
                <linearGradient id="sEarth" x1="7" y1="9" x2="33" y2="35"><stop offset="0%" stop-color="#93C5FD"/><stop offset="100%" stop-color="#2563EB"/></linearGradient>
                <linearGradient id="sBuild" x1="28" y1="20" x2="44" y2="42"><stop offset="0%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#1D4ED8"/></linearGradient>
              </defs>
            </svg>
          </div>
          <div>
            <span class="sidebar-brand">BUMI</span>
            <span class="sidebar-brand-sub">Maintenance Integrated</span>
          </div>
        </div>
        <button class="sidebar-close" id="sidebar-close">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sidebar-user">
        <div class="user-avatar" id="sidebar-avatar"></div>
        <div class="user-info">
          <span class="user-name" id="sidebar-name"></span>
          <span class="user-role" id="sidebar-role"></span>
        </div>
      </div>
      <nav class="sidebar-nav">
        <span class="nav-section-label">Menu Utama</span>
        <a href="#" class="nav-item" id="nav-dashboard" data-target="dashboard">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
          <span>Dashboard</span>
        </a>
        <a href="#" class="nav-item" id="nav-ipal" data-target="ipal">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
          <span>Monitoring IPAL</span>
        </a>
        <a href="#" class="nav-item" id="nav-ac" data-target="ac">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="10" rx="3"/><path d="M6 21V7M18 21V7M12 21V7"/></svg>
          <span>Maintenance AC</span>
        </a>
      </nav>
      <div class="sidebar-footer">
        <button class="btn-logout" id="logout-btn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span>Keluar</span>
        </button>
      </div>
    </aside>

    <div class="sidebar-overlay" id="sidebar-overlay"></div>

    <main class="main-content" id="main-content">
      <header class="topbar">
        <div class="topbar-left">
          <button class="menu-toggle" id="menu-toggle">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <div>
            <h1 class="topbar-title" id="topbar-title">Dashboard</h1>
            <p class="topbar-sub" id="topbar-sub">Selamat datang kembali</p>
          </div>
        </div>
        <div class="topbar-right">
          <div class="topbar-datetime">
            <span class="topbar-date" id="topbar-date"></span>
            <span class="topbar-time" id="topbar-time">--:--:--</span>
          </div>
          <button class="theme-toggle" id="theme-toggle" title="Ganti tema">
            <svg id="icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
            <svg id="icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display:none"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>
          </button>
          <div class="topbar-user">
            <div class="user-avatar user-avatar-sm" id="topbar-avatar"></div>
            <span class="topbar-username" id="topbar-name"></span>
          </div>
        </div>
      </header>

      <div class="content-body">

        <!-- DASHBOARD SECTION -->
        <section id="section-dashboard" class="form-section active-section">
          <div class="welcome-hero">
            <div class="welcome-hero-content">
              <p class="welcome-greeting" id="welcome-greeting">Selamat pagi,</p>
              <h2 class="welcome-name" id="welcome-name"></h2>
              <p class="welcome-desc" id="welcome-desc"></p>
            </div>
            <div class="welcome-hero-deco">
              <div class="deco-circle deco-c1"></div>
              <div class="deco-circle deco-c2"></div>
              <div class="deco-badge" id="welcome-badge"></div>
            </div>
          </div>

          <div class="stats-grid stats-grid-3">
            <div class="stat-card">
              <div class="stat-icon stat-blue"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg></div>
              <div class="stat-info">
                <span class="stat-label" id="stat-label-total">Total Monitoring</span>
                <span class="stat-value" id="stat-total">0</span>
                <span class="stat-sub">Sesi ini</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-icon stat-teal"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
              <div class="stat-info">
                <span class="stat-label">History Monitoring</span>
                <span class="stat-value" id="stat-history">0</span>
                <span class="stat-sub">Total entri tercatat</span>
              </div>
            </div>
            <div class="stat-card stat-card-warning">
              <div class="stat-icon stat-orange"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></div>
              <div class="stat-info">
                <span class="stat-label" id="stat-label-attention">Perlu Perhatian</span>
                <span class="stat-value" id="stat-attention">0</span>
                <span class="stat-sub">Parameter melebihi batas</span>
              </div>
            </div>
          </div>

          <div class="dashboard-grid-simple">
            <div class="dash-card">
              <div class="dash-card-header"><h3>Aksi Cepat</h3></div>
              <div class="quick-actions">
                <button class="quick-action-btn" id="qa-ipal">
                  <div class="qa-icon qa-blue"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg></div>
                  <div class="qa-text"><span class="qa-title">Input Data Baru</span><span class="qa-desc">Monitoring IPAL</span></div>
                  <svg class="qa-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
                <button class="quick-action-btn" id="qa-ac">
                  <div class="qa-icon qa-sky"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg></div>
                  <div class="qa-text"><span class="qa-title">Input Maintenance AC</span><span class="qa-desc">Laporan perbaikan</span></div>
                  <svg class="qa-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
                <button class="quick-action-btn" id="qa-history">
                  <div class="qa-icon qa-teal"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
                  <div class="qa-text"><span class="qa-title">Lihat Riwayat</span><span class="qa-desc">Data yang sudah tersimpan</span></div>
                  <svg class="qa-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              </div>
            </div>

            <div class="dash-card dash-card-attention">
              <div class="dash-card-header">
                <h3>Perlu Perhatian</h3>
                <span class="dash-badge dash-badge-warning" id="attention-count-badge" style="display:none">0</span>
              </div>
              <div class="attention-list" id="attention-list">
                <div class="attention-empty">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                  <p>Semua parameter dalam batas normal</p>
                  <span>Warning akan muncul jika ada nilai melebihi batas aman</span>
                </div>
              </div>
            </div>

            <div class="dash-card">
              <div class="dash-card-header"><h3 id="history-title">Aktivitas Terbaru</h3></div>
              <div class="activity-list" id="activity-list">
                <div class="activity-empty">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg>
                  <p>Belum ada aktivitas</p>
                  <span>Data akan muncul setelah input pertama</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- IPAL FORM -->
        <section id="section-ipal" class="form-section">
          <div class="section-header"><div><h2 class="section-title">Monitoring IPAL</h2><p class="section-sub">Form Input Data Real-Time</p></div></div>
          <form id="form-ipal" novalidate>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-blue"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div><div><h3 class="card-title">Informasi Monitoring</h3><p class="card-subtitle">Tanggal, waktu, dan timestamp otomatis</p></div></div>
              <div class="form-grid form-grid-3">
                <div class="form-group"><label class="form-label required">Tanggal Monitoring</label><input type="date" id="ipal-tanggal" class="form-input" required /><span class="field-error" id="err-ipal-tanggal"></span></div>
                <div class="form-group"><label class="form-label required">Waktu Monitoring</label><input type="time" id="ipal-waktu" class="form-input" step="1" required /><span class="field-error" id="err-ipal-waktu"></span></div>
                <div class="form-group"><label class="form-label">Timestamp Sistem</label><input type="text" id="ipal-timestamp" class="form-input input-readonly" readonly /></div>
              </div>
            </div>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-sky"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M5 12l4-4M5 12l4 4"/></svg></div><div><h3 class="card-title">A. Data Inlet</h3><p class="card-subtitle">Nilai dan debit aliran inlet</p></div></div>
              <div class="form-grid form-grid-2">
                <div class="form-group"><label class="form-label required">Nilai Flowmeter Inlet</label><input type="number" id="ipal-inlet-flow" class="form-input" placeholder="0.00" step="0.01" required /><span class="field-error" id="err-ipal-inlet-flow"></span></div>
                <div class="form-group"><label class="form-label required">Debit Aliran Inlet (m³)</label><div class="input-wrapper"><input type="number" id="ipal-inlet-debit" class="form-input" placeholder="0.00" step="0.01" required /><span class="input-suffix">m³</span></div><span class="field-error" id="err-ipal-inlet-debit"></span></div>
              </div>
            </div>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-teal"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M19 12l-4 4M19 12l-4-4"/></svg></div><div><h3 class="card-title">B. Data Outlet</h3><p class="card-subtitle">Nilai dan debit aliran outlet</p></div></div>
              <div class="form-grid form-grid-2">
                <div class="form-group"><label class="form-label required">Nilai Flowmeter Outlet</label><input type="number" id="ipal-outlet-flow" class="form-input" placeholder="0.00" step="0.01" required /><span class="field-error" id="err-ipal-outlet-flow"></span></div>
                <div class="form-group"><label class="form-label required">Debit Aliran Outlet (m³)</label><div class="input-wrapper"><input type="number" id="ipal-outlet-debit" class="form-input" placeholder="0.00" step="0.01" required /><span class="input-suffix">m³</span></div><span class="field-error" id="err-ipal-outlet-debit"></span></div>
              </div>
            </div>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-indigo"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/></svg></div><div><h3 class="card-title">C. Data RAS</h3><p class="card-subtitle">Return Activated Sludge</p></div></div>
              <div class="form-grid form-grid-2">
                <div class="form-group"><label class="form-label required">Nilai Flowmeter RAS</label><input type="number" id="ipal-ras-flow" class="form-input" placeholder="0.00" step="0.01" required /><span class="field-error" id="err-ipal-ras-flow"></span></div>
                <div class="form-group"><label class="form-label required">Debit Aliran RAS (m³)</label><div class="input-wrapper"><input type="number" id="ipal-ras-debit" class="form-input" placeholder="0.00" step="0.01" required /><span class="input-suffix">m³</span></div><span class="field-error" id="err-ipal-ras-debit"></span></div>
              </div>
            </div>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-blue"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 4v6h6"/><path d="M3.51 9a9 9 0 105.06-3.55"/></svg></div><div><h3 class="card-title">D. Data Recycle</h3><p class="card-subtitle">Aliran recycle</p></div></div>
              <div class="form-grid form-grid-2">
                <div class="form-group"><label class="form-label required">Nilai Flowmeter Recycle</label><input type="number" id="ipal-rec-flow" class="form-input" placeholder="0.00" step="0.01" required /><span class="field-error" id="err-ipal-rec-flow"></span></div>
                <div class="form-group"><label class="form-label required">Debit Aliran Recycle (m³)</label><div class="input-wrapper"><input type="number" id="ipal-rec-debit" class="form-input" placeholder="0.00" step="0.01" required /><span class="input-suffix">m³</span></div><span class="field-error" id="err-ipal-rec-debit"></span></div>
              </div>
            </div>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-sky"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg></div><div><h3 class="card-title">E. Parameter Air Limbah</h3><p class="card-subtitle">pH, suhu, dan SVI30 setiap zona</p></div></div>
              <div class="param-section"><div class="param-label">Ekualisasi 2</div>
                <div class="form-grid form-grid-2">
                  <div class="form-group"><label class="form-label required">Nilai pH Ekualisasi 2</label><input type="number" id="ipal-eq2-ph" class="form-input" placeholder="7.0" step="0.1" min="0" max="14" required /><span class="field-error" id="err-ipal-eq2-ph"></span></div>
                  <div class="form-group"><label class="form-label required">Suhu Ekualisasi 2 (°C)</label><div class="input-wrapper"><input type="number" id="ipal-eq2-suhu" class="form-input" placeholder="0.0" step="0.1" required /><span class="input-suffix">°C</span></div><span class="field-error" id="err-ipal-eq2-suhu"></span></div>
                </div>
              </div>
              <div class="param-section"><div class="param-label">Aerasi 1</div>
                <div class="form-grid form-grid-2">
                  <div class="form-group"><label class="form-label required">Nilai pH Aerasi 1</label><input type="number" id="ipal-aer1-ph" class="form-input" placeholder="7.0" step="0.1" min="0" max="14" required /><span class="field-error" id="err-ipal-aer1-ph"></span></div>
                  <div class="form-group"><label class="form-label required">SVI30 Aerasi 1</label><div class="input-wrapper"><input type="number" id="ipal-aer1-svi" class="form-input" placeholder="0" step="0.1" min="0" required /><span class="input-suffix">mL/g</span></div><span class="field-error" id="err-ipal-aer1-svi"></span></div>
                </div>
              </div>
              <div class="param-section"><div class="param-label">Aerasi 2</div>
                <div class="form-grid form-grid-2">
                  <div class="form-group"><label class="form-label required">Nilai pH Aerasi 2</label><input type="number" id="ipal-aer2-ph" class="form-input" placeholder="7.0" step="0.1" min="0" max="14" required /><span class="field-error" id="err-ipal-aer2-ph"></span></div>
                  <div class="form-group"><label class="form-label required">SVI30 Aerasi 2</label><div class="input-wrapper"><input type="number" id="ipal-aer2-svi" class="form-input" placeholder="0" step="0.1" min="0" required /><span class="input-suffix">mL/g</span></div><span class="field-error" id="err-ipal-aer2-svi"></span></div>
                </div>
              </div>
              <div class="param-section"><div class="param-label">Aerasi 4</div>
                <div class="form-grid form-grid-2">
                  <div class="form-group"><label class="form-label required">Nilai pH Aerasi 4</label><input type="number" id="ipal-aer4-ph" class="form-input" placeholder="7.0" step="0.1" min="0" max="14" required /><span class="field-error" id="err-ipal-aer4-ph"></span></div>
                  <div class="form-group"><label class="form-label required">SVI30 Aerasi 4</label><div class="input-wrapper"><input type="number" id="ipal-aer4-svi" class="form-input" placeholder="0" step="0.1" min="0" required /><span class="input-suffix">mL/g</span></div><span class="field-error" id="err-ipal-aer4-svi"></span></div>
                </div>
              </div>
              <div class="param-section param-section-last"><div class="param-label">F. Tambahan Keterangan</div>
                <div class="form-group">
                  <label class="form-label">Keterangan Tambahan <span class="label-optional">(opsional)</span></label>
                  <textarea id="ipal-keterangan" class="form-textarea" rows="3" placeholder="Contoh: pipa aerasi rusak, blower bocor, indikator error, dll..."></textarea>
                  <span class="field-error" id="err-ipal-keterangan"></span>
                </div>
              </div>
              <div class="param-section"><div class="param-label">Upload Foto SVI 30</div>
                <div class="form-group"><label class="form-label required">Upload Foto SVI 30</label>
                  <div class="upload-area" id="ipal-svi-upload-area">
                    <input type="file" id="ipal-foto-svi" accept="image/*" class="upload-input" required />
                    <div class="upload-placeholder"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><p>Klik atau seret foto SVI 30</p><span>PNG, JPG — Maks. 5MB</span></div>
                    <div class="upload-preview" id="ipal-svi-preview" style="display:none"><img id="ipal-svi-img" src="" alt="Preview SVI" /><button type="button" class="upload-remove" id="ipal-svi-remove">✕ Hapus</button></div>
                  </div>
                  <span class="field-error" id="err-ipal-foto-svi"></span>
                </div>
              </div>
            </div>
            <div class="form-actions">
              <button type="button" class="btn-secondary" id="ipal-reset-btn">Reset Form</button>
              <button type="submit" class="btn-primary" id="ipal-submit-btn">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 20-7z"/></svg>
                <span class="btn-text">Kirim Data Monitoring</span>
                <span class="btn-loader" style="display:none"><span class="spinner"></span></span>
              </button>
            </div>
          </form>
        </section>

        <!-- AC FORM -->
        <section id="section-ac" class="form-section">
          <div class="section-header"><div><h2 class="section-title">Maintenance AC</h2><p class="section-sub">Laporan Perbaikan Unit AC</p></div></div>
          <form id="form-ac" novalidate>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-blue"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div><div><h3 class="card-title">Informasi Maintenance</h3><p class="card-subtitle">Tanggal dan waktu laporan</p></div></div>
              <div class="form-grid form-grid-3">
                <div class="form-group"><label class="form-label required">Tanggal</label><input type="date" id="ac-tanggal" class="form-input" required /><span class="field-error" id="err-ac-tanggal"></span></div>
                <div class="form-group"><label class="form-label required">Waktu</label><input type="time" id="ac-waktu" class="form-input" step="1" required /><span class="field-error" id="err-ac-waktu"></span></div>
                <div class="form-group"><label class="form-label">Timestamp</label><input type="text" id="ac-timestamp" class="form-input input-readonly" readonly /></div>
              </div>
            </div>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-sky"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="10" rx="3"/><path d="M6 21V7M18 21V7M12 21V7"/></svg></div><div><h3 class="card-title">Data Unit AC</h3><p class="card-subtitle">Unit dan jenis gangguan</p></div></div>
              <div class="form-grid form-grid-2">
                <div class="form-group"><label class="form-label required">Unit AC</label><div class="select-wrapper"><select id="ac-unit" class="form-select" required><option value="">— Pilih Unit AC —</option></select><svg class="select-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg></div><span class="field-error" id="err-ac-unit"></span></div>
                <div class="form-group"><label class="form-label required">Jenis Gangguan</label><div class="select-wrapper"><select id="ac-gangguan" class="form-select" required><option value="">— Pilih Gangguan —</option><option>AC tidak dingin / kurang dingin</option><option>AC mengeluarkan air / bocor</option><option>AC tidak mau hidup / mati total</option><option>AC berisik / mengeluarkan suara aneh</option><option>Remote AC tidak berfungsi</option><option>AC mengeluarkan bau tidak sedap</option><option>AC sering trip / mati sendiri</option><option>Lampu indikator berkedip atau error code</option><option>Lainnya</option></select><svg class="select-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg></div><span class="field-error" id="err-ac-gangguan"></span></div>
                <div class="form-group"><label class="form-label required">Waktu Mulai Kerusakan</label><input type="time" id="ac-waktu-rusak" class="form-input" step="1" required /><span class="field-error" id="err-ac-waktu-rusak"></span></div>
              </div>
            </div>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-indigo"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg></div><div><h3 class="card-title">Dokumentasi Kerusakan</h3><p class="card-subtitle">Foto dan deskripsi kondisi kerusakan</p></div></div>
              <div class="form-grid form-grid-1">
                <div class="form-group"><label class="form-label required">Upload Dokumentasi Kerusakan</label>
                  <div class="upload-area" id="ac-rusak-upload-area">
                    <input type="file" id="ac-foto-rusak" accept="image/*" class="upload-input" required />
                    <div class="upload-placeholder"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><p>Klik atau seret foto kondisi kerusakan</p><span>PNG, JPG, JPEG — Maks. 5MB</span></div>
                    <div class="upload-preview" id="ac-rusak-preview" style="display:none"><img id="ac-rusak-img" src="" alt="Preview Kerusakan" /><button type="button" class="upload-remove" id="ac-rusak-remove">✕ Hapus</button></div>
                  </div>
                  <span class="field-error" id="err-ac-foto-rusak"></span>
                </div>
                <div class="form-group"><label class="form-label required">Deskripsi Penyebab / Gejala Kerusakan</label><textarea id="ac-deskripsi-rusak" class="form-textarea" rows="3" placeholder="Jelaskan gejala dan penyebab kerusakan secara detail..." required></textarea><span class="field-error" id="err-ac-deskripsi-rusak"></span></div>
              </div>
            </div>
            <div class="form-card glass-card">
              <div class="card-header"><div class="card-icon card-icon-sky"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg></div><div><h3 class="card-title">Tindakan Perbaikan</h3><p class="card-subtitle">Langkah dan hasil perbaikan</p></div></div>
              <div class="form-grid form-grid-1">
                <div class="form-group"><label class="form-label required">Tindakan Perbaikan</label><div class="select-wrapper"><select id="ac-tindakan" class="form-select" required><option value="">— Pilih Tindakan Perbaikan —</option><option>Pengisian Freon dan Pembersihan Evaporator</option><option>Pembersihan Saluran Drainase AC</option><option>Perbaikan Sistem Kelistrikan atau Penggantian Fuse</option><option>Pengencangan Baut dan Pemeriksaan Kipas Blower</option><option>Penggantian Baterai atau Remote AC</option><option>Pencucian AC dan Pembersihan Filter Udara</option><option>Reset Sistem dan Pemeriksaan Kode Error</option><option>Perbaikan Korsleting atau Pemeriksaan Kompresor</option><option>Lainnya</option></select><svg class="select-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg></div><span class="field-error" id="err-ac-tindakan"></span></div>
                <div class="form-group"><label class="form-label required">Deskripsi Perbaikan</label><textarea id="ac-deskripsi-perbaikan" class="form-textarea" rows="3" placeholder="Jelaskan langkah-langkah perbaikan yang dilakukan..." required></textarea><span class="field-error" id="err-ac-deskripsi-perbaikan"></span></div>
                <div class="form-group"><label class="form-label required">Upload Dokumentasi Setelah Perbaikan</label>
                  <div class="upload-area" id="ac-fix-upload-area">
                    <input type="file" id="ac-foto-fix" accept="image/*" class="upload-input" required />
                    <div class="upload-placeholder"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><p>Klik atau seret foto kondisi setelah perbaikan</p><span>PNG, JPG, JPEG — Maks. 5MB</span></div>
                    <div class="upload-preview" id="ac-fix-preview" style="display:none"><img id="ac-fix-img" src="" alt="Preview Setelah Perbaikan" /><button type="button" class="upload-remove" id="ac-fix-remove">✕ Hapus</button></div>
                  </div>
                  <span class="field-error" id="err-ac-foto-fix"></span>
                </div>
                <div class="form-group"><label class="form-label required">Apakah gangguan kembali terjadi setelah 15 menit pengamatan?</label>
                  <div class="radio-group">
                    <label class="radio-card"><input type="radio" name="ac-kambuh" value="Ya" id="ac-kambuh-ya" /><span class="radio-box"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg></span><span class="radio-label">Ya, gangguan kembali</span></label>
                    <label class="radio-card"><input type="radio" name="ac-kambuh" value="Tidak" id="ac-kambuh-tidak" /><span class="radio-box"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg></span><span class="radio-label">Tidak, perbaikan berhasil</span></label>
                  </div>
                  <span class="field-error" id="err-ac-kambuh"></span>
                </div>
              </div>
            </div>
            <div class="form-actions">
              <button type="button" class="btn-secondary" id="ac-reset-btn">Reset Form</button>
              <button type="submit" class="btn-primary" id="ac-submit-btn">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 20-7z"/></svg>
                <span class="btn-text">Kirim Laporan Maintenance</span>
                <span class="btn-loader" style="display:none"><span class="spinner"></span></span>
              </button>
            </div>
          </form>
        </section>

      </div><!-- end content-body -->
    </main>
  </div><!-- end page-app -->
  `;
}

/* ════════════════════════════════════════════════════════════════
   BUILD & DESTROY APP SHELL
════════════════════════════════════════════════════════════════ */
function buildAppShell() {
  const root = $('app-root');
  if (!root) return;
  root.innerHTML = getAppShellHTML();

  const loginPage = $('page-login');
  if (loginPage) {
    loginPage.style.display = 'none';
    loginPage.classList.remove('active');
  }

  // Sinkronkan tema
  setTheme(html.getAttribute('data-theme') || 'light');

  // Attach semua event listeners
  attachAppEventListeners();
}

function destroyAppShell() {
  if (clockInterval) clearInterval(clockInterval);
  clockInterval = null;

  const root = $('app-root');
  if (root) root.innerHTML = '';

  const loginPage = $('page-login');
  if (loginPage) {
    loginPage.style.display = '';
    loginPage.classList.add('active');
  }

  const nikInput  = $('nik');
  const passInput = $('password');
  if (nikInput)  nikInput.value  = '';
  if (passInput) passInput.value = '';
  const loginError = $('login-error');
  if (loginError) loginError.textContent = '';
}

/* ════════════════════════════════════════════════════════════════
   APP EVENT LISTENERS
════════════════════════════════════════════════════════════════ */
function attachAppEventListeners() {
  $('theme-toggle')?.addEventListener('click', () => {
    setTheme(html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  document.querySelectorAll('.nav-item[data-target]').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      if (item.classList.contains('disabled') || item.classList.contains('nav-hidden')) return;
      const target = item.dataset.target;
      if (currentUser && target !== 'dashboard' && target !== currentUser.role) return;
      showFormSection(target);
      if (target === 'dashboard') updateTopbarTitle('Dashboard', 'Selamat datang kembali');
      else if (currentRole) updateTopbarTitle(currentRole.topbarTitle, currentRole.topbarSub);
      closeSidebar();
    });
  });

  $('qa-ipal')?.addEventListener('click', () => {
    if (currentUser?.role === 'ipal') { showFormSection('ipal'); updateTopbarTitle(currentRole.topbarTitle, currentRole.topbarSub); closeSidebar(); }
  });
  $('qa-ac')?.addEventListener('click', () => {
    if (currentUser?.role === 'ac') { showFormSection('ac'); updateTopbarTitle(currentRole.topbarTitle, currentRole.topbarSub); closeSidebar(); }
  });
  $('qa-history')?.addEventListener('click', () => {
    showNotification('success', 'Segera Hadir', 'Fitur riwayat akan tersedia pada update berikutnya.');
  });

  $('menu-toggle')?.addEventListener('click', () => { $('sidebar')?.classList.toggle('open'); $('sidebar-overlay')?.classList.toggle('visible'); });
  $('sidebar-close')?.addEventListener('click', closeSidebar);
  $('sidebar-overlay')?.addEventListener('click', closeSidebar);

  $('logout-btn')?.addEventListener('click', () => {
    if (!confirm('Yakin ingin keluar dari sistem?')) return;
    currentUser = null; currentRole = null;
    sessionStats = { total: 0, normal: 0, attention: 0, today: 0, history: 0 };
    activityLog  = [];
    attentionLog = [];
    attentionDate = '';
    destroyAppShell();
  });

  $('ipal-reset-btn')?.addEventListener('click', () => {
    if (!confirm('Reset semua data form IPAL?')) return;
    $('form-ipal').reset(); setAutoTimestamps(); clearAllErrors('form-ipal');
    const preview = $('ipal-svi-preview');
    const ph = document.querySelector('#ipal-svi-upload-area .upload-placeholder');
    if (preview) preview.style.display = 'none';
    if (ph) ph.style.display = 'flex';
  });

  $('ac-reset-btn')?.addEventListener('click', () => {
    if (!confirm('Reset semua data form Maintenance AC?')) return;
    $('form-ac').reset(); populateACDropdown(); setAutoTimestamps(); clearAllErrors('form-ac');
    ['ac-rusak', 'ac-fix'].forEach(prefix => {
      const preview = $(`${prefix}-preview`);
      const ph = document.querySelector(`#${prefix}-upload-area .upload-placeholder`);
      if (preview) preview.style.display = 'none';
      if (ph) ph.style.display = 'flex';
    });
  });

  initUpload('ipal-foto-svi', 'ipal-svi-preview', 'ipal-svi-img', 'ipal-svi-remove', 'ipal-svi-upload-area');
  initUpload('ac-foto-rusak', 'ac-rusak-preview', 'ac-rusak-img', 'ac-rusak-remove', 'ac-rusak-upload-area');
  initUpload('ac-foto-fix',   'ac-fix-preview',   'ac-fix-img',   'ac-fix-remove',   'ac-fix-upload-area');

  $('form-ipal')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentUser || currentUser.role !== 'ipal') { showNotification('error', 'Akses Ditolak', 'Anda tidak memiliki akses ke form ini.'); return; }
    let ok = true;
    ok &= validateField($('ipal-tanggal'),     'err-ipal-tanggal',     'Tanggal wajib diisi.');
    ok &= validateField($('ipal-waktu'),       'err-ipal-waktu',       'Waktu wajib diisi.');
    ok &= validateField($('ipal-inlet-flow'),  'err-ipal-inlet-flow',  'Nilai flowmeter inlet wajib diisi.');
    ok &= validateField($('ipal-inlet-debit'), 'err-ipal-inlet-debit', 'Debit inlet wajib diisi.');
    ok &= validateField($('ipal-outlet-flow'), 'err-ipal-outlet-flow', 'Nilai flowmeter outlet wajib diisi.');
    ok &= validateField($('ipal-outlet-debit'),'err-ipal-outlet-debit','Debit outlet wajib diisi.');
    ok &= validateField($('ipal-ras-flow'),    'err-ipal-ras-flow',    'Nilai flowmeter RAS wajib diisi.');
    ok &= validateField($('ipal-ras-debit'),   'err-ipal-ras-debit',   'Debit RAS wajib diisi.');
    ok &= validateField($('ipal-rec-flow'),    'err-ipal-rec-flow',    'Nilai flowmeter recycle wajib diisi.');
    ok &= validateField($('ipal-rec-debit'),   'err-ipal-rec-debit',   'Debit recycle wajib diisi.');
    ok &= validateField($('ipal-eq2-ph'),      'err-ipal-eq2-ph',      'pH Ekualisasi 2 wajib diisi.');
    ok &= validateField($('ipal-eq2-suhu'),    'err-ipal-eq2-suhu',    'Suhu Ekualisasi 2 wajib diisi.');
    ok &= validateField($('ipal-aer1-ph'),     'err-ipal-aer1-ph',     'pH Aerasi 1 wajib diisi.');
    ok &= validateField($('ipal-aer1-svi'),    'err-ipal-aer1-svi',    'SVI30 Aerasi 1 wajib diisi.');
    ok &= validateField($('ipal-aer2-ph'),     'err-ipal-aer2-ph',     'pH Aerasi 2 wajib diisi.');
    ok &= validateField($('ipal-aer2-svi'),    'err-ipal-aer2-svi',    'SVI30 Aerasi 2 wajib diisi.');
    ok &= validateField($('ipal-aer4-ph'),     'err-ipal-aer4-ph',     'pH Aerasi 4 wajib diisi.');
    ok &= validateField($('ipal-aer4-svi'),    'err-ipal-aer4-svi',    'SVI30 Aerasi 4 wajib diisi.');
    ok &= validateFile($('ipal-foto-svi'),     'err-ipal-foto-svi',    'Foto SVI 30 wajib diunggah.');
    if (!ok) { scrollToFirstError(); return; }

    const submitBtn = $('ipal-submit-btn');
    setButtonLoading(submitBtn, true);
    const sviFile = $('ipal-foto-svi').files[0];
    const sviB64  = await fileToBase64(sviFile);
    const payload = {
      formType: 'IPAL', namaTeknisi: currentUser.nama, nikTeknisi: currentUser.nik,
      tanggal: $('ipal-tanggal').value, waktu: $('ipal-waktu').value, timestamp: getNowTimestamp(),
      inletFlow: $('ipal-inlet-flow').value, inletDebit: $('ipal-inlet-debit').value,
      outletFlow: $('ipal-outlet-flow').value, outletDebit: $('ipal-outlet-debit').value,
      rasFlow: $('ipal-ras-flow').value, rasDebit: $('ipal-ras-debit').value,
      recycleFlow: $('ipal-rec-flow').value, recycleDebit: $('ipal-rec-debit').value,
      eq2Ph: $('ipal-eq2-ph').value, eq2Suhu: $('ipal-eq2-suhu').value,
      aer1Ph: $('ipal-aer1-ph').value, aer1Svi: $('ipal-aer1-svi').value,
      aer2Ph: $('ipal-aer2-ph').value, aer2Svi: $('ipal-aer2-svi').value,
      aer4Ph: $('ipal-aer4-ph').value, aer4Svi: $('ipal-aer4-svi').value,
      keterangan: $('ipal-keterangan')?.value?.trim() || '',
      fotoSvi:     sviB64 || '',
      namaFotoSvi: sviFile ? sviFile.name : '',
      mimeTypeSvi: sviFile ? sviFile.type : '',
    };
    try {
      await submitToGAS(payload);
      setButtonLoading(submitBtn, false);
      showNotification('success', 'Data Berhasil Dikirim!', 'Data monitoring IPAL telah masuk ke Google Spreadsheet.');
      sessionStats.total++; sessionStats.today++;
      sessionStats.history = (sessionStats.history || 0) + 1;

      // Threshold check
      const thresholds = [
        { label: 'pH Ekualisasi 2',   value: parseFloat($('ipal-eq2-ph').value),    max: 7,    unit: '' },
        { label: 'Suhu Ekualisasi 2', value: parseFloat($('ipal-eq2-suhu').value),  max: 32.5, unit: '°C' },
        { label: 'Debit Inlet',       value: parseFloat($('ipal-inlet-debit').value), max: 150, unit: 'm³' },
        { label: 'Debit Outlet',      value: parseFloat($('ipal-outlet-debit').value), max: 150, unit: 'm³' },
        { label: 'pH Aerasi 1',       value: parseFloat($('ipal-aer1-ph').value),   max: 7,    unit: '' },
        { label: 'SVI30 Aerasi 1',    value: parseFloat($('ipal-aer1-svi').value),  max: 50,   unit: ' mL/g' },
        { label: 'pH Aerasi 2',       value: parseFloat($('ipal-aer2-ph').value),   max: 7,    unit: '' },
        { label: 'SVI30 Aerasi 2',    value: parseFloat($('ipal-aer2-svi').value),  max: 50,   unit: ' mL/g' },
        { label: 'pH Aerasi 4',       value: parseFloat($('ipal-aer4-ph').value),   max: 7,    unit: '' },
        { label: 'SVI30 Aerasi 4',    value: parseFloat($('ipal-aer4-svi').value),  max: 50,   unit: ' mL/g' },
      ];
      const exceeded = thresholds.filter(t => !isNaN(t.value) && t.value > t.max);
      if (exceeded.length > 0) {
        sessionStats.attention = (sessionStats.attention || 0) + exceeded.length;
        addAttentionWarnings(exceeded);
      }

      updateStatsDisplay();
      addActivity(`Monitoring IPAL — ${currentUser.nama}`, new Date().toLocaleTimeString('id-ID'));
      $('form-ipal').reset(); setAutoTimestamps();
      const preview = $('ipal-svi-preview');
      const ph = document.querySelector('#ipal-svi-upload-area .upload-placeholder');
      if (preview) preview.style.display = 'none';
      if (ph) ph.style.display = 'flex';
      scrollToTop();
    } catch (err) {
      setButtonLoading(submitBtn, false);
      showNotification('error', 'Gagal Mengirim Data', err.message || 'Periksa koneksi internet.');
    }
  });

  $('form-ac')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentUser || currentUser.role !== 'ac') { showNotification('error', 'Akses Ditolak', 'Anda tidak memiliki akses ke form ini.'); return; }
    let ok = true;
    ok &= validateField($('ac-tanggal'),     'err-ac-tanggal',     'Tanggal wajib diisi.');
    ok &= validateField($('ac-waktu'),       'err-ac-waktu',       'Waktu wajib diisi.');
    ok &= validateSelect($('ac-unit'),       'err-ac-unit',        'Pilih unit AC.');
    ok &= validateSelect($('ac-gangguan'),   'err-ac-gangguan',    'Pilih jenis gangguan.');
    ok &= validateField($('ac-waktu-rusak'), 'err-ac-waktu-rusak', 'Waktu mulai kerusakan wajib diisi.');
    ok &= validateFile($('ac-foto-rusak'),   'err-ac-foto-rusak',  'Foto kerusakan wajib diunggah.');
    ok &= validateField($('ac-deskripsi-rusak'), 'err-ac-deskripsi-rusak', 'Deskripsi kerusakan wajib diisi.');
    ok &= validateSelect($('ac-tindakan'),   'err-ac-tindakan',    'Pilih tindakan perbaikan.');
    ok &= validateField($('ac-deskripsi-perbaikan'), 'err-ac-deskripsi-perbaikan', 'Deskripsi perbaikan wajib diisi.');
    ok &= validateFile($('ac-foto-fix'),     'err-ac-foto-fix',    'Foto setelah perbaikan wajib diunggah.');
    ok &= validateRadio('ac-kambuh', 'err-ac-kambuh', 'Pilih apakah gangguan kembali terjadi.');
    if (!ok) { scrollToFirstError(); return; }

    const submitBtn = $('ac-submit-btn');
    setButtonLoading(submitBtn, true);
    const fotoRusakFile = $('ac-foto-rusak').files[0];
    const fotoFixFile   = $('ac-foto-fix').files[0];
    const [fotoRusakB64, fotoFixB64] = await Promise.all([fileToBase64(fotoRusakFile), fileToBase64(fotoFixFile)]);
    const kambuhVal = document.querySelector('input[name="ac-kambuh"]:checked')?.value || '';
    const payload = {
      formType: 'AC', namaTeknisi: currentUser.nama, nikTeknisi: currentUser.nik,
      tanggal: $('ac-tanggal').value, waktu: $('ac-waktu').value, timestamp: getNowTimestamp(),
      unitAC: $('ac-unit').value, jenisGangguan: $('ac-gangguan').value, waktuMulaiRusak: $('ac-waktu-rusak').value,
      fotoRusak: fotoRusakB64 || '', namaFotoRusak: fotoRusakFile ? fotoRusakFile.name : '',
      deskripsiRusak: $('ac-deskripsi-rusak').value, tindakanPerbaikan: $('ac-tindakan').value,
      deskripsiPerbaikan: $('ac-deskripsi-perbaikan').value,
      fotoFix: fotoFixB64 || '', namaFotoFix: fotoFixFile ? fotoFixFile.name : '',
      gangguanKambuh: kambuhVal,
    };
    try {
      await submitToGAS(payload);
      setButtonLoading(submitBtn, false);
      showNotification('success', 'Laporan Berhasil Dikirim!', 'Laporan Maintenance AC telah tersimpan ke Google Spreadsheet.');
      sessionStats.total++;
      if (kambuhVal === 'Tidak') sessionStats.normal++; else sessionStats.attention++;
      sessionStats.today++;
      updateStatsDisplay();
      addActivity(`Maintenance AC — ${$('ac-unit').value.split('/')[0].trim()}`, new Date().toLocaleTimeString('id-ID'));
      $('form-ac').reset(); populateACDropdown(); setAutoTimestamps();
      ['ac-rusak', 'ac-fix'].forEach(prefix => {
        const preview = $(`${prefix}-preview`);
        const ph = document.querySelector(`#${prefix}-upload-area .upload-placeholder`);
        if (preview) preview.style.display = 'none';
        if (ph) ph.style.display = 'flex';
      });
      scrollToTop();
    } catch (err) {
      setButtonLoading(submitBtn, false);
      showNotification('error', 'Gagal Mengirim Laporan', err.message || 'Periksa koneksi internet.');
    }
  });
}

/* ── SIDEBAR MOBILE ─────────────────────────────────────────── */
function closeSidebar() {
  $('sidebar')?.classList.remove('open');
  $('sidebar-overlay')?.classList.remove('visible');
}

/* ════════════════════════════════════════════════════════════════
   DASHBOARD INIT
════════════════════════════════════════════════════════════════ */
function initDashboard(user) {
  const cfg = ROLE_CONFIG[user.role];

  $('sidebar-avatar').textContent   = user.avatarLetter;
  $('sidebar-name').textContent     = user.nama;
  $('sidebar-role').textContent     = cfg.label;
  $('topbar-avatar').textContent    = user.avatarLetter;
  $('topbar-name').textContent      = user.nama;
  $('welcome-name').textContent     = `${user.nama} 👋`;
  $('welcome-greeting').textContent = getGreeting();
  $('welcome-desc').innerHTML       = `Anda login sebagai <strong>${cfg.label}</strong>. ${cfg.welcomeDesc}`;

  const badge = $('welcome-badge');
  if (badge) badge.innerHTML = cfg.badgeSVG;

  const roleEl = $('sidebar-role');
  if (roleEl) { roleEl.className = 'user-role'; roleEl.classList.add(user.role === 'ipal' ? 'role-ipal' : 'role-ac'); }

  if ($('stat-label-total'))    $('stat-label-total').textContent    = cfg.statLabel;
  if ($('stat-label-normal'))   $('stat-label-normal').textContent   = cfg.statNormal;
  if ($('stat-label-attention'))$('stat-label-attention').textContent= cfg.statAttention;
  if ($('stat-label-today'))    $('stat-label-today').textContent    = cfg.statToday;

  applyRoleToQuickActions(user.role);
  applyRoleToNav(user.role);
  applyRoleToStatusList(user.role);

  const historyTitle = $('history-title');
  if (historyTitle) historyTitle.textContent = `Riwayat ${cfg.label}`;

  if (user.role === 'ac') populateACDropdown();

  sessionStats = { total: 0, normal: 0, attention: 0, today: 0, history: 0 };
  activityLog  = [];
  attentionLog = [];
  attentionDate = getTodayDate();
  updateStatsDisplay();
  renderActivity();
  renderAttention();

  startClock();
  setAutoTimestamps();
  showFormSection('dashboard');
  updateTopbarTitle('Dashboard', 'Selamat datang kembali');
}

function applyRoleToNav(role) {
  const navIpal = $('nav-ipal');
  const navAc   = $('nav-ac');
  if (role === 'ipal') {
    if (navIpal) { navIpal.style.display = 'flex'; navIpal.classList.remove('disabled', 'nav-hidden'); }
    if (navAc)   { navAc.style.display   = 'none'; navAc.classList.add('nav-hidden'); }
  } else {
    if (navAc)   { navAc.style.display   = 'flex'; navAc.classList.remove('disabled', 'nav-hidden'); }
    if (navIpal) { navIpal.style.display = 'none'; navIpal.classList.add('nav-hidden'); }
  }
}

function applyRoleToQuickActions(role) {
  const qaIpal = $('qa-ipal'), qaAc = $('qa-ac'), qaHistory = $('qa-history');
  const cfg = ROLE_CONFIG[role];
  if (role === 'ipal') {
    if (qaIpal) { qaIpal.style.display = 'flex'; const t = qaIpal.querySelector('.qa-title'); const d = qaIpal.querySelector('.qa-desc'); if(t) t.textContent = cfg.quickTitle; if(d) d.textContent = cfg.quickDesc; }
    if (qaAc) qaAc.style.display = 'none';
  } else {
    if (qaAc) { qaAc.style.display = 'flex'; const t = qaAc.querySelector('.qa-title'); const d = qaAc.querySelector('.qa-desc'); if(t) t.textContent = cfg.quickTitle; if(d) d.textContent = cfg.quickDesc; }
    if (qaIpal) qaIpal.style.display = 'none';
  }
  if (qaHistory) { qaHistory.style.display = 'flex'; const hd = qaHistory.querySelector('.qa-desc'); if(hd) hd.textContent = `Laporan ${cfg.label}`; }
}

function applyRoleToStatusList(role) {
  document.querySelectorAll('.status-item[data-role]').forEach(item => {
    const r = item.getAttribute('data-role');
    item.style.display = (r === 'all' || r === role) ? '' : 'none';
  });
}

/* ── STATS ─────────────────────────────────────────────────── */
function updateStatsDisplay() {
  if ($('stat-total'))     $('stat-total').textContent     = sessionStats.total;
  if ($('stat-history'))   $('stat-history').textContent   = sessionStats.history || 0;
  if ($('stat-attention')) $('stat-attention').textContent = sessionStats.attention || 0;
}

function addActivity(title, time) {
  activityLog.unshift({ title, time });
  if (activityLog.length > 8) activityLog.pop();
  renderActivity();
}

function renderActivity() {
  const list = $('activity-list');
  if (!list) return;
  if (activityLog.length === 0) {
    list.innerHTML = `<div class="activity-empty"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg><p>Belum ada aktivitas</p><span>Data akan muncul setelah input pertama</span></div>`;
    return;
  }
  list.innerHTML = activityLog.map(a => `<div class="activity-item"><div class="activity-dot"></div><div class="activity-content"><div class="activity-title">${a.title}</div><div class="activity-time">${a.time}</div></div></div>`).join('');
}

function checkAndResetAttentionDaily() {
  const today = getTodayDate();
  if (attentionDate && attentionDate !== today) {
    attentionLog  = [];
    attentionDate = today;
    sessionStats.attention = 0;
    updateStatsDisplay();
    renderAttention();
  }
}

function addAttentionWarnings(exceeded) {
  checkAndResetAttentionDaily();
  const ts = new Date().toLocaleTimeString('id-ID');
  exceeded.forEach(item => {
    attentionLog.unshift({
      label: item.label,
      value: item.value,
      unit:  item.unit,
      max:   item.max,
      time:  ts,
    });
  });
  if (attentionLog.length > 30) attentionLog = attentionLog.slice(0, 30);
  renderAttention();
  const badge = $('attention-count-badge');
  if (badge) { badge.textContent = attentionLog.length; badge.style.display = 'inline-flex'; }
}

function renderAttention() {
  const list = $('attention-list');
  if (!list) return;
  checkAndResetAttentionDaily();
  if (attentionLog.length === 0) {
    list.innerHTML = `<div class="attention-empty"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><p>Semua parameter dalam batas normal</p><span>Warning akan muncul jika ada nilai melebihi batas aman</span></div>`;
    const badge = $('attention-count-badge');
    if (badge) badge.style.display = 'none';
    return;
  }
  const badge = $('attention-count-badge');
  if (badge) { badge.textContent = attentionLog.length; badge.style.display = 'inline-flex'; }
  list.innerHTML = attentionLog.map(a => `
    <div class="attention-item">
      <div class="attention-item-icon">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      </div>
      <div class="attention-item-body">
        <div class="attention-item-label">${a.label}</div>
        <div class="attention-item-detail">
          <span class="attention-val">${a.value}${a.unit}</span>
          <span class="attention-sep">·</span>
          <span class="attention-limit">Batas: ${a.max}${a.unit}</span>
        </div>
      </div>
      <div class="attention-item-time">${a.time}</div>
    </div>
  `).join('');
}

/* ── AUTO TIMESTAMPS ─────────────────────────────────────────── */
function setAutoTimestamps() {
  const today = getTodayDate(), time = getCurrentTime(), ts = getNowTimestamp();
  [['ipal-tanggal', today], ['ipal-waktu', time], ['ipal-timestamp', ts],
   ['ac-tanggal', today],   ['ac-waktu',   time], ['ac-timestamp',   ts]].forEach(([id, val]) => {
    const el = $(id);
    if (el && !el.value) el.value = val;
    if (el && el.readOnly) el.value = val;
  });
}

/* ── AC DROPDOWN ─────────────────────────────────────────────── */
function populateACDropdown() {
  const sel = $('ac-unit');
  if (!sel) return;
  while (sel.options.length > 1) sel.remove(1);

  // [lokasi, kapasitas PK]
  const AC_UNITS = [
    ['Serbaguna GA',                     2    ],
    ['Serbaguna GA',                     2    ],
    ['R. CS',                            1    ],
    ['R. Olahraga',                      2    ],
    ['PPIC',                             2    ],
    ['PPIC',                             1    ],
    ['R. Meeting Puyer',                 2    ],
    ['R. Meeting Puyer',                 2    ],
    ['Office HRD',                       2    ],
    ['Office QS',                        5    ],
    ['Office QS',                        2    ],
    ['Instrumen',                        5    ],
    ['Instrumen',                        5    ],
    ['QC Analis',                        2    ],
    ['QC Analis',                        2    ],
    ['QC Analis',                        2    ],
    ['UPS',                              1    ],
    ['Supervisor QC dan Admin',          1    ],
    ['Supervisor QC dan Admin',          1    ],
    ['GA',                               5    ],
    ['R. Meeting Komix',                 5    ],
    ['R. Meeting Komix',                 2    ],
    ['R. Meeting Komix',                 2    ],
    ['Batch Record QA 1',                1    ],
    ['Batch Record QA 1',                1    ],
    ['Batch Record QA 1',                1    ],
    ['R. Alat QA',                       1.5  ],
    ['Manager QC',                       1    ],
    ['Arsip QC dan Bahan Kemas',         1    ],
    ['Arsip QC dan Bahan Kemas',         1    ],
    ['Packaging 3',                      1    ],
    ['Server',                           2    ],
    ['Server',                           1    ],
    ['Sparepart',                        1    ],
    ['R. PW 1',                          2.5  ],
    ['R. Repair',                        2.5  ],
    ['Workshop',                         1.5  ],
    ['Gudang Bahan Baku 2 (AC)',         2    ],
    ['Gudang Bahan Baku 1 (AC)',         2    ],
    ['Gudang Bahan Baku 1 (AC)',         1.5  ],
    ['GD Bahan Baku 4 (AC)',             2    ],
    ['GD Bahan Baku 4 (AC)',             1.5  ],
    ['Gudang Bahan Baku 3 (AC)',         2    ],
  ];

  // Hitung nomor urut per lokasi untuk membedakan unit ganda
  const locCount = {};
  AC_UNITS.forEach(([loc]) => { locCount[loc] = (locCount[loc] || 0) + 1; });
  const locSeen  = {};

  AC_UNITS.forEach(([loc, pk], idx) => {
    locSeen[loc] = (locSeen[loc] || 0) + 1;
    const num    = String(idx + 1).padStart(2, '0');
    const suffix = locCount[loc] > 1 ? ` — Unit ${locSeen[loc]}` : '';
    const label  = `AC ${num} (${loc} ${pk} PK${suffix})`;
    const opt    = document.createElement('option');
    opt.value    = label;
    opt.textContent = label;
    sel.appendChild(opt);
  });
}

/* ── UPLOAD PREVIEWS ─────────────────────────────────────────── */
function initUpload(inputId, previewId, imgId, removeId, areaId) {
  const input = $(inputId), preview = $(previewId), img = $(imgId), remove = $(removeId), area = $(areaId);
  if (!input) return;
  const placeholder = area?.querySelector('.upload-placeholder');
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { showNotification('error', 'File Terlalu Besar', 'Ukuran file maksimal 5MB.'); input.value = ''; return; }
    img.src = URL.createObjectURL(file);
    if (placeholder) placeholder.style.display = 'none';
    preview.style.display = 'flex';
  });
  remove?.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    input.value = ''; img.src = '';
    preview.style.display = 'none';
    if (placeholder) placeholder.style.display = 'flex';
  });
}

/* ── VALIDATION ──────────────────────────────────────────────── */
function validateField(el, errId, msg)  { if (!el || !el.value.trim()) { showFieldError(errId, msg); el?.classList.add('has-error'); return false; } clearFieldError(errId); el.classList.remove('has-error'); return true; }
function validateSelect(el, errId, msg) { if (!el || !el.value)        { showFieldError(errId, msg); el?.classList.add('has-error'); return false; } clearFieldError(errId); el.classList.remove('has-error'); return true; }
function validateFile(el, errId, msg)   { if (!el || !el.files || !el.files[0]) { showFieldError(errId, msg); return false; } clearFieldError(errId); return true; }
function validateRadio(name, errId, msg){ const c = document.querySelector(`input[name="${name}"]:checked`); if (!c) { showFieldError(errId, msg); return false; } clearFieldError(errId); return true; }
function showFieldError(id, msg) { const el = $(id); if (el) el.textContent = msg; }
function clearFieldError(id)     { const el = $(id); if (el) el.textContent = ''; }
function scrollToFirstError()    { document.querySelector('.has-error, .field-error:not(:empty)')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
function clearAllErrors(formId)  { const f = $(formId); f?.querySelectorAll('.field-error').forEach(e => e.textContent = ''); f?.querySelectorAll('.has-error').forEach(e => e.classList.remove('has-error')); }

/* ── GAS SUBMIT ──────────────────────────────────────────────── */
async function submitToGAS(payload) {
  if (!GAS_URL || GAS_URL.includes('YOUR_DEPLOYMENT_ID')) {
    console.log('[DEMO MODE] Payload yang akan dikirim ke GAS:', payload);
    await delay(1200);
    return { status: 'ok', mode: 'demo' };
  }
  const response = await fetch(GAS_URL, {
    method:  'POST',
    mode:    'no-cors',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(payload),
  });
  // no-cors returns opaque response — treated as success if no network error
  return { status: 'ok' };
}

/* ── NOTIFICATION ────────────────────────────────────────────── */
let notifTimeout = null;

function showNotification(type, title, desc) {
  const notif = $('notification');
  if (!notif) return;
  $('notif-title').textContent = title;
  $('notif-desc').textContent  = desc;
  const iconS = $('notif-icon-success'), iconE = $('notif-icon-error');
  if (type === 'success') { notif.classList.remove('error'); if(iconS) iconS.style.display='block'; if(iconE) iconE.style.display='none'; }
  else                    { notif.classList.add('error');    if(iconS) iconS.style.display='none';  if(iconE) iconE.style.display='block'; }
  notif.classList.add('show');
  if (notifTimeout) clearTimeout(notifTimeout);
  notifTimeout = setTimeout(hideNotification, 5000);
}

function hideNotification() { $('notification')?.classList.remove('show'); }

/* ── UTILITY ─────────────────────────────────────────────────── */
function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

function setButtonLoading(btn, loading) {
  if (!btn) return;
  const text = btn.querySelector('.btn-text'), loader = btn.querySelector('.btn-loader');
  btn.disabled = loading;
  if (text)   text.style.display   = loading ? 'none'        : 'inline';
  if (loader) loader.style.display = loading ? 'inline-flex' : 'none';
}

function scrollToTop() { $('main-content')?.scrollTo({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' }); }

async function fileToBase64(file) {
  if (!file) return '';
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

/* ════════════════════════════════════════════════════════════════
   INIT — Hanya setup login page. App shell tidak ada sama sekali.
════════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  initTheme();

  $('theme-toggle-login')?.addEventListener('click', () => {
    setTheme(html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  const passInput     = $('password');
  const togglePassBtn = $('toggle-pass');
  togglePassBtn?.addEventListener('click', () => {
    const isPass = passInput.type === 'password';
    passInput.type = isPass ? 'text' : 'password';
    $('eye-open').style.display   = isPass ? 'none'  : 'block';
    $('eye-closed').style.display = isPass ? 'block' : 'none';
  });

  $('nik')?.addEventListener('input', () => {
    $('nik-error').textContent   = '';
    $('login-error').textContent = '';
    $('nik').classList.remove('has-error');
  });
  passInput?.addEventListener('input', () => {
    $('pass-error').textContent  = '';
    $('login-error').textContent = '';
    passInput.classList.remove('has-error');
  });

  $('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nikInput = $('nik'), loginBtn = $('login-btn');
    const nik = nikInput.value.trim(), pass = passInput.value;
    let valid = true;

    if (!nik) { $('nik-error').textContent = 'NIK tidak boleh kosong.'; nikInput.classList.add('has-error'); valid = false; }
    if (!pass) { $('pass-error').textContent = 'Password tidak boleh kosong.'; passInput.classList.add('has-error'); valid = false; }
    if (!valid) return;

    setButtonLoading(loginBtn, true);
    await delay(700);

    const user = USERS.find(u => u.nik === nik && u.password === pass);

    if (!user) {
      setButtonLoading(loginBtn, false);
      $('login-error').textContent = 'NIK atau password salah. Silakan coba lagi.';
      nikInput.classList.add('has-error');
      passInput.classList.add('has-error');
      passInput.value = '';
      return;
    }

    currentUser = user;
    currentRole = ROLE_CONFIG[user.role];
    setButtonLoading(loginBtn, false);

    // ★ HANYA di sini app shell di-inject ke DOM
    buildAppShell();
    initDashboard(user);
  });

  $('notif-close')?.addEventListener('click', hideNotification);

  console.log('%cBUMI v4.0 — Clean Auth Separation Edition', 'color:#3B82F6;font-weight:800;font-size:14px;');
  console.log('%cApp shell hanya dirender setelah autentikasi berhasil.', 'color:#10B981;font-size:11px;');
  console.log('%cDemo: NIK 1111/ipal123 (IPAL) atau 2222/ac123 (AC)', 'color:#64748B;font-size:11px;');
});
