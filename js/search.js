(() => {
  'use strict'
  const pane = document.querySelector('.search-pane')
  if (!pane) return
  const find = selector => pane.querySelector(selector)
  const input = find('input'), form = find('form'), results = find('.results')
  const status = find('.search-status'), recent = find('.search-recent'), more = find('.search-more')
  const clearVisits = find('[data-clear-visits]'), discover = find('[data-discover]')
  const tabs = [...pane.querySelectorAll('[data-kind]')]
  const tabFor = new Map(tabs.map(tab => [tab.dataset.kind, tab]))
  const element = (tag, text, cls) => {
    const node = document.createElement(tag)
    if (text != null) node.textContent = text
    if (cls) node.className = cls
    return node
  }
  results.id = 'search-results'
  results.setAttribute('role', 'listbox')
  results.setAttribute('aria-label', '搜索结果')
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-controls', results.id)
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-expanded', 'false')

  // Only keep selected queries and public permalinks. Never store drafts, excerpts or keystrokes.
  const memory = new Map()
  function read(key) {
    if (memory.has(key)) return memory.get(key)
    try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
  }
  function historyList(key, add, max = 6) {
    const name = 'glow:search:' + key
    const raw = read(name)
    const list = Array.isArray(raw) ? raw.filter(s => typeof s === 'string').slice(0, max) : []
    if (add === undefined) return list
    const next = add ? [add, ...list.filter(v => v !== add)].slice(0, max) : []
    try {
      if (next.length) localStorage.setItem(name, JSON.stringify(next))
      else localStorage.removeItem(name)
      memory.delete(name)
    } catch { memory.set(name, next) }
    return next
  }
  function localPath(value) {
    if (typeof value !== 'string' || !value.startsWith('/')) return ''
    try {
      const url = new URL(value, location.origin)
      return url.origin === location.origin ? url.pathname + url.search + url.hash : ''
    } catch { return '' }
  }
  const rememberArticle = () => {
    const post = document.querySelector('#view .glow-post')
    const url = post && localPath(post.dataset.readerPath || location.pathname)
    if (url && !url.includes('/edit/')) historyList('visits', url, 12)
  }
  document.addEventListener('glow:ready', rememberArticle)
  document.addEventListener('glow:reader-start', rememberArticle)
  document.addEventListener('glow:work-visit', e => {
    const url = localPath(e.detail?.url)
    if (url.startsWith('/anime/work/?id=')) historyList('visits', url, 12)
  })

  let pendingResume
  function progress(row) {
    if (row.kind !== 'post') return null
    const mark = read('glow:reader:' + row.path)
    return Number.isFinite(mark?.fraction) && mark.fraction > 0 && mark.fraction < .99 ? mark : null
  }
  function resume(key) {
    const mark = read('glow:reader:' + key)
    if (!mark) return
    pendingResume = () => document.dispatchEvent(new CustomEvent('glow:resume-reader', { detail: mark }))
    pendingResume()
  }
  // An online article can replace its static shell after navigation.
  document.addEventListener('glow:reader-start', () => queueMicrotask(() => pendingResume?.()))
  const cancelResume = () => { pendingResume = null }
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
    window.addEventListener(type, cancelResume, { passive: true, capture: true })
  document.addEventListener('glow:leave', cancelResume)

  let selected, reading, scope = 'all', limit = 40, initialOrder
  let posts, live, loadingPosts, loadingWorlds, worlds = [], lastLoad = 0
  let rows = [], failedWorlds = false, failedPosts = false
  function select(link) {
    selected?.setAttribute('aria-selected', 'false')
    selected = link
    if (link) {
      link.setAttribute('aria-selected', 'true')
      input.setAttribute('aria-activedescendant', link.id)
    } else input.removeAttribute('aria-activedescendant')
  }
  function panelState() {
    if (!pane.open) return null
    return { query: input.value, scope, limit, order: initialOrder, top: pane.scrollTop, href: selected?.href }
  }

  // Overlay the current public catalog, retaining the static covers and anchors
  // for unchanged posts. Missing posts in a live catalog have been unpublished.
  function rebuild(saved = panelState()) {
    const base = new Map(posts?.map(p => [localPath(p.url), p]))
    const records = []
    for (const p of live || posts || []) {
      const old = base.get(localPath(p.url))
      const image = p.image || old?.image
      const study = p.study === undefined ? old?.study : p.study
      const tags = [...(p.tags || []), ...(p.categories || [])]
      if (p.title.includes('计算机网络')) tags.push('计网')
      records.push({ ...p, image, tags, kind: 'post', book: Array.isArray(study),
        subtitle: [p.date, ...(p.tags || [])].filter(Boolean).join(' · ') })
      for (const group of study || []) {
        for (const chapter of [group, ...(group.sections || [])]) {
          records.push({ kind: 'study', title: chapter.label, url: p.url + '#' + encodeURIComponent(chapter.id),
            subtitle: [chapter !== group && group.label, p.title].filter(Boolean).join(' · '), tags: [] })
        }
      }
    }
    rows = [...records, ...worlds].map(row => ({
      ...row, path: localPath(row.url),
      text: [row.title, ...(row.tags || []), row.kind !== 'study' && row.subtitle, row.content]
        .filter(Boolean).join(' ').toLowerCase()
    })).filter(row => row.path && tabFor.has(row.kind))
    render(saved)
  }
  function updateStudies() {
    for (const post of live || []) {
      if (!post.loadStudy || post.loading) continue
      post.loading = true
      post.loadStudy().then(sections => {
        if (sections) { post.study = sections; rebuild() }
      }).catch(() => { post.study = []; post.loading = false; rebuild() })
    }
  }
  document.addEventListener('glow:search-index', e => {
    live = e.detail.map(p => ({ ...p }))
    if (pane.open) { updateStudies(); rebuild() }
  })
  function load() {
    if (!posts && !loadingPosts) {
      failedPosts = false
      loadingPosts = fetch('/search.json').then(r => {
        if (!r.ok) throw Error('Search index unavailable')
        return r.json()
      }).then(list => { posts = list; rebuild() })
        .catch(() => { failedPosts = true })
        .finally(() => { loadingPosts = null; render(panelState()) })
    }
    if (window.GlowSearchWorlds && !loadingWorlds && Date.now() - lastLoad > 60000) {
      failedWorlds = false
      loadingWorlds = window.GlowSearchWorlds.load(items => {
        worlds = items
        rebuild()
      }).then(() => { lastLoad = Date.now() })
        .catch(() => { failedWorlds = true })
        .finally(() => { loadingWorlds = null; render(panelState()) })
    }
    updateStudies()
  }
  function snippet(node, text, terms) {
    if (!terms.length) { node.textContent = text; return }
    const lower = text.toLowerCase()
    let start = 0
    while (start < text.length) {
      let at = -1, size = 0
      for (const word of terms) {
        const i = lower.indexOf(word, start)
        if (i >= 0 && (at < 0 || i < at)) { at = i; size = word.length }
      }
      if (at < 0) break
      node.append(text.slice(start, at), element('mark', text.slice(at, at + size)))
      start = at + size
    }
    node.append(text.slice(start))
  }
  function linkFor(row, query, terms, i) {
    const link = element('a')
    link.href = row.path
    link.id = 'search-option-' + i
    link.dataset.result = row.kind
    link.setAttribute('role', 'option')
    link.setAttribute('aria-selected', 'false')
    const tab = tabFor.get(row.kind)
    const icon = element('span', null, 'find-art')
    icon.append(tab.querySelector('svg').cloneNode(true))
    if (row.image && (/^https:\/\//.test(row.image) || localPath(row.image))) {
      const img = element('img')
      img.alt = ''
      img.loading = 'lazy'
      img.decoding = 'async'
      img.referrerPolicy = 'no-referrer'
      img.onerror = () => img.remove()
      img.src = row.image
      icon.append(img)
    }
    const copy = element('div', null, 'find-copy')
    const name = element('strong')
    snippet(name, row.title, terms)
    copy.append(name)
    const detail = element('p')
    const body = row.content || '', lower = body.toLowerCase()
    const hit = terms.find(word => lower.includes(word))
    const at = hit ? lower.indexOf(hit) : -1
    const mark = !query && progress(row)
    if (mark) {
      link.dataset.searchResume = row.path
      detail.append(element('b', '继续阅读 · ' + Math.max(1, Math.round(mark.fraction * 100)) + '%'))
    } else if (row.subtitle) {
      snippet(detail, row.subtitle, terms)
    }
    if (at >= 0) {
      if (row.kind === 'post') link.dataset.searchQuery = lower.includes(query.toLowerCase()) ? query : hit
      const excerpt = element('p', null, 'find-match')
      const end = at + hit.length + 48
      snippet(excerpt, (at > 18 ? '…' : '') + body.slice(Math.max(0, at - 18), end) + (end < body.length ? '…' : ''), terms)
      if (row.kind === 'post' || row.kind === 'work') detail.replaceChildren()
      if (detail.textContent) copy.append(detail)
      copy.append(excerpt)
    } else if (detail.textContent) copy.append(detail)
    link.append(icon, copy, element('span', tab.textContent.trim(), 'find-type'))
    return link
  }
  function score(row, query) {
    const title = row.title.toLowerCase()
    if (title === query) return 0
    if (title.includes(query)) return 1
    if (row.kind === 'work' && row.tags.some(s => String(s).toLowerCase() === query)) return 2
    if (row.subtitle?.toLowerCase().includes(query) && row.kind === 'note') return 3
    return 4
  }
  function render(saved) {
    if (!pane.open) return
    const focus = results.contains(document.activeElement)
    const query = input.value.trim(), lower = query.toLowerCase()
    const terms = lower ? [...new Set(lower.split(/\s+/))] : []
    const home = !query && scope === 'all'
    const words = home ? historyList('terms') : []
    recent.hidden = !words.length
    if (words.length) find('.search-words').replaceChildren(...words.map(word => {
      const button = element('button', word)
      button.type = 'button'
      button.onclick = () => { input.value = word; input.focus(); refresh() }
      return button
    }))
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(scope === tab.dataset.kind))
    let matches, label
    clearVisits.hidden = true
    discover.hidden = !home || !rows.some(r => r.kind === 'post' || r.kind === 'work')
    if (home) {
      const byPath = new Map(rows.map(r => [r.path, r]))
      const visits = initialOrder.map(url => byPath.get(url)).filter(Boolean).slice(0, 6)
      clearVisits.hidden = !initialOrder.length
      const unfinished = rows.filter(row => progress(row))
      const latest = rows.filter(r => r.kind === 'post').slice(0, 5)
      matches = [...new Set([...unfinished, ...visits])].slice(0, 8)
      if (!matches.length) matches = latest
      if (!matches.length) matches = rows.filter(r => r.kind === 'work').slice(0, 5)
      label = visits.length ? '最近浏览' : unfinished.length ? '继续阅读' : latest.length ? '最近文章' : '作品'
    } else {
      matches = rows.filter(row => (scope === 'all' || row.kind === scope || scope === 'study' && row.book)
        && terms.every(word => row.text.includes(word)))
      if (query) matches.sort((a, b) => score(a, lower) - score(b, lower))
      label = matches.length ? '找到 ' + matches.length + ' 项' : '没有匹配的内容'
    }
    const loading = loadingPosts || loadingWorlds
    if (!matches.length && loading) label = '正在查找…'
    else if (!matches.length && home) label = '暂时没有可显示的内容'
    if (failedPosts && !live) label += ' · 文章暂不可用'
    if (failedWorlds) label += ' · 作品暂不可用'
    status.textContent = label
    const links = matches.slice(0, limit).map((row, i) => linkFor(row, query, terms, i))
    select(null)
    results.replaceChildren(...links)
    more.hidden = matches.length <= limit
    if (!matches.length && !loading) {
      const empty = element('p', query ? '试试其他关键词，或切换搜索范围。' : '请稍后再试。', 'find-empty')
      results.append(empty)
    }
    if (saved?.href) select(links.find(link => link.href === saved.href))
    pane.scrollTop = saved?.top || 0
    if (focus) (selected || form.querySelector('button')).focus({ preventScroll: true })
  }
  function refresh() {
    limit = 40
    render()
  }
  function open(saved) {
    document.dispatchEvent(new Event('glow:search-open'))
    initialOrder = saved?.order || historyList('visits', undefined, 12)
    scope = saved?.scope || 'all'
    limit = saved?.limit || 40
    if (saved) input.value = saved.query
    input.autofocus = !saved
    input.disabled = !!saved
    if (!pane.open) pane.showModal()
    input.disabled = false
    input.setAttribute('aria-expanded', 'true')
    if (!saved) input.select()
    load()
    rebuild(saved || null)
    if (saved) (selected || form.querySelector('button')).focus({ preventScroll: true })
  }
  function launch() {
    input.value = ''
    open()
  }
  pane.addEventListener('close', () => {
    if (!pane.open) input.setAttribute('aria-expanded', 'false')
  })
  input.oninput = refresh
  for (const tab of tabs) tab.onclick = () => {
    scope = tab.dataset.kind
    refresh()
    tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }
  find('[data-clear-queries]').onclick = () => { historyList('terms', null); refresh() }
  clearVisits.onclick = () => { initialOrder = historyList('visits', null); refresh() }
  more.onclick = () => {
    const saved = panelState()
    const next = limit
    limit += 40
    render(saved)
    results.children[next]?.focus()
  }
  discover.onclick = () => {
    const options = rows.filter(r => r.kind === 'post' || r.kind === 'work')
    const row = options[Math.floor(Math.random() * options.length)]
    if (!row) return
    results.querySelector('[data-discovery]')?.remove()
    const link = linkFor(row, '', [], results.childElementCount)
    // Let the site router handle discovery and its Back action like any result.
    link.dataset.discovery = ''
    link.hidden = true
    results.append(link)
    link.click()
    select(null)
  }
  function chooseResult(e) {
    e.preventDefault()
    const link = selected || results.querySelector('a')
    link?.click()
  }
  form.onsubmit = chooseResult
  pane.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
    if (e.key === 'Enter' && e.target === input) return chooseResult(e)
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    if (!results.querySelector('a')) return
    e.preventDefault()
    const down = e.key === 'ArrowDown'
    const link = down ? selected?.nextElementSibling || results.firstElementChild
      : selected?.previousElementSibling || results.lastElementChild
    select(link)
    if (document.activeElement !== input) link.focus({ preventScroll: true })
    link.scrollIntoView({ block: 'nearest' })
  })
  results.addEventListener('focusin', e => select(e.target.closest('a')))
  results.addEventListener('click', e => {
    const link = e.target.closest('a')
    if (!link) return
    select(link)
    if (input.value.trim()) historyList('terms', input.value.trim().slice(0, 100))
  })
  form.querySelector('button').onclick = () => pane.close()
  pane.onclick = e => {
    if (e.target !== pane) return
    const r = pane.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) pane.close()
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-search-open]')) launch()
  })
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.altKey ||
      e.target.closest('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]')) return
    if (e.key === '/' && !e.metaKey && !e.ctrlKey || (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      launch()
    } else if (e.key === 'Escape' && reading && !e.target.closest('.mast')) {
      e.preventDefault()
      clearHits()
    }
  })

  // Map literal matches back to text nodes. A phrase can cross inline formatting,
  // e.g. 计算机<strong>网络</strong>, without replacing links or reader widgets.
  function markText(body, query) {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    const parts = []
    let text = '', last
    for (let node; (node = walker.nextNode());) {
      const parent = node.parentElement
      if (!node.data || parent.closest('script,style,button,svg,math,textarea,[hidden],[aria-hidden=true],.gutter,.lesson,.tcp-lab,.edition-related,.reader-code figcaption')) continue
      const block = parent.closest('p,li,div,pre,h1,h2,h3,h4,h5,h6,th,td,summary')
      if (last && block !== last) text += '\n'
      last = block
      parts.push({ node, start: text.length })
      text += node.data
    }
    const pattern = query.split(/\s+/).map(s => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&')).join('\\s+')
    const hits = []
    let i = 0
    for (const match of text.matchAll(new RegExp(pattern, 'giu'))) {
      const start = match.index, end = start + match[0].length
      while (parts[i] && parts[i].start + parts[i].node.length <= start) i++
      const group = []
      for (let j = i; j < parts.length && parts[j].start < end; j++) {
        const part = parts[j]
        const from = Math.max(0, start - part.start)
        const to = Math.min(part.node.length, end - part.start)
        const mark = element('mark', part.node.data.slice(from, to))
        mark.className = 'search-hit'
        part.content ??= document.createDocumentFragment()
        part.content.append(part.node.data.slice(part.offset || 0, from), mark)
        part.offset = to
        group.push(mark)
      }
      if (group.length) hits.push(group)
    }
    for (const part of parts) {
      if (part.content) part.node.replaceWith(part.content, part.node.data.slice(part.offset))
    }
    return hits
  }
  function clearHits() {
    if (!reading) return
    reading.bar?.remove()
    const parents = new Set()
    for (const hit of reading.hits) for (const mark of hit) {
      if (!mark.isConnected) continue
      parents.add(mark.parentNode)
      mark.replaceWith(mark.textContent)
    }
    parents.forEach(parent => parent.normalize())
    reading = null
  }
  function choose(i, scroll) {
    const { hits, current, counter } = reading
    hits[current]?.forEach(mark => mark.classList.remove('current'))
    reading.current = (i + hits.length) % hits.length
    const group = hits[reading.current]
    group.forEach(mark => mark.classList.add('current'))
    counter.textContent = reading.current + 1 + ' / ' + hits.length
    if (!scroll) return
    for (let el = group[0].closest('details'); el; el = el.parentElement.closest('details')) el.open = true
    group[0].scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    reading.lastJump = window.scrollY
  }
  function locate(query, current = 0, scroll = true, {within = false, beforeJump} = {}) {
    clearHits()
    if (!query?.trim()) return 0
    const body = document.querySelector('#view #article-container')
    reading = { query, current, body, within, hits: [] }
    if (!body) return 0 // New /read/ articles render asynchronously.
    const hits = reading.hits = markText(body, query)
    if (!hits.length) {
      if (within) reading = null
      return 0
    }
    const bar = reading.bar = element('div')
    bar.className = 'search-jump'
    bar.setAttribute('role', 'group')
    bar.setAttribute('aria-label', '正文搜索结果')
    const counter = reading.counter = element('span')
    counter.setAttribute('role', 'status')
    function button(label, text, action) {
      const b = element('button', text)
      b.type = 'button'
      b.title = label
      b.setAttribute('aria-label', label)
      b.onclick = action
      return b
    }
    const word = button('重新搜索「' + query + '」', null, () => {
      if (within && document.querySelector('.edition-find:not([hidden])')) {
        document.dispatchEvent(new CustomEvent('glow:find-body', { detail: query }))
        return
      }
      input.value = query
      open()
    })
    const icon = form.querySelector('svg')?.cloneNode(true)
    if (icon) word.append(icon)
    word.append(element('span', query))
    bar.append(word, counter, button('上一个匹配项', '↑', () => choose(reading.current - 1, true)),
      button('下一个匹配项', '↓', () => choose(reading.current + 1, true)),
      button('关闭正文搜索', '×', clearHits))
    document.body.append(bar)
    beforeJump?.()
    choose(Math.min(current, hits.length - 1), scroll)
    return hits.length
  }
  document.addEventListener('glow:reader-stop', () => {
    // A fresh online body may shift the match. Only follow it if the reader
    // hasn't already scrolled elsewhere after using this article's search.
    if (reading?.within) reading.follow = Math.abs(window.scrollY - reading.lastJump) < 30
  })
  document.addEventListener('glow:reader-start', () => {
    queueMicrotask(() => {
      if (reading && !reading.body?.isConnected) {
        locate(reading.query, reading.current, !reading.body || !reading.hits.length || !!reading.follow, {within:reading.within})
      }
    })
  })
  window.GlowSearch = {
    snapshot() {
      if (!pane.open && !reading) return null
      return { open: pane.open, panel: panelState(), query: reading?.query, current: reading?.current, within: reading?.within }
    },
    restore(state) {
      if (state?.query) locate(state.query, state.current, false, {within:state.within})
      if (state?.panel) open(state.panel)
    },
    locate,
    findInArticle: (query, beforeJump) => locate(query, 0, true, {within:true, beforeJump}),
    resume,
    close() {
      cancelResume()
      if (pane.open) pane.close()
      clearHits()
    }
  }
})()
