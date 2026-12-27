// Each route gets a fresh copy of the site's template. Editor text always
// becomes a text node. Art URLs are resolved by the shared preview/reader.
const find = (el, selector) => el.querySelector(selector)
const all = (el, selector) => Array.from(el.querySelectorAll(selector))
function node(tag, cls, text) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text) el.textContent = text
  return el
}
function button(cls, action) {
  const el = node('button', cls)
  el.type = 'button'
  el.onclick = action
  return el
}
function field(el, selector, value) {
  const target = find(el, selector)
  target.textContent = value || ''
  target.hidden = !value?.trim()
}
function pressed(el, selected) {
  el.setAttribute('aria-pressed', String(selected))
}
function labelled(el, words, arrow) {
  el.replaceChildren(words, arrow)
}
function validIndex(list, index) {
  return Number.isInteger(index) && list[index] ? index : 0
}
function empty(panel, ctx, symbol, text) {
  for (const el of panel.children) {
    if (!el.matches('.ff-head,[data-back]')) el.hidden = true
  }
  panel.classList.add('ff-vacant')
  const message = node('div', 'ff-quiet')
  message.append(ctx.icon(symbol), node('p', '', text))
  panel.append(message)
  return message
}

function cast(panel, ctx) {
  const {detail, art, go, icon, state, row} = ctx
  const chars = detail.characters || []
  const controls = find(panel, '.ff-switch')
  controls.hidden = !chars.some(c => c.image && c.alternate && c.alternate !== c.image)
  if (!chars.length) return empty(panel, ctx, 'heart', '还没有收藏角色。')
  const wall = find(panel, '.ff-wall')
  const templates = all(wall, '.ff-print')
  const cards = chars.map((c, i) => {
    const el = templates[i % templates.length].cloneNode(true)
    el.dataset.character = String(i)
    field(el, '.ff-latin', c.alias)
    field(el, '.ff-bio strong', c.name)
    field(el, '.ff-designation', c.role)
    field(el, '.ff-why', c.tagline)
    labelled(find(el, '.ff-more'), c.note?.trim() ? '读角色手记' : '查看角色', icon('arrow-right'))
    el.onclick = () => go('person', i)
    return el
  })
  wall.replaceChildren(...cards)
  const picks = all(controls, '[data-costume]')
  function show(skin) {
    state.skin = skin
    wall.dataset.skin = String(skin)
    picks.forEach((b, i) => pressed(b, i === skin))
    chars.forEach((c, i) => art(find(cards[i], '.ff-art'), skin ? c.alternate || c.image : c.image || c.alternate))
  }
  const fate = /\bfgo|fate\s*\/\s*grand\s*order/i.test(row.title)
  picks.forEach((b, i) => {
    b.textContent = (fate ? ['初遇', '再临'] : ['立绘一', '立绘二'])[i]
    b.onclick = () => show(i)
  })
  show(state.skin === 1 && !controls.hidden ? 1 : 0)
}

function person(panel, index, ctx) {
  const {detail, art, icon, state, go} = ctx
  const chars = detail.characters || []
  if (!chars.length) return empty(panel, ctx, 'heart', '还没有收藏角色。')
  const at = validIndex(chars, index)
  const c = chars[at]
  const picture = find(panel, '.ff-stand')
  picture.setAttribute('aria-label', c.name)
  art(picture, state.skin === 1 ? c.alternate || c.image : c.image || c.alternate)
  const letter = find(panel, '.ff-letter')
  field(letter, '.ff-overline span', c.alias || 'CHARACTER')
  field(letter, 'h1', c.name)
  field(letter, '.ff-byline', c.role)
  const heading = find(letter, 'h2')
  heading.replaceChildren(icon('feather'), '角色手记')
  heading.hidden = !c.note?.trim()
  all(letter, 'p').forEach(p => p.remove())
  if (c.tagline?.trim()) heading.before(node('p', 'ff-motto', c.tagline))
  if (c.note?.trim()) heading.after(node('p', 'ff-prose', c.note))
  const next = find(panel, '[data-nextperson]')
  next.hidden = chars.length < 2
  const other = (at + 1) % chars.length
  labelled(next, '下一位 · ' + chars[other].name, icon('arrow-right'))
  next.onclick = () => go('person', other)
}

function time(panel, index, ctx) {
  const {detail, art, go, date, state, icon} = ctx
  const entries = detail.timeline || []
  const sort = find(panel, '[data-reverse]')
  sort.hidden = entries.length < 2
  if (!entries.length) return empty(panel, ctx, 'history', '还没有时间轴记录。')
  const track = find(panel, '.ff-track')
  const notes = find(track, '.ff-readlink')
  notes.hidden = !detail.notes?.length
  notes.replaceChildren(icon('feather'), '阅读手记', icon('arrow-right'))
  notes.onclick = () => go('note')
  const selected = validIndex(entries, index)
  const event = entries[selected]
  const photo = find(panel, '.ff-paperphoto')
  art(photo, event.image)
  photo.setAttribute('aria-label', event.title)
  field(panel, '.ff-onphoto b', date(event.date))
  field(panel, 'figcaption span', event.title)
  // Keep the original index in deep links. Same-day records retain their
  // author-defined order even when the chronology changes direction.
  const rows = entries.map((item, i) => ({item, i}))
  function draw() {
    const reverse = !!state.reverse
    pressed(sort, reverse)
    field(sort, 'span', reverse ? '从最近开始' : '从最早开始')
    rows.sort((a, b) => a.item.date.localeCompare(b.item.date) * (reverse ? -1 : 1))
    const years = new Map()
    for (const entry of rows) {
      const year = entry.item.date.slice(0, 4)
      if (!years.has(year)) years.set(year, [])
      years.get(year).push(entry)
    }
    track.replaceChildren()
    for (const [year, group] of years) {
      const heading = node('div', 'ff-year')
      const months = new Set(group.map(({item}) => item.date.slice(5, 7)))
      heading.append(node('b', '', year))
      if (months.size === 1) heading.append(node('span', '', Number(group[0].item.date.slice(5,7)) + ' 月'))
      heading.append(node('i'), node('small', '', group.length + ' 条记录'))
      const events = node('div', 'ff-events')
      for (const {item, i} of group) {
        const entry = button('', () => go('time', i))
        entry.dataset.date = String(i)
        pressed(entry, selected === i)
        const day = node('time', 'ff-day', date(item.date).slice(5))
        day.dateTime = item.date
        const copy = node('span', 'ff-eventcopy')
        copy.append(node('strong', '', item.title))
        if (item.body) copy.append(node('span', 'ff-prose', item.body))
        entry.append(day, node('span', 'ff-knot'), copy)
        events.append(entry)
      }
      track.append(heading, events)
    }
    track.append(notes)
  }
  sort.onclick = () => { state.reverse = !state.reverse; draw() }
  draw()
}

