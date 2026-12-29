(() => {
  'use strict'
  const pane = document.querySelector('.search-pane')
  if (!pane) return
  const input = pane.querySelector('input')
  const form = pane.querySelector('form')
  const results = pane.querySelector('.results')
  const element = (tag, text) => {
    const node = document.createElement(tag)
    if (text != null) node.textContent = text
    return node
  }
  const status = element('p')
  status.className = 'search-status'
  status.setAttribute('role', 'status')
  results.before(status)
  results.id = 'search-results'
  results.removeAttribute('aria-live')
  results.setAttribute('role', 'listbox')
  results.setAttribute('aria-label', '搜索结果')
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-controls', results.id)
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-expanded', 'false')

  // Only the current document holds search text, including back/forward state.
  let index, fetching, selected, reading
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
    return { query: input.value, top: pane.scrollTop, href: selected?.href }
  }
  function snippet(node, text, word) {
    const at = word ? text.toLowerCase().indexOf(word) : -1
    if (at < 0) node.textContent = text
    else node.append(text.slice(0, at), element('mark', text.slice(at, at + word.length)), text.slice(at + word.length))
  }
  function render(saved) {
    if (!index || !pane.open) return
    const retainFocus = results.contains(document.activeElement)
    const query = input.value.trim()
    const word = query.toLowerCase()
    const matches = index.filter(row => !word || [row.title, row.tags.join(' '), row.content]
      .some(text => text.toLowerCase().includes(word)))
    status.textContent = !word ? '最近文章' : matches.length ? '找到 ' + matches.length + ' 篇文章' : '没有匹配的文章，试试「网络」或「琪露诺」。'
    select(null)
    const items = matches.slice(0, 60).map((row, i) => {
      const link = element('a')
      link.href = row.url
      link.id = 'search-option-' + i
      link.setAttribute('role', 'option')
      link.setAttribute('aria-selected', 'false')
      const name = element('strong')
      const detail = element('p')
      snippet(name, row.title, word)
      const at = word ? row.content.toLowerCase().indexOf(word) : -1
      if (at >= 0) {
        link.dataset.searchQuery = query
        const end = at + word.length + 52
        snippet(detail, (at > 26 ? '…' : '') + row.content.slice(Math.max(0, at - 26), end) +
          (end < row.content.length ? '…' : ''), word)
      } else snippet(detail, [row.date, ...row.tags].join('　·　'), word)
      link.append(name, detail)
      return link
    })
    results.replaceChildren(...items)
    if (saved?.href) select(items.find(link => link.href === saved.href))
    pane.scrollTop = saved?.top || 0
    if (retainFocus) (selected || form.querySelector('button')).focus({ preventScroll: true })
  }
  async function open(saved) {
    document.dispatchEvent(new Event('glow:search-open'))
    if (saved) input.value = saved.query
    // Returning to the result list on a phone should not summon the keyboard.
    input.autofocus = !saved
    input.disabled = !!saved
    if (!pane.open) pane.showModal()
    input.disabled = false
    input.setAttribute('aria-expanded', 'true')
    if (!saved) input.select()
    if (!index) {
      status.textContent = '正在读取文章…'
      try {
        fetching ??= fetch('/search.json').then(r => {
          if (!r.ok) throw Error('Search index unavailable')
          return r.json()
        })
        const rows = await fetching
        // An online index may have arrived while the static file was in flight.
        if (index || !pane.open) return
        index = rows
      } catch {
        fetching = null
        if (!index) status.textContent = '暂时无法读取文章，关闭后再试。'
        return
      }
    }
    render(saved)
    if (saved) (selected || form.querySelector('button')).focus({ preventScroll: true })
  }
  document.addEventListener('glow:search-index', e => {
    const saved = panelState()
    index = e.detail
    render(saved)
  })
  pane.addEventListener('close', () => {
    if (!pane.open) input.setAttribute('aria-expanded', 'false')
  })
  input.oninput = () => render()
  function chooseResult(e) {
    e.preventDefault()
    const link = selected || results.firstElementChild
    link?.click()
  }
  form.onsubmit = chooseResult
  pane.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
    if (e.key === 'Enter' && e.target === input) return chooseResult(e)
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    if (!results.childElementCount) return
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
    // Navigation snapshots the open dialog before replacing the view.
    if (link) select(link)
  })
  form.querySelector('button').onclick = () => pane.close()
  pane.onclick = e => { if (e.target === pane) pane.close() }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-search-open]')) open()
  })
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey ||
      e.target.closest('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]')) return
    if (e.key === '/') {
      e.preventDefault()
      open()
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
      if (!node.data || parent.closest('script,style,button,svg,math,textarea,[hidden],[aria-hidden=true],.gutter,.lesson,.tcp-lab,.reader-code figcaption')) continue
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
  }
  function locate(query, current = 0, scroll = true) {
    clearHits()
    if (!query?.trim()) return
    const body = document.querySelector('#view #article-container')
    reading = { query, current, body, hits: [] }
    if (!body) return // New /read/ articles render asynchronously.
    const hits = reading.hits = markText(body, query)
    if (!hits.length) return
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
    choose(Math.min(current, hits.length - 1), scroll)
  }
  document.addEventListener('glow:reader-start', () => {
    queueMicrotask(() => {
      if (reading && !reading.body?.isConnected) locate(reading.query, reading.current, !reading.body || !reading.hits.length)
    })
  })
  window.GlowSearch = {
    snapshot() {
      if (!pane.open && !reading) return null
      return { open: pane.open, panel: panelState(), query: reading?.query, current: reading?.current }
    },
    restore(state) {
      if (state?.query) locate(state.query, state.current, false)
      if (state?.panel) open(state.panel)
    },
    locate,
    close() {
      if (pane.open) pane.close()
      clearHits()
    }
  }
})()
