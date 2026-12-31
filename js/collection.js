import './content-schema.js?v=4'
import {renderPanel} from './collection-panels.js?v=1'
import {isAvalon,mountBook} from './avalon-book.js?v=8'

const raw='https://raw.githubusercontent.com/Mas-Qx/Mas-Qx.github.io/profile/uploads/'
const views={work:'作品详情',cast:'角色墙',time:'时间轴',note:'手记',person:'角色手记',gallery:'相册'}
const one=(el,sel)=>el.querySelector(sel)
const all=(el,sel)=>[...el.querySelectorAll(sel)]
const node=(tag,text,cls)=>{
  const n=document.createElement(tag)
  if(text)n.textContent=text
  if(cls)n.className=cls
  return n
}
const date=value=>(value||'').replaceAll('-','.')
const ordinal=n=>String(n).padStart(2,'0')
const label=(el,text)=>{
  el.hidden=!text
  el.textContent=text||''
}
const urlFor=id=>'/anime/work/?id='+encodeURIComponent(id)
function link(text,url,external){
  const a=node('a',text)
  a.href=url
  if(external){a.target='_blank';a.rel='noopener noreferrer'}
  return a
}

// The same view is used by the public site and the editor. In preview
// the only image substitution is the editor's own staged blob URL.
function collection(host,row,{preview,others=[],review,openBook,onVisit}={}){
  const template=document.getElementById('collection-template')
  const assets=new Set(template.dataset.assets.split(','))
  const state={slide:0,skin:0,reverse:false}
  const detail={...row.detail}
  if(!detail.album?.length)detail.album=[{image:row.poster,caption:row.title}]
  const char=detail.characters||[]
  const slides=detail.heroes?.length?detail.heroes:[{image:row.poster,caption:row.title}]
  const icon=name=>{
    const glyph=one(template.content,'[data-glyph="'+name+'"] svg').cloneNode(true)
    glyph.classList.add('ff-i')
    return glyph
  }
  const path=src=>{
    const val=preview?preview(src):src
    if(val?.startsWith(raw)&&assets.has(val.slice(raw.length)))return '/uploads/'+val.slice(raw.length)
    return val
  }
  function art(el,src){
    const url=path(src||row.poster)
    // Only checked site paths / HTTPS and our own local preview blobs.
    if(!url||!window.GlowContent.url(url)&&!(preview&&url.startsWith('blob:')))return
    el.style.backgroundImage='url("'+url+'")'
  }
  let current,number,previous
  const ctx={state,detail,row,icon,art,go,date}
  function go(view,index=0){
    if(!Object.hasOwn(views,view))return
    const same=current===view
    if(!preview){
      const href=location.pathname+location.search+(view==='work'?(openBook?'#classic':''):'#'+view+(index?'/'+(index+1):''))
      if(href!==location.pathname+location.search+location.hash)
        history[same?'replaceState':'pushState']({...history.state},'',href)
    }
    change(view,index,same)
  }
  function home(root){
    const get=sel=>one(root,sel)
    const hero=get('.ff-hero')
    const title=detail.headline||row.title
    const h=get('.ff-copy h1')
    for(const t of title.split(/(·)/))h.append(t==='·'?node('span',t):document.createTextNode(t))
    h.classList.toggle('ff-long',title.length>10)
    get('.ff-chapter span').textContent=detail.eyebrow||'FIREFLY  /  COLLECTION'
    const sub=get('.ff-subtitle')
    const subtitle=detail.subtitle||[row.genre,row.year].join(' · ')
    for(const s of subtitle.split(/(\s*·\s*)/))sub.append(s.trim()==='·'?node('i'):document.createTextNode(s))
    const meta=get('.ff-meta')
    const rating=get('.ff-rating')
    if(detail.rating){
      rating.setAttribute('aria-label','Firefly 的评分 '+detail.rating+' 星')
      for(let i=1;i<=5;i++){
        const star=icon('star')
        if(i>detail.rating)star.style.opacity='.23'
        rating.append(star)
      }
    }else rating.remove()
    const status=detail.status
    if(status)get('.ff-owner').append(icon('circle-check'),status)
    else get('.ff-owner').remove()
    if(detail.date)get('.ff-date').append(icon('calendar-days'),date(detail.date))
    else get('.ff-date').remove()
    if(!meta.children.length)meta.remove()
    label(get('.ff-copy p'),detail.summary||row.quote)
    const btn=get('[data-open=note]')
    const article=detail.article||(row.id==='flowers'?review:'')
    if(!detail.notes?.length && article){
      const a=link('读观后感',article,true)
      a.className='ff-solid'
      a.prepend(icon('feather'))
      btn.replaceWith(a)
    }else if(!detail.notes?.length){
      btn.replaceChildren(icon('bookmark'),'我的记录')
      btn.onclick=()=>get('.ff-private').scrollIntoView({block:'center'})
      btn.hidden=!!preview
    }else btn.onclick=()=>go('note')
    const album=get('[data-open=gallery]')
    album.replaceChildren(icon('images'),detail.album.length>1?'旅途相册':'查看原图')
    album.onclick=()=>go('gallery')
    if(row.poster_source){
      const source=link('封面出处',row.poster_source,true)
      source.append(icon('external-link'))
      get('.ff-links').append(source)
    }
    function slide(i){
      state.slide=(i+slides.length)%slides.length
      const sel=slides[state.slide]
      const img=get('.ff-portrait')
      hero.dataset.layout=sel.cutout?'cutout':detail.heroes?.length?'photo':'poster'
      const desc=sel.caption||row.title
      img.setAttribute('aria-label',desc)
      img.title=desc
      art(img,sel.image)
      const counter=get('.ff-counter')
      one(counter,'b').textContent=ordinal(state.slide+1)
      one(counter,'span').textContent=ordinal(slides.length)
      counter.setAttribute('aria-label',desc)
      if(!sel.cutout)art(get('.ff-landscape'),sel.image)
      else get('.ff-landscape').style.removeProperty('background-image')
    }
    get('.ff-arrows').hidden=slides.length<=1
    for(const b of all(hero,'[data-step]'))b.onclick=()=>slide(state.slide+Number(b.dataset.step))
    slide(state.slide)
    const list=char.length?char.slice(0,2):others.filter(a=>a.id!==row.id&&a.genre===row.genre).slice(0,2)
    if(!list.length)get('.ff-faves').hidden=true
    if(!char.length){
      get('.ff-linehead h2').replaceChildren(node('i','','ff-gem'),'同题材作品')
      get('.ff-linehead button').hidden=true
    }
    for(const [i,b] of all(root,'.ff-tile').entries()){
      const c=list[i]
      if(!c){b.remove();continue}
      const txt=one(b,'.ff-class')
      if(char.length){
        label(one(b,'strong'),c.name)
        label(one(b,'.ff-tagline'),c.tagline||c.role)
        if(c.alias||c.role)txt.append(c.alias||c.role)
        else txt.hidden=true
        art(one(b,'.ff-thumb'),c.alternate||c.image)
        b.onclick=()=>{state.skin=c.alternate?1:0;go('person',i)}
      }else{
        label(one(b,'strong'),c.title)
        label(one(b,'.ff-tagline'),c.quote)
        txt.replaceChildren(icon('book-open'),c.genre+' · '+c.year)
        art(one(b,'.ff-thumb'),c.poster)
        const a=link('',urlFor(c.id))
        a.className=b.className
        a.append(...b.childNodes)
        b.replaceWith(a)
      }
    }
    if(preview)get('.ff-private').remove()
    else visitor(get('.ff-private'),row,icon)
  }
  function change(view,index,retain){
    const same=current===view
    if(!same)previous=current
    current=view;number=index
    const root=document.importNode(one(template.content,'.ff-stage'),true)
    const active=view==='person'?'cast':view==='note'&&previous==='time'?'time':['cast','time'].includes(view)?view:'work'
    one(root,'.ff-trail b').textContent=row.title
    if(preview)one(root,'.ff-trail').remove()
    for(const b of all(root,'[data-view]')){
      if(b.dataset.view===active)b.setAttribute('aria-current','page')
      b.onclick=()=>go(b.dataset.view)
    }
    for(const p of all(root,'[data-page]')){
      if(p.dataset.page!==view)p.remove()
      else p.hidden=false
    }
    const back=one(root,'[data-back]')
    if(back){
      const dest=view==='person'?(previous==='work'?'work':'cast'):view==='note'&&previous==='time'?'time':'work'
      one(back,'span').textContent=views[dest]
      back.onclick=()=>go(dest)
    }
    if(view==='work')home(root)
    else renderPanel(root,view,index,ctx)
    if(view==='gallery'){
      const picture=one(root,'.ff-albumart')
      const photo=detail.album[index]||detail.album[0]
      const zoom=link('',path(photo.image),true)
      zoom.className='ff-zoom'
      zoom.setAttribute('aria-label','查看完整原图')
      zoom.append(icon('external-link'))
      if(!preview)one(root,'.ff-albumname').append(zoom)
      picture.style.cursor='auto'
    }
    if(view==='time'&&/fgo/i.test(row.title))one(root,'.ff-head h1').textContent='巡礼时间轴'
    host.replaceChildren(root)
    if(openBook){
      const back=node('button','← 返回章节绘本','avalon-return')
      back.type='button'
      back.onclick=openBook
      host.prepend(back)
    }
    if(!preview)document.title=(view==='work'?'':views[view]+' · ')+row.title+' · Firefly'
    if(view==='work')onVisit?.('')
    if(view==='person'&&char.length)onVisit?.('#person/'+(char[index]?index+1:1))
    if(view==='note'&&detail.notes?.length)onVisit?.('#note/'+(detail.notes[index]?index+1:1))
    if(same&&view==='time'&&host.isConnected){
      const photo=one(root,'.ff-snapshot')
      const box=photo?.getBoundingClientRect()
      if(box&&box.height&&(box.bottom<84||box.top>=window.innerHeight))
        photo.scrollIntoView({block:'center'})
      one(root,'[data-date][aria-pressed=true]')?.focus({preventScroll:true})
    }
    if(!retain&&host.isConnected){
      if(preview)host.scrollIntoView({block:'start'})
      else window.scrollTo(0,0)
      const btn=one(host,'.ff-sub [aria-current]')
      btn?.focus({preventScroll:true})
    }
  }
  function route(){
    const m=/^#(cast|time|person|gallery|note)(?:\/([1-9]\d{0,4}))?$/.exec(location.hash)
    const view=m?m[1]:'work', index=m?.[2]?Number(m[2])-1:0
    if(view!==current||number!==index)change(view,index,!current)
  }
  host.classList.add('ff-avalon')
  host.classList.toggle('ff-preview',!!preview)
  host.classList.toggle('ff-island',!!detail.heroes?.some(x=>x.cutout))
  host.style.setProperty('--ff-tone',row.tone)
  if(preview)change('work',0,true)
  else route()
  return route
}

