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
export function mountBook(host,row,{preview,chapter,classic}){
  const list=row.detail.chapters, people=row.detail.characters||[]
  const template=document.getElementById('avalon-book-template')
  const root=document.importNode(template.content.firstElementChild,true)
  const local=new Set(document.getElementById('collection-template').dataset.assets.split(','))
  const q=s=>root.querySelector(s)
  const put=(s,t)=>{const x=q(s);x.textContent=t||'';x.hidden=!t}
  const volume=q('.ab-volume')
  const leaf=()=>q('.ab-page:not([hidden])')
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
  let group=Math.floor((current-1)/9),spread=0,previous='title'
  let indexReturn=null,readingTop=0
  const active=()=>list[current-1]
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
    if(view!=='person')return active().illustrations||[]
    const c=cast()
    return [...new Set([c.image,c.alternate].filter(Boolean))].map((url,i)=>({image:url,caption:c.name+' · '+(i?'再临':'初遇')}))
  }
  function setRibbon(){
    const bar=q('.ab-ribbon')
    const start=Math.max(0,Math.min(current-2,list.length-3))
    bar.replaceChildren(el('span','手记书签'))
    if(start)bar.append(button('book',start,'‹','上一页'))
    list.slice(start,start+3).forEach((entry,i)=>{
      const n=start+i+1,b=button('book',n,null,'第 '+n+' 页　'+entry.title)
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
      const n=group*9+i+1,b=button('section',n,null,'第 '+n+' 页　'+entry.title)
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
    const who=view==='person',page=who?cast():active()
    put('.ab-kicker',(who&&page.alias)||'Avalon le Fae')
    put('.ab-copy h2',who?page.name:page.title)
    put('.ab-byline',who?page.role:['第 '+current+' 页',page.location].filter(Boolean).join('　·　'))
    put('.ab-copy h3',who?page.tagline:page.heading)
    put('.ab-copy > p',who?page.note:page.body)
    const spoiler=q('.ab-spoiler')
    spoiler.open=false
    spoiler.hidden=who||!page.spoiler?.trim()
    put('.ab-spoiler p',who?'':page.spoiler)
    q('.ab-smallrule').hidden=!q('.ab-copy h3').textContent&&!q('.ab-copy > p').textContent&&spoiler.hidden
    put('.ab-back',who?'人物目录':'回到扉页')
    q('[data-b="chapter"]').hidden=!who
    if(who)put('[data-b="chapter"]','第 '+current+' 页')
    q('.ab-detail').hidden=who?people.length<2:list.length===1&&!people.length
    put('.ab-detail span',who?'下一位':current<list.length?'下一页':people.length?'人物插页':'回到开端')
    gallery()
  }
  const heading=()=>view==='person'?cast().name:view==='index'?'章节目录':view==='cast'?'人物插页':active().title
  function render(saved){
    const mode=zoom?'zoom':view
    volume.dataset.view=mode
    for(const section of root.querySelectorAll('.ab-page'))section.hidden=!section.classList.contains('ab-'+(mode==='person'?'note':mode))
    q('[data-b="index"]').setAttribute('aria-pressed',String(view==='index'))
    put('[data-b="index"] span',view==='index'?'收起目录':'章节目录')
    q('[data-b="cast"]').setAttribute('aria-pressed',String(['cast','person'].includes(view)))
    if(people.length)put('[data-b="cast"]',view==='cast'?'扉页':'人物')
    if(view==='title')drawTitle()
    if(view==='note'||view==='person')drawText()
    if(view==='index')drawIndex()
    if(view==='cast')drawCast()
    setRibbon()
    if(saved?.spoiler)q('.ab-spoiler').open=true
    leaf().scrollTop=saved?.top||0
    announce(heading())
    if(!preview)document.title=heading()+' · '+sign+' · Firefly'
  }
  function hash(){
    if(view==='note')return '#chapter/'+current
    if(view==='person')return '#character/'+person+'/'+current
    if(view==='cast'||view==='index')return '#'+(view==='cast'?'portraits':'contents')+'/'+current
    return current>1?'#page/'+current:''
  }
  function visit(next,n,replace=false){
    const saved=view==='index'&&next===previous&&!n?indexReturn:null
    if(next==='index'){
      indexReturn={top:zoom?readingTop:leaf().scrollTop,slide,spoiler:q('.ab-spoiler').open}
    }else indexReturn=null
    if(n)current=clamp(n,list.length)
    previous=view
    view=next
    zoom=false;slide=saved?.slide||0
    if(view==='index')group=Math.floor((current-1)/9)
    if(view==='cast')spread=Math.floor((person-1)/2)
    if(!preview&&hash()!==location.hash){
      history[replace?'replaceState':'pushState']({...history.state},'',location.pathname+location.search+hash())
    }
    render(saved)
  }
  function route(){
    const [,key,num,at]=/^#(page|chapter|character|portraits|contents)\/(\d+)(?:\/(\d+))?$/.exec(location.hash)||[]
    current=clamp(key==='character'?at:num,list.length)
    person=clamp(key==='character'?num:1,people.length)
    view=key==='chapter'?'note':key==='character'&&person?'person':key==='portraits'&&person?'cast':key==='contents'?'index':'title'
    previous='title'
    indexReturn=null
    zoom=false;slide=0
    group=Math.floor((current-1)/9)
    spread=0
    render()
  }
  function full(on){
    if(on)readingTop=q('.ab-note').scrollTop
    zoom=on
    volume.dataset.view=on?'zoom':view
    q('.ab-zoom').hidden=!on
    q('.ab-note').hidden=on
    gallery()
    leaf().scrollTop=on?0:readingTop
    q(on?'.ab-x':'.ab-pic').focus({preventScroll:true})
  }
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&zoom){e.preventDefault();full(false)}
  })
  root.addEventListener('click',event=>{
    const b=event.target.closest('button')
    if(!b||!root.contains(b))return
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
      leaf().scrollTop=top
      announce('插画 '+(slide+1)+' / '+size)
      q((zoom?'.ab-zoom-actions':'.ab-previews')+' [data-step="'+d.step+'"]')?.focus({preventScroll:true})
      return
    }else switch(d.b){
      case 'classic':classic?.();return
      case 'open':visit('note');break
      case 'index':visit(view==='index'?previous:'index');break
      case 'cast':visit(view==='cast'?'title':'cast');break
      case 'title':visit(view==='person'?'cast':'title');break
      case 'chapter':visit('note');break
      case 'more':
        if(view==='person'){person=person%people.length+1;visit('person',null,true)}
        else if(current===list.length&&people.length)visit('cast')
        else visit('title',current%list.length+1)
        break
      case 'picture':full(true);return
      case 'dismiss':full(false);return
      default:return
    }
    if(!b.isConnected||b.closest('[hidden]')){
      leaf().focus({preventScroll:true})
    }
  })
  if(preview)render()
  else route()
  host.replaceChildren(root)
  return route
}
