(() => {
  'use strict'

  const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
  }
  function save(key, value) {
    try {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify(value))
    } catch { /* Reading controls also work with cookies/storage disabled. */ }
  }

  function codeBlocks(root, body, on) {
    const copy = root.querySelector('.reader-copy-button')
    for (const block of body.querySelectorAll('figure.highlight, pre:not(.highlight pre)')) {
      const frame = document.createElement('figure')
      frame.className = 'reader-code'
      const language = document.createElement('figcaption')
      language.textContent = block.classList[1] || block.querySelector('code')?.className.replace(/^language-/, '') || 'Text'
      const button = copy.content.firstElementChild.cloneNode(true)
      block.replaceWith(frame)
      frame.append(language, block, button)
      on(button, 'click', async () => {
        const code = block.querySelector('.code pre') || block
        try {
          await navigator.clipboard.writeText(code.innerText)
          window.Glow?.toast('代码已复制')
        } catch {
          const selection = getSelection()
          const range = document.createRange()
          range.selectNodeContents(code)
          selection.removeAllRanges()
          selection.addRange(range)
          window.Glow?.toast('已选中代码，可手动复制')
        }
      })
    }
  }

  function lesson(root, body, on) {
    const tpl = root.querySelector('#lesson')
    if (!tpl) return
    const lab = tpl.content.firstElementChild.cloneNode(true)
    const output = lab.querySelector('output')
    if (lab.id === 'packet-demo') {
      const section = [...body.querySelectorAll('h3')].find(h => h.textContent.includes('参考模型'))
      if (!section) return
      section.before(lab)
      const buttons = [...lab.querySelectorAll('button')]
      const explain = [
        '应用层准备要发送的消息。这里把应用数据简写成两个字。',
        '以 TCP 为例，加上含端口号和序号等信息的首部，组成 TCP 报文段。',
        '再加上含源、目的 IP 地址的首部，组成 IP 数据报。',
        '以以太网为例，帧头包含这一跳的 MAC 地址等信息，帧尾放帧校验序列。到下一跳时，链路层封装可能改变。'
      ]
      const choose = i => {
        buttons.forEach((b,j) => b.setAttribute('aria-pressed', i===j))
        lab.querySelectorAll('[data-stage]').forEach(b => { b.hidden = Number(b.dataset.stage)>i })
        output.textContent = explain[i]
      }
      buttons.forEach((b,i) => on(b,'click',()=>choose(i)))
      choose(0)
    } else {
      const note = body.querySelector('.note.primary')
      if (!note) return
      note.after(lab)
      const [x,y] = lab.querySelectorAll('input')
      const update = () => {
        for (const slider of [x,y]) slider.nextElementSibling.textContent=slider.value
        const a = .4*x.value + .1*y.value
        const b = .1*x.value + .4*y.value
        const chance = Math.round(100*Math.exp(a)/(Math.exp(a)+Math.exp(b)))
        lab.style.setProperty('--chance',chance+'%')
        output.textContent = '冻住青蛙　'+chance+'%　　　　解数学题　'+(100-chance)+'%'
      }
      on(lab,'input', update)
      update()
    }
  }

  function diagrams(root, body, on) {
    const figure = body.querySelector('img[src*="tcp-4-way-handshake"]')
    const template = root.querySelector('.reader-tcp-template')
    if (!figure || !template) return
    const lab = template.content.firstElementChild.cloneNode(true)
    ;(figure.closest('figure,p') || figure).after(lab)
    const steps = [
      ['FIN-WAIT-1', 'CLOSE-WAIT', '客户端发出 FIN', '客户端先关闭发送方向。服务端收到 FIN，知道客户端不会再发新数据，但自己还可以继续发送。'],
      ['FIN-WAIT-2', 'CLOSE-WAIT', '服务端确认收到', '客户端收到 ACK 后，等待服务端发完剩余数据。现在还没有收到服务端的 FIN。'],
      ['TIME-WAIT', 'LAST-ACK', '服务端也发出 FIN', '服务端发完数据，关闭自己的发送方向。客户端收到 FIN 后立即回送最后一个 ACK，进入 TIME-WAIT。'],
      ['TIME-WAIT', 'CLOSED', '服务端收到最后的 ACK', '服务端关闭连接。客户端再等 2MSL 才关闭。若最后的 ACK 丢失，客户端仍能回应重发的 FIN。']
    ]
    const ends = lab.querySelectorAll('.tcp-ends code')
    const lines = [...lab.querySelectorAll('[data-phase]')]
    const back = lab.querySelector('[data-action="back"]')
    const next = lab.querySelector('[data-action="forward"]')
    let current = 0
    function show(i) {
      current = i
      const [client, server, title, details] = steps[i]
      ends[0].textContent = client
      ends[1].textContent = server
      lines.forEach((line, j) => {
        if (i === j) line.setAttribute('aria-current', 'step')
        else line.removeAttribute('aria-current')
      })
      const header = document.createElement('strong')
      header.textContent = title
      lab.querySelector('.tcp-caption').replaceChildren(header, details)
      lab.querySelector('.tcp-controls > span').textContent = (i + 1) + ' / ' + steps.length
      back.disabled = !i
      next.querySelector('span').textContent = i === steps.length - 1 ? '重播' : '下一步'
    }
    lines.forEach((line, i) => on(line, 'click', () => show(i)))
    on(back, 'click', () => show(current - 1))
    on(next, 'click', () => show((current + 1) % steps.length))
    show(0)
  }

  function lightbox(root, body, on) {
    const modal = root.querySelector('.reader-lightbox')
    const view = modal.querySelector('.reader-image-view')
    const photo = view.querySelector('img')
    const buttons = Object.fromEntries([...modal.querySelectorAll('[data-action]')].map(b => [b.dataset.action, b]))
    const images = [...body.querySelectorAll('img')].filter(el => !el.closest('a,button'))
    let index
    function display(i) {
      if (!images[i]) return
      index = i
      const image = images[i]
      photo.src = image.currentSrc || image.src
      photo.alt = image.alt
      modal.querySelector('.reader-image-actions span').textContent = (i + 1) + ' / ' + images.length
      buttons.prev.disabled = !i
      buttons.next.disabled = i === images.length - 1
      view.classList.remove('enlarged')
      if (!modal.open) modal.showModal()
      view.scrollTo(0, 0)
    }
    function zoom() {
      const enlarged = view.classList.toggle('enlarged')
      if (enlarged) view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
    }
    images.forEach((image, i) => {
      image.tabIndex = 0
      image.setAttribute('role', 'button')
      image.setAttribute('aria-label', '放大' + (image.alt || '图片 ' + (i + 1)))
      on(image, 'click', () => display(i))
      on(image, 'keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        display(i)
      })
    })
    on(buttons.next, 'click', () => display(index + 1))
    on(buttons.prev, 'click', () => display(index - 1))
    on(buttons.close, 'click', () => modal.close())
    on(buttons.zoom, 'click', zoom)
    on(photo, 'click', zoom)
    on(modal, 'click', e => { if (e.target === view || e.target === modal) modal.close() })
    on(modal, 'keydown', e => {
      if (e.key === 'ArrowLeft') display(index - 1)
      if (e.key === 'ArrowRight') display(index + 1)
    })
  }

  function reader(root) {
    const ctrl = new AbortController()
    const on = (el, type, fn, options = {}) => el.addEventListener(type, fn, { ...options, signal: ctrl.signal })
    const find = selector => root.querySelector(selector)
    const body = find('.reader-body')
    const aside = find('.reader-aside')
    const tools = find('.reader-tools')
    const sheet = find('.reader-sheet')
    const toc = find('.reader-toc')
    const links = [...root.querySelectorAll('.reader-toc a')]
    const targets = links.map(a => document.getElementById(decodeURIComponent(a.hash.slice(1))))
    const percent = find('.reader-percent')
    const resume = find('.reader-resume')
    const settings = find('#reader-settings')
    const settingsButton = find('[data-reader-action="settings"]')
    const focusButton = find('[data-reader-action="focus"]')
    const leaveFocus = find('.reader-unfocus')
    const openTools = find('.reader-open')
    // On phones, put this control in the existing toolbar to keep the text clear.
    const actions = document.querySelector('.mast .actions')
    const menu = openTools.cloneNode(true)
    if (actions) {
      menu.className = 'icon-btn reader-menu'
      actions.prepend(menu)
      root.classList.add('reader-pinned')
    }
    const prefs = {
      size:    { values: [15, 16, 17, 18, 19, 20, 22, 24], unit: 'px', initial: 2 },
      leading: { values: [1.55, 1.75, 1.95, 2.15, 2.35], unit: '', initial: 2 },
      width:   { values: [670, 760, 870, 950], unit: 'px', initial: 2 }
    }
    const prefKey = 'glow:reader:settings'
    const positionKey = 'glow:reader:' + (root.dataset.readerPath || location.pathname)
    const previous = load(positionKey)
    let active = -1
    let last = 0
    let frame
    let timer
    let userScrolled = false
    let positions = []
    let start, finish, offset
    let edition
    const topOf = el => el.getBoundingClientRect().top + window.scrollY

    function markActive(i) {
      if (i === active || !links[i]) return
      links[active]?.removeAttribute('aria-current')
      active = i
      const link = links[i]
      link.setAttribute('aria-current', 'location')
      edition?.activate(i)
      if (toc.matches(':hover,:focus-within') || link.closest('[hidden]')) return
      const y = link.getBoundingClientRect().top - toc.getBoundingClientRect().top
      if (y < 0 || y + link.offsetHeight > toc.clientHeight) toc.scrollTop += y - 60
    }

    function measure() {
      if (frame) cancelAnimationFrame(frame)
      offset = parseFloat(getComputedStyle(root).getPropertyValue('--read-offset')) || 98
      positions = targets.map(el => el ? topOf(el) : Infinity)
      start = Math.max(0, topOf(root) - offset - 28)
      finish = topOf(body) + body.offsetHeight - innerHeight + 40
      paint()
    }

    function paint() {
      frame = 0
      last = finish <= start ? 1 : clamp((scrollY - start) / (finish - start), 0, 1)
      root.style.setProperty('--read-pct', last.toFixed(4))
      const value = Math.round(last * 100) + '%'
      if (percent.textContent !== value) percent.textContent = value
      if (links.length) {
        let i = 0
        while (positions[i + 1] <= scrollY + offset + 12) i++
        markActive(last >= 1 && finish > start ? links.length - 1 : i)
        edition?.progress(positions, scrollY + offset, finish + offset)
      }
    }

    function remember() {
      if (!userScrolled || !root.isConnected) return
      if (frame) {
        cancelAnimationFrame(frame)
        paint()
      }
      if (last > .98) return save(positionKey, null)
      if (scrollY < 160 || last <= 0) return
      // Also persist progress within this section. A different screen width
      // or new paragraphs above the chapter won't invalidate the bookmark.
      const y = scrollY + offset
      const from = positions[active]
      const to = positions[active + 1] || topOf(body) + body.offsetHeight
      const mark = { fraction: last }
      if (from <= y + 12 && to > from) {
        mark.heading = targets[active].id
        mark.within = clamp((y - from) / (to - from), 0, 1)
      }
      save(positionKey, mark)
    }

    const canResume = mark => Number.isFinite(mark?.fraction) && mark.fraction > 0 && mark.fraction < .99
    function resumeAt(mark) {
      if (!root.isConnected || !canResume(mark)) return
      resume.hidden = true
      measure()
      // A changed or deleted heading falls back to progress through the article.
      let y = start + (finish - start) * mark.fraction
      if (typeof mark.heading === 'string' && Number.isFinite(mark.within) && mark.within >= 0 && mark.within <= 1) {
        const i = targets.findIndex(target => target?.id === mark.heading)
        const from = positions[i]
        const to = positions[i + 1] ?? topOf(body) + body.offsetHeight
        if (Number.isFinite(from) && Number.isFinite(to) && to > from) y = from + (to - from) * mark.within - offset
      }
      if (Number.isFinite(y)) window.scrollTo({ top: Math.max(0, y), behavior: 'instant' })
    }

    function setPrefs(state) {
      const updated = {}
      for (const [key, pref] of Object.entries(prefs)) {
        const row = settings.querySelector('[data-setting="' + key + '"]')
        const i = Number.isInteger(state?.[key]) ? clamp(state[key], 0, pref.values.length - 1) : pref.initial
        pref.index = updated[key] = i
        const value = pref.values[i] + pref.unit
        root.style.setProperty('--read-' + key, value)
        row.querySelector('output').textContent = value
        row.querySelector('[data-step="-1"]').disabled = !i
        row.querySelector('[data-step="1"]').disabled = i === pref.values.length - 1
      }
      save(prefKey, updated)
    }

    // Keep the same chapter in view when changing font or entering focus mode.
    function reflow(change) {
      const y = scrollY + offset
      const anchor = y > topOf(body) ? [...body.children].find(el => el.getBoundingClientRect().bottom > offset) : null
      const position = anchor ? topOf(anchor) - scrollY : 0
      change()
      if (anchor) window.scrollTo({ top: topOf(anchor) - position, behavior: 'instant' })
      measure()
    }

    function closeSheet() {
      if (sheet.open) sheet.close()
      aside.append(tools)
    }
    function setFocus(enabled) {
      closeSheet()
      reflow(() => document.documentElement.classList.toggle('glow-focus', enabled))
      focusButton.setAttribute('aria-pressed', String(enabled))
      focusButton.querySelector('span').textContent = enabled ? '退出专注' : '专注'
      const target = enabled ? leaveFocus : aside.offsetWidth ? focusButton : actions ? menu : openTools
      target.focus({ preventScroll: true })
    }

    codeBlocks(root, body, on)
    lesson(root, body, on)
    diagrams(root, body, on)
    lightbox(root, body, on)
    setPrefs(load(prefKey))
    if (root.dataset.edition && window.GlowEdition) {
      edition = window.GlowEdition({root, body, toc, links, targets, on, signal:ctrl.signal, showSheet, closeSheet})
    }
    root.classList.add('is-ready')
    on(document, 'glow:resume-reader', event => resumeAt(event.detail))
    if (canResume(previous) && !location.hash) {
      resume.hidden = false
      const section = edition && targets.find(h => h?.id === previous.heading)
      resume.querySelector('span').textContent = section ? section.textContent.trim() : Math.max(1, Math.round(previous.fraction * 100)) + '%'
      on(resume, 'click', () => resumeAt(previous))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(body)
    observer.observe(find('.reader-heading'))
    on(window, 'resize', measure)
    on(window, 'hashchange', () => {
      measure()
      userScrolled = true
      remember()
    })
    on(window, 'scroll', () => {
      userScrolled = true
      if (!frame) frame = requestAnimationFrame(paint)
      clearTimeout(timer)
      timer = setTimeout(remember, 380)
    }, { passive: true })
    on(window, 'pagehide', remember)

    on(settingsButton, 'click', () => {
      settings.hidden = !settings.hidden
      settingsButton.setAttribute('aria-expanded', String(!settings.hidden))
    })
    on(settings, 'click', event => {
      const button = event.target.closest('button')
      if (!button) return
      if (button.matches('.reader-reset')) return reflow(() => setPrefs({}))
      const values = {}
      for (const [key, pref] of Object.entries(prefs)) values[key] = pref.index
      values[button.closest('[data-setting]').dataset.setting] += Number(button.dataset.step)
      reflow(() => setPrefs(values))
    })
    on(focusButton, 'click', () => setFocus(!document.documentElement.classList.contains('glow-focus')))
    on(leaveFocus, 'click', () => setFocus(false))
    function showSheet() {
      sheet.append(tools)
      sheet.showModal()
      const current = links[active]
      if (current) {
        edition?.reveal()
        toc.scrollTop += current.getBoundingClientRect().top - toc.getBoundingClientRect().top - 60
      }
    }
    on(openTools, 'click', showSheet)
    on(menu, 'click', showSheet)
    on(find('.reader-sheet-close'), 'click', closeSheet)
    on(sheet, 'click', e => { if (e.target === sheet || e.target.closest('a[href]')) closeSheet() })
    on(sheet, 'close', () => { if (!sheet.open) aside.append(tools) })
    on(find('.reader-top'), 'click', e => {
      e.preventDefault()
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
    on(document, 'keydown', event => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]') || event.defaultPrevented) return
      if (!settings.hidden) settingsButton.click()
      else if (document.documentElement.classList.contains('glow-focus')) setFocus(false)
    })

    return () => {
      remember()
      observer.disconnect()
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      ctrl.abort()
      menu.remove()
      root.querySelectorAll('dialog[open]').forEach(modal => modal.close())
      document.documentElement.classList.remove('glow-focus')
    }
  }

  let teardown
  function start() {
    const root = document.querySelector('.glow-post')
    if (root && !root.classList.contains('is-ready')) teardown = reader(root)
  }
  function stop() {
    teardown?.()
    teardown = null
  }
  document.addEventListener('glow:ready',start)
  document.addEventListener('glow:leave',stop)
  document.addEventListener('glow:reader-start',start)
  document.addEventListener('glow:reader-stop',stop)
})()
