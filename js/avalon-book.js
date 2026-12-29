// The Avalon book belongs to one collection entry, independent of title changes.
// Positions come exclusively from the ordered draft, never from story quest IDs.
export const isAvalon=row=>row.id==='anime-ada7a91f-14c'
const el=(tag,text)=>{
  const x=document.createElement(tag)
  if(text!=null)x.textContent=text
  return x
}
const button=(key,n,text,label)=>{
  const b=el('button',text)
  b.type='button'
  b.dataset[key]=String(n)
  if(label)b.setAttribute('aria-label',label)
  return b
}
const pad=i=>String(i).padStart(2,'0')
const clamp=(n,max)=>Math.min(Math.max(1,Number(n)||1),max)
const pages=(items,i,size)=>items.slice(i*size,i*size+size)
const raw='https://raw.githubusercontent.com/Mas-Qx/Mas-Qx.github.io/profile/uploads/'
// A PJAX visit inserts the book's styles with the page, after the main
// document has loaded. Wait for both the module and the layout it measures.
async function loadPaper(){
  const waiting=new window.AbortController()
  const opts={once:true,signal:waiting.signal}
  const styles=Array.from(document.querySelectorAll('link[data-book-style]'),link=>{
    if(link.sheet)return
    return new Promise((resolve,reject)=>{
      link.addEventListener('load',resolve,opts)
      link.addEventListener('error',()=>reject(Error('绘本样式加载失败')),opts)
    })
  })
  let timer
  try{
    const [module]=await Promise.race([
      Promise.all([import('./fairy-paper.js?v=3'),...styles]),
      new Promise((_,reject)=>{timer=window.setTimeout(()=>reject(Error('绘本加载超时')),8000)})
    ])
    return module
  }finally{
    window.clearTimeout(timer)
    waiting.abort()
  }
}
export function mountBook(host,row,{preview,chapter,page=1,classic,onVisit}){
  const path=location.pathname+location.search
  const here=()=>preview||location.pathname+location.search===path
  const list=row.detail.chapters, people=row.detail.characters||[]
  const template=document.getElementById('avalon-book-template')
  const root=document.importNode(template.content.firstElementChild,true)
  const local=new Set(document.getElementById('collection-template').dataset.assets.split(','))
  const q=s=>root.querySelector(s)
  const put=(s,t)=>{const x=q(s);x.textContent=t||'';x.hidden=!t}
  const volume=q('.ab-volume')
  const leaf=()=>q('.ab-page.ab-'+(zoom?'zoom':view==='person'?'note':view))
  // The frame stays put. Its visible leaf owns both keyboard and touch scrolling.
  for(const section of root.querySelectorAll('.ab-page'))section.tabIndex=0
  const sign=row.detail.headline||row.title
  put('.ab-work',sign)
  const back=q('.ab-return')
  if(back)back.hidden=!!preview
  q('[data-b="classic"]').hidden=!!preview
  q('[data-b="cast"]').hidden=!people.length
  q('.ab-ribbon').hidden=list.length<2
  let current=clamp(chapter,list.length),view=preview?'note':'title',person=1,slide=0,zoom=false
  let group=Math.floor((current-1)/9),spread=0
  let indexReturn=null,reading=null,readingTop=0
  const active=()=>list[current-1]
  const sheets=()=>active().pages||[active()]
  let inner=clamp(page,sheets().length),part=1,book,plain=false
  const entry=()=>sheets()[inner-1]
  const cast=()=>people[person-1]
  const announce=t=>put('.ab-announce',t)
  function image(src,alt){
    const img=el('img')
    img.alt=alt||''
    img.decoding='async'
    img.referrerPolicy='no-referrer'
    const path=preview?preview(src):src
    if(!path||!(window.GlowContent.url(path)||(preview&&path.startsWith('blob:'))))return img
    img.src=path.startsWith(raw)&&local.has(path.slice(raw.length))?'/uploads/'+path.slice(raw.length):path
    img.addEventListener('error',()=>{
      if(img.getAttribute('src')!==path)img.src=path
    },{once:true})
    return img
  }
  function pictures(){
    if(view!=='person')return entry().illustrations||[]
    const c=cast()
    return [...new Set([c.image,c.alternate].filter(Boolean))].map((url,i)=>({image:url,caption:c.name+' · '+(i?'再临':'初遇')}))
  }
  function setRibbon(){
    const bar=q('.ab-ribbon')
    const start=Math.max(0,Math.min(current-2,list.length-3))
    bar.replaceChildren(el('span','手记书签'))
    if(start)bar.append(button('book',start,'‹','上一页'))
    list.slice(start,start+3).forEach((entry,i)=>{
      const n=start+i+1,b=button('book',n,null,'第 '+n+' 节　'+entry.title)
      b.append(el('i',n),el('b',entry.title))
      b.setAttribute('aria-pressed',String(n===current))
      bar.append(b)
    })
    if(start+3<list.length)bar.append(button('book',start+4,'›','下一页'))
  }
  function drawTitle(){
    const entry=active()
    put('.ab-order b',String(current))
    put('.ab-caption',entry.title)
    q('.ab-center').setAttribute('aria-label',entry.title+'，翻开手记')
  }
  function pagination(s,part,count,key){
    const strip=q(s)
    strip.hidden=count<=1
    if(strip.hidden)return
    const go=(k,label,desc)=>button(key,k,label,desc)
    const a=go(part-1,'‹','上一组'),b=go(part+1,'›','下一组')
    a.disabled=part===0
    b.disabled=part===count-1
    strip.replaceChildren(a,el('span',(part+1)+' / '+count),b)
  }
  function drawIndex(){
    q('.ab-index').scrollTop=0
    pagination('.ab-index .ab-tabs',group,Math.ceil(list.length/9),'group')
    const section=pages(list,group,9),ul=q('.ab-list')
    ul.style.setProperty('--ab-rows',Math.ceil(section.length/3))
    ul.style.setProperty('--ab-mrows',Math.ceil(section.length/2))
    ul.replaceChildren()
    for(const [i,entry] of section.entries()){
      const n=group*9+i+1,b=button('section',n,null,'第 '+n+' 节　'+entry.title)
      b.dataset.abLong=entry.title.length>7
      b.setAttribute('aria-current',String(n===current))
      b.append(el('i',pad(n)),el('span',entry.title))
      ul.append(b)
    }
  }
  function drawCast(){
    q('.ab-cast').scrollTop=0
    const pair=q('.ab-pair')
    pair.replaceChildren()
    pages(people,spread,2).forEach((p,i)=>{
      const b=button('whoab',spread*2+i)
      const photo=el('span')
      photo.append(image(p.image||p.alternate||row.poster,p.name))
      b.append(photo,el('b',p.name),el('small',p.role||p.alias))
      pair.append(b)
    })
    pagination('.ab-cast-pages',spread,Math.ceil(people.length/2),'spread')
  }
  function gallery(){
    const pics=pictures(),box=q('.ab-plate')
    box.hidden=!pics.length
    q('.ab-note').classList.toggle('ab-no-art',!pics.length)
    if(!pics.length)return
    slide=Math.max(0,Math.min(pics.length-1,slide))
    const pic=pics[slide],alt=pic.caption||(view==='person'?cast().name:active().title)
    q('.ab-pic').replaceChildren(image(pic.image,alt))
    q('.ab-pic').setAttribute('aria-label','放大插画　'+alt)
    const bar=q('.ab-previews')
    bar.replaceChildren()
    if(pics.length>1){
      bar.append(button('step',-1,'‹','上一幅插画'),el('span',(slide+1)+' / '+pics.length),button('step',1,'›','下一幅插画'))
    }
    if(pic.caption)bar.append(el('small',pic.caption))
    const toggle=q('.ab-zoom-actions')
    toggle.replaceChildren()
    q('.ab-full').replaceChildren()
    if(!zoom)return
    q('.ab-full').append(image(pic.image,alt))
    if(pics.length>1)toggle.append(button('step',-1,'‹','上一幅插画'))
    const label=el('span',alt)
    label.tabIndex=0
    toggle.append(label)
    if(pics.length>1)toggle.append(button('step',1,'›','下一幅插画'))
  }
  function drawText(){
    const who=view==='person',page=who?cast():entry()
    put('.ab-kicker',(who&&page.alias)||'Avalon le Fae')
    put('.ab-copy h2',who?page.name:active().title)
    put('.ab-byline',who?page.role:['第 '+current+' 节',active().location,inner+' / '+sheets().length].filter(Boolean).join('　·　'))
    put('.ab-copy h3',who?page.tagline:page.heading)
    put('.ab-copy > p',who?page.note:page.body)
    const spoiler=q('.ab-spoiler')
    spoiler.open=false
    spoiler.hidden=who||!page.spoiler?.trim()
    put('.ab-spoiler p',who?'':page.spoiler)
    q('.ab-smallrule').hidden=!q('.ab-copy h3').textContent&&!q('.ab-copy > p').textContent&&spoiler.hidden
    put('.ab-back',who?'人物目录':'回到扉页')
    q('[data-b="chapter"]').hidden=!who
    if(who)put('[data-b="chapter"]',reading?'回到手记':'第 '+current+' 节')
    const prev=q('[data-b="prev-leaf"]')
    if(prev){
      prev.hidden=who||inner===1&&current===1
      prev.textContent=inner===1?'上一节':'上一页'
    }
    q('.ab-detail').hidden=who&&people.length<2
    put('.ab-detail span',who?'下一位':inner<sheets().length?'下一页':current<list.length?'下一节':'合上手记')
    gallery()
  }
  // Readable HTML remains available even if canvas or a picture is unavailable.
  const extras=q('.ab-extras'),story=q('.ab-story'),opening=q('.ab-opening')
  let pending=!!story&&typeof window.CanvasRenderingContext2D==='function'&&typeof window.Path2D==='function'
  const enter=q('[data-b="immerse"]'),exit=q('[data-b="leave-immersive"]')
  let immersion
  function leaveImmersion(restore=true){
    if(!immersion)return
    const {ctrl,observer,y}=immersion
    immersion=null
    ctrl.abort()
    observer?.disconnect()
    root.removeAttribute('data-immersive')
    exit.hidden=true
    if(!restore||!root.isConnected||!here())return
    if(!zoom)enter.focus({preventScroll:true})
    if(window.scrollY!==y)window.scrollTo(0,y)
  }
  function toggleImmersion(){
    if(immersion){leaveImmersion();return}
    if(preview||!enter||!exit||!book||story.hidden||!here()||!root.isConnected||document.querySelector('dialog[open]'))return
    const ctrl=new window.AbortController(),signal=ctrl.signal
    const discard=()=>leaveImmersion(false)
    // A new remote revision can swap just this book without navigating.
    const observer=window.MutationObserver&&new window.MutationObserver(()=>{
      if(!host.contains(root))discard()
    })
    observer?.observe(host,{childList:true})
    immersion={ctrl,observer,y:window.scrollY}
    document.addEventListener('glow:leave',discard,{signal,once:true})
    document.addEventListener('keydown',escapeReader,{signal})
    root.setAttribute('data-immersive','')
    exit.hidden=false
    exit.focus({preventScroll:true})
    announce('已进入沉浸阅读，轻点正文或按 Esc 退出')
  }
  function showPaper(){
    if(!story)return
    const note=view==='note',available=!zoom&&(view==='title'||note)
    const illustrated=available&&(!note||!plain)&&(pending||!!book)
    // Hide the text fallback before insertion, even before the first CSS
    // response. Keep it available for text mode and failed canvas startup.
    if(available)leaf().hidden=illustrated
    q('.ab-furniture').hidden=illustrated
    volume.toggleAttribute('data-paper',illustrated)
    if(opening)opening.hidden=!illustrated||!pending
    story.hidden=!illustrated||pending
    extras.hidden=!available||!book
    if(immersion&&!illustrated&&!zoom)leaveImmersion(false)
    if(enter)enter.hidden=!!preview||!exit||story.hidden
    if(exit)exit.hidden=!immersion||zoom
    if(!book)return
    q('.ab-paper-tip').hidden=note
    q('.ab-paper-images').hidden=!note
    q('.ab-paper-spoiler').hidden=true
    q('[data-b="plain"]').hidden=!note
    if(!illustrated){book.pause();if(note)put('[data-b="plain"]','绘本版');return}
    if(immersion&&story.scrollTop&&!zoom)story.scrollTop=0
    book.display(current,note?inner:0,note?part:1,slide)
    if(!note)return
    put('[data-b="plain"]','文字版')
    const controls=q('.ab-paper-images'),pics=pictures()
    controls.replaceChildren()
    if(pics.length){
      if(pics.length>1)controls.append(button('step',-1,'‹','上一幅插画'))
      const open=button('b','picture',(pics.length>1?(slide+1)+' / '+pics.length+'　':'')+(pics[slide].caption||'放大插画'))
      open.setAttribute('aria-label','放大插画 '+open.textContent)
      controls.append(open)
      if(pics.length>1)controls.append(button('step',1,'›','下一幅插画'))
    }
    const spoiler=q('.ab-paper-spoiler')
    if(spoiler.dataset.page!==current+'/'+inner)spoiler.open=false
    spoiler.dataset.page=current+'/'+inner
    spoiler.hidden=!entry().spoiler?.trim()
    put('.ab-paper-spoiler p',entry().spoiler)
  }
  const heading=()=>view==='person'?cast().name:view==='index'?'章节目录':view==='cast'?'人物插页':active().title
  function render(saved){
    const mode=zoom?'zoom':view
    volume.dataset.view=mode
    for(const section of root.querySelectorAll('.ab-page'))section.hidden=!section.classList.contains('ab-'+(mode==='person'?'note':mode))
    q('[data-b="index"]').setAttribute('aria-pressed',String(view==='index'))
    put('[data-b="index"] span',view==='index'?'收起目录':'章节目录')
    q('[data-b="cast"]').setAttribute('aria-pressed',String(['cast','person'].includes(view)))
    if(people.length)put('[data-b="cast"]',view==='cast'?(reading?'回到手记':'扉页'):'人物')
    if(view==='title')drawTitle()
    if(view==='note'||view==='person')drawText()
    if(view==='index')drawIndex()
    if(view==='cast')drawCast()
    setRibbon()
    if(saved?.spoiler)q('.ab-spoiler').open=true
    showPaper()
    const spoiler=q('.ab-paper-spoiler')
    if(saved?.paperSpoiler&&view==='note'&&spoiler){
      spoiler.dataset.page=current+'/'+inner
      spoiler.open=true
    }
    leaf().scrollTop=saved?.top||0
    announce(heading())
    if(!preview)document.title=heading()+' · '+sign+' · Firefly'
    // Every screen-width continuation belongs to a single authored page.
    if(view==='note')onVisit?.('#chapter/'+current+(inner>1?'/'+inner:''))
    if(view==='person')onVisit?.('#character/'+person+'/1')
    if(view==='title')onVisit?.(current>1||location.hash==='#page/1'?'#page/'+current:'')
  }
  function hash(){
    if(view==='note')return '#chapter/'+current+(inner>1||part>1?'/'+inner:'')+(part>1?'/'+part:'')
    if(view==='person')return '#character/'+person+'/'+current
    if(view==='cast'||view==='index')return '#'+(view==='cast'?'portraits':'contents')+'/'+current
    return current>1?'#page/'+current:''
  }
  // Keep a single reading position while browsing people, and one more
  // for the directory overlay. Neither contains page text or artwork.
  function remember(){
    const spot={view,inner,part,slide,person,spread,group,y:window.scrollY,top:zoom?readingTop:leaf().scrollTop,
      spoiler:q('.ab-spoiler').open,paperSpoiler:q('.ab-paper-spoiler')?.open}
    if(!preview)history.replaceState(state(spot),'')
    return spot
  }
  function state(spot){
    return {...history.state,glowBook:{id:row.id,hash:hash(),spot,plain,reading,indexReturn}}
  }
  function visit(next,n,replace=false,toPage,toPart=1){
    if(!here())return
    if(!people.length&&(next==='cast'||next==='person'))next=reading?'note':'title'
    const saved=!n&&view==='index'&&next===indexReturn?.view?indexReturn:
      !n&&!toPage&&next==='note'?reading:null
    if(next==='index'||next==='cast'){
      const spot=remember()
      if(next==='index')indexReturn=spot
      if(view==='note')reading=spot
    }
    if(next!=='index')indexReturn=null
    if(next==='note'||next==='title')reading=null
    const samePage=!n&&view==='note'&&next==='note'&&inner===toPage
    if(n)current=clamp(n,list.length)
    if(n||next==='title'||toPage){
      inner=clamp(toPage||1,sheets().length);part=toPart
    }
    if(saved){
      inner=clamp(saved.inner,sheets().length);part=clamp(saved.part,50000)
      person=clamp(saved.person,people.length)
    }
    view=next
    zoom=false;slide=samePage?slide:saved?.slide||0
    if(view==='index')group=Math.floor((current-1)/9)
    if(view==='cast')spread=saved?.spread??Math.floor((person-1)/2)
    if(!preview&&hash()!==location.hash){
      history[replace?'replaceState':'pushState'](state(saved),'',path+hash())
    }
    render(saved)
  }
  function route(){
    if(!here())return
    q('.folio-dialog[open]')?.close()
    const stored=!preview&&history.state?.glowBook
    const match=stored?.id===row.id&&stored.hash===location.hash?stored:null
    const saved=match?.spot
    const [,key,num,at,fragment]=/^#(page|chapter|character|portraits|contents)\/(\d+)(?:\/(\d+))?(?:\/(\d+))?$/.exec(location.hash)||[]
    current=clamp(key==='character'?at:num,list.length)
    inner=clamp(key==='chapter'?at:1,sheets().length)
    part=key==='chapter'?clamp(fragment,50000):1
    person=clamp(key==='character'?num:1,people.length)
    view=key==='chapter'?'note':key==='character'&&person?'person':key==='portraits'&&person?'cast':key==='contents'?'index':'title'
    indexReturn=match?.indexReturn||null
    reading=match?.reading||null
    plain=!!match?.plain
    zoom=false;slide=saved?.slide||0
    group=Math.min(saved?.group??Math.floor((current-1)/9),Math.ceil(list.length/9)-1)
    spread=Math.min(saved?.spread||0,Math.max(0,Math.ceil(people.length/2)-1))
    render(saved)
    return saved
  }
  function full(on){
    if(on)readingTop=q('.ab-note').scrollTop
    zoom=on
    volume.dataset.view=on?'zoom':view
    q('.ab-zoom').hidden=!on
    q('.ab-note').hidden=on
    gallery()
    leaf().scrollTop=on?0:readingTop
    showPaper()
    q(on?'.ab-x':immersion?'.ab-exit':volume.hasAttribute('data-paper')?'.ab-paper-images [data-b=picture]':'.ab-pic')?.focus({preventScroll:true})
  }
  function escapeReader(e){
    if(e.key!=='Escape'||e.defaultPrevented||!root.isConnected||document.querySelector('dialog[open]'))return
    if(zoom){e.preventDefault();full(false)}
    else if(immersion){e.preventDefault();leaveImmersion()}
  }
  root.addEventListener('keydown',e=>{if(!immersion)escapeReader(e)})
  root.addEventListener('click',event=>{
    const b=event.target.closest('button')
    if(!b||!root.contains(b)||!here())return
    const d=b.dataset
    if('book'in d||'section'in d)visit('title',d.book||d.section)
    else if('group'in d){group=+d.group;drawIndex()}
    else if('spread'in d){spread=+d.spread;drawCast()}
    else if('whoab'in d){person=+d.whoab+1;visit('person')}
    else if('step'in d){
      const size=pictures().length
      slide=(slide+Number(d.step)+size)%size
      const top=leaf().scrollTop
      gallery()
      showPaper()
      leaf().scrollTop=top
      announce('插画 '+(slide+1)+' / '+size)
      q((zoom?'.ab-zoom-actions':volume.hasAttribute('data-paper')?'.ab-paper-images':'.ab-previews')+' [data-step="'+d.step+'"]')?.focus({preventScroll:true})
      return
    }else switch(d.b){
      case 'classic':leaveImmersion();remember();classic?.();return
      case 'immerse':toggleImmersion();return
      case 'leave-immersive':leaveImmersion();return
      case 'open':visit('note');break
      case 'index':visit(view==='index'?(indexReturn?.view||'title'):'index');break
      case 'cast':visit(view==='cast'?(reading?'note':'title'):'cast');break
      case 'title':visit(view==='person'?'cast':'title');break
      case 'chapter':visit('note');break
      case 'prev-leaf':
        if(inner>1)visit('note',null,false,inner-1)
        else if(current>1)visit('note',current-1,false,list[current-2].pages?.length||1)
        break
      case 'plain':plain=!plain;showPaper();break
      case 'more':
        if(view==='person'){person=person%people.length+1;visit('person',null,true)}
        else if(inner<sheets().length)visit('note',null,false,inner+1)
        else visit('title',Math.min(current+1,list.length))
        break
      case 'picture':full(true);return
      case 'dismiss':full(false);return
      default:return
    }
    if(!b.isConnected||b.closest('[hidden]'))
      (volume.hasAttribute('data-paper')?q('[data-next]'):leaf()).focus({preventScroll:true})
  })
  const initial=preview?render():route()
  host.replaceChildren(root)
  if(initial?.top)leaf().scrollTop=initial.top
  if(pending){
    const attached=()=>host.contains(root)&&(preview||root.isConnected)
    loadPaper().then(({createStory})=>{
      if(!attached())return
      book=createStory(story,list,image,(n,fragment,section)=>{
        if(!root.isConnected||!volume.hasAttribute('data-paper'))return
        visit(n?'note':'title',section===current?null:section,false,n,fragment)
      },()=>{if(view==='note'&&pictures().length)full(true)},preview?undefined:toggleImmersion)
      pending=false
      showPaper()
      if(!preview){
        if(enter&&exit)q('.ab-paper-tip').textContent='拖动书页或轻点页角翻页，轻点正文切换沉浸阅读'
        import('./folio-marks.js?v=1').then(({mountBookmarks})=>{
          if(!attached()||!here()||!book)return
          mountBookmarks({root,row,book,image,go(section,num,part){
            plain=false
            visit(num?'note':'title',section,false,num,part)
          }})
        }).catch(error=>console.warn('书签暂时不可用。',error))
      }
    }).catch(error=>{
      if(!attached())return
      pending=false
      book=null
      showPaper()
      console.warn('绘本未能载入，已切换文字版。',error)
    }).finally(()=>{
      if(!preview&&attached()&&here())document.dispatchEvent(new window.Event('glow:content'))
    })
  }
  return route
}
