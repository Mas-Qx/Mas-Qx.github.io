// Cache only schema-checked public data. The editor's draft and credentials
// never come here. A new Hexo snapshot invalidates just the affected section.
(() => {
  'use strict'
  if (location.origin !== 'https://mas-qx.github.io') return
  const kinds = ['about','links','anime','quotes','posts']
  const lifetime = 24 * 60 * 60 * 1000
  // Match a single Raw cache bucket so another device's edit can win soon.
  const grace = 15000
  const key = kind => 'firefly-public-v1:' + kind
  const memory = new Map()
  const clean = (kind, items) => kind === 'about'
    ? window.GlowProfileSchema.clean(items) : window.GlowContent.clean(kind,items)

  function stamp(kind) {
    try {
      const data = document.querySelector('#view')?.dataset.publicRevisions ||
        document.querySelector('meta[name="firefly-revisions"]')?.content
      return JSON.parse(data)[kind] || ''
    } catch { return '' }
  }
  function read(kind) {
    if (!kinds.includes(kind)) return null
    let record = memory.get(kind)
    if (!record) try { record = JSON.parse(localStorage.getItem(key(kind))) } catch {}
    if (!record || !Number.isFinite(record.time) || record.base !== stamp(kind)) return null
    const age = Date.now() - record.time
    if (age < 0 || age > lifetime) return null
    try {
      return {items:clean(kind,record.items), age, protected:record.published === true && age < grace}
    } catch { return null }
  }
  function store(kind, items, published) {
    const record = {time:Date.now(), base:stamp(kind), published, items:clean(kind,items)}
    try {
      localStorage.setItem(key(kind),JSON.stringify(record))
      memory.delete(kind)
    } catch { memory.set(kind,record) }
    return record.items
  }
  window.addEventListener('storage', e => {
    for (const kind of kinds) if (!e.key || e.key === key(kind)) {
      memory.delete(kind)
      if (e.newValue && read(kind)?.protected)
        document.dispatchEvent(new CustomEvent('glow:published',{detail:kind}))
    }
  })
  window.FireflyPublic = {
    stamp,
    peek:kind => read(kind)?.items || null,
    // Older copies are fallbacks, not evidence that a new visitor should
    // see the previous text while the current request is in flight.
    recent:kind => read(kind)?.age < grace,
    remember(kind,items) {
      if (!kinds.includes(kind)) return null
      const previous = read(kind)
      // An in-flight request or a cached CDN response must not undo a save.
      if (previous?.protected) return previous.items
      return store(kind,items,false)
    },
    published(kind,items) {
      if (!kinds.includes(kind)) return
      store(kind,items,true)
    }
  }
})()
