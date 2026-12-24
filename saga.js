(function initSaga() {
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const BEAT_LENGTH = 34;
  const statusEl = document.getElementById('saga-status');
  const announceEl = document.getElementById('saga-announce');
  const view = document.getElementById('chapter-view');
  const rail = document.getElementById('chapter-rail');
  const toTop = document.getElementById('to-top');
  const progressBar = document.getElementById('book-progress-bar');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let total = 0;
  let releasedThrough = 0;
  let acts = [];
  let chapterByNumber = new Map();
  let currentChapter = 1;
  let renderedOnce = false;
  let codexCategory = 'all';
  let codexEntries = [];

  function roman(n) {
    return ROMAN[n] || String(n);
  }

  function sealedLabel(n) {
    return `Chapter ${n} — Sealed. Drops when the Alpha says so.`;
  }

  function actFor(n) {
    return acts.find((act) => n >= act.chapterRange[0] && n <= act.chapterRange[1]) || null;
  }

  function releasedChapter(n) {
    return chapterByNumber.get(n) || null;
  }

  function parseHash() {
    const raw = window.location.hash;
    if (!raw || raw === '#') return { type: 'default' };
    const match = /^#chapter-(\d+)$/.exec(raw);
    if (!match) return { type: 'default' };
    const n = Number(match[1]);
    if (n < 1 || n > total) return { type: 'missing' };
    return { type: 'chapter', n };
  }

  function appendBody(parent, body) {
    const blocks = String(body).replace(/\r\n/g, '\n').split(/\n{2,}/);
    for (const block of blocks) {
      const text = block.replace(/^\n+|\n+$/g, '');
      if (text.trim() === '') continue;
      const p = document.createElement('p');
      const lines = text.split('\n');
      lines.forEach((line, index) => {
        if (index > 0) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line));
      });
      if (!text.includes('\n') && text.trim().length <= BEAT_LENGTH) p.classList.add('is-beat');
      parent.appendChild(p);
    }
  }

  function makePagerLink(n, text) {
    const link = document.createElement('a');
    link.className = 'btn secondary';
    link.href = `#chapter-${n}`;
    link.textContent = text;
    return link;
  }

  function makeDisabled(text) {
    const span = document.createElement('span');
    span.className = 'btn secondary is-disabled';
    span.setAttribute('aria-disabled', 'true');
    span.textContent = text;
    return span;
  }

  function makePager(n) {
    const nav = document.createElement('nav');
    nav.className = 'chapter-pager';
    nav.setAttribute('aria-label', 'Chapter');
    nav.appendChild(n > 1 ? makePagerLink(n - 1, '← Previous') : makeDisabled('← Previous'));

    const label = document.createElement('span');
    label.className = 'pager-label';
    label.textContent = `Chapter ${n} of ${total}`;
    nav.appendChild(label);

    nav.appendChild(n < total ? makePagerLink(n + 1, 'Next →') : makeDisabled('Next →'));
    return nav;
  }

  function appendBanner(n) {
    const act = actFor(n);
    if (!act) return;
    const banner = document.createElement('header');
    banner.className = 'chapter-banner';
    const kicker = document.createElement('p');
    kicker.className = 'chapter-kicker';
    kicker.textContent = `Act ${roman(act.number)}`;
    const name = document.createElement('p');
    name.className = 'chapter-act-name';
    name.textContent = act.title;
    banner.append(kicker, name);
    view.appendChild(banner);
  }

  function makeHeading(n, visibleTitle, accessiblePrefix) {
    const row = document.createElement('div');
    row.className = 'chapter-heading';
    const num = document.createElement('p');
    num.className = 'chapter-num';
    num.setAttribute('aria-hidden', 'true');
    num.textContent = String(n).padStart(2, '0');
    const heading = document.createElement('h2');
    heading.className = 'chapter-title';
    heading.tabIndex = -1;
    heading.id = 'chapter-title';
    if (accessiblePrefix) {
      const hidden = document.createElement('span');
      hidden.className = 'visually-hidden';
      hidden.textContent = accessiblePrefix;
      heading.appendChild(hidden);
    }
    heading.appendChild(document.createTextNode(visibleTitle));
    row.append(num, heading);
    return { row, heading };
  }

  function playEntrance() {
    view.classList.remove('is-shown');
    void view.offsetWidth;
    view.classList.add('is-shown');
  }

  function focusHeading(heading, n) {
    if (!heading) return;
    if (renderedOnce || n !== 1) {
      view.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
    if (renderedOnce) heading.focus({ preventScroll: true });
  }

  function announce(message) {
    if (!renderedOnce) return;
    announceEl.textContent = '';
    announceEl.textContent = message;
  }

  function renderMissing() {
    view.replaceChildren();
    const sheet = document.createElement('div');
    sheet.className = 'chapter-sheet chapter-missing';
    const heading = document.createElement('h2');
    heading.tabIndex = -1;
    heading.id = 'chapter-title';
    heading.textContent = 'This chapter is not in the book.';
    const link = document.createElement('a');
    link.className = 'btn secondary';
    link.href = '#chapter-1';
    link.textContent = 'Read Chapter 1';
    sheet.append(heading, link, makeTopControl());
    view.appendChild(sheet);
    document.title = 'The Saga · NIKO';
    playEntrance();
    focusHeading(heading, 0);
    announce('This chapter is not in the book.');
    renderedOnce = true;
  }

  function renderReleased(chapter) {
    view.replaceChildren();
    appendBanner(chapter.number);
    const sheet = document.createElement('div');
    sheet.className = 'chapter-sheet';
    const { row, heading } = makeHeading(chapter.number, chapter.title, `Chapter ${chapter.number}: `);
    sheet.appendChild(row);

    const topPager = makePager(chapter.number);
    topPager.classList.add('pager-top');
    sheet.appendChild(topPager);

    const body = document.createElement('div');
    body.className = 'chapter-body';
    appendBody(body, chapter.body);
    sheet.appendChild(body);

    const end = document.createElement('div');
    end.className = 'chapter-end';
    end.setAttribute('aria-hidden', 'true');
    sheet.appendChild(end);
    if (chapter.number === releasedThrough) appendDropAlert(sheet);
    sheet.appendChild(makePager(chapter.number));
    sheet.appendChild(makeTopControl());
    view.appendChild(sheet);

    document.title = `Chapter ${chapter.number} — ${chapter.title} · NIKO`;
    playEntrance();
    focusHeading(heading, chapter.number);
    announce(`Chapter ${chapter.number}, ${chapter.title}`);
    renderedOnce = true;
  }

  function renderSealed(n) {
    view.replaceChildren();
    appendBanner(n);
    const sheet = document.createElement('div');
    sheet.className = 'chapter-sheet';
    const panel = document.createElement('div');
    panel.className = 'sealed-panel';
    const diamond = document.createElement('div');
    diamond.className = 'sealed-diamond';
    diamond.setAttribute('aria-hidden', 'true');
    const heading = document.createElement('h2');
    heading.tabIndex = -1;
    heading.id = 'chapter-title';
    heading.textContent = sealedLabel(n);
    panel.append(diamond, heading);
    sheet.appendChild(panel);
    appendDropAlert(sheet);
    sheet.append(makePager(n), makeTopControl());
    view.appendChild(sheet);

    document.title = `Chapter ${n} — Sealed · NIKO`;
    playEntrance();
    focusHeading(heading, n);
    announce(sealedLabel(n));
    renderedOnce = true;
  }

  function updateCurrent(n) {
    document.querySelectorAll('.chapter-link').forEach((link) => {
      if (Number(link.dataset.chapter) === n) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('.act-card').forEach((card) => {
      const start = Number(card.dataset.start);
      const end = Number(card.dataset.end);
      const on = n >= start && n <= end;
      card.classList.toggle('is-current', on);
      if (on) card.setAttribute('aria-current', 'true');
      else card.removeAttribute('aria-current');
    });
    if (!rail.open) return;
    const active = rail.querySelector('.chapter-link[aria-current="true"]');
    if (!active) return;
    const railRect = rail.getBoundingClientRect();
    const linkRect = active.getBoundingClientRect();
    if (linkRect.top < railRect.top) {
      rail.scrollTop -= railRect.top - linkRect.top + 12;
    } else if (linkRect.bottom > railRect.bottom) {
      rail.scrollTop += linkRect.bottom - railRect.bottom + 12;
    }
  }

  function clearCurrent() {
    document.querySelectorAll('.chapter-link[aria-current], .act-card[aria-current]').forEach((el) => {
      el.removeAttribute('aria-current');
      el.classList.remove('is-current');
    });
  }

  function showChapter(n) {
    currentChapter = n;
    const chapter = releasedChapter(n);
    if (chapter) renderReleased(chapter);
    else renderSealed(n);
    updateCurrent(n);
  }

  function showFromHash() {
    const parsed = parseHash();
    if (parsed.type === 'missing') {
      clearCurrent();
      renderMissing();
      return;
    }
    if (parsed.type === 'chapter') showChapter(parsed.n);
    else if (!window.location.hash) showChapter(1);
  }

  function buildRailItem(n) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    const chapter = releasedChapter(n);
    link.className = chapter ? 'chapter-link' : 'chapter-link is-sealed';
    link.href = `#chapter-${n}`;
    link.dataset.chapter = String(n);
    if (chapter) {
      link.textContent = `Chapter ${n} — ${chapter.title}`;
    } else {
      link.textContent = `Chapter ${n} — Sealed`;
      link.setAttribute('aria-label', sealedLabel(n));
    }
    item.appendChild(link);
    return item;
  }

  function buildRail() {
    const list = document.getElementById('chapter-list');
    const seen = new Set();
    list.replaceChildren();

    function addRange(start, end, parent) {
      const ol = document.createElement('ol');
      ol.className = 'rail-chapters';
      for (let n = start; n <= end; n += 1) {
        if (n < 1 || n > total || seen.has(n)) continue;
        seen.add(n);
        ol.appendChild(buildRailItem(n));
      }
      if (ol.childElementCount) parent.appendChild(ol);
    }

    for (const act of acts) {
      const section = document.createElement('section');
      section.className = 'rail-act';
      const label = document.createElement('p');
      label.className = 'rail-act-label';
      label.textContent = `Act ${roman(act.number)} · ${act.title}`;
      section.appendChild(label);
      addRange(act.chapterRange[0], act.chapterRange[1], section);
      list.appendChild(section);
    }

    if (seen.size < total) {
      const section = document.createElement('section');
      section.className = 'rail-act';
      addRange(1, total, section);
      if (section.childElementCount) list.appendChild(section);
    }
  }

  function buildActs() {
    const grid = document.getElementById('act-grid');
    grid.replaceChildren();
    for (const act of acts) {
      const [start, end] = act.chapterRange;
      let open = 0;
      const span = end - start + 1;
      for (let n = start; n <= end; n += 1) {
        if (releasedChapter(n)) open += 1;
      }
      const card = document.createElement('a');
      card.className = 'act-card';
      card.href = `#chapter-${start}`;
      card.dataset.start = String(start);
      card.dataset.end = String(end);

      const kicker = document.createElement('p');
      kicker.className = 'act-kicker';
      kicker.textContent = `Act ${roman(act.number)}`;

      const heading = document.createElement('h2');
      heading.textContent = act.title;

      const tagline = document.createElement('p');
      tagline.className = 'act-tagline';
      tagline.textContent = act.tagline;

      const meta = document.createElement('p');
      meta.className = 'act-meta';
      meta.textContent = open === 0
        ? `Chapters ${start}–${end} · Sealed`
        : `Chapters ${start}–${end} · ${open} of ${span} open`;

      card.append(kicker, heading, tagline, meta);
      grid.appendChild(card);
    }
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    document.querySelector('.saga-hero h1')?.focus({ preventScroll: true });
  }

  function makeTopControl() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn secondary chapter-top';
    button.textContent = 'Back to top';
    button.addEventListener('click', scrollToTop);
    return button;
  }

  function syncToTop() {
    toTop.hidden = window.scrollY < 640;
  }

  function appendDropAlert(parent) {
    if (!Number.isInteger(releasedThrough) || !Number.isInteger(total) || releasedThrough >= total) return;
    const template = document.getElementById('drop-alert-template');
    if (!template || !template.content) return;
    const alert = template.content.cloneNode(true);
    const slot = alert.querySelector('[data-next-chapter]');
    if (slot) slot.textContent = String(releasedThrough + 1);
    parent.appendChild(alert);
  }

  // Lore Codex entries live in chapters/codex.json.
  // When a future chapter is released, add unlocked entries only from that
  // chapter's text in chapters/released.json: set sealed to false and
  // unlockChapter to that chapter number. Keep sealed placeholders generic
  // (sealed, unlockChapter, category "Classified", and a teaser) until a
  // real entry replaces them. This page hides a sealed card once
  // releasedThrough reaches its unlockChapter, and it never treats an
  // entry as unlocked when unlockChapter is still ahead of the book.
  function isUnlockedEntry(entry, through) {
    return Boolean(entry)
      && entry.sealed === false
      && Number.isInteger(entry.unlockChapter)
      && entry.unlockChapter >= 1
      && entry.unlockChapter <= through
      && typeof entry.title === 'string'
      && entry.title.trim() !== ''
      && typeof entry.summary === 'string'
      && entry.summary.trim() !== ''
      && ['Characters', 'Factions', 'Locations', 'Artifacts'].includes(entry.category);
  }

  function isSealedCard(entry, through) {
    return Boolean(entry)
      && entry.sealed === true
      && Number.isInteger(entry.unlockChapter)
      && entry.unlockChapter > through
      && entry.category === 'Classified'
      && typeof entry.teaser === 'string'
      && entry.teaser.trim() !== '';
  }

  function renderCodex() {
    const progress = document.getElementById('codex-progress');
    const grid = document.getElementById('codex-grid');
    if (!progress || !grid) return;

    const unlocked = codexEntries.filter((entry) => isUnlockedEntry(entry, releasedThrough));
    const sealed = codexEntries.filter((entry) => isSealedCard(entry, releasedThrough));
    progress.textContent = sealed.length
      ? `${unlocked.length} Unlocked · More Sealed`
      : `${unlocked.length} Unlocked`;

    const visible = codexCategory === 'all'
      ? unlocked.concat(sealed)
      : unlocked.filter((entry) => entry.category === codexCategory);

    grid.replaceChildren();
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'codex-empty';
      empty.textContent = 'Nothing in this category is unlocked yet.';
      grid.appendChild(empty);
      return;
    }

    visible.forEach((entry) => {
      const card = document.createElement('article');
      const kicker = document.createElement('p');
      kicker.className = 'codex-kicker';
      const heading = document.createElement('h3');
      const body = document.createElement('p');
      if (entry.sealed === true) {
        card.className = 'codex-card is-sealed';
        kicker.textContent = 'Classified';
        heading.textContent = 'Sealed';
        body.textContent = entry.teaser;
      } else {
        card.className = 'codex-card';
        kicker.textContent = `${entry.category} · Chapter ${entry.unlockChapter}`;
        heading.textContent = entry.title;
        body.textContent = entry.summary;
      }
      card.append(kicker, heading, body);
      grid.appendChild(card);
    });
  }

  function selectCodexTab(tab) {
    codexCategory = tab.dataset.category || 'all';
    const tabs = document.querySelectorAll('.codex-tabs [role="tab"]');
    tabs.forEach((item) => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    const panel = document.getElementById('codex-panel');
    if (panel) panel.setAttribute('aria-labelledby', tab.id);
    renderCodex();
  }

  function bindCodexTabs() {
    const tablist = document.querySelector('.codex-tabs');
    if (!tablist || tablist.dataset.bound === '1') return;
    tablist.dataset.bound = '1';
    const tabs = () => Array.from(tablist.querySelectorAll('[role="tab"]'));
    tablist.addEventListener('click', (event) => {
      const tab = event.target.closest('[role="tab"]');
      if (tab) selectCodexTab(tab);
    });
    tablist.addEventListener('keydown', (event) => {
      const items = tabs();
      const index = items.indexOf(document.activeElement);
      if (index < 0) return;
      let next = null;
      if (event.key === 'ArrowRight') next = items[(index + 1) % items.length];
      else if (event.key === 'ArrowLeft') next = items[(index - 1 + items.length) % items.length];
      else if (event.key === 'Home') next = items[0];
      else if (event.key === 'End') next = items[items.length - 1];
      else return;
      event.preventDefault();
      selectCodexTab(next);
      next.focus();
    });
  }

  function loadCodex(through) {
    const progress = document.getElementById('codex-progress');
    fetch('/chapters/codex.json')
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then((codex) => {
        codexEntries = Array.isArray(codex.entries) ? codex.entries : [];
        releasedThrough = through;
        bindCodexTabs();
        renderCodex();
      })
      .catch(() => {
        if (progress) progress.textContent = 'The Codex could not be opened.';
      });
  }

  function start(data) {
    if (!data?.meta || !Number.isInteger(data.meta.totalChapters) || data.meta.totalChapters < 1
      || !Number.isInteger(data.releasedThrough) || !Array.isArray(data.chapters)) {
      throw new Error('invalid book');
    }

    total = data.meta.totalChapters;
    releasedThrough = data.releasedThrough;
    acts = (Array.isArray(data.acts) ? data.acts : []).filter((act) =>
      act
      && Number.isInteger(act.number)
      && typeof act.title === 'string'
      && typeof act.tagline === 'string'
      && Array.isArray(act.chapterRange)
      && Number.isInteger(act.chapterRange[0])
      && Number.isInteger(act.chapterRange[1])
    );

    chapterByNumber = new Map();
    for (const chapter of data.chapters) {
      if (!chapter || !Number.isInteger(chapter.number)) continue;
      if (chapter.number < 1 || chapter.number > data.releasedThrough || chapter.number > total) continue;
      if (typeof chapter.title !== 'string' || typeof chapter.body !== 'string') continue;
      if (chapter.title.trim() === '' || chapter.body.trim() === '') continue;
      chapterByNumber.set(chapter.number, chapter);
    }

    const openCount = chapterByNumber.size;
    statusEl.textContent = `${openCount} of ${total} chapters released. The rest stay sealed until the Alpha says so.`;
    const openRange = openCount === 1 ? 'Chapter 1 is open' : `Chapters 1–${openCount} are open`;
    const pageDescription = `${data.meta.title} — ${data.meta.subtitle}. ${openRange}. Later chapters stay sealed until the Alpha says so.`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', pageDescription);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', pageDescription);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute('content', pageDescription);
    progressBar.style.width = `${Math.max((openCount / total) * 100, 0)}%`;
    document.getElementById('chapter-summary').textContent = `Chapters · ${openCount} open`;

    buildActs();
    buildRail();
    const wideQuery = window.matchMedia('(min-width: 801px)');
    if (wideQuery.matches) rail.open = true;
    wideQuery.addEventListener('change', (event) => {
      if (!event.matches) rail.open = false;
    });

    rail.addEventListener('click', (event) => {
      if (!event.target.closest('a')) return;
      if (window.matchMedia('(max-width: 800px)').matches) rail.open = false;
    });

    window.addEventListener('hashchange', () => {
      const parsed = parseHash();
      if (parsed.type === 'default' && window.location.hash) return;
      showFromHash();
    });

    window.addEventListener('scroll', syncToTop, { passive: true });
    syncToTop();
    toTop.addEventListener('click', scrollToTop);

    if (!window.location.hash) history.replaceState(null, '', '#chapter-1');
    showFromHash();
    loadCodex(data.releasedThrough);
  }

  fetch('/chapters/released.json')
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    })
    .then(start)
    .catch(() => {
      statusEl.textContent = 'The saga could not be opened. Refresh the page in a moment.';
      const progress = document.getElementById('codex-progress');
      if (progress) progress.textContent = 'The Codex stays shut until the book opens.';
    });
})();