function visitor(root,row,icon){
  const key='glow:watchlist:v1'
  const read=()=>{
    const obj=JSON.parse(localStorage.getItem(key)||'{}')
    return obj&&typeof obj==='object'&&!Array.isArray(obj)?obj:{}
  }
  let value
  try{value=read()[row.id]}catch{}
  const item={mark:[1,2,3].includes(value?.mark)?value.mark:0,score:[1,2,3,4,5].includes(value?.score)?value.score:0}
  const caption=node('h2','我的记录'),message=node('small','仅保存在当前浏览器')
  message.setAttribute('role','status')
  root.append(caption)
  const marks=node('div','','ff-selector'),stars=node('div','','ff-stars')
  const status=row.genre==='二游'?['未标记','想玩','在玩','已通关']:['未标记','想看','在看','看过']
  function draw(){
    all(marks,'button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===item.mark)))
    all(stars,'button').forEach((b,i)=>{
      if(i===5)b.disabled=!item.score
      else{
        b.classList.toggle('ff-filled',i<item.score)
        b.setAttribute('aria-pressed',String(i+1===item.score))
      }
    })
  }
  function control(field,i,name){
    const b=node('button',name)
    b.type='button'
    b.onclick=()=>{
      item[field]=i
      try{
        const data=read()
        data[row.id]=item
        localStorage.setItem(key,JSON.stringify(data))
        message.textContent='已保存在当前浏览器'
      }catch{message.textContent='未能写入本机，仅本次有效'}
      draw()
    }
    return b
  }
  status.forEach((m,i)=>marks.append(control('mark',i,m)))
  for(let i=1;i<=5;i++){
    const b=control('score',i)
    b.setAttribute('aria-label',i+' 星')
    b.append(icon('star'));stars.append(b)
  }
  stars.append(control('score',0,'清除'))
  root.append(marks,stars,message)
  draw()
}

const hasBook=row=>isAvalon(row)&&row.detail?.chapters?.length
export function mountPreview(panel,row,preview,options={}){
  if(options.chapter&&hasBook(row)){
    panel.classList.remove('ff-avalon','ff-preview','ff-island')
    mountBook(panel,row,{preview,chapter:options.chapter,page:options.page})
    return
  }
  collection(panel,row,{preview})
}

// Book pages and the original detail share the same work URL. Keep all
// old anchors addressable and let browser back restore the previous view.
function reader(host,row,options){
  // Public visits only. Store a stable URL, never the contents of a hand-written page.
  options.onVisit=hash=>{
    if(!host.isConnected)return
    if(hasBook(row)&&hash.startsWith('#person/'))hash='#character/'+hash.slice(8)+'/1'
    const url=urlFor(row.id)+hash
    document.dispatchEvent(new window.CustomEvent('glow:work-visit',{detail:{url}}))
  }
  if(!hasBook(row))return collection(host,row,options)
  const path=location.pathname+location.search
  let mode,update
  function move(hash){
    if(path!==location.pathname+location.search)return
    history.pushState({...history.state},'',path+hash)
    route()
    if(host.isConnected){
      one(host,mode?'.avalon-return':'[data-b="classic"]')?.focus({preventScroll:true})
    }
  }
  function openBook(){
    // Classic detail tabs inherit this entry's original book anchor.
    // External links directly into a tab have no prior page to restore.
    const mark=history.state?.glowBook
    move(mark?.id===row.id&&mark.hash?.startsWith('#')?mark.hash:'')
  }
  function route(){
    const classic=/^#(classic|cast|time|person|gallery|note)(?:\/|$)/.test(location.hash)
    if(mode===classic)return update()
    const switching=mode!==undefined
    mode=classic
    if(classic){
      update=collection(host,row,{...options,openBook})
    }else{
      host.classList.remove('ff-avalon','ff-preview','ff-island')
      // A cached page may predate the chapter template. Keep the work accessible.
      try{
        update=mountBook(host,row,{classic:()=>move('#classic'),onVisit:options.onVisit})
      }catch(error){
        console.warn('章节绘本未能打开，已切换到作品详情。',error)
        update=collection(host,row,{...options,openBook:()=>location.reload()})
      }
    }
    if(switching&&host.isConnected){
      const mark=history.state?.glowBook
      const returning=!classic&&mark?.id===row.id&&mark.hash===location.hash
      window.scrollTo(0,returning?mark.spot?.y||0:0)
    }
  }
  route()
  return route
}
export function mountReader(root,fail=message=>{
  const status=one(root,'.work-loading [role=status]')
  if(status)status.textContent=message
},shelf){
  const host=one(root,'[data-work-host]')
  const loading=one(host,'.work-loading')
  const id=new URLSearchParams(location.search).get('id')
  if(!id){
    fail('链接缺少作品编号，请从收藏馆选择作品。',false)
    return ()=>{}
  }
  const controller=new AbortController()
  const path=location.pathname+location.search
  let update,latest,seen,found=false,checked=false
  // popstate can point at a different work while this view is still
  // mounted and the site router is fetching its replacement.
  const alive=()=>!controller.signal.aborted&&root.isConnected&&location.pathname+location.search===path
  const listen=()=>{if(alive())update?.()}
  const getCatalog=()=>typeof shelf==='function'?shelf():shelf
  let known=getCatalog()
  function searchRoute(){
    if(!alive())return
    // Same-work results do not remount this reader. A search opened much
    // later can have a newer published chapter order than the visible one.
    const items=getCatalog()
    if(items&&items!==known){
      const before=seen
      known=items
      latest=false
      show(items,true)
      if(before!==seen)return
    }
    update?.()
  }
  window.addEventListener('hashchange',listen)
  window.addEventListener('popstate',listen)
  document.addEventListener('glow:search-route',searchRoute)
  function published(event){
    if(event.detail==='anime')searchRoute()
  }
  document.addEventListener('glow:published',published)
  function show(items,remote=false){
    if(!alive()||latest)return
    checked=true
    const row=items.find(x=>x.id===id)
    if(!row){
      // A confirmed removal must supersede a cached book. Network failures
      // never enter this branch, so the last working copy remains readable.
      if(remote){
        latest=true
        found=false
        seen=update=undefined
        host.classList.remove('ff-avalon','ff-preview','ff-island')
        host.replaceChildren(...(loading?[loading]:[]))
        fail('收藏馆中没有这部作品，请检查链接。',false)
      }
      return
    }
    found=true
    const json=JSON.stringify(row)
    if(seen!==json){
      try{
        update=reader(host,row,{others:items,review:root.dataset.flowers})
        seen=json
        document.dispatchEvent(new window.Event('glow:content'))
      }catch(error){
        console.warn('作品详情显示失败。',error)
        return
      }
    }
    latest=remote
  }
  async function load(){
    // The same public data as the shelf travels with the HTML, even through
    // PJAX (which removes scripts). Sync is optional, including its module.
    const catalog=one(root,'template[data-work-catalog]')
    const online=location.origin==='https://mas-qx.github.io'&&navigator.onLine!==false
    let embedded=known?.some(row=>row.id===id)?known:null
    if(embedded&&(!online||window.FireflyPublic?.recent?.('anime')!==false))show(embedded)
    if(!embedded&&catalog){
      try{
        const items=JSON.parse(catalog.content.textContent)
        embedded=window.GlowContent.clean('anime',items)
      }catch(error){
        console.warn('页面内的作品数据不可用，正在读取站内快照。',error)
      }
    }
    const fallback=()=>{if(!seen&&embedded)show(embedded)}
    if(!online)fallback()
    if(seen&&!online)return
    const timer=setTimeout(fallback,800)
    try{
      const api=await import('./content-remote.js?v=8')
      if(!alive())return
      const requests=[]
      if(!seen&&!embedded?.some(row=>row.id===id))
        requests.push(api.readSnapshot('anime',controller.signal).then(a=>show(a.items)))
      if(online)requests.push(api.readContent('anime',controller.signal).then(a=>show(a.items,true)))
      const results=await Promise.allSettled(requests)
      if(!seen&&results.some(r=>r.status==='rejected'))throw Error('read')
      if(!online)fallback()
    }catch(error){
      fallback()
      throw error
    }finally{clearTimeout(timer)}
  }
  function finish(unavailable){
    if(!alive()||seen||latest)return
    if(found)fail('作品已找到，但页面显示失败，请重新加载。')
    else if(unavailable||!checked)fail('未能读取完整的收藏列表，请重新加载。')
    else fail('收藏馆中没有这部作品，请检查链接。',false)
  }
  load().then(()=>finish(false),()=>finish(true))
  return ()=>{
    controller.abort()
    window.removeEventListener('hashchange',listen)
    window.removeEventListener('popstate',listen)
    document.removeEventListener('glow:search-route',searchRoute)
    document.removeEventListener('glow:published',published)
  }
}