function related(el, ctx) {
  const url = ctx.detail.article
  if (!url || !/^((?:https:\/\/)|\/(?!\/))/i.test(url) || /[\\\s]/.test(url)) return
  const link = node('a', 'ff-related', '阅读相关文章')
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.append(ctx.icon('arrow-right'))
  el.append(link)
}
function note(panel, index, ctx) {
  const {detail, art, go, date, icon} = ctx
  const notes = detail.notes || []
  if (!notes.length) {
    related(empty(panel, ctx, 'feather', '还没有公开的手记。'), ctx)
    return
  }
  const at = validIndex(notes, index)
  const current = notes[at]
  const article = find(panel, 'article')
  const cover = find(article, '.ff-panorama')
  const spoiler = find(article, 'details')
  const overline = find(article, '.ff-overline')
  overline.replaceChildren(node('i', 'ff-gem'), 'FIREFLY  /  NOTES')
  field(article, 'h1', current.title)
  field(article, '.ff-byline', ['Firefly', current.date && date(current.date), '手记'].filter(Boolean).join('  ·  '))
  if (notes.length > 1) {
    const select = node('select', 'ff-journal')
    select.setAttribute('aria-label', '切换手记')
    notes.forEach((n,i) => {
      const option = node('option', '', (i+1) + ' · ' + n.title)
      option.value = String(i)
      select.append(option)
    })
    select.value = String(at)
    select.onchange = () => go('note', Number(select.value))
    article.before(select)
  }
  cover.hidden = !current.image
  if (current.image) {
    cover.setAttribute('aria-label', current.title)
    art(cover, current.image)
  }
  all(article, 'p').forEach(p => p.remove())
  if (current.body) spoiler.before(node('p', 'ff-prose', current.body))
  spoiler.hidden = !current.spoiler?.trim()
  spoiler.open = false
  const summary = node('summary')
  summary.append(icon('eye-off'), '展开剧透', icon('chevron-down'))
  spoiler.replaceChildren(summary, node('p', 'ff-prose', current.spoiler))
  related(article, ctx)
}

function gallery(panel, index, ctx) {
  const {detail, art, go} = ctx
  const album = detail.album || []
  if (!album.length) return empty(panel, ctx, 'images', '相册里还没有图片。')
  const at = validIndex(album, index)
  const current = album[at]
  const picture = find(panel, '.ff-albumart')
  art(picture, current.image)
  picture.setAttribute('aria-label', current.caption || '第 ' + (at + 1) + ' 张')
  const number = n => String(n).padStart(2, '0')
  field(panel, '.ff-albumname', number(at+1) + ' / ' + number(album.length) + (current.caption ? '　'+current.caption : ''))
  const thumbs = find(panel, '.ff-miniatures')
  thumbs.hidden = album.length < 2
  const move = delta => go('gallery', (at + delta + album.length) % album.length)
  for (const b of all(panel, '[data-photo]')) {
    b.hidden = album.length < 2
    b.onclick = () => move(Number(b.dataset.photo))
  }
  thumbs.replaceChildren()
  if (album.length === 1) return
  // Do not start downloading a full album of originals to display thumbnails.
  const startIndex = Math.max(0, Math.min(at - 2, album.length - 5))
  album.slice(startIndex, startIndex + 5).forEach((photo, offset) => {
    const i = startIndex + offset
    const b = button('', () => go('gallery', i))
    b.dataset.thumb = String(i)
    b.setAttribute('aria-label', photo.caption || '第 ' + (i + 1) + ' 张')
    pressed(b, at === i)
    art(b, photo.image)
    thumbs.append(b)
  })
  let start
  picture.onpointerdown = e => {
    if (e.isPrimary) start = {x:e.clientX, y:e.clientY}
  }
  picture.onpointercancel = () => { start = null }
  picture.onpointerup = e => {
    if (!start || !e.isPrimary) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    start = null
    if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.5) move(dx>0 ? -1 : 1)
  }
}

export function renderPanel(root, view, index, ctx) {
  const panel = all(root, '[data-page]').find(el => el.dataset.page === view)
  if (!panel) return
  const scope = {...ctx, detail:ctx.detail || {}, state:ctx.state || {}}
  switch (view) {
    case 'cast': return cast(panel, scope)
    case 'person': return person(panel, index, scope)
    case 'time': return time(panel, index, scope)
    case 'note': return note(panel, index, scope)
    case 'gallery': return gallery(panel, index, scope)
  }
}
