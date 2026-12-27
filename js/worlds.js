(() => {
  'use strict';

  // Navigation replaces #view, including all event targets used by these pages.
  let dispose;
  document.addEventListener('glow:leave', () => {
    dispose?.();
    dispose = null;
  });

  document.addEventListener('glow:ready', () => {
    const root = document.querySelector('[data-world]');
    if (!root || root.dataset.active) return;
    root.dataset.active = 'true';
    switch (root.dataset.world) {
      case 'anime': dispose = collection(root); break;
      case 'games': sky(root); break;
      case 'study': library(root); break;
      case 'about': dispose = topics(root); break;
    }
  });

  const key = 'glow:watchlist:v1';
  let memory = {};
  function collection(root) {
    const one = s => root.querySelector(s);
    const all = s => Array.from(root.querySelectorAll(s));
    const shows = all('[data-show]');
    const marks = all('[data-mark]');
    const scores = all('[data-score]');
    const genres = all('[data-genre]');
    const filter = one('[data-filter]');
    const picker = one('[data-pick]');
    const dialog = one('.w-dialog');
    const saved = one('[data-saved]');
    const review = one('[data-review]');
    const next = one('[data-next]');
    let chosen;
    let available;
    let writable = true;
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '{}');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) memory = raw;
    } catch { writable = false; }

    function record(show) {
      const current = memory[show.dataset.show];
      return {
        mark: marks[current?.mark] ? +current.mark : 0,
        score: [1,2,3,4,5].includes(current?.score) ? current.score : 0
      };
    }
    function renderList() {
      const genre = one('[data-genre][aria-pressed="true"]').dataset.genre;
      available = shows.filter(show => {
        const { mark, score } = record(show);
        const badge = show.querySelector('.w-badge');
        badge.hidden = !mark && !score;
        badge.textContent = [mark ? marks[mark].textContent : '', score ? '★ ' + score : ''].filter(Boolean).join(' · ');
        show.hidden = (genre !== '全部' && genre !== show.dataset.kind) ||
          (filter.value !== '' && Number(filter.value) !== mark);
        return !show.hidden;
      });
      picker.disabled = !available.length;
      one('[data-quantity]').textContent = available.length + ' 部';
      one('.w-empty').hidden = Boolean(available.length);
      next.disabled = !available.some(s => s !== chosen);
    }
    function renderDetail() {
      const { mark, score } = record(chosen);
      marks.forEach((btn,i) => btn.setAttribute('aria-pressed', i === mark));
      scores.forEach(btn => {
        const n = Number(btn.dataset.score);
        if (n) {
          btn.setAttribute('aria-pressed', n === score);
          btn.classList.toggle('is-filled', n <= score);
        } else btn.disabled = !score;
      });
      saved.textContent = writable ? '记录仅保存在本机' : '仅本次访问有效';
    }
    function save(field, value) {
      memory[chosen.dataset.show] = { ...record(chosen), [field]: value };
      try { localStorage.setItem(key, JSON.stringify(memory)); }
      catch { writable = false; }
      renderList();
      renderDetail();
      if (writable) saved.textContent = '记录已保存到本机';
    }
    function open(show) {
      chosen = show;
      const title = show.querySelector('strong').textContent;
      one('[data-chosen-kind]').textContent = show.dataset.kind + ' · ' + show.dataset.year;
      one('#w-chosen-title').textContent = title;
      one('[data-poster]').src = show.querySelector('.w-print-art img').src;
      one('[data-poster-source]').href = show.dataset.source;
      one('[data-poster-source]').setAttribute('aria-label', '查看《' + title + '》的封面出处（新窗口）');
      one('.w-detail blockquote').textContent = '「' + show.dataset.line + '」';
      if (review) review.hidden = show.dataset.show !== 'flowers';
      dialog.style.setProperty('--tone', show.style.getPropertyValue('--tone'));
      next.disabled = !available.some(s => s !== chosen);
      renderDetail();
      if (!dialog.open) dialog.showModal();
    }
    function random() {
      const options = available.filter(show => show !== chosen);
      const pool = options.length ? options : available;
      if (pool.length) open(pool[Math.floor(Math.random() * pool.length)]);
    }
    function chooseGenre(current) {
      genres.forEach(btn => btn.setAttribute('aria-pressed', btn === current));
      renderList();
    }
    genres.forEach(btn => btn.addEventListener('click', () => chooseGenre(btn)));
    shows.forEach(show => show.addEventListener('click', () => open(show)));
    marks.forEach((btn, i) => btn.addEventListener('click', () => save('mark', i)));
    scores.forEach(btn => btn.addEventListener('click', () => save('score', Number(btn.dataset.score))));
    filter.addEventListener('change', renderList);
    one('[data-reset]').addEventListener('click', () => {
      filter.value = '';
      chooseGenre(genres[0]);
      genres[0].focus();
    });
    picker.addEventListener('click', random);
    next.addEventListener('click', random);
    one('.w-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => {
      if (e.target === dialog || e.target.closest('a')) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (chosen?.hidden && root.isConnected && document.activeElement === document.body) filter.focus({preventScroll:true});
    });
    renderList();
    return () => { if (dialog.open) dialog.close(); };
  }

  function sky(root) {
    const stars = Array.from(root.querySelectorAll('.w-star'));
    const beams = root.querySelectorAll('.w-beam');
    const field = root.querySelector('.w-orrery');
    const again = root.querySelector('.w-again');
    const message = root.querySelector('[data-sky-status]');
    const empty = message.textContent;
    const lit = new Set();
    function update() {
      const complete = lit.size === stars.length;
      stars.forEach((star,i) => star.setAttribute('aria-pressed', lit.has(i)));
      beams.forEach(path => path.classList.toggle('is-lit', lit.has(+path.dataset.from) && lit.has(+path.dataset.to)));
      field.classList.toggle('is-complete', complete);
      again.hidden = !complete;
      message.textContent = complete ? '群星已归位。坑，还得填。' :
        (lit.size ? '已点亮 ' + lit.size + ' / ' + stars.length : empty);
    }
    stars.forEach((star,i) => star.addEventListener('click', () => {
      if (lit.has(i)) lit.delete(i);
      else lit.add(i);
      update();
    }));
    again.addEventListener('click', () => {
      lit.clear();
      update();
      stars[0].focus({preventScroll:true});
    });
  }

  function topics(root) {
    const tabs = root.querySelector('.w-bio .w-talk');
    tabs.addEventListener('click', event => {
      const btn = event.target.closest('button[aria-controls]');
      if (!btn) return;
      tabs.querySelectorAll('button[aria-controls]').forEach(t => {
        t.setAttribute('aria-pressed', t === btn);
        const panel = root.querySelector('#' + t.getAttribute('aria-controls'));
        if (panel) panel.hidden = t !== btn;
      });
    });
    // Hexo's last published snapshot remains usable offline and on local previews.
    if (location.origin !== 'https://mas-qx.github.io') return;
    const controller = new AbortController();
    import('/js/profile-remote.js?v=1').then(async api => {
      if (controller.signal.aborted) return;
      const {profile} = await api.readProfile(controller.signal, false);
      if (root.isConnected && !controller.signal.aborted) api.renderProfile(root,profile);
    }).catch(() => {});
    return () => controller.abort();
  }

  function library(root) {
    const field = root.querySelector('.w-find input');
    const books = Array.from(root.querySelectorAll('[data-book]'));
    const empty = root.querySelector('.w-empty');
    const norm = s => s.toLowerCase().replace(/\s/g,'');
    const matches = (elem, term) => norm(elem.textContent).includes(term);
    // Restore the reader's opened sections when they clear a search.
    const original = new Map();
    function filter() {
      const term = norm(field.value);
      books.forEach(book => {
        const byTitle = matches(book.querySelector('h2'), term);
        const chapters = Array.from(book.querySelectorAll('.w-chapter'));
        chapters.forEach(row => {
          const direct = byTitle || matches(row.querySelector('a'), term);
          const details = row.querySelector('details');
          const sections = Array.from(row.querySelectorAll('details a'));
          sections.forEach(a => { a.hidden = !direct && !matches(a, term); });
          row.hidden = !direct && sections.every(a => a.hidden);
          if (!details) return;
          if (term) {
            if (!original.has(details)) original.set(details, details.open);
            details.open = !direct && !row.hidden;
          } else if (original.has(details)) {
            details.open = original.get(details);
            original.delete(details);
          }
        });
        book.hidden = !byTitle && chapters.every(row => row.hidden);
      });
      empty.hidden = !books.every(book => book.hidden);
    }
    field.addEventListener('input',filter);
    root.querySelector('[data-reset]').addEventListener('click', () => {
      field.value = '';
      filter();
      field.focus();
    });
    filter();
  }
})();

