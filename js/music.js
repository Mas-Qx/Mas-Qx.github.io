(() => {
  'use strict'

  // The audio element and its events live outside the region replaced by PJAX.
  const audio = document.getElementById('glow-audio')
  const mini = document.getElementById('glow-mini')
  if (!audio || !mini) return
  const songs = JSON.parse(audio.dataset.tracks)
  const toast = text => window.Glow?.toast(text)
  const modes = ['顺序播放', '列表循环', '单曲循环']
  let index = 0
  let mode = 0
  let showMini = false
  let room, seek, volume, elapsed, total, lyrics
  let lyricRequest, lines = [], lineIndex = -1
  let state = '待播放'
  let pendingTime = null

  const two = n => String(n).padStart(2, '0')
  const time = seconds => Math.floor(seconds / 60) + ':' + two(Math.floor(seconds % 60))
  const duration = () => Number.isFinite(audio.duration) && audio.duration > 0
    ? audio.duration : songs[index].seconds
  const setLabel = (el, label) => {
    el.title = label
    el.setAttribute('aria-label', label)
  }
  const setRange = (el, value, max, text) => {
    el.max = max
    el.value = value
    el.style.setProperty('--fill', (100 * value / max) + '%')
    el.setAttribute('aria-valuetext', text)
  }

  function updateTime() {
    const seconds = duration()
    const now = Math.min(pendingTime ?? audio.currentTime, seconds)
    mini.style.setProperty('--progress', now / seconds)
    if (!room) return
    elapsed.textContent = time(now)
    total.textContent = time(seconds)
    setRange(seek, now, seconds, time(now) + ' / ' + time(seconds))
    if (!lines.length) return
    const nextLine = lines.findLastIndex(line => line.at <= now)
    if (nextLine === lineIndex) return
    lyrics.children[lineIndex]?.classList.remove('is-current')
    lineIndex = nextLine
    const el = lyrics.children[nextLine]
    if (el) {
      el.classList.add('is-current')
      lyrics.scrollTop = el.offsetTop - (lyrics.clientHeight - el.offsetHeight) / 2
    } else {
      lyrics.scrollTop = 0
    }
  }

  function updateVolume() {
    if (!room) return
    const muted = audio.muted || audio.volume === 0
    const amount = muted ? 0 : Math.round(audio.volume * 100)
    room.classList.toggle('is-muted', muted)
    setLabel(room.querySelector('[data-fm-action="mute"]'), muted ? '取消静音' : '静音')
    setRange(volume, amount, 100, amount + '%')
  }

  function render() {
    const playing = !audio.paused && !audio.ended
    const track = songs[index]
    const label = playing ? '暂停' : '播放'
    mini.hidden = !!room || !showMini
    document.querySelectorAll('[data-player-toggle]').forEach(btn => {
      btn.classList.toggle('is-playing', playing)
      if (room) {
        btn.removeAttribute('aria-controls')
        btn.removeAttribute('aria-expanded')
        setLabel(btn, label + '当前歌曲')
      } else {
        btn.setAttribute('aria-controls', mini.id)
        btn.setAttribute('aria-expanded', String(showMini))
        setLabel(btn, (showMini ? '收起' : '打开') + '迷你播放器')
      }
    })
    for (const panel of [mini, room]) {
      if (!panel || panel.hidden) continue
      panel.classList.toggle('is-playing', playing)
      setLabel(panel.querySelector('[data-fm-action="play"]'), label)
      if (panel.dataset.song === String(index)) continue
      panel.dataset.song = index
      panel.querySelector('[data-fm-title]').textContent = track.title
      panel.querySelector('[data-fm-artist]').textContent = track.artist
      panel.querySelectorAll('[data-fm-cover]').forEach(img => img.src = track.cover)
      panel.querySelectorAll('[data-fm-sleeve]').forEach(img => img.src = track.sleeve)
    }
    if (room) {
      room.querySelector('[data-fm-state]').textContent = state
      room.querySelector('[data-fm-number]').textContent = two(index + 1)
      room.dataset.mode = mode
      setLabel(room.querySelector('[data-fm-action="repeat"]'), modes[mode] + '，点击切换为' + modes[(mode + 1) % modes.length])
    }
    document.querySelectorAll('[data-play-track]').forEach(btn => {
      const id = Number(btn.dataset.playTrack)
      if (!songs[id]) return
      const active = id === index && playing
      btn.classList.toggle('is-selected', id === index)
      btn.setAttribute('aria-pressed', String(active))
      setLabel(btn, (active ? '暂停 ' : '播放 ') + songs[id].title)
    })
    updateTime()
    updateVolume()
  }

  // Only explicitly configured local LRC files are used. A line may have several timestamps.
  async function loadLyrics() {
    lyricRequest?.abort()
    lineIndex = -1
    lines = []
    if (!lyrics) return
    lyrics.hidden = true
    lyrics.replaceChildren()
    const url = songs[index].lrc
    if (!url || new URL(url, location.href).origin !== location.origin) return
    lyricRequest = new AbortController()
    const { signal } = lyricRequest
    try {
      const response = await fetch(url, { signal })
      if (!response.ok) return
      const source = await response.text()
      if (signal.aborted) return
      const offset = Number(source.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0) / 1000
      for (const row of source.split(/\r?\n/)) {
        const pattern = /\[(\d+):(\d{1,2}(?:\.\d+)?)\]/g
        const text = row.replace(pattern, '').trim()
        for (const [, min, sec] of row.matchAll(pattern)) {
          lines.push({ at: Number(min) * 60 + Number(sec) - offset, text })
        }
      }
      lines.sort((a, b) => a.at - b.at)
      for (const line of lines) {
        const el = document.createElement('p')
        el.textContent = line.text || '\u00a0'
        lyrics.append(el)
      }
      lyrics.hidden = !lines.length
      updateTime()
    } catch (err) {
      if (!signal.aborted) console.warn('音乐小屋无法加载歌词', err)
    }
  }

  function prepare() {
    if (!audio.getAttribute('src') || audio.error) {
      audio.src = songs[index].src
      audio.load()
    }
  }

  async function play() {
    prepare()
    if (audio.ended) audio.currentTime = 0
    try {
      await audio.play()
    } catch (err) {
      // Switching tracks while a previous play() is pending aborts it normally.
      if (err.name === 'AbortError' || audio.error) return
      state = '已暂停'
      render()
      toast('请点击播放键再试一次')
    }
  }

  function select(id) {
    if (!songs[id]) return
    if (id !== index) {
      index = id
      pendingTime = null
      audio.src = songs[index].src
      loadLyrics()
    }
    showMini = true
    play()
  }

  const move = step => select((index + step + songs.length) % songs.length)
  function toggle(id = index) {
    if (id === index && !audio.paused) audio.pause()
    else select(id)
  }

  function jump(seconds) {
    if (!audio.readyState) {
      pendingTime = seconds
      prepare()
      updateTime()
      return
    }
    pendingTime = null
    audio.currentTime = Math.max(0, Math.min(seconds, duration()))
    updateTime()
  }

  function closeMini() {
    showMini = false
    render()
    document.querySelector('[data-player-toggle]')?.focus({ preventScroll: true })
  }
  mini.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMini()
  })

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-fm-action], [data-player-toggle], [data-play-track]')
    if (!button || event.defaultPrevented) return
    event.preventDefault()
    if (button.hasAttribute('data-player-toggle')) {
      if (room) return toggle()
      showMini = !showMini
      render()
      if (showMini && event.detail === 0) mini.querySelector('[data-fm-action="play"]').focus()
      return
    }
    if (button.hasAttribute('data-play-track')) return toggle(Number(button.dataset.playTrack))
    switch (button.dataset.fmAction) {
      case 'prev': move(-1); break
      case 'next': move(1); break
      case 'play': toggle(); break
      case 'repeat':
        mode = (mode + 1) % modes.length
        toast(modes[mode])
        render()
        break
      case 'mute':
        if (!audio.volume) {
          audio.muted = false
          audio.volume = 0.6
        } else audio.muted = !audio.muted
        break
      case 'close': closeMini(); break
    }
  })

  document.addEventListener('input', event => {
    if (event.target === volume) {
      audio.volume = volume.valueAsNumber / 100
      audio.muted = false
      updateVolume()
    } else if (event.target === seek) jump(seek.valueAsNumber)
  })

  audio.volume = 0.6
  audio.addEventListener('play', () => {
    state = '加载中'
    render()
  })
  audio.addEventListener('playing', () => {
    state = '正在播放'
    render()
    if ('mediaSession' in navigator && 'MediaMetadata' in window) {
      const { title, artist, cover } = songs[index]
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist, artwork: [{ src: cover }] })
    }
  })
  audio.addEventListener('pause', () => {
    if (!audio.paused || audio.error) return
    state = '已暂停'
    render()
  })
  audio.addEventListener('timeupdate', updateTime)
  audio.addEventListener('volumechange', updateVolume)
  audio.addEventListener('loadedmetadata', () => {
    if (pendingTime !== null) jump(pendingTime)
    else updateTime()
  })
  audio.addEventListener('ended', () => {
    if (mode === 2) return play()
    if (mode === 1 || index < songs.length - 1) return move(1)
    state = '播放完毕'
    render()
  })
  audio.addEventListener('error', () => {
    pendingTime = null
    state = '播放失败'
    render()
    toast('无法播放这首歌，请稍后重试')
  })

  function mount() {
    room = document.querySelector('.fm-room')
    seek = room?.querySelector('[data-fm-seek]')
    volume = room?.querySelector('[data-fm-volume]')
    elapsed = room?.querySelector('[data-fm-elapsed]')
    total = room?.querySelector('[data-fm-total]')
    lyrics = room?.querySelector('.fm-lyrics')
    loadLyrics()
    render()
  }
  document.addEventListener('glow:ready', mount)
  document.addEventListener('glow:leave', () => {
    lyricRequest?.abort()
    room = seek = volume = elapsed = total = lyrics = null
  })
  if (document.readyState === 'complete') mount()
  else document.addEventListener('DOMContentLoaded', () => {
    if (!document.querySelector('[data-player-toggle][aria-controls]') && !room) mount()
  }, { once: true })
})()
