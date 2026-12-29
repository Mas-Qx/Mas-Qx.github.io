(() => {
  'use strict'
  const node = (name, cls, text) => {
    const el = document.createElement(name)
    el.className = cls
    if (text) el.textContent = text
    return el
  }
  const label = heading => heading.textContent.trim()
  const fragment = heading => '#' + encodeURIComponent(heading.id)

  // Explicit connections, resolved against the current article. Changing or
  // removing a heading in the editor must never leave a dead destination.
  const connections = [
    [/^时延、丢包/, [/^滑窗机制/, /^TCP协议/]],
    [/^数据报（/, [/^IPv4$/, /^路由算法/]],
    [/^MAC地址/, [/^ARP、DHCP、ICMP/, /^网桥（/]],
    [/^滑窗机制/, [/^TCP可靠传输/, /^TCP流量控制/]],
    [/^IPv4$/, [/^MAC地址/, /^路由协议/]],
    [/^UDP协议/, [/^DNS系统/, /^传输层寻址/]],
    [/^TCP协议/, [/^滑窗机制/, /^HTTP协议/]],
    [/^DNS系统/, [/^UDP协议/, /^TCP协议/]],
    [/^WWW（/, [/^DNS系统/, /^TCP三次握手/]]
  ]
  function crosslinks({body, signal}) {
    const headings = [...body.querySelectorAll(':scope > :is(h2,h3,h4)[id]')]
    const inserted = []
    for (const [source, destinations] of connections) {
      const index = headings.findIndex(h => h.matches('h3') && source.test(label(h)))
      if (index < 0) continue
      const next = headings.slice(index + 1).find(h => !h.matches('h4'))
      const row = node('nav', 'edition-related')
      row.setAttribute('aria-label', label(headings[index]) + '的关联知识点')
      row.append(node('span', '', '关联知识点'))
      for (const pattern of destinations) {
        const dest = headings.find(h => pattern.test(label(h)))
        if (!dest || dest === next) continue
        const a = node('a', '', label(dest).split('（')[0])
        a.href = fragment(dest)
        a.title = label(dest)
        row.append(a)
      }
      if (row.childElementCount < 2) continue
      if (next) next.before(row)
      else body.append(row)
      inserted.push(row)
    }
    signal.addEventListener('abort', () => inserted.forEach(row => row.remove()))
  }

  function chapters({toc, targets, links, signal, on}) {
    const groups = [], owner = []
    const original = [...toc.childNodes]
    let current
    for (let i = 0; i < links.length; i++) {
      const h = targets[i]
      const match = h?.matches('h2') && label(h).match(/^Part\s+(\d+)\s*[：:]\s*(.+)$/i)
      if (!match) continue
      let end = i + 1
      while (targets[end]?.matches('h3')) end++
      if (end === i + 1) continue
      const wrap = node('div','edition-chapter')
      const title = node('div','edition-chapter-heading')
      const list = node('div','edition-sections')
      list.id = 'edition-sections-' + i
      const toggle = node('button','edition-fold')
      toggle.type = 'button'
      toggle.setAttribute('aria-label', '展开或收起' + match[2])
      toggle.setAttribute('aria-controls', list.id)
      const expand = open => {
        toggle.setAttribute('aria-expanded', String(open))
        list.hidden = !open
      }
      expand(false)
      on(toggle, 'click', () => expand(list.hidden))
      const number = node('span', 'edition-number', match[1].padStart(2,'0'))
      const link = links[i]
      const text = link.textContent
      link.before(wrap)
      link.replaceChildren(number, match[2])
      link.setAttribute('aria-label', text)
      title.append(link, toggle)
      list.append(...links.slice(i + 1, end))
      wrap.append(title, list)
      const group = {wrap, link, text, expand, i, end, list}
      groups.push(group)
      for (let j = i; j < end; j++) owner[j] = group
    }
    if (!groups.length) return
    const progress = node('div','edition-progress')
    progress.hidden = true
    const name = node('span','')
    const value = node('span','')
    value.setAttribute('aria-live','off')
    progress.append(name, value)
    toc.before(progress)
    signal.addEventListener('abort', () => {
      progress.remove()
      for (const {link, text} of groups) {
        link.textContent = text
        link.removeAttribute('aria-label')
      }
      toc.replaceChildren(...original)
    })
    return {
      activate(index) {
        const group = owner[index]
        if (group === current) return
        if (current) {
          current.wrap.classList.remove('is-current')
          if (!current.list.contains(document.activeElement)) current.expand(false)
        }
        current = group
        progress.hidden = !current
        if (group) {
          group.wrap.classList.add('is-current')
          group.expand(true)
          name.textContent = '第 ' + (groups.indexOf(group) + 1) + ' / ' + groups.length + ' 章'
        }
      },
      reveal() { current?.expand(true) },
      progress(positions, y, finish) {
        if (!current) return
        const from = positions[current.i], to = Math.min(positions[current.end] ?? finish, finish)
        const pct = Math.round(100 * Math.min(1, Math.max(0, (y - from) / Math.max(1, to - from))))
        const text = '本章 ' + pct + '%'
        if (text === value.textContent) return
        value.textContent = text
        progress.style.setProperty('--chapter-pct', pct + '%')
      }
    }
  }

  function articleSearch({root, on, showSheet, closeSheet}) {
    const form = root.querySelector('.edition-find')
    if (!form || !window.GlowSearch?.findInArticle) return
    const input = form.querySelector('input'), status = form.querySelector('output')
    form.hidden = false
    on(document, 'glow:find-body', event => {
      if (!form.getClientRects().length) showSheet()
      input.value = event.detail
      status.hidden = true
      input.focus({preventScroll:true})
      input.select()
    })
    on(input, 'input', () => {
      status.hidden = true
      if (!input.value) window.GlowSearch.locate('')
    })
    on(form, 'submit', event => {
      event.preventDefault()
      const query = input.value.trim()
      if (!query) return input.focus()
      const count = window.GlowSearch.findInArticle(query, () => {
        input.blur()
        closeSheet()
      })
      status.hidden = !!count
      if (!count) {
        status.textContent = '本文没有匹配的文字'
        input.select()
      }
    })
  }

  // Only exact work tags qualify. Use the same local / fresh records and
  // canonical work URLs as global search, including when the poster changes.
  function works({root, on, signal}) {
    const shelf = root.querySelector('.edition-works')
    if (!shelf || !window.GlowSearchWorlds) return
    let works = []
    function render() {
      if (signal.aborted) return
      const tags = new Set([...root.querySelectorAll('.reader-signature > div a')].map(a => label(a).slice(1)))
      shelf.replaceChildren()
      for (const work of works) {
        if (!tags.has(work.title)) continue
        const a = node('a','edition-work')
        a.href = work.url
        if (work.image) {
          const img = node('img','')
          img.loading = 'lazy'
          img.referrerPolicy = 'no-referrer'
          img.alt = ''
          img.src = work.image
          img.onerror = () => img.remove()
          a.append(img)
        }
        const info = node('span','')
        info.append(node('small','','番剧收藏馆'), node('strong','',work.title), node('small','',work.subtitle))
        a.append(info, node('span','edition-visit','作品详情'))
        shelf.append(a)
      }
      shelf.hidden = !shelf.childElementCount
    }
    on(document, 'glow:content', render)
    window.GlowSearchWorlds.load(rows => {
      works = rows.filter(r => r.kind === 'work')
      render()
    }).catch(() => {})
  }

  window.GlowEdition = context => {
    const {root, targets, links, toc, on, signal} = context
    const actions = root.querySelector('.edition-actions')
    if (!actions) return
    // The online renderer inserts the new TOC just above the back-to-top link.
    if (toc) toc.after(actions)
    const isStudy = root.dataset.edition === 'study'
    if (isStudy) {
      articleSearch(context)
      crosslinks(context)
    } else works(context)
    const outline = isStudy && toc ? chapters(context) : null
    const copy = actions.querySelector('button'), manual = actions.querySelector('input')
    const note = actions.querySelector('output')
    let active, timer
    actions.hidden = !links.length
    function reset() {
      clearTimeout(timer)
      note.hidden = manual.hidden = true
    }
    on(copy, 'click', async () => {
      const h = targets[active]
      if (!h) return
      const url = new URL(location.href)
      url.hash = fragment(h)
      reset()
      try {
        await navigator.clipboard.writeText(url.href)
        if (signal.aborted || h !== targets[active]) return
        note.textContent = '已复制本节链接'
        timer = setTimeout(reset, 2000)
      } catch {
        if (signal.aborted || h !== targets[active]) return
        manual.value = url.href
        manual.hidden = false
        manual.focus({preventScroll:true})
        manual.select()
        note.textContent = '已选中链接，可手动复制'
      }
      note.hidden = false
    })
    signal.addEventListener('abort', reset)
    return {
      activate(i) {
        active = i
        reset()
        outline?.activate(i)
        copy.title = targets[i] ? '复制「' + label(targets[i]) + '」的链接' : ''
        for (const a of actions.querySelectorAll('a')) {
          const h = targets[i + Number(a.dataset.stepSection)]
          if (h) {
            a.href = fragment(h)
            a.title = label(h)
            a.removeAttribute('aria-disabled')
          } else {
            a.removeAttribute('href')
            a.removeAttribute('title')
            a.setAttribute('aria-disabled','true')
          }
        }
      },
      reveal() { outline?.reveal() },
      progress(...args) { outline?.progress(...args) }
    }
  }
})()
