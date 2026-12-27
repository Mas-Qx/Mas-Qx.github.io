(() => {
  'use strict'
  const $ = (s, root=document) => root.querySelector(s)
  const $$ = (s, root=document) => [...root.querySelectorAll(s)]
  const body=document.body, html=document.documentElement
  const read=(key,fallback='')=>{try{return localStorage.getItem('glow-'+key)??fallback}catch{return fallback}}
  const save=(key,val)=>{try{localStorage.setItem('glow-'+key,val)}catch{}}
  let toastId
  function toast(text){
    const el=$('.toast')
    el.textContent=text
    el.classList.add('show')
    clearTimeout(toastId)
    toastId=setTimeout(()=>el.classList.remove('show'),2400)
  }
  window.Glow={toast}
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const smooth=()=>reduced.matches?'instant':'smooth'
  const toggle=$('.nav-trigger')
  function setMenu(open){
    body.classList.toggle('menu-open',open)
    toggle.setAttribute('aria-expanded',open)
    if(!open) dropdown(null)
  }
  const folders=$$('.nav-group>button')
  function dropdown(next){
    for(const btn of folders)btn.setAttribute('aria-expanded',btn===next)
  }
  toggle.addEventListener('click',e=>{
    const opening=!body.classList.contains('menu-open')
    setMenu(opening)
    if(opening&&e.detail===0)$('#menu a').focus()
  })
  for(const btn of folders){
    btn.addEventListener('click',()=>dropdown(btn.getAttribute('aria-expanded')==='false'?btn:null))
  }
  document.addEventListener('click',e=>{
    if(!e.target.closest('.nav-group'))dropdown(null)
    if(!e.target.closest('nav.primary,.nav-trigger') || e.target.closest('a'))setMenu(false)
  })
  document.addEventListener('focusin',e=>{
    if(!e.target.closest('.mast'))setMenu(false)
    if(!e.target.closest('.nav-group'))dropdown(null)
  })
  matchMedia('(max-width:1000px)').addEventListener('change',()=>setMenu(false))
  const themeButton=$('[data-theme-toggle]')
  function themeTitle(){
    themeButton.setAttribute('aria-label',themeButton.title=html.dataset.theme==='dark'?'切换到白天':'切换到夜晚')
  }
  themeTitle()
  themeButton.onclick=()=>{
    html.dataset.theme=html.dataset.theme==='dark'?'light':'dark'
    save('theme',html.dataset.theme)
    themeTitle()
    document.dispatchEvent(new Event('glow:theme'))
  }
  const up=$('#go-up')
  up.onclick=()=>window.scrollTo({top:0,behavior:smooth()})
  // An opt-in desktop companion, using the existing avatar and local site data.
  const companion=$('.desk'), speech=$('.desk-line'), face=$('.desk-face')
  const clock=new Date(), date=(clock.getMonth()+1)+'/'+clock.getDate()
  const holiday={'1/1':'新年快乐，今天开始填第一个坑吧！','9/9':'今天是⑨号学员的主场！','12/25':'圣诞快乐，平安夜的歌要再听一次吗？'}[date]
  const lines=[
    holiday||(clock.getHours()<5?'这个时间还不睡觉吗？':clock.getHours()<12?'早呀，先挑一部番，还是翻两页笔记？':'欢迎来到我的小世界～'),
    '今天也没有填坑。标了「待续」的文章还有 '+companion.dataset.pending+' 篇。',
    '在首页用键盘打出 firefly，会掉落一张隐藏壁纸。',
    '无须编程基础，无须高等数学基础，包不会，不包教。'
  ]
  let line=0
  function enableDesk(on){
    companion.hidden=!on
    speech.hidden=true
    face.setAttribute('aria-expanded','false')
    const option=$('[data-desk]')
    if(option){
      option.setAttribute('aria-pressed',on)
      $('span',option).textContent=on?'收起看板娘':'开启看板娘'
    }
  }
  function talk(){
    speech.hidden=false
    face.setAttribute('aria-expanded','true')
    $('p',speech).textContent=lines[line++%lines.length]
  }
  face.onclick=talk
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-desk],[data-hide-desk]')){
      const on=companion.hidden
      enableDesk(on);save('desk',on?'on':'off')
      if(on)talk()
    }else if(!e.target.closest('.desk')){
      speech.hidden=true
      face.setAttribute('aria-expanded','false')
    }
  })
  if(holiday)html.dataset.holiday=date
  function scrollState(){
    body.classList.toggle('scrolled',scrollY>34)
    up.hidden=scrollY<540||body.classList.contains('reading')
  }
  addEventListener('scroll',scrollState,{passive:true})
  function navState(){
    const section=location.pathname.split('/')[1]
    const group=!section?'home':['games','anime'].includes(section)?'world':
      ['music','link','about'].includes(section)?section:'read'
    for(const el of $$('[data-match]'))el.classList.toggle('current',el.dataset.match===group)
    for(const el of $$('nav.primary a,.pick a')){
      if(el.pathname===location.pathname) el.setAttribute('aria-current','page')
      else el.removeAttribute('aria-current')
    }
    body.classList.toggle('is-home',$('#view').dataset.home==='yes')
    body.classList.toggle('reading',!!$('.glow-post'))
    scrollState()
  }
  document.addEventListener('glow:refresh-nav',navState)

  // Local text index. Neither search queries nor reading positions leave the browser.
  const pane=$('.search-pane'), input=$('input',pane), results=$('.results',pane)
  let index, fetching
  function el(tag,text){
    const n=document.createElement(tag)
    n.textContent=text
    return n
  }
  function highlight(node,str,word){
    const pos=str.toLowerCase().indexOf(word)
    if(!word||pos<0){node.textContent=str;return}
    node.append(str.slice(0,pos),el('mark',str.slice(pos,pos+word.length)),str.slice(pos+word.length))
  }
  function renderSearch(){
    if(!index)return
    const q=input.value.trim().toLowerCase()
    const matches=index.filter(r=>!q||(r.title+' '+r.tags.join(' ')+' '+r.content).toLowerCase().includes(q))
    results.replaceChildren(el('p',q?(matches.length?'找到 '+matches.length+' 篇文章':'没有匹配的文章，试试「网络」或「琪露诺」。'):'最近文章'))
    for(const row of matches.slice(0,60)){
      const link=el('a',''),name=el('strong',''),snippet=el('p','')
      link.href=row.url
      highlight(name,row.title,q)
      const pos=q?row.content.toLowerCase().indexOf(q):-1
      if(pos<0)highlight(snippet,[row.date,...row.tags].join('　·　'),q)
      else highlight(snippet,(pos>26?'…':'')+row.content.slice(Math.max(0,pos-26),pos+q.length+52)+'…',q)
      link.append(name,snippet)
      results.append(link)
    }
  }
  async function openSearch(){
    setMenu(false)
    pane.showModal()
    input.select()
    if(!index){
      results.replaceChildren(el('p','正在读取文章…'))
      try{
        fetching??=fetch('/search.json').then(r=>r.json())
        const snapshot=await fetching
        index??=snapshot
      }catch{
        fetching=null
        if(!index){
          results.replaceChildren(el('p','暂时无法读取文章，关闭后再试。'))
          return
        }
      }
    }
    renderSearch()
    pane.scrollTop=0
  }
  document.addEventListener('glow:search-index',e=>{
    index=e.detail
    if(pane.open)renderSearch()
  })
  input.oninput=renderSearch
  $('form',pane).onsubmit=e=>{e.preventDefault();$('a',results)?.click()}
  $('button',pane).onclick=()=>pane.close()
  pane.onclick=e=>{if(e.target===pane||e.target.closest('a'))pane.close()}
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      const focus=body.classList.contains('menu-open')?toggle:folders.find(b=>b.getAttribute('aria-expanded')==='true')
      setMenu(false)
      focus?.focus()
    }
    if(e.metaKey||e.ctrlKey||e.altKey||e.target.closest('input,textarea,select,[contenteditable]')||$('dialog[open]'))return
    if(e.key==='/'){e.preventDefault();openSearch()}
  })
  document.addEventListener('click',e=>{if(e.target.closest('[data-search-open]'))openSearch()})

  // Only the centre of the page is replaced. The audio, navigation and search stay mounted.
  let pending, loadedPath=location.pathname+location.search
  const key=()=>crypto.randomUUID?.()||String(Math.random())
  const positions=new Map()
  // Preserve the exact list the reader came from, not just its scroll offset.
  function rememberView(){
    positions.set(visit,{
      y:scrollY, scene:Number($('.scene')?.dataset.frame||0), quote:$('.quote')?.dataset.n,
      category:$('.filters [data-filter][aria-pressed=true]')?.dataset.filter,
      query:$('.w-find input')?.value, open:$$('#view details').map(d=>d.open),
      genre:$('[data-genre][aria-pressed=true]')?.dataset.genre,
      mark:$('.world-anime select')?.value,
      talk:$('.w-talk [aria-pressed=true]')?.getAttribute('aria-controls')
    })
    if(positions.size>80)positions.delete(positions.keys().next().value)
  }
  function restoreView(state){
    if(!state)return
    const input=$('.w-find input')
    if(input&&state.query){input.value=state.query;input.dispatchEvent(new Event('input'))}
    $$('#view details').forEach((d,i)=>{ if(state.open[i]!=null)d.open=state.open[i] })
    if(state.genre)$$('[data-genre]').find(b=>b.dataset.genre===state.genre)?.click()
    const mark=$('.world-anime select')
    if(mark&&state.mark){mark.value=state.mark;mark.dispatchEvent(new Event('change'))}
    if(state.talk)$$('.w-talk button').find(b=>b.getAttribute('aria-controls')===state.talk)?.click()
  }
  let visit=history.state?.visit||key()
  history.replaceState({visit},'')
  history.scrollRestoration='manual'
  function position(hash,restore){
    if(restore!=null){scrollTo(0,restore);return}
    let node
    try{if(hash)node=document.getElementById(decodeURIComponent(hash.slice(1)))}catch{}
    if(node)node.scrollIntoView({block:'start'})
    else scrollTo(0,0)
  }
  function mount(state){
    navState()
    enableDesk(read('desk')==='on')
    if($('.scene'))initHome(state)
    document.dispatchEvent(new Event('glow:ready'))
    restoreView(state)
  }
  async function navigate(url,back=false,state=null){
    pending?.abort()
    const request=pending=new AbortController()
    const path=url.pathname+url.search
    try{
      const r=await fetch(path,{signal:request.signal})
      if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error('Not a page')
      const doc=new DOMParser().parseFromString(await r.text(),'text/html')
      const next=$('#view',doc)
      if(!next)throw Error('Missing main')
      if(request.signal.aborted)return
      rememberView()
      document.dispatchEvent(new Event('glow:leave'))
      if(pane.open)pane.close()
      visit=state?.visit||key()
      if(!back)history.pushState({visit},'',url)
      loadedPath=path
      next.querySelectorAll('script').forEach(n=>n.remove())
      $('#view').replaceWith(next)
      document.title=doc.title
      for(const sel of ['link[rel="canonical"]','meta[name="description"]','meta[property="og:type"]','meta[property="og:title"]','meta[property="og:image"]','meta[property="og:description"]']){
        if($(sel,doc))$(sel).replaceWith($(sel,doc))
      }
      next.focus({preventScroll:true})
      const restored=back?positions.get(visit):null
      mount(restored)
      position(url.hash,restored?.y)
      scrollState()
      if(!reduced.matches)next.animate([{opacity:.45},{opacity:1}],{duration:220})
    }catch(err){
      if(!request.signal.aborted)location.assign(url.href)
    }
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]')
    if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.hasAttribute('download')||a.target&&a.target!=='_self')return
    if(!(a instanceof HTMLAnchorElement)||a.origin!==location.origin||!/(\/|\.html)$/.test(a.pathname))return
    if(a.hasAttribute('data-full-page')||/\/edit\/(index\.html)?$/.test(a.pathname))return
    const url=new URL(a.href)
    e.preventDefault()
    if(url.pathname+url.search===loadedPath){
      pending?.abort()
      rememberView()
      if(url.href!==location.href){visit=key();history.pushState({visit},'',url)}
      let target
      try{target=document.getElementById(decodeURIComponent(url.hash.slice(1)))}catch{}
      if(target){
        target.scrollIntoView({behavior:smooth(),block:'start'})
        if(target.id==='view')target.focus({preventScroll:true})
      }else window.scrollTo({top:0,behavior:smooth()})
    }else navigate(url)
  })
  addEventListener('popstate',e=>{
    if(loadedPath===location.pathname+location.search){
      pending?.abort()
      rememberView()
      visit=e.state?.visit||key()
      position(location.hash,positions.get(visit)?.y)
    }else navigate(new URL(location.href),true,e.state)
  })
  document.addEventListener('DOMContentLoaded',()=>{
    mount()
    if(location.hash)position(location.hash)
  },{once:true})

  function initFilters(saved, signal){
    const bar=$('.filters'), more=$('.filter-more',bar), panel=$('.filter-panel',bar)
    const filters=$$('button[data-filter]',bar)
    const popular=filters.filter(b=>b.dataset.filter && b.parentElement===bar)
    const stories=$$('.story').map(item=>[item,JSON.parse(item.dataset.categories)])
    function expanded(open){
      more.setAttribute('aria-expanded',String(open))
      panel.hidden=!open
    }
    function markMore(){
      const active=$('[aria-pressed=true]',panel)
      more.classList.toggle('has-selection',!!active)
      more.setAttribute('aria-label',active?'更多分类，已选'+active.textContent:'更多分类')
    }
    function applyFilter(key){
      for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.filter===key))
      for(const [item,categories] of stories)item.hidden=!!key&&!categories.includes(key)
      markMore()
    }
    for(const button of filters)button.onclick=()=>{
      const fromPanel=panel.contains(button)
      applyFilter(button.dataset.filter)
      expanded(false)
      if(fromPanel)more.focus({preventScroll:true})
    }
    more.onclick=()=>expanded(panel.hidden)
    function dismiss(e){
      if(!bar.contains(e.target))expanded(false)
    }
    document.addEventListener('click',dismiss,{signal})
    document.addEventListener('focusin',dismiss,{signal})
    bar.addEventListener('keydown',e=>{
      if(e.key==='Escape' && !panel.hidden){
        expanded(false)
        more.focus({preventScroll:true})
      }
    },{signal})
    // Measure the real labels after fonts load. Keep both end controls visible.
    function fit(){
      const focused=document.activeElement
      for(const b of popular)bar.insertBefore(b,more)
      for(let i=popular.length-1;i>=0 && bar.scrollWidth>bar.clientWidth+1;i--){
        panel.prepend(popular[i])
      }
      markMore()
      if(popular.includes(focused) && document.activeElement!==focused){
        const target=panel.hidden && panel.contains(focused)?more:focused
        target.focus({preventScroll:true})
      }
    }
    if(saved && filters.some(b=>b.dataset.filter===saved))applyFilter(saved)
    const sizing=new ResizeObserver(fit)
    sizing.observe($('.feed-head'))
    document.fonts.ready.then(()=>{if(!signal.aborted)fit()})
    signal.addEventListener('abort',()=>sizing.disconnect(),{once:true})
  }

  // Per-wallpaper framing lives in CSS. Changes are only committed once decoded.
  function initHome(state){
    const scene=$('.scene'), frames=JSON.parse(scene.dataset.scenes)
    let quotes=JSON.parse(scene.dataset.quotes)
    const ctrl=new AbortController(), signal=ctrl.signal
    const listen=(node,event,fn)=>node.addEventListener(event,fn,{signal})
    let index=0, serial=0, quoteIndex=-1, clicks=0, combo=''
    const img=$('#key-art')
    const pad=n=>String(n).padStart(2,'0')
    function setScene(i){
      index=(i+frames.length)%frames.length
      const dark=html.dataset.theme==='dark'
      const frame=frames[index], src=dark?frame.night:frame.day
      const seq=++serial
      const commit=()=>{
        if(signal.aborted||seq!==serial)return
        if(scene.dataset.wall && scene.dataset.wall!==src&&!reduced.matches){
          const old=img.cloneNode()
          old.removeAttribute('id')
          old.style.objectPosition=getComputedStyle(img).objectPosition
          img.after(old)
          old.animate([{opacity:1},{opacity:0}],{duration:540,fill:'forwards'}).finished.then(()=>old.remove())
        }
        scene.dataset.wall=src
        scene.dataset.frame=index
        img.src='/media/'+src+'-wide.webp'
        $('.scene-label').textContent=dark?frame.evening:frame.name
        $('.scene-count b').textContent=pad(index+1)
        scene.style.setProperty('--percent',100*(index+1)/frames.length+'%')
      }
      if(!img.hasAttribute('src')||scene.dataset.wall===src){commit();return}
      const next=new Image()
      next.onload=commit
      next.onerror=()=>toast('这张壁纸暂时走丢了')
      next.src='/media/'+src+'-wide.webp'
    }
    if(state?.scene===frames.length)bonus()
    setScene(state?.scene||0)
    listen(document,'glow:theme',()=>setScene(index))
    for(const btn of $$('[data-slide]'))btn.onclick=()=>setScene(index+Number(btn.dataset.slide))
    const quote=$('.quote')
    function say(n){
      quoteIndex=n
      quote.dataset.n=n
      const q=quotes[n]
      quote.classList.toggle('long',q.line.length+q.who.length>23)
      $('span',quote).textContent='「 '+q.line+' 」'
      $('small',quote).textContent=q.who?'—— '+q.who:''
      quote.setAttribute('aria-label',quote.textContent+'，点击换一句')
    }
    function firstQuote(){
      const compact=quotes.map((q,i)=>q.who&&q.line.length+q.who.length<=20?i:-1).filter(i=>i!==-1)
      say(compact.length?compact[Math.floor(Math.random()*compact.length)]:0)
    }
    if(state?.quote!=null&&quotes[state.quote])say(Number(state.quote))
    else firstQuote()
    quote.onclick=()=>say((quoteIndex+1+Math.floor(Math.random()*(quotes.length-1)))%quotes.length)
    if(location.origin==='https://mas-qx.github.io'){
      import('/js/content-remote.js?v=2').then(async ({readContent})=>{
        if(signal.aborted)return
        const {items}=await readContent('quotes',signal)
        if(signal.aborted||!scene.isConnected||!items.length)return
        const current=quotes[quoteIndex]
        quotes=items
        scene.dataset.quotes=JSON.stringify(items)
        const kept=items.findIndex(q=>q.line===current.line&&q.who===current.who)
        if(kept>=0)say(kept)
        else if(items[quoteIndex])say(quoteIndex)
        else firstQuote()
      }).catch(()=>{})
    }
    let filterCtrl=new AbortController()
    signal.addEventListener('abort',()=>filterCtrl.abort(),{once:true})
    initFilters(state?.category,filterCtrl.signal)
    listen(document,'glow:filters',e=>{
      filterCtrl.abort()
      filterCtrl=new AbortController()
      initFilters(e.detail??state?.category,filterCtrl.signal)
    })
    $('.portrait').onclick=()=>{
      clicks++
      const lines=['四次元跳躍機関，收到信号。','今天也没有填坑。','再戳一下，送你一张隐藏壁纸。']
      if(clicks%4)toast(lines[clicks%4-1])
      else unlock()
    }
    function bonus(){
      if(!frames.some(f=>f.day==='mzk1')){
        frames.push({name:'粉色来信',evening:'粉色来信',day:'mzk1',night:'mzk1'})
        $('.scene-count').lastChild.textContent=pad(frames.length)
      }
    }
    function unlock(){
      bonus()
      setScene(frames.length-1)
      window.scrollTo({top:0,behavior:smooth()})
      toast('隐藏壁纸「粉色来信」已解锁')
    }
    listen(document,'keydown',e=>{
      if($('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey)return
      combo=(combo+e.key.toLowerCase()).slice(-7)
      if(combo==='firefly')unlock()
    })
    const canvas=$('#flies'), ctx=canvas.getContext('2d')
    const dots=Array.from({length:48},()=>[Math.random(),Math.random(),Math.random()*6,Math.random()*1.8+.7])
    let raf, visible=true, w,h
    let enabled=read('effects','on')!=='off'&&!reduced.matches
    const effect=$('[data-effect]')
    function resize(){
      const ratio=Math.min(devicePixelRatio,1.5)
      w=canvas.clientWidth;h=canvas.clientHeight
      canvas.width=w*ratio;canvas.height=h*ratio
      ctx.setTransform(ratio,0,0,ratio,0,0)
    }
    function animate(ms){
      const t=ms/1400, dark=html.dataset.theme==='dark'
      ctx.clearRect(0,0,w,h)
      ctx.fillStyle=dark?'#fff5ab':'#ffffff'
      ctx.shadowColor=dark?'#ffb642':'#c0faff'
      ctx.shadowBlur=8
      for(const [x,y,k,r] of dots){
        ctx.globalAlpha=.48+.4*Math.sin(t+k*2)
        ctx.beginPath()
        ctx.arc(x*w+Math.sin(t*.35+k)*27,((y*h-t*(3+r*3))%h+h)%h,r,0,Math.PI*2)
        ctx.fill()
      }
      raf=requestAnimationFrame(animate)
    }
    function refresh(){
      cancelAnimationFrame(raf)
      effect.setAttribute('aria-pressed',enabled)
      scene.classList.toggle('no-motion',!enabled)
      if(enabled&&visible&&!document.hidden)raf=requestAnimationFrame(animate)
      else ctx.clearRect(0,0,w,h)
    }
    resize()
    const observer=new IntersectionObserver(([e])=>{visible=e.isIntersecting;refresh()})
    observer.observe(scene)
    listen(window,'resize',resize)
    listen(document,'visibilitychange',refresh)
    effect.onclick=()=>{
      enabled=!enabled
      save('effects',enabled?'on':'off')
      if(!enabled){scene.style.removeProperty('--pan-x');scene.style.removeProperty('--pan-y')}
      refresh()
      toast(enabled?'已开启动效':'已静止画面')
    }
    listen(scene,'pointermove',e=>{
      if(!enabled||e.pointerType!=='mouse')return
      scene.style.setProperty('--pan-x',(e.clientX/w-.5)*-10+'px')
      scene.style.setProperty('--pan-y',(e.clientY/h-.5)*-6+'px')
    })
    document.addEventListener('glow:leave',()=>{ctrl.abort();observer.disconnect();cancelAnimationFrame(raf)},{once:true})
  }
})()
