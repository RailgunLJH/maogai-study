/* ============================================================
   毛概复习站 — app logic (vanilla JS, no dependencies)
   ============================================================ */
(function () {
  'use strict';

  const D = window.MAO_DATA;
  const Q = D.questions;
  const QMAP = new Map(Q.map(q => [q.id, q]));
  const CH = D.chapters;
  const CHMAP = new Map(CH.map(c => [c.id, c]));
  const TYPE_META = D.typeMeta;
  const TYPE_ORDER = ['single', 'multi', 'judge', 'fill', 'short', 'essay'];
  const OBJECTIVE = new Set(['single', 'multi', 'judge', 'fill']);
  const SUBJECTIVE = new Set(['short', 'essay']);
  const CHAPTER_ORDER = CH.map(c => c.id);
  const LS_KEY = 'maogai-study-v1';
  const main = document.getElementById('main');
  const modalRoot = document.getElementById('modalRoot');
  const toastEl = document.getElementById('toast');

  /* ---------------- small helpers ---------------- */
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC_MAP[c]);
  const md = (s) => esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase();
  const normFill = (s) => String(s == null ? '' : s)
    .replace(/\s+/g, '')
    .replace(/[，。、；：！？,.;:!?''""“”‘’（）()《》〈〉【】\[\]]/g, '')
    .toLowerCase();
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const arraysEqual = (a, b) => {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    const x = a.slice().sort((m, n) => m - n);
    const y = b.slice().sort((m, n) => m - n);
    return x.every((v, i) => v === y[i]);
  };
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const pctText = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—');
  const fmtScore = (n) => {
    const v = Math.round((Number(n) || 0) * 10) / 10;
    return Number.isInteger(v) ? String(v) : v.toFixed(1);
  };
  const bar = (pct, cls = '') => {
    const v = clamp(Number(pct) || 0, 0, 100);
    return `<div class="progress ${cls}"><i style="width:${v}%"></i></div>`;
  };
  const stars = (n) => '★'.repeat(clamp(n, 0, 3)) + '☆'.repeat(3 - clamp(n, 0, 3));
  const typeLabel = (t) => (TYPE_META[t] ? TYPE_META[t].label : t);
  const typeShort = (t) => (TYPE_META[t] ? TYPE_META[t].short : t);
  const typeIcon = (t) => (TYPE_META[t] ? TYPE_META[t].icon : '');
  const pointOf = (t) => (TYPE_META[t] ? TYPE_META[t].points : 1);
  const chapterLabel = (id) => (CHMAP.get(id) ? CHMAP.get(id).label : id);
  const chapterFull = (id) => {
    const c = CHMAP.get(id);
    return c ? `${c.label} ${c.title}` : id;
  };
  const typeChip = (t) => {
    const cls = { single: 'chip-blue', multi: 'chip-purple', judge: 'chip-amber', fill: 'chip-green', short: 'chip-red', essay: 'chip-red' }[t] || 'chip-gray';
    return `<span class="chip ${cls}">${typeIcon(t)} ${esc(typeShort(t))}</span>`;
  };
  const sourceChip = (q) => (q.source ? `<span class="chip chip-gray">${esc(q.source)}</span>` : '');

  /* ---------------- user data ---------------- */
  function defaultUser() {
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    return {
      version: 1,
      progress: {},
      wrong: {},
      fav: {},
      knowledge: {},
      exams: [],
      settings: { theme: prefersDark ? 'dark' : 'light' },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  function normalizeUser(u) {
    const d = defaultUser();
    const src = (u && typeof u === 'object') ? u : {};
    return {
      ...d,
      ...src,
      progress: (src.progress && typeof src.progress === 'object') ? src.progress : {},
      wrong: (src.wrong && typeof src.wrong === 'object') ? src.wrong : {},
      fav: (src.fav && typeof src.fav === 'object') ? src.fav : {},
      knowledge: (src.knowledge && typeof src.knowledge === 'object') ? src.knowledge : {},
      exams: Array.isArray(src.exams) ? src.exams : [],
      settings: { ...d.settings, ...(src.settings || {}) },
    };
  }

  function loadUser() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return normalizeUser(JSON.parse(raw));
    } catch (e) { /* ignore */ }
    return defaultUser();
  }

  function saveUser() {
    try {
      user.updatedAt = Date.now();
      localStorage.setItem(LS_KEY, JSON.stringify(user));
    } catch (e) { /* storage unavailable */ }
  }

  let user = loadUser();

  function ensureProgress(qid) {
    if (!user.progress[qid]) user.progress[qid] = { attempts: 0, correct: 0, wrong: 0, mastered: false };
    const p = user.progress[qid];
    p.attempts = p.attempts || 0;
    p.correct = p.correct || 0;
    p.wrong = p.wrong || 0;
    return p;
  }
  const isMastered = (qid) => !!(user.progress[qid] && user.progress[qid].mastered);

  function recordObjective(qid, correct) {
    const p = ensureProgress(qid);
    p.attempts += 1;
    if (correct) {
      p.correct += 1;
      p.mastered = true;
      delete user.wrong[qid];
    } else {
      p.wrong += 1;
      p.mastered = false;
      user.wrong[qid] = true;
    }
    saveUser();
  }

  function setMastered(qid, value) {
    const p = ensureProgress(qid);
    p.mastered = !!value;
    if (value) delete user.wrong[qid];
    else user.wrong[qid] = true;
    saveUser();
  }

  function addWrong(qid) {
    const p = ensureProgress(qid);
    p.mastered = false;
    user.wrong[qid] = true;
    saveUser();
  }

  function removeWrong(qid) {
    delete user.wrong[qid];
    saveUser();
  }

  function toggleFav(qid) {
    if (user.fav[qid]) delete user.fav[qid];
    else user.fav[qid] = true;
    saveUser();
  }

  /* ---------------- stats ---------------- */
  function getStats() {
    const total = Q.length;
    let mastered = 0, attempted = 0;
    let objAttempts = 0, objCorrect = 0;
    for (const q of Q) {
      const p = user.progress[q.id];
      if (p) {
        if (p.mastered) mastered += 1;
        if ((p.attempts || 0) > 0) attempted += 1;
        if (OBJECTIVE.has(q.type)) {
          objAttempts += p.attempts || 0;
          objCorrect += p.correct || 0;
        }
      }
    }
    const byType = {};
    for (const t of TYPE_ORDER) {
      const arr = Q.filter(q => q.type === t);
      let m = 0, att = 0, cor = 0, seen = 0;
      for (const q of arr) {
        const p = user.progress[q.id];
        if (p) {
          if (p.mastered) m += 1;
          if ((p.attempts || 0) > 0) seen += 1;
          att += p.attempts || 0;
          cor += p.correct || 0;
        }
      }
      byType[t] = { total: arr.length, mastered: m, attempted: seen, accuracy: att ? cor / att : null };
    }
    const sectionIds = new Set();
    CH.forEach(c => c.sections.forEach(s => sectionIds.add(s.id)));
    const knowledgeDone = Object.keys(user.knowledge).filter(id => sectionIds.has(id)).length;
    const wrongCount = Object.keys(user.wrong).filter(id => QMAP.has(id)).length;
    const favCount = Object.keys(user.fav).filter(id => QMAP.has(id)).length;
    return {
      total, mastered, attempted,
      accuracy: objAttempts ? objCorrect / objAttempts : null,
      attempts: objAttempts, correct: objCorrect,
      wrongCount, favCount,
      knowledgeTotal: sectionIds.size, knowledgeDone,
      exams: user.exams.length,
      byType,
    };
  }

  function chapterStats(ch) {
    const qs = Q.filter(q => q.chapter === ch.id);
    const qMastered = qs.filter(q => isMastered(q.id)).length;
    const secDone = ch.sections.filter(s => user.knowledge[s.id]).length;
    return { qTotal: qs.length, qMastered, secTotal: ch.sections.length, secDone };
  }

  /* ---------------- state ---------------- */
  function defaultPracticeState() {
    return {
      filters: { type: 'all', chapter: 'all', status: 'all', q: '' },
      sig: null,
      list: [],
      index: 0,
      answered: {},
      multiSelected: {},
      fillValues: {},
      revealed: {},
      draft: {},
      checks: {},
      hint: {},
    };
  }
  function defaultExamState() {
    return {
      active: false, submitted: false, title: '', mode: '', list: [],
      answers: {}, drafts: {}, startedAt: 0, duration: 0, timerId: null,
      maxScore: 0, result: null, selfChecks: {}, selfScores: {}, historyIndex: -1,
    };
  }
  function defaultFlashState() {
    return { deck: 'short', sig: null, list: [], index: 0, flipped: false };
  }
  function defaultReviewState() {
    return { tab: 'wrong' };
  }
  function defaultKnowledgeState() {
    return { chapter: 'ch0', query: '', collapsed: {}, focusSection: null };
  }

  let state = {
    view: 'home',
    knowledge: defaultKnowledgeState(),
    practice: defaultPracticeState(),
    exam: defaultExamState(),
    flash: defaultFlashState(),
    review: defaultReviewState(),
  };

  let searchTimer = null;
  let modalActions = [];

  /* ---------------- practice list ---------------- */
  function questionHaystack(q) {
    const parts = [
      q.stem, q.point, q.source,
      chapterFull(q.chapter),
      q.analysis,
    ];
    if (q.options) parts.push(q.options.join(' '));
    if (q.answers) parts.push(q.answers.map(i => 'ABCD'[i]).join(' '));
    if (typeof q.answer === 'string') parts.push(q.answer);
    if (q.blanks) parts.push(q.blanks.map(g => g.join(' ')).join(' '));
    if (q.type === 'judge') parts.push(q.answer ? '正确' : '错误');
    return norm(parts.join(' '));
  }

  function filterQuestions(f) {
    const needle = norm(f.q || '');
    return Q.filter(q => {
      if (f.type !== 'all' && q.type !== f.type) return false;
      if (f.chapter !== 'all' && q.chapter !== f.chapter) return false;
      if (f.status !== 'all') {
        if (f.status === 'unmastered' && isMastered(q.id)) return false;
        if (f.status === 'mastered' && !isMastered(q.id)) return false;
        if (f.status === 'wrong' && !user.wrong[q.id]) return false;
        if (f.status === 'fav' && !user.fav[q.id]) return false;
      }
      if (needle && !questionHaystack(q).includes(needle)) return false;
      return true;
    });
  }

  function ensurePracticeList() {
    const sig = JSON.stringify(state.practice.filters);
    if (state.practice.sig === sig) return;
    state.practice.sig = sig;
    state.practice.list = filterQuestions(state.practice.filters).map(q => q.id);
    state.practice.index = clamp(state.practice.index, 0, Math.max(0, state.practice.list.length - 1));
  }

  function refreshPracticeList() {
    const cur = state.practice.list[state.practice.index];
    state.practice.sig = null;
    ensurePracticeList();
    const idx = state.practice.list.indexOf(cur);
    state.practice.index = idx >= 0 ? idx : 0;
  }

  function currentPracticeQ() {
    return QMAP.get(state.practice.list[state.practice.index]);
  }

  function goPracticeIndex(index) {
    const p = state.practice;
    if (!p.list.length) return;
    p.index = clamp(index, 0, p.list.length - 1);
    render({ preserve: true });
    requestAnimationFrame(() => {
      const el = document.querySelector('.q-card');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function startPracticeWith(filters) {
    state.practice.filters = { type: 'all', chapter: 'all', status: 'all', q: '', ...filters };
    state.practice.sig = null;
    state.practice.index = 0;
    if (location.hash === '#practice') render({ top: true });
    else location.hash = '#practice';
  }

  function practiceOne(qid, status) {
    state.practice.filters = { type: 'all', chapter: 'all', status: status || 'wrong', q: '' };
    state.practice.sig = null;
    state.practice.index = 0;
    ensurePracticeList();
    const idx = state.practice.list.indexOf(qid);
    state.practice.index = idx >= 0 ? idx : 0;
    if (location.hash === '#practice') render({ top: true });
    else location.hash = '#practice';
  }

  /* ---------------- flash list ---------------- */
  const FLASH_DECKS = {
    fill: { label: '填空题', types: ['fill'] },
    short: { label: '简答题', types: ['short'] },
    essay: { label: '论述题', types: ['essay'] },
    subjective: { label: '主观题混合', types: ['short', 'essay'] },
  };

  function ensureFlashList() {
    if (!FLASH_DECKS[state.flash.deck]) state.flash.deck = 'short';
    if (state.flash.sig === state.flash.deck) return;
    state.flash.sig = state.flash.deck;
    const cfg = FLASH_DECKS[state.flash.deck];
    state.flash.list = Q.filter(q => cfg.types.includes(q.type)).map(q => q.id);
    state.flash.index = 0;
    state.flash.flipped = false;
  }

  function currentFlashQ() {
    return QMAP.get(state.flash.list[state.flash.index]);
  }

  /* ---------------- routing ---------------- */
  function parseHash() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const [part, param] = raw.split('/');
    const views = ['home', 'knowledge', 'practice', 'exam', 'flash', 'review'];
    const view = views.includes(part) ? part : 'home';
    const chapter = (view === 'knowledge' && /^ch[0-8]$/.test(param || '')) ? param : null;
    return { view, chapter };
  }

  function go(view) {
    if (location.hash === '#' + view) render({ top: true });
    else location.hash = '#' + view;
  }

  function goChapter(id) {
    state.knowledge.chapter = id;
    state.knowledge.query = '';
    const h = '#knowledge/' + id;
    if (location.hash === h) render({ top: true });
    else location.hash = h;
  }

  function openSection(chapterId, sectionId) {
    state.knowledge.chapter = chapterId;
    state.knowledge.query = '';
    state.knowledge.focusSection = sectionId;
    state.knowledge.collapsed[sectionId] = false;
    const h = '#knowledge/' + chapterId;
    if (location.hash === h) render({ top: true });
    else location.hash = h;
  }

  function syncNav(view) {
    document.querySelectorAll('#mainNav a').forEach(a => {
      a.classList.toggle('active', a.dataset.nav === view);
    });
  }

  function closeMobileMenu() {
    const nav = document.getElementById('mainNav');
    if (nav) nav.classList.remove('open');
  }

  function render(opts = {}) {
    const prevView = state.view;
    const prevY = window.scrollY;
    const route = parseHash();
    if (route.view === 'knowledge' && route.chapter) state.knowledge.chapter = route.chapter;
    state.view = route.view;
    syncNav(state.view);
    ensurePracticeList();
    ensureFlashList();
    main.innerHTML = renderView();
    closeMobileMenu();
    if (state.view === 'exam') {
      updateExamTimerUI();
      updateExamProgressUI();
    }
    if (state.view === 'knowledge' && state.knowledge.focusSection) {
      const sid = state.knowledge.focusSection;
      state.knowledge.focusSection = null;
      const el = document.getElementById('sec-' + sid);
      if (el) {
        el.open = true;
        requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    }
    if (prevView !== state.view || opts.top) window.scrollTo({ top: 0, behavior: 'auto' });
    else if (opts.preserve) window.scrollTo(0, prevY);
    if (opts.focusSelector) {
      const el = document.querySelector(opts.focusSelector);
      if (el) {
        el.focus();
        if (el.setSelectionRange && typeof el.value === 'string') {
          const l = el.value.length;
          el.setSelectionRange(l, l);
        }
      }
    }
  }

  function renderView() {
    switch (state.view) {
      case 'knowledge': return renderKnowledgeView();
      case 'practice': return renderPracticeView();
      case 'exam': return renderExamView();
      case 'flash': return renderFlashView();
      case 'review': return renderReviewView();
      default: return renderHomeView();
    }
  }

  /* ---------------- home ---------------- */
  function renderHomeView() {
    const s = getStats();
    const masteryPct = s.total ? s.mastered / s.total * 100 : 0;
    const masteryTxt = pctText(s.mastered, s.total);
    const accTxt = s.accuracy == null ? '—' : Math.round(s.accuracy * 100) + '%';

    const typeCards = TYPE_ORDER.map(t => {
      const m = TYPE_META[t];
      const c = s.byType[t];
      const pct = c.total ? c.mastered / c.total * 100 : 0;
      const acc = c.accuracy == null ? '—' : Math.round(c.accuracy * 100) + '%';
      return `<button class="type-card" type="button" data-action="start-type" data-type="${t}">
        <div class="type-top"><span class="type-icon">${m.icon}</span><span class="chip chip-gray">${esc(m.short)}</span></div>
        <div class="type-name">${esc(m.label)}</div>
        <div class="type-count">共 ${c.total} 题</div>
        ${bar(pct)}
        <div class="type-foot"><span>${c.mastered ? '已掌握 ' + c.mastered : '尚未开始'}</span><span>${m.auto ? '正确率 ' + acc : '自评掌握'}</span></div>
        ${t === 'multi' ? '<div class="type-note">本校期末不考多选，拓展练习</div>' : ''}
      </button>`;
    }).join('');

    const chapterCards = CH.map(ch => {
      const cs = chapterStats(ch);
      const pct = cs.secTotal ? cs.secDone / cs.secTotal * 100 : 0;
      return `<button class="chapter-card" type="button" data-action="open-chapter" data-chapter="${ch.id}">
        <div class="ch-label">${esc(ch.label)}</div>
        <h3>${esc(ch.title)}</h3>
        <div class="ch-meta"><span>${ch.sections.length} 个考点</span><span>${cs.qTotal} 道题</span></div>
        ${bar(pct, 'thin blue')}
        <div class="ch-meta"><span>知识点已掌握 ${cs.secDone}/${cs.secTotal}</span></div>
      </button>`;
    }).join('');

    const examPills = (D.meta.examStructure || []).map(e =>
      `<div class="exam-pill"><b>${esc(e.name)}</b><span>${e.count} 题 · ${e.score} 分 · ${esc(e.note)}</span></div>`
    ).join('');

    return `<section class="view home-view">
      <div class="hero">
        <div class="hero-inner">
          <div class="hero-badge">📚 2026 秋 · 期末复习 · 9 章全覆盖</div>
          <h1>把毛概，理成一张清晰的知识地图</h1>
          <p>知识点与题目分开整理：${s.knowledgeTotal} 个核心考点串联 ${CH.length} 章主线，${D.meta.total} 道题覆盖单选、多选、判断、填空、简答、论述，支持错题本、闪卡与模拟组卷。</p>
          <div class="hero-actions">
            <button class="btn btn-primary" type="button" data-action="start-practice" data-status="all">开始顺序刷题</button>
            <button class="btn btn-ghost" type="button" data-action="go" data-view="knowledge">先看知识点</button>
            <button class="btn btn-ghost" type="button" data-action="go" data-view="exam">模拟组卷</button>
          </div>
          <div class="hero-meta">
            <div><b>${s.total}</b><span>道题</span></div>
            <div><b>${CH.length}</b><span>章知识</span></div>
            <div><b>${s.knowledgeTotal}</b><span>个考点</span></div>
            <div><b>${masteryTxt}</b><span>总体掌握</span></div>
          </div>
        </div>
      </div>

      <section class="section">
        <div class="section-head">
          <div><h2>学习进度</h2><p>答题、错题、收藏与知识点掌握都会保存在本机浏览器。</p></div>
          <button class="btn btn-sm btn-ghost" type="button" data-action="refresh-home">刷新统计</button>
        </div>
        <div class="stat-grid">
          <div class="stat"><span class="stat-label">已掌握题目</span><span class="stat-value">${s.mastered}</span><span class="stat-note">共 ${s.total} 题 · ${masteryTxt}</span></div>
          <div class="stat"><span class="stat-label">客观题正确率</span><span class="stat-value">${accTxt}</span><span class="stat-note">累计作答 ${s.attempts} 次</span></div>
          <div class="stat"><span class="stat-label">错题本待消灭</span><span class="stat-value">${s.wrongCount}</span><span class="stat-note">收藏 ${s.favCount} 题</span></div>
          <div class="stat"><span class="stat-label">知识点已掌握</span><span class="stat-value">${s.knowledgeDone}<span style="font-size:.8rem;color:var(--muted)">/${s.knowledgeTotal}</span></span><span class="stat-note">按考点逐节打勾</span></div>
        </div>
        <div class="card card-pad mt-16">
          <div class="flex-between">
            <div><b>总体掌握进度</b> <span class="muted small">${s.mastered} / ${s.total} 题</span></div>
            <span class="muted small">${masteryTxt}</span>
          </div>
          <div class="mt-8">${bar(masteryPct)}</div>
          <div class="flex mt-12">
            <button class="btn btn-sm btn-soft" type="button" data-action="start-practice" data-status="unmastered">刷未掌握</button>
            <button class="btn btn-sm" type="button" data-action="start-practice" data-status="wrong">错题重练</button>
            <button class="btn btn-sm" type="button" data-action="start-practice" data-status="fav">收藏重练</button>
            <button class="btn btn-sm btn-ghost" type="button" data-action="go" data-view="review">打开错题本</button>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><div><h2>题型专项</h2><p>点击任意题型，直接进入该题型训练。</p></div>
          <span class="small muted">客观题自动判分 · 主观题采分点自测</span></div>
        <div class="type-grid">${typeCards}</div>
      </section>

      <section class="section">
        <div class="section-head"><div><h2>章节知识</h2><p>先抓主线，再记细节；每个考点都标注了必背/高频/易错。</p></div>
          <button class="btn btn-sm btn-ghost" type="button" data-action="go" data-view="knowledge">进入知识点</button></div>
        <div class="chapter-grid">${chapterCards}</div>
      </section>

      <section class="section">
        <div class="section-head"><div><h2>考试说明</h2><p>根据资料中的考试题型分布整理，供复习参考。</p></div>
          <span class="chip chip-red">闭卷 · 占总成绩 60%</span></div>
        <div class="card card-pad">
          <div class="exam-info">${examPills}</div>
          <div class="note-box mt-16"><b>注意：</b>本校期末不考多选题、没有名词解释；本站“多选”模块为拓展练习。实际考试含案例材料题 25 分，本站未单列材料题专项，可用论述题与知识点中的分析思路练习。</div>
          <div class="note-box mt-12"><b>建议路线：</b>先过一遍知识点并标记“已掌握” → 按题型刷题 → 错题本清零 → 模拟组卷限时训练 → 闪卡背诵简答/论述。</div>
        </div>
      </section>
    </section>`;
  }

  /* ---------------- knowledge ---------------- */
  function renderKnowledgeView() {
    const k = state.knowledge;
    const ch = CHMAP.get(k.chapter) || CH[0];
    const search = k.query.trim();
    const side = renderKnowledgeSide();
    const header = `<div class="page-head">
      <div><div class="eyebrow">Knowledge</div><h1>知识点</h1><p class="sub">${CH.length} 章主线 · ${D.meta.sectionCount} 个考点 · 必背/高频/易错标记</p></div>
      <div class="k-controls">
        <button class="btn btn-sm btn-ghost" type="button" data-action="expand-all">展开本章</button>
        <button class="btn btn-sm btn-ghost" type="button" data-action="collapse-all">收起本章</button>
      </div>
    </div>`;
    const searchBox = `<div class="k-search">
      <input type="search" data-input="knowledge-search" placeholder="搜索知识点、关键词、易错点…" value="${esc(k.query)}" aria-label="搜索知识点">
      ${k.query ? `<button class="btn btn-sm btn-ghost" type="button" data-action="clear-knowledge-search">清空</button>` : ''}
    </div>`;
    const content = search ? renderKnowledgeSearch(search) : renderChapterContent(ch);
    return `<section class="view knowledge-view">
      ${header}
      <div class="k-layout">
        <aside class="k-side">${side}</aside>
        <div class="k-main">${searchBox}${content}</div>
      </div>
    </section>`;
  }

  function renderKnowledgeSide() {
    return `<div class="k-side-title">章节导航</div>` + CH.map(ch => {
      const cs = chapterStats(ch);
      const pct = cs.secTotal ? cs.secDone / cs.secTotal * 100 : 0;
      return `<button class="k-side-item ${ch.id === state.knowledge.chapter ? 'active' : ''}" type="button" data-action="open-chapter" data-chapter="${ch.id}">
        <div class="ks-top"><span class="ks-label">${esc(ch.label)}</span><span class="ks-pct">${cs.secDone}/${cs.secTotal}</span></div>
        <div class="ks-title">${esc(ch.title)}</div>
        ${bar(pct, 'thin')}
      </button>`;
    }).join('');
  }

  function renderChapterContent(ch) {
    const must = ch.must && ch.must.length ? `<div class="must-box">
      <div class="must-title">📌 本章必背</div>
      <ul>${ch.must.map(m => `<li>${md(m)}</li>`).join('')}</ul>
    </div>` : '';
    const sections = ch.sections.map(sec => {
      const open = !state.knowledge.collapsed[sec.id];
      const mastered = !!user.knowledge[sec.id];
      return `<details class="k-section" id="sec-${sec.id}" data-section-id="${sec.id}" ${open ? 'open' : ''}>
        <summary>
          <span class="tag tag-${esc(sec.tag)}">${esc(sec.tag)}</span>
          <span>${esc(sec.title)}</span>
          <span class="stars" title="${sec.star} 星重点">${stars(sec.star)}</span>
          <span class="caret">▸</span>
        </summary>
        <div class="k-body">
          <div class="k-bullets">${sec.content.map(c => `<div class="k-bullet">${md(c)}</div>`).join('')}</div>
          ${sec.tip ? `<div class="k-tip"><b>记忆提示：</b>${md(sec.tip)}</div>` : ''}
          ${sec.trap ? `<div class="k-trap"><b>易错辨析：</b>${md(sec.trap)}</div>` : ''}
          <div class="k-section-actions">
            <button class="btn btn-sm ${mastered ? 'btn-green' : 'btn-soft'}" type="button" data-action="mark-section" data-section="${sec.id}">${mastered ? '✓ 已掌握' : '标记已掌握'}</button>
            <span class="small muted">${mastered ? '已计入知识点进度' : '掌握后可在总览看到进度'}</span>
          </div>
        </div>
      </details>`;
    }).join('');
    const done = ch.sections.filter(s => user.knowledge[s.id]).length;
    return `<div class="card k-header">
      <div class="eyebrow">${esc(ch.label)}</div>
      <h2>${esc(ch.title)}</h2>
      <p class="k-summary">${esc(ch.summary)}</p>
      <p class="k-exam">${esc(ch.exam)}</p>
      <div class="k-progress mt-12">
        <span>本章掌握 ${done}/${ch.sections.length}</span>${bar(ch.sections.length ? done / ch.sections.length * 100 : 0, 'thin blue')}
      </div>
      <div class="flex mt-12">
        <button class="btn btn-sm btn-soft" type="button" data-action="start-practice" data-chapter="${ch.id}" data-status="all">刷本章题</button>
        <span class="small muted">先记考点，再做题检验</span>
      </div>
      ${must}
    </div>
    <div class="k-section-list">${sections}</div>`;
  }

  function snippet(text, needle) {
    const s = String(text || '');
    const i = s.toLowerCase().indexOf(needle.toLowerCase());
    if (i < 0) return s.slice(0, 110) + (s.length > 110 ? '…' : '');
    const start = Math.max(0, i - 32);
    const end = Math.min(s.length, i + 90);
    return (start > 0 ? '…' : '') + s.slice(start, end) + (end < s.length ? '…' : '');
  }

  function renderKnowledgeSearch(query) {
    const needle = norm(query);
    const results = [];
    for (const ch of CH) {
      const chapterHit = norm(ch.title + ch.summary).includes(needle);
      for (const sec of ch.sections) {
        const hay = norm([sec.title, sec.content.join(' '), sec.tip, sec.trap, chapterHit ? ch.must.join(' ') : ''].join(' '));
        if (!hay.includes(needle)) continue;
        let source = sec.content.join(' ') || sec.tip || sec.trap || sec.title;
        for (const cand of [...sec.content, sec.tip, sec.trap, sec.title]) {
          if (cand && norm(cand).includes(needle)) { source = cand; break; }
        }
        results.push({ ch, sec, snippet: snippet(source, query) });
      }
    }
    if (!results.length) {
      return `<div class="empty"><div class="empty-icon">🔍</div><h3>没有找到相关知识点</h3><p>换个关键词试试，或清空搜索回到章节。</p></div>`;
    }
    return `<div class="small muted mb-0" style="margin-bottom:10px">共找到 ${results.length} 个考点</div>` +
      results.slice(0, 80).map(r => `<div class="card search-result card-pad" role="button" tabindex="0" data-action="open-section" data-chapter="${r.ch.id}" data-section="${r.sec.id}">
        <div class="sr-chapter">${esc(r.ch.label)} · ${esc(r.ch.title)}</div>
        <div class="sr-title">${esc(r.sec.title)} <span class="stars">${stars(r.sec.star)}</span></div>
        <div class="sr-snippet">${esc(r.snippet)}</div>
      </div>`).join('');
  }

  /* ---------------- practice ---------------- */
  function renderPracticeView() {
    const p = state.practice;
    const f = p.filters;
    const q = currentPracticeQ();
    const typeOptions = TYPE_ORDER.map(t => `<option value="${t}" ${f.type === t ? 'selected' : ''}>${esc(TYPE_META[t].label)}（${D.meta.counts[t] || 0}）</option>`).join('');
    const chapterOptions = CH.map(c => `<option value="${c.id}" ${f.chapter === c.id ? 'selected' : ''}>${esc(c.label)} ${esc(c.title)}</option>`).join('');
    const filters = `<div class="card filters">
      <select data-filter="type" aria-label="按题型筛选"><option value="all" ${f.type === 'all' ? 'selected' : ''}>全部题型</option>${typeOptions}</select>
      <select data-filter="chapter" aria-label="按章节筛选"><option value="all" ${f.chapter === 'all' ? 'selected' : ''}>全部章节</option>${chapterOptions}</select>
      <select data-filter="status" aria-label="按状态筛选">
        <option value="all" ${f.status === 'all' ? 'selected' : ''}>全部状态</option>
        <option value="unmastered" ${f.status === 'unmastered' ? 'selected' : ''}>未掌握</option>
        <option value="mastered" ${f.status === 'mastered' ? 'selected' : ''}>已掌握</option>
        <option value="wrong" ${f.status === 'wrong' ? 'selected' : ''}>错题</option>
        <option value="fav" ${f.status === 'fav' ? 'selected' : ''}>收藏</option>
      </select>
      <input type="search" data-input="practice-search" placeholder="搜索题干 / 选项 / 解析" value="${esc(f.q)}" aria-label="搜索题目">
      <button class="btn btn-sm" type="button" data-action="shuffle-practice">🔀 打乱</button>
      <button class="btn btn-sm btn-ghost" type="button" data-action="clear-filters">清空筛选</button>
      <span class="filter-count">当前 ${p.list.length} 题</span>
    </div>`;

    const body = q ? renderPracticeQuestion(q) : `<div class="empty">
      <div class="empty-icon">🗂️</div>
      <h3>当前筛选下没有题目</h3>
      <p>可能已经全部掌握，或筛选条件太窄。</p>
      <button class="btn btn-primary mt-12" type="button" data-action="clear-filters">清空筛选</button>
    </div>`;

    return `<section class="view practice-view">
      <div class="page-head">
        <div><div class="eyebrow">Practice</div><h1>刷题实战</h1><p class="sub">答对自动计入已掌握，答错自动进入错题本；可随时重做本题。</p></div>
        <div class="flex">
          <button class="btn btn-sm btn-soft" type="button" data-action="start-practice" data-status="wrong">错题重练 ${user.wrong && Object.keys(user.wrong).length ? Object.keys(user.wrong).length : ''}</button>
          <button class="btn btn-sm" type="button" data-action="start-practice" data-status="fav">收藏重练</button>
        </div>
      </div>
      ${filters}
      <div class="practice-layout">
        <div class="practice-main">${body}</div>
        <aside>${renderPracticeSide()}</aside>
      </div>
    </section>`;
  }

  function renderPracticeSide() {
    const p = state.practice;
    const list = p.list.map(id => QMAP.get(id)).filter(Boolean);
    const curId = p.list[p.index];
    const answered = list.filter(q => {
      if (p.answered[q.id]) return true;
      return SUBJECTIVE.has(q.type) && p.revealed[q.id];
    }).length;
    const mastered = list.filter(q => isMastered(q.id)).length;
    const obj = list.filter(q => OBJECTIVE.has(q.type));
    let att = 0, cor = 0;
    for (const q of obj) {
      const pr = user.progress[q.id];
      if (pr) { att += pr.attempts || 0; cor += pr.correct || 0; }
    }
    const comp = TYPE_ORDER.map(t => {
      const n = list.filter(q => q.type === t).length;
      return n ? `<span class="chip chip-gray">${esc(typeShort(t))} ${n}</span>` : '';
    }).join('');
    const sheet = p.list.map((id, i) => {
      const q = QMAP.get(id);
      if (!q) return '';
      const cls = ['sheet-btn'];
      if (i === p.index) cls.push('current');
      if (isMastered(id)) cls.push('mastered');
      const a = p.answered[id];
      if (a) cls.push(a.correct ? 'correct' : 'wrong');
      else if (SUBJECTIVE.has(q.type) && p.revealed[id]) cls.push('answered');
      if (user.fav[id]) cls.push('fav');
      return `<button class="${cls.join(' ')}" type="button" data-action="jump-q" data-index="${i}" title="${esc(typeShort(q.type))} · ${esc(chapterLabel(q.chapter))}">${i + 1}</button>`;
    }).join('');
    return `<div class="card side-card">
      <h3>本组进度</h3>
      <div class="side-stats">
        <div><b>${list.length}</b><span>本组题量</span></div>
        <div><b>${answered}</b><span>已作答</span></div>
        <div><b>${mastered}</b><span>已掌握</span></div>
        <div><b>${pctText(cor, att)}</b><span>客观正确率</span></div>
      </div>
      <div class="flex mt-12">${comp}</div>
      <button class="btn btn-sm btn-ghost mt-12" type="button" data-action="refresh-practice">刷新列表</button>
    </div>
    <div class="card side-card">
      <h3>答题卡</h3>
      <div class="sheet-grid">${sheet}</div>
      <div class="sheet-legend">
        <span><i style="background:var(--primary)"></i>当前</span>
        <span><i style="background:var(--green)"></i>正确</span>
        <span><i style="background:var(--red)"></i>错误</span>
        <span><i style="background:var(--surface-2);border:1px solid var(--line)"></i>未答</span>
      </div>
    </div>`;
  }

  function renderPracticeQuestion(q) {
    const p = state.practice;
    const ans = p.answered[q.id];
    const ch = CHMAP.get(q.chapter);
    const isSub = SUBJECTIVE.has(q.type);
    const revealed = isSub && p.revealed[q.id];
    let stem;
    if (q.type === 'fill') {
      const values = p.fillValues[q.id] || [];
      const states = ans ? ans.perBlank : null;
      stem = `<div class="q-stem fill-stem">${renderFillStem(q, values, states)}</div>`;
    } else {
      stem = `<div class="q-stem">${md(q.stem)}</div>`;
    }
    let body = '';
    if (q.type === 'single') body = practiceSingleHTML(q, ans);
    else if (q.type === 'judge') body = practiceJudgeHTML(q, ans);
    else if (q.type === 'multi') body = practiceMultiHTML(q, ans);
    else if (q.type === 'fill') body = practiceFillHTML(q, ans);
    else body = practiceSubjectiveHTML(q, revealed);
    const feedback = ans ? renderPracticeFeedback(q, ans) : '';
    const subFeedback = revealed ? renderPracticeSubjectiveFeedback(q) : '';
    const mastered = isMastered(q.id);
    const wrong = !!user.wrong[q.id];
    const fav = !!user.fav[q.id];
    const redo = (q.type === 'subjective') ? (revealed ? `<button class="btn btn-sm btn-ghost" type="button" data-action="reset-question" data-qid="${q.id}">重新作答</button>` : '') : `<button class="btn btn-sm btn-ghost" type="button" data-action="reset-question" data-qid="${q.id}">重做本题</button>`;
    return `<article class="card q-card" id="q-card">
      <div class="q-head">
        <span class="q-index">第 ${p.index + 1} / ${p.list.length} 题</span>
        ${typeChip(q.type)}
        <span class="chip chip-gray">${esc(ch ? ch.label : '')}</span>
        ${sourceChip(q)}
        ${q.priority >= 3 ? '<span class="chip chip-red">重点</span>' : ''}
        <span class="spacer"></span>
        <button class="btn btn-xs ${fav ? 'btn-soft' : 'btn-ghost'}" type="button" data-action="toggle-fav" data-qid="${q.id}">${fav ? '★ 已收藏' : '☆ 收藏'}</button>
      </div>
      ${stem}
      ${body}
      ${feedback}${subFeedback}
      <div class="q-actions">
        <button class="btn btn-sm" type="button" data-action="prev-q">← 上一题</button>
        <span class="spacer"></span>
        ${redo}
        <button class="btn btn-sm ${mastered ? 'btn-green' : 'btn-ghost'}" type="button" data-action="${mastered ? 'mark-unmastered' : 'mark-mastered'}" data-qid="${q.id}">${mastered ? '✓ 已掌握' : '标记掌握'}</button>
        ${wrong ? `<button class="btn btn-sm btn-danger" type="button" data-action="remove-wrong" data-qid="${q.id}">移出错题本</button>` : `<button class="btn btn-sm btn-ghost" type="button" data-action="add-wrong" data-qid="${q.id}">加入错题本</button>`}
        <button class="btn btn-sm" type="button" data-action="next-q">下一题 →</button>
      </div>
    </article>`;
  }

  function practiceSingleHTML(q, ans) {
    const answered = !!ans;
    return `<div class="options">${q.options.map((o, i) => {
      let cls = 'option';
      if (ans) {
        if (i === q.answer) cls += ' correct';
        if (i === ans.selected && i !== q.answer) cls += ' wrong';
        cls += ' locked';
      }
      return `<button type="button" class="${cls}" data-action="answer-single" data-qid="${q.id}" data-index="${i}" ${answered ? 'disabled' : ''}>
        <span class="letter">${'ABCD'[i]}</span><span class="opt-text">${esc(o)}</span></button>`;
    }).join('')}</div>`;
  }

  function practiceJudgeHTML(q, ans) {
    return `<div class="options">
      <button type="button" class="option ${ans ? (ans.selected === true ? (q.answer === true ? 'correct' : 'wrong') : (q.answer === true ? 'missed' : '')) : ''} ${ans ? 'locked' : ''}" data-action="answer-judge" data-qid="${q.id}" data-value="true" ${ans ? 'disabled' : ''}><span class="letter">√</span><span class="opt-text">正确</span></button>
      <button type="button" class="option ${ans ? (ans.selected === false ? (q.answer === false ? 'correct' : 'wrong') : (q.answer === false ? 'missed' : '')) : ''} ${ans ? 'locked' : ''}" data-action="answer-judge" data-qid="${q.id}" data-value="false" ${ans ? 'disabled' : ''}><span class="letter">×</span><span class="opt-text">错误</span></button>
    </div>`;
  }

  function practiceMultiHTML(q, ans) {
    const selected = state.practice.multiSelected[q.id] || [];
    const correct = new Set(q.answers);
    return `<div class="options">${q.options.map((o, i) => {
      let cls = 'option';
      if (ans) {
        if (correct.has(i)) cls += ' correct';
        if (selected.includes(i) && !correct.has(i)) cls += ' wrong';
        if (!selected.includes(i) && correct.has(i)) cls += ' missed';
        cls += ' locked';
      } else if (selected.includes(i)) cls += ' selected';
      return `<button type="button" class="${cls}" data-action="toggle-multi" data-qid="${q.id}" data-index="${i}" ${ans ? 'disabled' : ''}>
        <span class="letter">${'ABCD'[i]}</span><span class="opt-text">${esc(o)}</span></button>`;
    }).join('')}</div>
    ${ans ? '' : `<div class="submit-row"><button class="btn btn-primary" type="button" data-action="submit-multi" data-qid="${q.id}" ${selected.length ? '' : 'disabled'}>提交答案</button><span class="small muted">少选、错选均不得分</span></div>`}`;
  }

  function renderFillStem(q, values, states) {
    let out = '';
    let last = 0;
    const re = /\[\[(\d+)\]\]/g;
    let m;
    const stem = q.stem || '';
    while ((m = re.exec(stem))) {
      out += esc(stem.slice(last, m.index));
      const idx = Number(m[1]) - 1;
      const val = (values && values[idx] != null) ? values[idx] : '';
      const st = states ? states[idx] : null;
      const width = clamp(((q.blanks[idx] && q.blanks[idx][0]) || '').length + 2, 4, 22);
      out += `<input class="fill-input ${st === true ? 'ok' : st === false ? 'bad' : ''}" type="text" data-input="fill" data-qid="${q.id}" data-blank="${idx}" value="${esc(val)}" style="width:${width}ch" autocomplete="off" spellcheck="false" ${states ? 'readonly' : ''} aria-label="第 ${idx + 1} 空">`;
      last = re.lastIndex;
    }
    out += esc(stem.slice(last));
    return out;
  }

  function practiceFillHTML(q, ans) {
    const values = state.practice.fillValues[q.id] || [];
    const hint = state.practice.hint[q.id];
    const hintText = hint ? `<div class="fill-hint">提示：${q.blanks.map((g, i) => `第 ${i + 1} 空首字「${esc((g[0] || '')[0] || '')}」`).join('，')}</div>` : '';
    return `${hintText}
      <div class="submit-row">
        ${ans ? `<span class="small muted">已核对，可点击“重做本题”再练一次。</span>` : `<button class="btn btn-primary" type="button" data-action="check-fill" data-qid="${q.id}">检查答案</button>
        <button class="btn btn-sm btn-ghost" type="button" data-action="fill-hint" data-qid="${q.id}">${hint ? '已显示提示' : '给点提示'}</button>`}
      </div>`;
  }

  function practiceSubjectiveHTML(q, revealed) {
    const draft = state.practice.draft[q.id] || '';
    return `<div class="subjective-box">
      <textarea data-input="draft" data-qid="${q.id}" placeholder="先写下你的答题要点（可选）…" ${revealed ? 'readonly' : ''}>${esc(draft)}</textarea>
      <div class="submit-row">
        <button class="btn btn-primary" type="button" data-action="show-answer" data-qid="${q.id}">${revealed ? '收起参考答案' : '显示参考答案'}</button>
        <span class="small muted">先列要点，再对照采分点自测</span>
      </div>
    </div>`;
  }

  function renderPracticeFeedback(q, ans) {
    let userText = '';
    let correctText = '';
    if (q.type === 'single') {
      userText = `${'ABCD'[ans.selected]}. ${q.options[ans.selected]}`;
      correctText = `${'ABCD'[q.answer]}. ${q.options[q.answer]}`;
    } else if (q.type === 'judge') {
      userText = ans.selected ? '正确' : '错误';
      correctText = q.answer ? '正确' : '错误';
    } else if (q.type === 'multi') {
      userText = ans.selected.map(i => 'ABCD'[i]).join('、');
      correctText = q.answers.map(i => 'ABCD'[i]).join('、');
    } else if (q.type === 'fill') {
      userText = (ans.values || []).map((v, i) => `第${i + 1}空：${v || '（空）'}`).join('；');
      correctText = q.blanks.map((g, i) => `第${i + 1}空：${g.join(' / ')}`).join('；');
    }
    const correct = !!ans.correct;
    return `<div class="feedback ${correct ? 'correct' : 'wrong'}">
      <div class="fb-title">${correct ? '✓ 回答正确' : '✗ 回答错误'}</div>
      <div class="fb-answer"><b>你的答案：</b>${esc(userText)}<br><b>正确答案：</b>${esc(correctText)}</div>
      <div class="analysis-box">
        <div class="an-title">解析</div>
        <div class="an-text">${md(q.analysis)}</div>
        ${q.point ? `<div class="point-line">考点：${esc(q.point)}</div>` : ''}
      </div>
    </div>`;
  }

  function renderPracticeSubjectiveFeedback(q) {
    const checks = state.practice.checks[q.id] || q.points.map(() => false);
    return `<div class="feedback neutral" style="margin-top:14px">
      <div class="fb-title">参考答案与采分点</div>
      <div class="answer-block">
        <h4>参考答案</h4>
        <div class="answer-text">${esc(q.answer)}</div>
        <h4 class="mt-12">采分点自测</h4>
        <div class="points">${q.points.map((pt, i) => `<label class="point-check ${checks[i] ? 'checked' : ''}">
          <input type="checkbox" data-input="point-check" data-qid="${q.id}" data-index="${i}" ${checks[i] ? 'checked' : ''}>
          <span>${esc(pt)}</span></label>`).join('')}</div>
        <div class="self-score" id="point-count-${q.id}">已勾选 ${checks.filter(Boolean).length} / ${q.points.length} 个采分点</div>
      </div>
      <div class="analysis-box">
        <div class="an-title">答题提示</div>
        <div class="an-text">${md(q.analysis)}</div>
      </div>
    </div>`;
  }

  /* ---------------- exam ---------------- */
  const EXAM_MODES = {
    full: {
      title: '期末全真模拟（不含材料题）', icon: '🧪', badge: '不含材料题',
      desc: '20 单选 + 10 判断 + 5 简答 + 2 论述，对应期末除材料题外的全部题型。',
      meta: '37 题 · 75 分 · 90 分钟', duration: 90,
      counts: { single: 20, judge: 10, short: 5, essay: 2 },
    },
    objective: {
      title: '客观题速刷卷', icon: '⚡', badge: '全自动阅卷',
      desc: '20 单选 + 10 判断，交卷即出分，适合快速摸底。',
      meta: '30 题 · 30 分 · 30 分钟', duration: 30,
      counts: { single: 20, judge: 10 },
    },
    subjective: {
      title: '主观题专项卷', icon: '📝', badge: '采分点自评',
      desc: '5 简答 + 2 论述，练答题结构和采分点表达。',
      meta: '7 题 · 45 分 · 45 分钟', duration: 45,
      counts: { short: 5, essay: 2 },
    },
  };

  function renderExamView() {
    const ex = state.exam;
    if (ex.active && !ex.submitted) return renderExamPaper();
    if (ex.submitted) return renderExamResult();
    return renderExamConfig();
  }

  function renderExamConfig() {
    const modeCards = Object.keys(EXAM_MODES).map(key => {
      const m = EXAM_MODES[key];
      return `<button class="exam-mode" type="button" data-action="exam-start" data-mode="${key}">
        <div class="em-top"><span style="font-size:1.4rem">${m.icon}</span><span class="chip chip-red">${esc(m.badge)}</span></div>
        <div class="em-name">${esc(m.title)}</div>
        <div class="em-desc">${esc(m.desc)}</div>
        <div class="em-meta">${esc(m.meta)}</div>
        <span class="btn btn-soft btn-sm">生成试卷 →</span>
      </button>`;
    }).join('');
    const chapterChecks = CH.map(c => `<label class="chapter-check"><input type="checkbox" data-custom-chapter="${c.id}" checked> ${esc(c.label)}</label>`).join('');
    const countFields = TYPE_ORDER.map(t => {
      const defaults = { single: 10, multi: 0, judge: 5, fill: 5, short: 2, essay: 1 };
      return `<label class="count-field">${esc(typeShort(t))}（${D.meta.counts[t]}）
        <input type="number" min="0" max="${D.meta.counts[t]}" step="1" value="${defaults[t]}" data-custom-count="${t}" aria-label="${esc(typeLabel(t))}数量">
      </label>`;
    }).join('');
    return `<section class="view exam-config">
      <div class="page-head">
        <div><div class="eyebrow">Exam</div><h1>模拟组卷</h1><p class="sub">随机抽题、限时作答；客观题自动判分，主观题按采分点自评。</p></div>
        <span class="chip chip-gray">题目均来自本站题库</span>
      </div>
      <div class="exam-modes">${modeCards}</div>
      <div class="card card-pad exam-custom">
        <h3>自定义组卷</h3>
        <div class="small muted">选择章节范围（不选则无法生成）：</div>
        <div class="chapter-checks">${chapterChecks}</div>
        <div class="count-grid">${countFields}</div>
        <div class="flex mt-12">
          <button class="btn btn-primary" type="button" data-action="exam-start-custom">生成自定义试卷</button>
          <span class="small muted">多选为拓展练习，本校期末不考；主观题按采分点自评。</span>
        </div>
      </div>
      <div class="note-box mt-16"><b>说明：</b>期末实际考试含案例材料题 25 分；本站未单列材料题，可用论述题与知识点中的分析思路练习。全真模拟卷满分为 75 分（不含材料题）。</div>
    </section>`;
  }

  function startExam(modeKey) {
    const m = EXAM_MODES[modeKey];
    if (!m) return false;
    const chapters = CHAPTER_ORDER;
    const counts = m.counts;
    return beginExam({ title: m.title, counts, chapters, duration: m.duration });
  }

  function beginExam(opts) {
    const list = [];
    for (const t of TYPE_ORDER) {
      const n = opts.counts[t] || 0;
      if (!n) continue;
      const pool = Q.filter(q => q.type === t && opts.chapters.includes(q.chapter));
      if (pool.length < n) {
        toast(`「${typeLabel(t)}」在所选章节只有 ${pool.length} 题，无法抽取 ${n} 题`);
        return false;
      }
      list.push(...shuffle(pool).slice(0, n).map(q => q.id));
    }
    if (!list.length) {
      toast('请至少选择 1 道题');
      return false;
    }
    stopExamTimer();
    const maxScore = list.reduce((sum, id) => sum + pointOf(QMAP.get(id).type), 0);
    state.exam = {
      ...defaultExamState(),
      active: true,
      title: opts.title,
      mode: opts.mode || '',
      list,
      startedAt: Date.now(),
      duration: opts.duration * 60,
      maxScore,
    };
    startExamTimer();
    updateExamTimerUI();
    updateExamProgressUI();
    return true;
  }

  function startExamCustom() {
    const chapters = Array.from(main.querySelectorAll('[data-custom-chapter]:checked')).map(el => el.dataset.customChapter);
    const counts = {};
    let total = 0;
    for (const t of TYPE_ORDER) {
      const el = main.querySelector(`[data-custom-count="${t}"]`);
      const n = el ? Math.max(0, parseInt(el.value, 10) || 0) : 0;
      counts[t] = n;
      total += n;
    }
    if (!chapters.length) { toast('请至少选择一个章节'); return; }
    if (!total) { toast('请至少选择 1 道题'); return; }
    for (const t of TYPE_ORDER) {
      if (!counts[t]) continue;
      const pool = Q.filter(q => q.type === t && chapters.includes(q.chapter)).length;
      if (counts[t] > pool) {
        toast(`「${typeLabel(t)}」在所选章节只有 ${pool} 题，无法抽取 ${counts[t]} 题`);
        return;
      }
    }
    const ok = beginExam({ title: '自定义模拟卷', counts, chapters, duration: Math.max(30, Math.ceil(total * 1.5)) });
    if (ok) render({ top: true });
  }

  function startExamTimer() {
    stopExamTimer();
    state.exam.timerId = setInterval(() => {
      const ex = state.exam;
      if (!ex.active || ex.submitted) return;
      const remain = ex.duration - Math.floor((Date.now() - ex.startedAt) / 1000);
      updateExamTimerUI();
      if (remain <= 0) {
        submitExam(true);
        if (state.view === 'exam') render({ top: true });
        else toast('考试时间到，已自动交卷');
      }
    }, 1000);
  }

  function stopExamTimer() {
    if (state.exam && state.exam.timerId) {
      clearInterval(state.exam.timerId);
      state.exam.timerId = null;
    }
  }

  function updateExamTimerUI() {
    const ex = state.exam;
    if (!ex || !ex.active || !ex.startedAt) return;
    const remain = Math.max(0, ex.duration - Math.floor((Date.now() - ex.startedAt) / 1000));
    const el = document.getElementById('examTimer');
    if (el) {
      el.textContent = formatTime(remain);
      el.classList.toggle('urgent', remain <= 60 && remain > 0 && !ex.submitted);
    }
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function isExamAnswered(q) {
    const a = state.exam.answers[q.id];
    if (q.type === 'single' || q.type === 'judge') return a !== undefined;
    if (q.type === 'multi') return Array.isArray(a) && a.length > 0;
    if (q.type === 'fill') return Array.isArray(a) && a.some(v => String(v || '').trim() !== '');
    return !!(state.exam.drafts[q.id] || '').trim();
  }

  function updateExamProgressUI() {
    const ex = state.exam;
    if (!ex || !ex.active || ex.submitted) return;
    let n = 0;
    for (const id of ex.list) if (isExamAnswered(QMAP.get(id))) n += 1;
    const el = document.getElementById('examProgress');
    if (el) el.textContent = `已答 ${n} / ${ex.list.length}`;
    document.querySelectorAll('[data-action="exam-jump"]').forEach(btn => {
      const q = QMAP.get(btn.dataset.qid);
      btn.classList.toggle('answered', q ? isExamAnswered(q) : false);
    });
  }

  function renderExamPaper() {
    const ex = state.exam;
    const remain = Math.max(0, ex.duration - Math.floor((Date.now() - ex.startedAt) / 1000));
    const questions = ex.list.map((id, i) => renderExamQuestion(QMAP.get(id), i + 1)).join('');
    const sheet = ex.list.map((id, i) => `<button class="sheet-btn" type="button" data-action="exam-jump" data-qid="${id}" data-index="${i}">${i + 1}</button>`).join('');
    return `<section class="view exam-paper">
      <div class="exam-toolbar">
        <div><strong>${esc(ex.title)}</strong> <span class="small muted">· ${ex.list.length} 题 · 满分 ${ex.maxScore} 分</span></div>
        <span class="timer ${remain <= 60 ? 'urgent' : ''}" id="examTimer">${formatTime(remain)}</span>
        <span class="small muted" id="examProgress">已答 0 / ${ex.list.length}</span>
        <span class="spacer"></span>
        <button class="btn btn-primary btn-sm" type="button" data-action="exam-submit">交卷</button>
        <button class="btn btn-sm btn-ghost" type="button" data-action="exam-abandon">放弃</button>
      </div>
      <div class="exam-layout">
        <div class="exam-list">${questions}
          <div class="flex" style="justify-content:center;padding:8px 0 4px">
            <button class="btn btn-primary" type="button" data-action="exam-submit">交卷并查看解析</button>
          </div>
        </div>
        <aside class="exam-side">
          <div class="card side-card">
            <h3>答题卡</h3>
            <div class="sheet-grid">${sheet}</div>
            <div class="sheet-legend"><span><i style="background:var(--primary-soft);border:1px solid var(--primary)"></i>已答</span><span><i style="background:var(--surface-2);border:1px solid var(--line)"></i>未答</span></div>
            <div class="small muted mt-12">支持滚动定位。主观题请先写要点，交卷后对照参考答案自评。</div>
          </div>
        </aside>
      </div>
    </section>`;
  }

  function renderExamQuestion(q, n) {
    const ex = state.exam;
    const ans = ex.answers[q.id];
    const ch = CHMAP.get(q.chapter);
    let body = '';
    if (q.type === 'single') {
      body = `<div class="options">${q.options.map((o, i) => `<button type="button" class="option ${ans === i ? 'selected' : ''}" data-action="exam-single" data-qid="${q.id}" data-index="${i}"><span class="letter">${'ABCD'[i]}</span><span class="opt-text">${esc(o)}</span></button>`).join('')}</div>`;
    } else if (q.type === 'judge') {
      body = `<div class="options">
        <button type="button" class="option ${ans === true ? 'selected' : ''}" data-action="exam-judge" data-qid="${q.id}" data-value="true"><span class="letter">√</span><span class="opt-text">正确</span></button>
        <button type="button" class="option ${ans === false ? 'selected' : ''}" data-action="exam-judge" data-qid="${q.id}" data-value="false"><span class="letter">×</span><span class="opt-text">错误</span></button>
      </div>`;
    } else if (q.type === 'multi') {
      const selected = Array.isArray(ans) ? ans : [];
      body = `<div class="options">${q.options.map((o, i) => `<button type="button" class="option ${selected.includes(i) ? 'selected' : ''}" data-action="exam-multi" data-qid="${q.id}" data-index="${i}"><span class="letter">${'ABCD'[i]}</span><span class="opt-text">${esc(o)}</span></button>`).join('')}</div>`;
    } else if (q.type === 'fill') {
      body = `<div class="fill-stem">${renderExamFillStem(q)}</div>`;
    } else {
      body = `<div class="subjective-box"><textarea data-input="exam-draft" data-qid="${q.id}" placeholder="写下答题要点…">${esc(ex.drafts[q.id] || '')}</textarea></div>`;
    }
    return `<article class="card exam-q" id="exam-q-${q.id}">
      <div class="eq-head">
        <span class="eq-no">${n}.</span>
        ${typeChip(q.type)}
        <span class="chip chip-gray">${esc(ch ? ch.label : '')}</span>
        <span class="chip chip-gray">${pointOf(q.type)} 分</span>
        ${q.source ? `<span class="chip chip-gray">${esc(q.source)}</span>` : ''}
      </div>
      <div class="eq-stem">${q.type === 'fill' ? '' : md(q.stem)}</div>
      ${q.type === 'fill' ? `<div class="eq-stem">${renderExamFillStem(q)}</div>` : body}
      ${q.type === 'fill' ? '' : ''}
    </article>`;
  }

  function renderExamFillStem(q) {
    const vals = Array.isArray(state.exam.answers[q.id]) ? state.exam.answers[q.id] : [];
    let out = '';
    let last = 0;
    const re = /\[\[(\d+)\]\]/g;
    let m;
    while ((m = re.exec(q.stem))) {
      out += esc(q.stem.slice(last, m.index));
      const idx = Number(m[1]) - 1;
      const width = clamp(((q.blanks[idx] && q.blanks[idx][0]) || '').length + 2, 4, 22);
      out += `<input class="fill-input" type="text" data-input="exam-fill" data-qid="${q.id}" data-blank="${idx}" value="${esc(vals[idx] || '')}" style="width:${width}ch" autocomplete="off" spellcheck="false" aria-label="第 ${idx + 1} 空">`;
      last = re.lastIndex;
    }
    out += esc(q.stem.slice(last));
    return out;
  }

  function submitExam(auto) {
    const ex = state.exam;
    if (!ex.active || ex.submitted) return;
    stopExamTimer();
    const correctMap = {};
    let objectiveScore = 0;
    let objectiveMax = 0;
    let subjectiveMax = 0;
    for (const id of ex.list) {
      const q = QMAP.get(id);
      if (OBJECTIVE.has(q.type)) {
        const max = pointOf(q.type);
        objectiveMax += max;
        let ok = false;
        if (q.type === 'single') ok = ex.answers[id] === q.answer;
        else if (q.type === 'judge') ok = ex.answers[id] === q.answer;
        else if (q.type === 'multi') ok = arraysEqual(ex.answers[id] || [], q.answers);
        else if (q.type === 'fill') {
          const vals = ex.answers[id] || [];
          ok = q.blanks.every((group, i) => group.some(a => normFill(a) === normFill(vals[i])));
        }
        correctMap[id] = ok;
        if (ok) objectiveScore += max;
        recordObjective(id, ok);
      } else {
        subjectiveMax += pointOf(q.type);
      }
    }
    ex.submitted = true;
    ex.submittedAt = Date.now();
    ex.result = { correct: correctMap, objectiveScore, objectiveMax, subjectiveMax };
    ex.selfChecks = {};
    ex.selfScores = {};
    for (const id of ex.list) {
      const q = QMAP.get(id);
      if (SUBJECTIVE.has(q.type)) {
        ex.selfChecks[id] = q.points.map(() => false);
        ex.selfScores[id] = 0;
      }
    }
    const totalMax = objectiveMax + subjectiveMax;
    const hist = {
      date: new Date().toISOString(),
      title: ex.title,
      score: objectiveScore,
      total: objectiveScore,
      max: totalMax,
      objectiveScore,
      objectiveMax,
      subjectiveScore: 0,
      subjectiveMax,
      selfRated: false,
    };
    user.exams.unshift(hist);
    if (user.exams.length > 30) user.exams = user.exams.slice(0, 30);
    ex.historyIndex = 0;
    saveUser();
    if (auto) toast('时间到，已自动交卷');
  }

  function renderExamResult() {
    const ex = state.exam;
    const r = ex.result;
    if (!r) return renderExamConfig();
    let self = 0;
    for (const id of ex.list) {
      const q = QMAP.get(id);
      if (SUBJECTIVE.has(q.type)) self += ex.selfScores[id] || 0;
    }
    const total = r.objectiveScore + self;
    const totalMax = r.objectiveMax + r.subjectiveMax;
    const questions = ex.list.map((id, i) => renderExamResultQuestion(QMAP.get(id), i + 1)).join('');
    const objectiveAttempted = ex.list.filter(id => OBJECTIVE.has(QMAP.get(id).type)).length;
    return `<section class="view exam-result">
      <div class="card result-banner">
        <div class="eyebrow">Exam Result</div>
        <h2>${esc(ex.title)} · 已完成</h2>
        <div class="result-score"><span class="num" data-result="total">${fmtScore(total)}</span><span class="den">/ ${totalMax} 分</span></div>
        <div class="progress" style="max-width:420px"><i id="resultBar" style="width:${totalMax ? clamp(total / totalMax * 100, 0, 100) : 0}%"></i></div>
        <div class="result-stats mt-12">
          <span>客观题：${fmtScore(r.objectiveScore)} / ${r.objectiveMax}</span>
          <span>主观题自评：<b data-result="self">${fmtScore(self)}</b> / ${r.subjectiveMax}</span>
          <span>客观题数：${objectiveAttempted}</span>
          <span>交卷时间：${formatDate(ex.submittedAt)}</span>
        </div>
        <div class="flex mt-16">
          <button class="btn btn-primary btn-sm" type="button" data-action="exam-restart">重新组卷</button>
          <button class="btn btn-sm" type="button" data-action="exam-review">查看错题</button>
          <button class="btn btn-sm btn-ghost" type="button" data-action="go" data-view="home">返回总览</button>
        </div>
      </div>
      <div class="small muted" style="margin:0 0 12px">主观题请对照采分点勾选自评，分数会实时更新。客观题错题已自动进入错题本。</div>
      <div class="exam-list">${questions}</div>
    </section>`;
  }

  function renderExamResultQuestion(q, n) {
    const ex = state.exam;
    const r = ex.result;
    const ch = CHMAP.get(q.chapter);
    const head = `<div class="eq-head">
      <span class="eq-no">${n}.</span>
      ${typeChip(q.type)}
      <span class="chip chip-gray">${esc(ch ? ch.label : '')}</span>
      <span class="chip chip-gray">${pointOf(q.type)} 分</span>
      ${q.source ? `<span class="chip chip-gray">${esc(q.source)}</span>` : ''}
    </div>`;
    if (OBJECTIVE.has(q.type)) {
      const ok = !!r.correct[q.id];
      let userText = '未作答';
      let correctText = '';
      if (q.type === 'single') {
        const a = ex.answers[q.id];
        if (a !== undefined) userText = `${'ABCD'[a]}. ${q.options[a]}`;
        correctText = `${'ABCD'[q.answer]}. ${q.options[q.answer]}`;
      } else if (q.type === 'judge') {
        const a = ex.answers[q.id];
        if (a !== undefined) userText = a ? '正确' : '错误';
        correctText = q.answer ? '正确' : '错误';
      } else if (q.type === 'multi') {
        const a = ex.answers[q.id] || [];
        if (a.length) userText = a.map(i => 'ABCD'[i]).join('、');
        correctText = q.answers.map(i => 'ABCD'[i]).join('、');
      } else if (q.type === 'fill') {
        const a = ex.answers[q.id] || [];
        if (a.some(v => String(v || '').trim())) userText = a.map((v, i) => `第${i + 1}空：${v || '（空）'}`).join('；');
        correctText = q.blanks.map((g, i) => `第${i + 1}空：${g.join(' / ')}`).join('；');
      }
      return `<article class="card exam-q" id="exam-q-${q.id}">
        ${head}
        <div class="eq-stem">${q.type === 'fill' ? esc(fillStemPlain(q)) : md(q.stem)}</div>
        <div class="feedback ${ok ? 'correct' : 'wrong'}">
          <div class="fb-title">${ok ? '✓ 回答正确' : '✗ 回答错误'} ${ok ? `+${pointOf(q.type)} 分` : '0 分'}</div>
          <div class="fb-answer"><b>你的答案：</b>${esc(userText)}<br><b>正确答案：</b>${esc(correctText)}</div>
          <div class="analysis-box">
            <div class="an-title">解析</div>
            <div class="an-text">${md(q.analysis)}</div>
            ${q.point ? `<div class="point-line">考点：${esc(q.point)}</div>` : ''}
          </div>
        </div>
      </article>`;
    }
    const checks = ex.selfChecks[q.id] || q.points.map(() => false);
    const score = ex.selfScores[q.id] || 0;
    const draft = ex.drafts[q.id] || '';
    return `<article class="card exam-q" id="exam-q-${q.id}">
      ${head}
      <div class="eq-stem">${md(q.stem)}</div>
      ${draft ? `<div class="answer-block"><h4>你的作答</h4><div class="answer-text">${esc(draft)}</div></div>` : ''}
      <div class="answer-block">
        <h4>参考答案</h4>
        <div class="answer-text">${esc(q.answer)}</div>
        <h4 class="mt-12">采分点自评</h4>
        <div class="points">${q.points.map((pt, i) => `<label class="point-check ${checks[i] ? 'checked' : ''}">
          <input type="checkbox" data-input="self-check" data-qid="${q.id}" data-index="${i}" ${checks[i] ? 'checked' : ''}>
          <span>${esc(pt)}</span></label>`).join('')}</div>
        <div class="self-score">自评得分：<b id="self-score-${q.id}">${fmtScore(score)}</b> / ${pointOf(q.type)} 分</div>
      </div>
      <div class="analysis-box">
        <div class="an-title">答题提示</div>
        <div class="an-text">${md(q.analysis)}</div>
      </div>
    </article>`;
  }

  function updateExamResultScore() {
    const ex = state.exam;
    if (!ex.result) return;
    let self = 0;
    for (const id of ex.list) {
      const q = QMAP.get(id);
      if (SUBJECTIVE.has(q.type)) self += ex.selfScores[id] || 0;
    }
    const total = ex.result.objectiveScore + self;
    const totalMax = ex.result.objectiveMax + ex.result.subjectiveMax;
    document.querySelectorAll('[data-result="total"]').forEach(el => { el.textContent = fmtScore(total); });
    document.querySelectorAll('[data-result="self"]').forEach(el => { el.textContent = fmtScore(self); });
    const barEl = document.getElementById('resultBar');
    if (barEl) barEl.style.width = clamp(totalMax ? total / totalMax * 100 : 0, 0, 100) + '%';
    const hist = user.exams[ex.historyIndex];
    if (hist) {
      hist.subjectiveScore = self;
      hist.total = total;
      hist.selfRated = self > 0;
      saveUser();
    }
  }

  /* ---------------- flash ---------------- */
  function renderFlashView() {
    const f = state.flash;
    const cfg = FLASH_DECKS[f.deck] || FLASH_DECKS.short;
    const total = f.list.length;
    const known = f.list.filter(id => isMastered(id)).length;
    const deckButtons = Object.keys(FLASH_DECKS).map(key => {
      const c = FLASH_DECKS[key];
      const n = Q.filter(q => c.types.includes(q.type)).length;
      return `<button class="deck-btn ${key === f.deck ? 'active' : ''}" type="button" data-action="set-deck" data-deck="${key}">${esc(c.label)} ${n}</button>`;
    }).join('');
    const q = currentFlashQ();
    let stage;
    if (!q) {
      stage = `<div class="empty"><div class="empty-icon">🃏</div><h3>这个卡组暂时没有卡片</h3></div>`;
    } else {
      const isFill = q.type === 'fill';
      const frontStem = isFill ? esc(fillStemPlain(q)) : q.stem;
      const back = isFill
        ? `<div class="fc-answer">${q.blanks.map((g, i) => `第 ${i + 1} 空：${esc(g.join(' / '))}`).join('<br>')}</div>
           <div class="analysis-box"><div class="an-title">解析</div><div class="an-text">${md(q.analysis)}</div></div>`
        : `<div class="fc-answer">${esc(q.answer)}</div>
           <div class="analysis-box"><div class="an-title">采分点</div><ul class="fc-points">${q.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>`;
      stage = `<div class="flash-stage">
        <div class="flash-counter"><span>${esc(cfg.label)}</span><span>第 ${f.index + 1} / ${total} 张 · 已记住 ${known}</span></div>
        <div class="flash-card ${f.flipped ? 'flipped' : ''}" data-action="flash-flip" role="button" tabindex="0" aria-label="点击翻转卡片">
          <div class="flash-inner">
            <div class="flash-face front">
              <div class="fc-label">${typeChip(q.type)} <span class="chip chip-gray">${esc(chapterLabel(q.chapter))}</span>${sourceChip(q)}</div>
              <div class="fc-body">${isFill ? frontStem : md(q.stem)}</div>
              <div class="fc-hint">点击卡片或按空格键翻转</div>
            </div>
            <div class="flash-face back">
              <div class="fc-label">参考答案${q.point ? ` · ${esc(q.point)}` : ''}</div>
              <div>${back}</div>
              <div class="fc-hint">再点一次翻回正面</div>
            </div>
          </div>
        </div>
        <div class="flash-actions">
          <div class="fa-left">
            <button class="btn btn-sm" type="button" data-action="flash-prev">← 上一张</button>
            <button class="btn btn-sm" type="button" data-action="flash-next">下一张 →</button>
            <button class="btn btn-sm btn-ghost" type="button" data-action="flash-shuffle">🔀 打乱</button>
          </div>
          <div class="fa-right">
            <button class="btn btn-sm btn-danger" type="button" data-action="flash-unknown">没记住</button>
            <button class="btn btn-sm btn-green" type="button" data-action="flash-known">已记住 ✓</button>
          </div>
        </div>
      </div>`;
    }
    return `<section class="view flash-view">
      <div class="page-head">
        <div><div class="eyebrow">Flashcards</div><h1>背诵闪卡</h1><p class="sub">先想再翻，按空格翻转；没记住的卡片会进入错题本。</p></div>
        <span class="chip chip-gray">${esc(cfg.label)} · ${total} 张</span>
      </div>
      <div class="deck-row">${deckButtons}</div>
      <div class="flash-layout">
        <div>${stage}</div>
        <aside>
          <div class="card side-card">
            <h3>本组进度</h3>
            <div class="side-stats">
              <div><b>${total}</b><span>卡片数</span></div>
              <div><b>${known}</b><span>已记住</span></div>
              <div><b>${pctText(known, total)}</b><span>掌握率</span></div>
              <div><b>${total ? (f.index + 1) + '/' + total : '0/0'}</b><span>当前位置</span></div>
            </div>
            <div class="mt-12">${bar(total ? known / total * 100 : 0, 'thin')}</div>
          </div>
          <div class="card side-card">
            <h3>快捷键</h3>
            <div class="small muted" style="line-height:1.9">
              <div><span class="chip chip-gray">空格</span> 翻转</div>
              <div><span class="chip chip-gray">← / →</span> 上一张 / 下一张</div>
              <div><span class="chip chip-gray">1</span> 已记住</div>
              <div><span class="chip chip-gray">2</span> 没记住</div>
            </div>
            <div class="small muted mt-12">“已记住”会把题目标记为已掌握；“没记住”会加入错题本。</div>
          </div>
        </aside>
      </div>
    </section>`;
  }

  function fillStemPlain(q) {
    return (q.stem || '').replace(/\[\[(\d+)\]\]/g, (m, n) => `（ ${n} ）`).replace(/\*\*([^*]+)\*\*/g, '$1');
  }

  /* ---------------- review ---------------- */
  function renderReviewView() {
    const r = state.review;
    const wrongQs = Q.filter(q => user.wrong[q.id]);
    const favQs = Q.filter(q => user.fav[q.id]);
    const tabs = `<div class="tabs">
      <button class="tab ${r.tab === 'wrong' ? 'active' : ''}" type="button" data-action="review-tab" data-tab="wrong">错题本 ${wrongQs.length}</button>
      <button class="tab ${r.tab === 'fav' ? 'active' : ''}" type="button" data-action="review-tab" data-tab="fav">我的收藏 ${favQs.length}</button>
      <button class="tab ${r.tab === 'exams' ? 'active' : ''}" type="button" data-action="review-tab" data-tab="exams">模考记录 ${user.exams.length}</button>
    </div>`;
    let content;
    if (r.tab === 'wrong') content = renderReviewList(wrongQs, 'wrong');
    else if (r.tab === 'fav') content = renderReviewList(favQs, 'fav');
    else content = renderExamHistory();
    return `<section class="view review-view">
      <div class="page-head">
        <div><div class="eyebrow">Review</div><h1>错题本与收藏</h1><p class="sub">错题自动收录；答对后可点击“标记掌握”消灭错题。</p></div>
        <div class="flex">
          ${wrongQs.length ? `<button class="btn btn-sm btn-soft" type="button" data-action="practice-wrong">重练全部错题</button>` : ''}
          ${favQs.length ? `<button class="btn btn-sm" type="button" data-action="practice-fav">重练收藏</button>` : ''}
        </div>
      </div>
      ${tabs}
      ${content}
      ${renderBackupPanel()}
    </section>`;
  }

  function renderReviewList(list, type) {
    if (!list.length) {
      return `<div class="empty"><div class="empty-icon">${type === 'wrong' ? '🎉' : '⭐'}</div><h3>${type === 'wrong' ? '错题本空空如也' : '还没有收藏题目'}</h3><p>${type === 'wrong' ? '去刷题吧，答错的题会自动出现在这里。' : '刷题时点击“收藏”即可加入这里。'}</p><button class="btn btn-primary mt-12" type="button" data-action="start-practice" data-status="all">去刷题</button></div>`;
    }
    return `<div class="review-list">${list.map(q => `<div class="card review-item">
      <div class="ri-top">${typeChip(q.type)}<span class="chip chip-gray">${esc(chapterLabel(q.chapter))}</span>${sourceChip(q)}</div>
      <div class="ri-stem">${md(q.stem.replace(/\[\[(\d+)\]\]/g, '（　）'))}</div>
      <div class="ri-actions">
        <button class="btn btn-xs btn-soft" type="button" data-action="practice-one" data-qid="${q.id}" data-status="${type === 'wrong' ? 'wrong' : 'fav'}">重练本题</button>
        ${type === 'wrong' ? `<button class="btn btn-xs btn-ghost" type="button" data-action="mark-mastered" data-qid="${q.id}">标记掌握</button><button class="btn btn-xs btn-danger" type="button" data-action="remove-wrong" data-qid="${q.id}">移出错题本</button>` : `<button class="btn btn-xs btn-ghost" type="button" data-action="toggle-fav" data-qid="${q.id}">取消收藏</button>`}
      </div>
    </div>`).join('')}</div>`;
  }

  function renderExamHistory() {
    if (!user.exams.length) {
      return `<div class="empty"><div class="empty-icon">🧪</div><h3>还没有模考记录</h3><p>去模拟组卷做一套，交卷后会记录在这里。</p><button class="btn btn-primary mt-12" type="button" data-action="go" data-view="exam">开始组卷</button></div>`;
    }
    return `<div class="exam-history">${user.exams.map(e => `<div class="exam-history-item">
      <span>${formatDate(e.date)} · ${esc(e.title || '模拟考试')}</span>
      <b>${fmtScore(e.total)} / ${e.max} 分</b>
    </div>`).join('')}</div>`;
  }

  function renderBackupPanel() {
    return `<div class="card card-pad backup-panel">
      <h3>数据备份</h3>
      <p class="small muted">答题记录、错题本、收藏、知识点掌握和模考记录保存在本机浏览器。换设备或清理浏览器前建议导出 JSON 备份。</p>
      <div class="backup-actions">
        <button class="btn btn-sm" type="button" data-action="export-data">导出备份</button>
        <button class="btn btn-sm" type="button" data-action="import-data">导入备份</button>
        <button class="btn btn-sm btn-danger" type="button" data-action="reset-data">清空所有记录</button>
      </div>
    </div>`;
  }

  function formatDate(iso) {
    try {
      const d = new Date(iso);
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch (e) { return ''; }
  }

  /* ---------------- modal / toast ---------------- */
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toastEl.classList.remove('show'), 2300);
  }

  function openModal({ title, body, actions }) {
    modalActions = actions || [];
    modalRoot.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h3>${esc(title)}</h3>
      <p>${body || ''}</p>
      <div class="modal-actions">${modalActions.map((a, i) => `<button class="btn ${a.cls || ''}" type="button" data-modal-index="${i}">${esc(a.label)}</button>`).join('')}</div>
    </div>`;
    modalRoot.classList.add('open');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.querySelectorAll('[data-modal-index]').forEach(btn => {
      btn.addEventListener('click', () => {
        const a = modalActions[Number(btn.dataset.modalIndex)];
        if (a && a.onClick) a.onClick();
      });
    });
  }

  function closeModal() {
    modalRoot.classList.remove('open');
    modalRoot.setAttribute('aria-hidden', 'true');
    modalRoot.innerHTML = '';
    modalActions = [];
  }

  function confirmModal(title, body, onConfirm, confirmLabel) {
    openModal({
      title,
      body,
      actions: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        { label: confirmLabel || '确认', cls: 'btn-primary', onClick: () => { closeModal(); onConfirm(); } },
      ],
    });
  }

  /* ---------------- theme ---------------- */
  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    const btn = document.getElementById('themeBtn');
    if (btn) btn.textContent = t === 'dark' ? '☀️' : '🌙';
  }

  /* ---------------- export / import / reset ---------------- */
  function exportData() {
    const blob = new Blob([JSON.stringify(user, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    a.href = url;
    a.download = `毛概复习数据-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('已导出备份文件');
  }

  function importData() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || ''));
          if (!data || typeof data !== 'object' || (!data.progress && !data.wrong && !data.knowledge && !data.exams)) {
            throw new Error('不是有效的备份文件');
          }
          confirmModal('导入备份', '导入后将覆盖当前本机记录，确定继续吗？', () => {
            stopExamTimer();
            user = normalizeUser(data);
            saveUser();
            applyTheme(user.settings.theme);
            resetRuntimeState();
            render({ top: true });
            toast('备份已导入');
          }, '覆盖并导入');
        } catch (e) {
          toast('导入失败：' + (e.message || '文件格式错误'));
        }
      };
      reader.onerror = () => toast('读取文件失败');
      reader.readAsText(file, 'utf-8');
    };
    inp.click();
  }

  function resetRuntimeState() {
    stopExamTimer();
    state.knowledge = defaultKnowledgeState();
    state.practice = defaultPracticeState();
    state.exam = defaultExamState();
    state.flash = defaultFlashState();
    state.review = defaultReviewState();
  }

  function resetAllData() {
    confirmModal('清空所有记录', '将删除本机的答题记录、错题本、收藏、知识点掌握和模考记录，且不可恢复。确定清空吗？', () => {
      const theme = user.settings.theme;
      user = defaultUser();
      user.settings.theme = theme;
      saveUser();
      resetRuntimeState();
      render({ top: true });
      toast('已清空所有记录');
    }, '清空');
  }

  /* ---------------- action handlers ---------------- */
  function onMainClick(e) {
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const action = t.dataset.action;
    const qid = t.dataset.qid;

    switch (action) {
      /* navigation */
      case 'go': { const v = t.dataset.view; if (v) go(v); break; }
      case 'open-chapter': { if (t.dataset.chapter) goChapter(t.dataset.chapter); break; }
      case 'open-section': { if (t.dataset.chapter && t.dataset.section) openSection(t.dataset.chapter, t.dataset.section); break; }

      /* practice filters / start */
      case 'start-type': { startPracticeWith({ type: t.dataset.type }); break; }
      case 'start-practice': {
        const filters = { status: t.dataset.status || 'all' };
        if (t.dataset.chapter) filters.chapter = t.dataset.chapter;
        startPracticeWith(filters);
        break;
      }
      case 'practice-wrong': { startPracticeWith({ status: 'wrong' }); break; }
      case 'practice-fav': { startPracticeWith({ status: 'fav' }); break; }
      case 'practice-one': { practiceOne(qid, t.dataset.status); break; }
      case 'shuffle-practice': {
        state.practice.list = shuffle(state.practice.list);
        state.practice.index = 0;
        render({ preserve: true });
        requestAnimationFrame(() => { const el = document.querySelector('.q-card'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
        break;
      }
      case 'clear-filters': {
        state.practice.filters = { type: 'all', chapter: 'all', status: 'all', q: '' };
        state.practice.sig = null;
        state.practice.index = 0;
        render({ top: true });
        break;
      }
      case 'refresh-practice': { refreshPracticeList(); render({ preserve: true }); break; }

      /* practice answering */
      case 'answer-single': { answerPracticeSingle(QMAP.get(qid), Number(t.dataset.index)); break; }
      case 'answer-judge': { answerPracticeJudge(QMAP.get(qid), t.dataset.value === 'true'); break; }
      case 'toggle-multi': { togglePracticeMulti(QMAP.get(qid), Number(t.dataset.index)); break; }
      case 'submit-multi': { submitPracticeMulti(QMAP.get(qid)); break; }
      case 'check-fill': { checkPracticeFill(QMAP.get(qid)); break; }
      case 'fill-hint': { if (qid) { state.practice.hint[qid] = true; render({ preserve: true }); } break; }
      case 'show-answer': { if (qid) { state.practice.revealed[qid] = !state.practice.revealed[qid]; render({ preserve: true }); } break; }
      case 'reset-question': {
        if (!qid) break;
        const p = state.practice;
        delete p.answered[qid]; delete p.multiSelected[qid]; delete p.fillValues[qid];
        delete p.revealed[qid]; delete p.draft[qid]; delete p.checks[qid]; delete p.hint[qid];
        render({ preserve: true });
        break;
      }
      case 'prev-q': { goPracticeIndex(state.practice.index - 1); break; }
      case 'next-q': { goPracticeIndex(state.practice.index + 1); break; }
      case 'jump-q': { goPracticeIndex(Number(t.dataset.index)); break; }
      case 'mark-mastered': { if (qid) { setMastered(qid, true); render({ preserve: true }); } break; }
      case 'mark-unmastered': { if (qid) { setMastered(qid, false); render({ preserve: true }); } break; }
      case 'add-wrong': { if (qid) { addWrong(qid); render({ preserve: true }); } break; }
      case 'remove-wrong': { if (qid) { removeWrong(qid); render({ preserve: true }); } break; }
      case 'toggle-fav': { if (qid) { toggleFav(qid); render({ preserve: true }); } break; }

      /* knowledge */
      case 'mark-section': {
        const sid = t.dataset.section;
        if (sid) {
          if (user.knowledge[sid]) delete user.knowledge[sid];
          else user.knowledge[sid] = true;
          saveUser();
          render({ preserve: true });
        }
        break;
      }
      case 'expand-all': {
        const ch = CHMAP.get(state.knowledge.chapter);
        if (ch) { ch.sections.forEach(s => { delete state.knowledge.collapsed[s.id]; }); render({ preserve: true }); }
        break;
      }
      case 'collapse-all': {
        const ch = CHMAP.get(state.knowledge.chapter);
        if (ch) { ch.sections.forEach(s => { state.knowledge.collapsed[s.id] = true; }); render({ preserve: true }); }
        break;
      }
      case 'clear-knowledge-search': { state.knowledge.query = ''; render({ top: true }); break; }

      /* flash */
      case 'set-deck': { state.flash.deck = t.dataset.deck; state.flash.sig = null; state.flash.index = 0; state.flash.flipped = false; render({ top: true }); break; }
      case 'flash-flip': {
        state.flash.flipped = !state.flash.flipped;
        const card = document.querySelector('.flash-card');
        if (card) card.classList.toggle('flipped', state.flash.flipped);
        break;
      }
      case 'flash-prev': { flashMove(-1); break; }
      case 'flash-next': { flashMove(1); break; }
      case 'flash-shuffle': { state.flash.list = shuffle(state.flash.list); state.flash.index = 0; state.flash.flipped = false; render({ preserve: true }); break; }
      case 'flash-known': { flashKnown(true); break; }
      case 'flash-unknown': { flashKnown(false); break; }

      /* exam */
      case 'exam-start': { const ok = startExam(t.dataset.mode); if (ok) render({ top: true }); break; }
      case 'exam-start-custom': { startExamCustom(); break; }
      case 'exam-single': { examAnswerSingle(qid, Number(t.dataset.index)); break; }
      case 'exam-judge': { examAnswerJudge(qid, t.dataset.value === 'true'); break; }
      case 'exam-multi': { examAnswerMulti(qid, Number(t.dataset.index)); break; }
      case 'exam-jump': { const el = document.getElementById('exam-q-' + t.dataset.qid); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); break; }
      case 'exam-submit': { confirmSubmitExam(); break; }
      case 'exam-abandon': { confirmModal('放弃本场考试', '当前作答不会保存，确定放弃吗？', () => { stopExamTimer(); state.exam = defaultExamState(); render({ top: true }); }, '放弃'); break; }
      case 'exam-restart': { stopExamTimer(); state.exam = defaultExamState(); render({ top: true }); break; }
      case 'exam-review': { startPracticeWith({ status: 'wrong' }); break; }

      /* review */
      case 'review-tab': { state.review.tab = t.dataset.tab; render({ preserve: true }); break; }
      case 'export-data': { exportData(); break; }
      case 'import-data': { importData(); break; }
      case 'reset-data': { resetAllData(); break; }
      case 'refresh-home': { render({ top: true }); break; }

      default: break;
    }
  }

  function answerPracticeSingle(q, idx) {
    if (!q || q.type !== 'single') return;
    const p = state.practice;
    if (p.answered[q.id]) return;
    const correct = idx === q.answer;
    p.answered[q.id] = { correct, selected: idx };
    recordObjective(q.id, correct);
    render({ preserve: true });
  }

  function answerPracticeJudge(q, value) {
    if (!q || q.type !== 'judge') return;
    const p = state.practice;
    if (p.answered[q.id]) return;
    const correct = value === q.answer;
    p.answered[q.id] = { correct, selected: value };
    recordObjective(q.id, correct);
    render({ preserve: true });
  }

  function togglePracticeMulti(q, idx) {
    if (!q || q.type !== 'multi') return;
    const p = state.practice;
    if (p.answered[q.id]) return;
    const arr = (p.multiSelected[q.id] || []).slice();
    const at = arr.indexOf(idx);
    if (at >= 0) arr.splice(at, 1);
    else arr.push(idx);
    p.multiSelected[q.id] = arr.sort((a, b) => a - b);
    render({ preserve: true });
  }

  function submitPracticeMulti(q) {
    if (!q || q.type !== 'multi') return;
    const p = state.practice;
    if (p.answered[q.id]) return;
    const selected = (p.multiSelected[q.id] || []).slice().sort((a, b) => a - b);
    if (!selected.length) return;
    const correct = arraysEqual(selected, q.answers);
    p.answered[q.id] = { correct, selected };
    recordObjective(q.id, correct);
    render({ preserve: true });
  }

  function checkPracticeFill(q) {
    if (!q || q.type !== 'fill') return;
    const p = state.practice;
    if (p.answered[q.id]) return;
    const inputs = main.querySelectorAll(`input[data-input="fill"][data-qid="${q.id}"]`);
    const values = [];
    inputs.forEach(inp => { values[Number(inp.dataset.blank)] = inp.value; });
    p.fillValues[q.id] = values;
    const perBlank = q.blanks.map((group, i) => group.some(a => normFill(a) === normFill(values[i])));
    const correct = perBlank.every(Boolean);
    p.answered[q.id] = { correct, values, perBlank };
    recordObjective(q.id, correct);
    render({ preserve: true });
  }

  function flashMove(delta) {
    const f = state.flash;
    if (!f.list.length) return;
    f.index = (f.index + delta + f.list.length) % f.list.length;
    f.flipped = false;
    render({ preserve: true });
  }

  function flashKnown(known) {
    const q = currentFlashQ();
    if (!q) return;
    if (known) setMastered(q.id, true);
    else {
      const p = ensureProgress(q.id);
      p.mastered = false;
      p.wrong = (p.wrong || 0) + 1;
      user.wrong[q.id] = true;
      saveUser();
    }
    const f = state.flash;
    f.flipped = false;
    f.index = (f.index + 1) % f.list.length;
    render({ preserve: true });
  }

  function examAnswerSingle(qid, idx) {
    if (state.exam.submitted) return;
    const q = QMAP.get(qid);
    if (!q || q.type !== 'single') return;
    state.exam.answers[qid] = idx;
    const el = document.getElementById('exam-q-' + qid);
    if (el) el.querySelectorAll('.option').forEach((btn, i) => btn.classList.toggle('selected', i === idx));
    updateExamProgressUI();
  }

  function examAnswerJudge(qid, value) {
    if (state.exam.submitted) return;
    const q = QMAP.get(qid);
    if (!q || q.type !== 'judge') return;
    state.exam.answers[qid] = value;
    const el = document.getElementById('exam-q-' + qid);
    if (el) el.querySelectorAll('.option').forEach(btn => btn.classList.toggle('selected', (btn.dataset.value === 'true') === value));
    updateExamProgressUI();
  }

  function examAnswerMulti(qid, idx) {
    if (state.exam.submitted) return;
    const q = QMAP.get(qid);
    if (!q || q.type !== 'multi') return;
    const arr = (Array.isArray(state.exam.answers[qid]) ? state.exam.answers[qid] : []).slice();
    const at = arr.indexOf(idx);
    if (at >= 0) arr.splice(at, 1);
    else arr.push(idx);
    arr.sort((a, b) => a - b);
    state.exam.answers[qid] = arr;
    const el = document.getElementById('exam-q-' + qid);
    if (el) el.querySelectorAll('.option').forEach((btn, i) => btn.classList.toggle('selected', arr.includes(i)));
    updateExamProgressUI();
  }

  function confirmSubmitExam() {
    const ex = state.exam;
    if (!ex.active || ex.submitted) return;
    const unanswered = ex.list.filter(id => !isExamAnswered(QMAP.get(id))).length;
    confirmModal('确认交卷', unanswered ? `还有 ${unanswered} 道题未作答，确定现在交卷吗？` : '所有题目都已作答，确定交卷并查看解析吗？', () => {
      submitExam(false);
      render({ top: true });
    }, '交卷');
  }

  /* ---------------- change handlers ---------------- */
  function onMainChange(e) {
    const el = e.target;
    if (!el || !el.dataset) return;
    if (el.dataset.filter) {
      const key = el.dataset.filter;
      state.practice.filters[key] = el.value;
      state.practice.sig = null;
      state.practice.index = 0;
      render({ top: true });
      return;
    }
    if (el.dataset.input === 'point-check') {
      const qid = el.dataset.qid;
      const q = QMAP.get(qid);
      const idx = Number(el.dataset.index);
      if (!q) return;
      const checks = state.practice.checks[qid] || q.points.map(() => false);
      checks[idx] = !!el.checked;
      state.practice.checks[qid] = checks;
      const label = el.closest('.point-check');
      if (label) label.classList.toggle('checked', el.checked);
      const count = document.getElementById('point-count-' + qid);
      if (count) count.textContent = `已勾选 ${checks.filter(Boolean).length} / ${q.points.length} 个采分点`;
      return;
    }
    if (el.dataset.input === 'self-check') {
      const qid = el.dataset.qid;
      const q = QMAP.get(qid);
      const idx = Number(el.dataset.index);
      if (!q) return;
      const checks = state.exam.selfChecks[qid] || q.points.map(() => false);
      checks[idx] = !!el.checked;
      state.exam.selfChecks[qid] = checks;
      const max = pointOf(q.type);
      const score = Math.round(max * (checks.filter(Boolean).length / q.points.length) * 10) / 10;
      state.exam.selfScores[qid] = score;
      const label = el.closest('.point-check');
      if (label) label.classList.toggle('checked', el.checked);
      const scoreEl = document.getElementById('self-score-' + qid);
      if (scoreEl) scoreEl.textContent = fmtScore(score);
      updateExamResultScore();
      return;
    }
  }

  /* ---------------- input handlers ---------------- */
  function onMainInput(e) {
    const el = e.target;
    if (!el || !el.dataset) return;
    if (el.dataset.input === 'practice-search') {
      state.practice.filters.q = el.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.practice.index = 0;
        state.practice.sig = null;
        render({ preserve: true, focusSelector: '[data-input="practice-search"]' });
      }, 260);
      return;
    }
    if (el.dataset.input === 'knowledge-search') {
      state.knowledge.query = el.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        render({ preserve: true, focusSelector: '[data-input="knowledge-search"]' });
      }, 220);
      return;
    }
    if (el.dataset.input === 'fill') {
      const qid = el.dataset.qid;
      const idx = Number(el.dataset.blank);
      const vals = state.practice.fillValues[qid] || [];
      vals[idx] = el.value;
      state.practice.fillValues[qid] = vals;
      return;
    }
    if (el.dataset.input === 'draft') {
      state.practice.draft[el.dataset.qid] = el.value;
      return;
    }
    if (el.dataset.input === 'exam-fill') {
      const qid = el.dataset.qid;
      const idx = Number(el.dataset.blank);
      const vals = Array.isArray(state.exam.answers[qid]) ? state.exam.answers[qid] : [];
      vals[idx] = el.value;
      state.exam.answers[qid] = vals;
      updateExamProgressUI();
      return;
    }
    if (el.dataset.input === 'exam-draft') {
      state.exam.drafts[el.dataset.qid] = el.value;
      updateExamProgressUI();
      return;
    }
  }

  /* ---------------- toggle (details) ---------------- */
  function onMainToggle(e) {
    const el = e.target;
    if (el && el.matches && el.matches('details.k-section')) {
      const id = el.dataset.sectionId;
      if (id) state.knowledge.collapsed[id] = !el.open;
    }
  }

  /* ---------------- keyboard ---------------- */
  function onKeydown(e) {
    if (modalRoot.classList.contains('open')) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
    if (e.key === 'Enter' && e.target && e.target.dataset && e.target.dataset.input === 'fill') {
      e.preventDefault();
      checkPracticeFill(QMAP.get(e.target.dataset.qid));
      return;
    }
    if (typing) return;

    if (state.view === 'practice') {
      const q = currentPracticeQ();
      if (!q) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); goPracticeIndex(state.practice.index + 1); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPracticeIndex(state.practice.index - 1); return; }
      if (state.practice.answered[q.id]) return;
      if (q.type === 'single' && /^[a-dA-D]$/.test(e.key)) {
        e.preventDefault();
        answerPracticeSingle(q, 'ABCD'.indexOf(e.key.toUpperCase()));
      } else if (q.type === 'judge') {
        if (e.key === 't' || e.key === 'T' || e.key === '1') { e.preventDefault(); answerPracticeJudge(q, true); }
        else if (e.key === 'f' || e.key === 'F' || e.key === '2') { e.preventDefault(); answerPracticeJudge(q, false); }
      }
      return;
    }

    if (state.view === 'flash') {
      const f = state.flash;
      if (e.key === ' ') { e.preventDefault(); state.flash.flipped = !state.flash.flipped; const card = document.querySelector('.flash-card'); if (card) card.classList.toggle('flipped', state.flash.flipped); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); flashMove(1); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); flashMove(-1); return; }
      if (e.key === '1') { e.preventDefault(); flashKnown(true); return; }
      if (e.key === '2') { e.preventDefault(); flashKnown(false); return; }
    }
  }

  /* ---------------- init ---------------- */
  function init() {
    applyTheme(user.settings.theme);
    const themeBtn = document.getElementById('themeBtn');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        user.settings.theme = next;
        saveUser();
      });
    }
    const menuBtn = document.getElementById('menuBtn');
    if (menuBtn) {
      menuBtn.addEventListener('click', () => {
        const nav = document.getElementById('mainNav');
        if (nav) nav.classList.toggle('open');
      });
    }
    document.getElementById('mainNav').addEventListener('click', e => {
      if (e.target.closest('a')) closeMobileMenu();
    });
    window.addEventListener('hashchange', () => render({ top: true }));
    main.addEventListener('click', onMainClick);
    main.addEventListener('change', onMainChange);
    main.addEventListener('input', onMainInput);
    main.addEventListener('toggle', onMainToggle, true);
    modalRoot.addEventListener('click', e => { if (e.target === modalRoot) closeModal(); });
    document.addEventListener('keydown', onKeydown);
    if (!location.hash) {
      history.replaceState(null, '', '#home');
    }
    render({ top: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
