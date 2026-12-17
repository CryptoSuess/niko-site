(function initSaga() {
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const statusEl = document.getElementById('saga-status');
  const view = document.getElementById('chapter-view');
  const rail = document.getElementById('chapter-rail');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let total = 0;
  let acts = [];
  let chapterByNumber = new Map();
  let currentChapter = 1;
  let renderedOnce = false;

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
    const blocks = String(body).split(/\n{2,}/);
    for (const block of blocks) {
      const trimmed = block.trim();
      if (!trimmed) continue;
      const p = document.createElement('p');
      const lines = trimmed.split('\n');
      lines.forEach((line, index) => {
        if (index > 0) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line.trim()));
      });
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

  function kickerFor(n) {
    const act = actFor(n);
    if (!act) return null;
    const kicker = document.createElement('p');
    kicker.className = 'chapter-kicker';
    kicker.textContent = `Act ${roman(act.number)} · ${act.title}`;
    return kicker;
  }

  function focusHeading(heading) {
    if (!heading) return;
    if (renderedOnce || currentChapter !== 1) {
      view.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
    if (renderedOnce) heading.focus({ preventScroll: true });
  }

  function renderMissing() {
    view.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'chapter-missing';
    const heading = document.createElement('h2');
    heading.tabIndex = -1;
    heading.id = 'chapter-title';
    heading.textContent = 'This chapter is not in the book.';
    const p = document.createElement('p');
    const link = document.createElement('a');
    link.className = 'btn secondary';
    link.href = '#chapter-1';
    link.textContent = 'Read Chapter 1';
    p.appendChild(link);
    wrap.append(heading, p);
    view.appendChild(wrap);
    document.title = 'The Saga · NIKO';
    focusHeading(heading);
    renderedOnce = true;
  }

  function renderReleased(chapter) {
    view.replaceChildren();
    const kicker = kickerFor(chapter.number);
    if (kicker) view.appendChild(kicker);

    const heading = document.createElement('h2');
    heading.className = 'chapter-title';
    heading.tabIndex = -1;
    heading.id = 'chapter-title';
    heading.textContent = `Chapter ${chapter.number} — ${chapter.title}`;
    view.appendChild(heading);
    const topPager = makePager(chapter.number);
    topPager.classList.add('pager-top');
    view.appendChild(topPager);

    const body = document.createElement('div');
    body.className = 'chapter-body';
    appendBody(body, chapter.body);
    view.appendChild(body);
    view.appendChild(makePager(chapter.number));

    document.title = `Chapter ${chapter.number} — ${chapter.title} · NIKO`;
    focusHeading(heading);
    renderedOnce = true;
  }

  function renderSealed(n) {
    view.replaceChildren();
    const kicker = kickerFor(n);
    if (kicker) view.appendChild(kicker);

    const panel = document.createElement('div');
    panel.className = 'sealed-panel';
    const heading = document.createElement('h2');
    heading.tabIndex = -1;
    heading.id = 'chapter-title';
    heading.textContent = sealedLabel(n);
    panel.appendChild(heading);
    view.appendChild(panel);
    view.appendChild(makePager(n));

    document.title = `Chapter ${n} — Sealed · NIKO`;
    focusHeading(heading);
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
      card.classList.toggle('is-current', n >= start && n <= end);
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
      const heading = document.createElement('h3');
      heading.textContent = `Act ${roman(act.number)} · ${act.title}`;
      section.appendChild(heading);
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
      const card = document.createElement('article');
      card.className = 'act-card';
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

  function start(data) {
    if (!data?.meta || !Number.isInteger(data.meta.totalChapters) || data.meta.totalChapters < 1
      || !Number.isInteger(data.releasedThrough) || !Array.isArray(data.chapters)) {
      throw new Error('invalid book');
    }

    total = data.meta.totalChapters;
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

    document.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      const next = currentChapter + (event.key === 'ArrowRight' ? 1 : -1);
      if (next < 1 || next > total) return;
      event.preventDefault();
      window.location.hash = `chapter-${next}`;
    });

    if (!window.location.hash) history.replaceState(null, '', '#chapter-1');
    showFromHash();
  }

  fetch('/chapters/released.json')
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    })
    .then(start)
    .catch(() => {
      statusEl.textContent = 'The saga could not be opened. Refresh the page in a moment.';
    });
})();
