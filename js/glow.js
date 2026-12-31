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
  const toggle=$('.nav-trigger'), menu=$('#menu'), sheet=$('.phone-menu')
  const small=matchMedia('(max-width:1000px)')
  const menuParent=menu.parentElement, menuNext=menu.nextElementSibling
  function setMenu(open){
    body.classList.toggle('menu-open',open)
    toggle.setAttribute('aria-expanded',open)
    if(!open)dropdown(null)
    if(!sheet?.showModal)return
    if(open&&small.matches&&!sheet.open){
      sheet.append(menu)
      sheet.showModal()
    }else if(!open&&sheet.contains(menu)){
      menuParent.insertBefore(menu,menuNext)
      if(sheet.open)sheet.close()
    }
  }
  sheet?.addEventListener('close',()=>{if(!sheet.open)setMenu(false)})
  sheet?.addEventListener('click',e=>{
    if(e.target===sheet||e.target.closest('.route-head button'))setMenu(false)
  })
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
    if(!e.target.closest('nav.primary,.nav-trigger,.phone-menu') || e.target.closest('a'))setMenu(false)
  })
  document.addEventListener('focusin',e=>{
    if(!e.target.closest('.mast,.phone-menu'))setMenu(false)
    if(!e.target.closest('.nav-group'))dropdown(null)
  })
  small.addEventListener('change',()=>setMenu(false))
  document.addEventListener('glow:search-open',()=>setMenu(false))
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
      if(el.pathname===location.pathname||el.pathname==='/anime/'&&section==='anime') el.setAttribute('aria-current','page')
      else el.removeAttribute('aria-current')
    }
    body.classList.toggle('is-home',$('#view').dataset.home==='yes')
    body.classList.toggle('reading',!!$('.glow-post'))
    scrollState()
  }
  document.addEventListener('glow:refresh-nav',navState)

  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return
    const focus=body.classList.contains('menu-open')?toggle:folders.find(b=>b.getAttribute('aria-expanded')==='true')
    if(focus){e.preventDefault();setMenu(false);focus.focus({preventScroll:true})}
  })

  // Keep the reading history inside this tab. A visit identifies a list, even
  // when several history entries in a book share one document and visit ID.
  const key=()=>crypto.randomUUID?.()||String(Math.random())
  const pathOf=url=>url.pathname+url.search
  const positions=new Map()
  let current={...history.state,visit:history.state?.visit||key(),level:history.state?.level||0}
  let loaded=new URL(location.href), pending, restoring
  history.replaceState(current,'')
  history.scrollRestoration='manual'

  const sources=[
    ['.stories','文章列表'],['.w-library','学习资料库'],['.dated','文章归档'],
    ['.world-games','游戏开发室'],['.world-anime','番剧收藏馆'],['.collection-reader','作品详情']
  ]
  const containerFor=a=>a?.closest('.story,.archive-entry,.w-print,.w-chapter')||a
  function rememberView(link){
    const search=window.GlowSearch?.snapshot()
    const source=sources.find(([selector])=>$(selector))
    const label=search?.open?'搜索结果':source?.[1]
    let anchor=link?.closest('#view a')
    if(anchor?.matches('[data-work-link]'))anchor=$$('.w-print').find(card=>card.href===anchor.href&&!card.hidden)
    const box=containerFor(anchor)?.getBoundingClientRect()
    const point=box&&box.top<innerHeight&&box.bottom>=0
      ? {url:anchor.href,top:box.top,height:innerHeight}:null
    const state={
      y:scrollY, point, label, search, from:current.from, url:loaded.href,
      scene:Number($('.scene')?.dataset.frame||0),quote:$('.quote')?.dataset.n,
      category:$('.filters [data-filter][aria-pressed=true]')?.dataset.filter,
      query:$('.w-find input')?.value,open:$$('#view details').map(d=>d.open),
      genre:$('[data-genre][aria-pressed=true]')?.dataset.genre,
      mark:$('.world-anime select')?.value,
      talk:$('.w-talk [aria-pressed=true]')?.getAttribute('aria-controls'),
      stars:$$('.w-star').map(b=>b.getAttribute('aria-pressed')==='true')
    }
    positions.set(current.visit,state)
    if(positions.size>80)positions.delete(positions.keys().next().value)
    return state
  }
  function restoreView(state){
    if(!state)return
    const field=$('.w-find input')
    if(field&&state.query!=null&&field.value!==state.query){
      field.value=state.query
      field.dispatchEvent(new Event('input'))
    }
    $$('#view details').forEach((d,i)=>{if(state.open[i]!=null)d.open=state.open[i]})
    if(state.category!=null&&$('.filters [aria-pressed=true]')?.dataset.filter!==state.category)
      $$('.filters [data-filter]').find(b=>b.dataset.filter===state.category)?.click()
    if(state.genre&&$('[data-genre][aria-pressed=true]')?.dataset.genre!==state.genre)
      $$('[data-genre]').find(b=>b.dataset.genre===state.genre)?.click()
    const mark=$('.world-anime select')
    if(mark&&state.mark!=null&&mark.value!==state.mark){
      mark.value=state.mark
      mark.dispatchEvent(new Event('change'))
    }
    if(state.talk)$$('.w-talk button').find(b=>b.getAttribute('aria-controls')===state.talk)?.click()
    $$('.w-star').forEach((b,i)=>{if(state.stars[i]!==undefined&&state.stars[i]!==b.matches('[aria-pressed=true]'))b.click()})
  }
  function sourceLink(){
    const from=positions.get(current.from)
    for(const row of $$('.reader-category,.reader-signature')){
      const old=$('[data-return]',row)
      if(!from?.label){old?.remove();continue}
      const a=old||document.createElement('a')
      a.href=from.url
      a.dataset.return=''
      a.textContent='← 返回'+from.label
      if(old)continue
      if(row.matches('.reader-category'))row.prepend(a)
      else row.append(a)
    }
  }
  function fragment(hash){
    try{return hash&&document.getElementById(decodeURIComponent(hash.slice(1)))}catch{return null}
  }
  function position(hash,state){
    if(!state){
      const node=fragment(hash)
      if(node)node.scrollIntoView({block:'start'})
      else scrollTo(0,0)
      return
    }
    const point=state.point
    const anchor=point&&$$('#view a[href]').find(a=>a.href===point.url&&!a.closest('dialog,[hidden],details:not([open])'))
    let y=state.y
    if(anchor){
      const card=containerFor(anchor)
      const target=$('h3 a',card)||anchor
      if(!document.querySelector('dialog[open]'))target.focus({preventScroll:true})
      const rect=card.getBoundingClientRect()
      const top=point.height===innerHeight?point.top:Math.max(78-rect.height/2,Math.min(point.top,innerHeight-100))
      y=scrollY+rect.top-top
      if(!reduced.matches&&!card.classList.contains('route-found')){
        card.classList.add('route-found')
        card.addEventListener('animationend',()=>card.classList.remove('route-found'),{once:true})
      }
    }
    scrollTo(0,Math.max(0,y))
  }
  // Online data can replace a list after its static copy was mounted. Reapply
  // the original offset only until the reader actually starts interacting.
  function settle(state,query,resume){
    restoring?.abort()
    const ctrl=restoring=new AbortController(), signal=ctrl.signal
    const cancel=()=>ctrl.abort()
    for(const name of ['wheel','touchstart','pointerdown','keydown'])
      addEventListener(name,cancel,{signal,capture:true,passive:true})
    if(state&&!query){
      document.addEventListener('glow:content',()=>{
        restoreView(state)
        position(loaded.hash,state)
      },{signal})
    }
    position(loaded.hash,state)
    if(resume)window.GlowSearch?.resume(resume)
    else if(query)window.GlowSearch?.locate(query)
    else if(state?.search)window.GlowSearch?.restore(state.search)
    scrollState()
  }
  document.addEventListener('glow:content',sourceLink)
  let firstMount=true
  function mount(state){
    // Internal navigation replaces the view but does not run the document head.
    if(!firstMount&&location.origin==='https://mas-qx.github.io'&&navigator.onLine!==false){
      clearTimeout(window.fireflyReveal)
      html.classList.add('check-content','check-about')
      window.fireflyReveal=setTimeout(()=>html.classList.remove('check-content','check-about'),1500)
    }
    firstMount=false
    navState()
    enableDesk(read('desk')==='on')
    if($('.scene'))initHome(state)
    sourceLink()
    document.dispatchEvent(new Event('glow:ready'))
    restoreView(state)
  }
  function enterView(view,backward){
    if(reduced.matches||!view.animate)return
    // Animate content, leaving the fixed header, wallpaper and audio in place.
    const layer=$('.reader-paper',view)||$('.journal',view)||view.firstElementChild
    const dx=(backward?-1:1)*(small.matches?14:21)
    if(!layer||layer.matches('template,script,link'))return
    layer.animate([{opacity:.62,transform:'translateX('+dx+'px)'},{opacity:1,transform:'none'}],
      {duration:245,easing:'cubic-bezier(.2,.7,.2,1)'})
  }
  function stopNavigation(){
    pending?.abort()
    pending=null
    delete body.dataset.navigating
    restoring?.abort()
  }
  function returnState(link,url){
    if(!link)return
    const prev=positions.get(current.from)
    if(!prev||pathOf(new URL(prev.url))!==pathOf(url))return
    if(link.hasAttribute('data-return')||link.closest('.collection-reader')&&url.pathname==='/anime/')return prev
  }
  function advance(url,link,from){
    const source=positions.get(current.visit)
    const inherit=link?.closest('.reader-next')||$('.collection-reader')&&url.pathname==='/anime/work/'
    let origin=null
    if(from)origin=from.from
    else if(link?.closest('.results'))origin=current.visit
    else if(inherit)origin=current.from
    else if(source?.label&&link?.closest('#view'))origin=current.visit
    current={visit:key(),level:current.level+1,from:origin}
    history.pushState(current,'',url)
  }
  async function navigate(url,link,pop){
    stopNavigation()
    const request=pending=new AbortController()
    const path=pathOf(url), from=returnState(link,url)
    const backwards=!!from||pop&&pop.level<current.level
    const query=link?.dataset.searchQuery
    body.dataset.navigating=backwards?'back':'next'
    try{
      const r=await fetch(path,{signal:request.signal})
      if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error('Not a page')
      const doc=new DOMParser().parseFromString(await r.text(),'text/html')
      const next=$('#view',doc)
      if(!next)throw Error('Missing main')
      if(request.signal.aborted)return
      rememberView(link)
      window.GlowSearch?.close()
      document.dispatchEvent(new Event('glow:leave'))
      if(pop)current=pop
      else advance(url,link,from)
      loaded=url
      next.querySelectorAll('script').forEach(n=>n.remove())
      $('#view').replaceWith(next)
      document.title=doc.title
      for(const sel of ['link[rel="canonical"]','meta[name="description"]','meta[property="og:type"]','meta[property="og:title"]','meta[property="og:image"]','meta[property="og:description"]']){
        if($(sel,doc))$(sel)?.replaceWith($(sel,doc))
      }
      next.focus({preventScroll:true})
      const restored=pop?positions.get(current.visit):from
      mount(restored)
      settle(restored,query,link?.dataset.searchResume)
      enterView(next,backwards)
    }catch(err){
      if(!request.signal.aborted)location.assign(url.href)
    }finally{
      if(pending===request){pending=null;delete body.dataset.navigating}
    }
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]')
    if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.hasAttribute('download')||a.target&&a.target!=='_self')return
    if(!(a instanceof HTMLAnchorElement)||a.origin!==location.origin||!/(\/|\.html)$/.test(a.pathname))return
    if(a.hasAttribute('data-full-page')||/\/edit\/(index\.html)?$/.test(a.pathname))return
    const url=new URL(a.href)
    e.preventDefault()
    const from=returnState(a,url)
    if(pathOf(url)===pathOf(loaded)){
      stopNavigation()
      const search=a.closest('.results')
      if(search||from||url.href!==location.href){
        rememberView(search?a:null)
        if(search||from)advance(url,a,from)
        else{
          current={...current,visit:key(),level:current.level+1}
          history.pushState(current,'',url)
        }
      }
      loaded=url
      if(search||from){
        window.GlowSearch?.close()
        if(search)document.dispatchEvent(new Event('glow:search-route'))
        if(from)restoreView(from)
        sourceLink()
        settle(from,a.dataset.searchQuery,a.dataset.searchResume)
        return
      }
      const target=fragment(url.hash)
      if(target){
        target.scrollIntoView({behavior:smooth(),block:'start'})
        if(target.id==='view')target.focus({preventScroll:true})
      }else window.scrollTo({top:0,behavior:smooth()})
    }else{
      if(pathOf(new URL(location.href))===pathOf(loaded))loaded=new URL(location.href)
      navigate(url,a)
    }
  })
  addEventListener('popstate',e=>{
    const url=new URL(location.href)
    const pop={...e.state,visit:e.state?.visit||key(),level:e.state?.level??current.level}
    if(pathOf(loaded)!==pathOf(url)){navigate(url,null,pop);return}
    stopNavigation()
    // The work reader owns its own hash history (including canvas page turns).
    if(pop.visit===current.visit&&$('.collection-reader')){loaded=url;return}
    rememberView()
    loaded=url
    window.GlowSearch?.close()
    current=pop
    const state=positions.get(current.visit)
    restoreView(state)
    $$('.glow-post [data-return]').forEach(a=>a.remove())
    sourceLink()
    settle(state)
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
      const label=active?active.textContent+' · '+active.dataset.count:'更多'
      const text=$('span',more)
      if(text)text.textContent=label
      more.title=active?label+' 篇':'更多分类'
      more.setAttribute('aria-label',active?'更多分类，已选'+active.textContent+'，'+active.dataset.count+' 篇':'更多分类')
    }
    function applyFilter(key){
      for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.filter===key))
      for(const [item,categories] of stories)item.hidden=!!key&&!categories.includes(key)
      fit()
    }
    for(const button of filters)button.onclick=()=>{
      const fromPanel=panel.contains(button)
      expanded(false)
      applyFilter(button.dataset.filter)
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
      markMore()
      for(let i=popular.length-1;i>=0 && bar.scrollWidth>bar.clientWidth+1;i--){
        panel.prepend(popular[i])
        if(popular[i].matches('[aria-pressed=true]'))markMore()
      }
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
    const gate=$('#world-gate')
    if(gate?.showModal){
      listen($('[data-gate]'),'click',e=>{
        if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return
        e.preventDefault()
        gate.showModal()
        $('nav a',gate).focus({preventScroll:true})
      })
      listen(gate,'click',e=>{
        if(e.target===gate||e.target.closest('button,a'))gate.close()
      })
    }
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
      const reveal=()=>{scene.dataset.quotesReady='true'}
      const timer=setTimeout(reveal,800)
      signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
      const use=items=>{
        if(signal.aborted||!scene.isConnected||!items?.length)return
        const json=JSON.stringify(items)
        if(json===scene.dataset.quotes)return
        const current=quotes[quoteIndex]
        quotes=items
        scene.dataset.quotes=json
        const kept=items.findIndex(q=>q.line===current.line&&q.who===current.who)
        if(kept>=0){
          quoteIndex=kept
          quote.dataset.n=kept
        }
        else if(items[quoteIndex])say(quoteIndex)
        else firstQuote()
      }
      listen(document,'glow:published',e=>{
        if(e.detail==='quotes')use(window.FireflyPublic?.peek('quotes'))
      })
      import('/js/content-remote.js?v=8').then(async ({readContent})=>{
        if(signal.aborted)return
        const saved=window.FireflyPublic?.peek('quotes')
          if(saved){
            use(saved)
            if(window.FireflyPublic?.recent?.('quotes')!==false)reveal()
          }
        if(navigator.onLine!==false)use((await readContent('quotes',signal)).items)
      }).catch(()=>{}).finally(()=>{
        clearTimeout(timer)
        if(!signal.aborted)reveal()
      })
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
