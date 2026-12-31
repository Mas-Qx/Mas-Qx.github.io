(() => {
  'use strict';

  // Navigation replaces #view, including all event targets used by these pages.
  let dispose, latestCatalog;
  // A result may point to a newly published page absent from the built HTML.
  document.addEventListener('glow:search-catalog', event => {
    const items = window.GlowContent.clean('anime',event.detail);
    latestCatalog = {items, until:Date.now()+45000};
  });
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
      case 'work': {
        let closed = false, stop;
        dispose = () => { closed=true; stop?.(); };
        function fail(message, retry=true) {
          if (closed || !root.isConnected) return;
          const hint=root.querySelector('.work-loading [role=status]');
          if (hint) hint.textContent=message;
          const action=root.querySelector('[data-work-retry]');
          if (retry && action) {
            action.querySelector('a').href=location.href;
            action.hidden=false;
          }
        }
        // Begin fetching the canvas in parallel with the reader's imports.
        if (new URLSearchParams(location.search).get('id')==='anime-ada7a91f-14c' &&
            typeof window.Path2D==='function' && !document.querySelector('link[data-paper-module]')) {
          const link=document.createElement('link');
          link.rel='modulepreload';
          link.href='/js/fairy-paper.js?v=3';
          link.dataset.paperModule='';
          document.head.append(link);
        }
        import('./collection.js?v=10').then(module => {
          const shelf=()=>window.FireflyPublic?.peek('anime') || (latestCatalog?.until>Date.now()?latestCatalog.items:null);
          if (!closed && root.isConnected) stop = module.mountReader(root, fail, shelf);
        }).catch(() => {
          fail('作品阅读器加载失败，请重新加载。');
        });
        break;
      }
      case 'games': sky(root); break;
      case 'study': library(root); break;
      case 'about': dispose = topics(root); break;
      case 'links': dispose = friends(root); break;
    }
  });

  // Reserve just the list until the first checked copy or the short deadline.
  function refresh(root, kind, update) {
    const controller = new AbortController();
    const { signal } = controller;
    if (location.origin === 'https://mas-qx.github.io') {
      const reveal = () => { root.dataset.listReady = 'true'; };
      const timer = setTimeout(reveal, 800);
      signal.addEventListener('abort', () => clearTimeout(timer), {once:true});
      let last;
      const use = (items, ready=true) => {
        if (!items || signal.aborted || !root.isConnected) return;
        const signature = JSON.stringify(items);
        if (last !== signature) update(items);
        last = signature;
        if (ready) reveal();
      };
      document.addEventListener('glow:published', e => {
        if (e.detail === kind) use(window.FireflyPublic?.peek(kind));
      }, {signal});
      import('/js/content-remote.js?v=8').then(async ({readContent}) => {
        if (signal.aborted) return;
        use(window.FireflyPublic?.peek(kind),window.FireflyPublic?.recent?.(kind) !== false);
        if (navigator.onLine !== false) use((await readContent(kind, signal)).items);
      }).catch(() => {}).finally(() => {
        clearTimeout(timer);
        if (!signal.aborted) reveal();
      });
    }
    return () => controller.abort();
  }

  function friends(root) {
    const list = root.querySelector('[data-link-groups]');
    const icon = list.querySelector('.people svg');
    const thumbnails = new Map([...list.querySelectorAll('a[data-avatar] img')].map(img =>
      [img.parentElement.dataset.avatar,img.getAttribute('src')]));
    function fallback(img) {
      const spot = document.createElement('b');
      spot.className = 'spot';
      spot.textContent = Array.from(img.parentElement.querySelector('strong').textContent)[0];
      img.replaceWith(spot);
    }
    list.addEventListener('error', e => {
      if (e.target.tagName === 'IMG') fallback(e.target);
    }, true);
    for (const img of list.querySelectorAll('img')) {
      if (img.complete && !img.naturalWidth) fallback(img);
    }
    return refresh(root, 'links', groups => {
      const ordered = groups.slice().reverse().sort((a,b) => b.link_list.length-a.link_list.length);
      const sections = [...list.querySelectorAll('.people')];
      if (sections.length === ordered.length && ordered.every((group, i) => {
        const box = sections[i], heading = box.previousElementSibling;
        const name = group.class_name.replace(/^\d+\./,'');
        return (heading?.matches('h2') ? heading.textContent : '友情链接') === name &&
          box.title === (group.class_desc || '') && box.children.length === group.link_list.length &&
          group.link_list.every((person, j) => {
            const a = box.children[j];
            return a.getAttribute('href') === person.link && a.dataset.avatar === (person.avatar || '') &&
              a.querySelector('strong').textContent === person.name && a.querySelector('p').textContent === (person.descr || '');
          });
      })) return;
      const fragment = document.createDocumentFragment();
      const focused = list.contains(document.activeElement) && document.activeElement.href;
      let focus;
      for (const group of ordered) {
        const title = group.class_name.replace(/^\d+\./,'');
        if (title !== '友情链接') {
          const heading = document.createElement('h2');
          heading.textContent = title;
          fragment.append(heading);
        }
        const people = document.createElement('div');
        people.className = 'people';
        people.title = group.class_desc || '';
        for (const person of group.link_list) {
          const link = document.createElement('a');
          link.className = 'surface';
          link.href = person.link;
          link.rel = 'noopener noreferrer';
          link.target = '_blank';
          link.dataset.avatar = person.avatar || '';
          if (focused === link.href) focus = link;
          const img = document.createElement('img');
          const bio = document.createElement('div');
          const name = document.createElement('strong');
          const desc = document.createElement('p');
          name.textContent = person.name;
          desc.textContent = person.descr || '';
          bio.append(name, desc);
          link.append(img, bio);
          if (icon) link.append(icon.cloneNode(true));
          if (person.avatar) {
            img.width = img.height = 60;
            img.alt = '';
            img.loading = 'lazy';
            img.referrerPolicy = 'no-referrer';
            img.src = thumbnails.get(person.avatar) || person.avatar;
          } else fallback(img);
          people.append(link);
        }
        fragment.append(people);
      }
      list.replaceChildren(fragment);
      focus?.focus({preventScroll:true});
    });
  }

  const key = 'glow:watchlist:v1';
  let memory = Object.create(null);
  function collection(root) {
    const one = s => root.querySelector(s);
    const all = s => Array.from(root.querySelectorAll(s));
    let shows = all('[data-show]');
    const marks = all('[data-mark]');
    const scores = all('[data-score]');
    let genres = all('[data-genre]');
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
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) memory = Object.assign(Object.create(null), raw);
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
      one('[data-work-link]').href = show.href;
      const source = one('[data-poster-source]');
      const poster = one('[data-poster]');
      const image = show.querySelector('.w-print-art img');
      source.classList.remove('w-no-image');
      poster.src = image.src;
      if (poster.complete && !poster.naturalWidth) source.classList.add('w-no-image');
      if (show.dataset.source) {
        source.href = show.dataset.source;
        source.setAttribute('aria-label', '查看《' + title + '》的封面出处（新窗口）');
      } else {
        source.removeAttribute('href');
        source.removeAttribute('aria-label');
      }
      one('.w-detail blockquote').textContent = show.dataset.line ? '「' + show.dataset.line + '」' : '';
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
    const shelf = one('.w-shelf');
    const moods = one('.w-moods');
    moods.addEventListener('click', e => {
      const genre = e.target.closest('[data-genre]');
      if (genre) chooseGenre(genre);
    });
    root.addEventListener('error', e => {
      if (e.target.matches('.w-print-art img,[data-poster]')) e.target.parentElement.classList.add('w-no-image');
    }, true);
    for (const img of all('.w-print-art img')) {
      if (img.complete && !img.naturalWidth) img.parentElement.classList.add('w-no-image');
    }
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
      if (e.target === dialog || e.target.closest('a[href]')) dialog.close();
    });
    let pending;
    dialog.addEventListener('close', () => {
      if (chosen?.hidden && root.isConnected && document.activeElement === document.body) filter.focus({preventScroll:true});
      if (pending && root.isConnected) replaceShows(pending);
    });
    function replaceShows(items) {
      // Carry the already validated collection through PJAX. A generated
      // snapshot may predate the chapters the visitor just saw on the shelf.
      latestCatalog = {items, until:Date.now()+45000};
      // Do not interrupt a rating that is being entered as the response arrives.
      if (dialog.open) { pending = items; return; }
      pending = null;
      if (!items.length || !shows.length) return;
      const genre = one('[data-genre][aria-pressed="true"]').dataset.genre;
      const uploaded = 'https://raw.githubusercontent.com/Mas-Qx/Mas-Qx.github.io/profile/uploads/';
      const localImages = new Set(shows.map(card=>card.querySelector('img').getAttribute('src')).filter(src=>src?.startsWith('/uploads/')));
      const resolved = src=>{
        const local = src?.startsWith(uploaded) && '/uploads/'+src.slice(uploaded.length);
        return local && localImages.has(local) ? local : src;
      };
      if (items.length === shows.length && items.every((s,i) => {
        const card = shows[i];
        const data = card.dataset;
        return data.show === s.id && data.kind === s.genre && data.line === (s.quote || '') &&
          data.source === (s.poster_source || '') && data.year === String(s.year) &&
          card.style.getPropertyValue('--tone') === s.tone && card.querySelector('strong').textContent === s.title &&
          card.querySelector('img').getAttribute('src') === resolved(s.poster);
      })) return;
      const focused = document.activeElement?.dataset;
      const last = chosen?.dataset.show;
      const names = [...new Set(['全部', ...items.map(item => item.genre)])];
      const buttons = names.map(name => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.genre = button.textContent = name;
        return button;
      });
      const cards = items.map((item,i) => {
        const card = shows[0].cloneNode(true);
        card.href = '/anime/work/?id='+encodeURIComponent(item.id);
        Object.assign(card.dataset, {show:item.id, kind:item.genre, line:item.quote || '',
          source:item.poster_source || '', year:item.year});
        card.style.setProperty('--tone',item.tone);
        const img = card.querySelector('.w-print-art img');
        img.parentElement.classList.remove('w-no-image');
        img.loading = i < 4 ? 'eager' : 'lazy';
        img.src = resolved(item.poster);
        card.querySelector('strong').textContent = item.title;
        const year = document.createElement('span');
        year.textContent = ' · ' + item.year;
        card.querySelector('.w-film-genre').replaceChildren(item.genre,year);
        card.querySelector('.w-film-label').textContent = 'Nº ' + String(i+1).padStart(2,'0');
        return card;
      });
      moods.replaceChildren(...buttons);
      shelf.replaceChildren(...cards);
      shows = cards;
      genres = buttons;
      chosen = shows.find(show => show.dataset.show === last);
      const selected = genres.find(btn => btn.dataset.genre === genre) || genres[0];
      chooseGenre(selected);
      if (focused?.genre) selected.focus({preventScroll:true});
      if (focused?.show) {
        const replacement = shows.find(show => !show.hidden && show.dataset.show === focused.show);
        (replacement || selected).focus({preventScroll:true});
      }
      document.dispatchEvent(new Event('glow:content'));
    }
    renderList();
    const stop = refresh(root, 'anime', replaceShows);
    return () => { stop(); pending = null; if (dialog.open) dialog.close(); };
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
    // Only the changing text waits for a public record. Never gate navigation
    // or leave the static fallback hidden when GitHub is slow or unavailable.
    const reveal = () => {
      if (!root.hasAttribute('data-about-ready')) root.dataset.aboutReady = 'true';
    };
    if (location.origin !== 'https://mas-qx.github.io') {
      reveal();
      return;
    }
    if (navigator.onLine === false) reveal();
    const controller = new AbortController();
    const { signal } = controller;
    const fallback = setTimeout(reveal, 800);
    import('/js/profile-remote.js?v=8').then(async api => {
      if (signal.aborted || !root.isConnected) return;
      let cached;
      try {
        const stored = window.FireflyPublic?.peek('about');
        if (stored) cached = api.clean(stored);
      } catch { /* A damaged local entry must not prevent the public read. */ }
      if (cached) {
        api.renderProfile(root, cached);
          if (window.FireflyPublic?.recent?.('about') !== false) reveal();
      }
      document.addEventListener('glow:published', event => {
        if (event.detail !== 'about' || !root.isConnected) return;
        const data = window.FireflyPublic?.peek('about');
        if (data) { api.renderProfile(root, data); reveal(); }
      }, {signal});
      if (navigator.onLine === false) return;
      const {profile} = await api.readProfile(signal, false);
      if (signal.aborted || !root.isConnected) return;
      const fresh = window.FireflyPublic?.remember('about', profile) || profile;
      api.renderProfile(root, fresh);
    }).catch(() => {}).finally(() => {
      clearTimeout(fallback);
      if (!signal.aborted && root.isConnected) reveal();
    });
    return () => { clearTimeout(fallback); controller.abort(); };
  }

  function library(root) {
    const field = root.querySelector('.w-find input');
    const empty = root.querySelector('.w-empty');
    const norm = s => s.toLowerCase().replace(/\s/g,'');
    const matches = (elem, term) => norm(elem.textContent).includes(term);
    // Restore the reader's opened sections when they clear a search.
    const original = new Map();
    function filter() {
      const books = Array.from(root.querySelectorAll('[data-book]'));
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

