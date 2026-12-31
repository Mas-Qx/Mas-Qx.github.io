// Keep fully rendered Hexo pages as the baseline. Only replace content that
// has changed since the last build. A failed read leaves the snapshot intact.
const one = (selector, root=document) => root.querySelector(selector)
const all = (selector, root=document) => [...root.querySelectorAll(selector)]
const event = (name, detail) => document.dispatchEvent(new CustomEvent(name,{detail}))
const node = (tag, text, className) => {
  const el=document.createElement(tag)
  if(text!=null)el.textContent=text
  if(className)el.className=className
  return el
}
function link(href,label,cls) {
  const a=node('a',label,cls)
  a.href=href
  return a
}
function cover(post,img=node('img')) {
  img.removeAttribute('srcset')
  img.alt=''
  img.referrerPolicy='no-referrer'
  img.addEventListener('error',()=>{ img.src='/media/wallpaper1-card.webp' },{once:true})
  img.src=post.meta.cover||'/media/wallpaper1-card.webp'
  return img
}
function iconText(el,text) {
  const icon=one('svg',el)
  el.replaceChildren(...(icon?[icon]:[]),text)
}
function setHeading(title,description,url) {
  document.title=title+' · Firefly'
  one('meta[property="og:title"]').content=document.title
  one('meta[name="description"]').content=one('meta[property="og:description"]').content=description
  one('link[rel=canonical]').href=url
}
const names=value=>[...new Set([value].flat(Infinity).filter(Boolean))]
const pathOf=url=>new URL(url,location.origin).pathname.replace(/index\.html$/,'')
const pad=n=>String(n).padStart(2,'0')
function dateOf(value){
  const [y,m,d,h=0,mm=0,s=0]=String(value).match(/\d+/g)||[]
  return y+'-'+pad(m)+'-'+pad(d)+'T'+pad(h)+':'+pad(mm)+':'+pad(s)+'+08:00'
}
async function digest(text) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
function taxonomy(kind,posts,local) {
  const built=new Map(local.flatMap(p=>p[kind]||[]).map(t=>[t.name,t]))
  const byName=new Map()
  for(const post of posts)for(const name of post[kind]){
    const term=built.get(name)
    if(!byName.has(name))byName.set(name,{
      name,post,count:0,slug:term?.slug||'live-'+encodeURIComponent(name),
      url:term?.url||'/archives/?'+(kind==='tags'?'tag':'category')+'='+encodeURIComponent(name)
    })
    byName.get(name).count++
  }
  const ranked=[...byName.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh-CN'))
  return {byName,ranked}
}
let built, buildVersion
function buildIndex(){
  const version=window.FireflyPublic?.stamp?.('posts')||''
  if(built&&version===buildVersion)return built
  buildVersion=version
  const path='/post-index.json'+(version?'?v='+encodeURIComponent(version):'')
  const request=fetch(path,{cache:version?'default':'no-store'}).then(r=>{
    if(!r.ok)throw Error('Index unavailable')
    return r.json()
  }).catch(e=>{if(built===request)built=null;throw e})
  return built=request
}
async function catalog(items,local) {
  const built=new Map(local.map((row,i)=>[row.file,{...row,i}]))
  const posts=await Promise.all(items.map(async row=>{
    const {file,meta,body}=row
    const snapshot=built.get(file)
    const hash=await digest(JSON.stringify(row))
    const changed=snapshot?.hash!==hash
    const date=dateOf(meta.date)
    const categories=names(meta.categories)
    const plain=body.replace(/!\[(?:\\.|[^\]\\])*\]\(\s*<?https:\/\/raw\.githubusercontent\.com\/Mas-Qx\/Mas-Qx\.github\.io\/profile\/uploads\/[a-f0-9]{64}\.(?:jpg|png|gif|webp)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g,' ')
      .replace(/<!--[\s\S]*?-->|<[^>]*>|\{%[^%]*%\}/g,' ').replace(/\s+/g,' ').trim()
    return {file,meta,body,hash,changed,snapshot,date,plain,tags:names(meta.tags),
      title:meta.title,categories:categories.length?categories:['uncategorized'],
      url:snapshot?.url||'/read/?post='+encodeURIComponent(file),
      day:date.slice(0,10).replaceAll('-','.'),
      minutes:Math.max(1,Math.ceil((plain.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\w]+/gu)||[]).length/350))
    }
  }))
  posts.sort((a,b)=>b.date.localeCompare(a.date)||(a.snapshot?.i??-1)-(b.snapshot?.i??-1))
  const changed=posts.length!==local.length||posts.some(p=>p.changed)
  return {posts,changed,local,categories:taxonomy('categories',posts,local),tags:taxonomy('tags',posts,local)}
}

function story(post,sample,pin) {
  const card=sample?.cloneNode(true)||node('article',null,'story')
  if(!sample){
    // Handle a new post added to a previously empty blog.
    const art=link(post.url,'','story-art'),info=node('div',null,'story-inner')
    const meta=node('div',null,'metadata'),tail=node('div',null,'story-tail')
    art.append(node('img'))
    meta.append(node('span'),node('i'),node('span'))
    one('span',meta).append(node('time'))
    tail.append(node('span'))
    info.append(meta,node('h3'),node('p'),tail)
    one('h3',info).append(node('a'))
    card.append(art,info)
  }
  card.hidden=false
  const art=one('.story-art',card),title=one('h3 a',card),time=one('time',card)
  art.href=title.href=post.url
  art.setAttribute('aria-label',post.title)
  title.textContent=post.title
  cover(post,one('img',card))
  one('.pin',art)?.remove()
  if(post.meta.sticky)art.append(pin?.cloneNode(true)||node('span','置顶','pin'))
  time.dateTime=post.date
  time.textContent=post.day
  iconText(one('.metadata span:last-child',card),post.categories.join(' · '))
  one('p',card).textContent=post.meta.description||post.plain.slice(0,130)
  const tail=one('.story-tail',card)
  iconText(one('span',tail),post.minutes+' 分钟阅读')
  one('.progress-label',tail)?.remove()
  if(post.meta.progress)one('span',tail).after(node('span',post.meta.progress,'progress-label'))
  return card
}
function home(view,{posts,categories,tags},before) {
  const list=one('.stories',view),bar=one('.filters',view)
  const sample=one('.story',list),pin=one('.pin',list)
  const old=new Map(all('.story',list).map(item=>[one('.story-art',item).href,item]))
  const feed=posts.slice().sort((a,b)=>(b.meta.sticky||0)-(a.meta.sticky||0))
  const cards=feed.map(p=>{
    const same=before?before.get(p.file)?.hash===p.hash:!p.changed
    const current=same&&old.get(new URL(p.url,location.origin).href)
    const card=current||story(p,sample,pin)
    card.hidden=false
    card.dataset.categories=JSON.stringify(p.categories.map(name=>categories.byName.get(name).slug))
    return card
  })
  list.replaceChildren(...cards)
  const active=one('[data-filter][aria-pressed=true]',bar)?.dataset.filter
  const more=one('.filter-more',bar),panel=one('.filter-panel',bar)
  all('button[data-filter]',bar).forEach(el=>{
    if(el.dataset.filter)el.remove()
    else el.setAttribute('aria-pressed','true')
  })
  panel.hidden=true
  more.classList.remove('has-selection')
  more.setAttribute('aria-expanded','false')
  categories.ranked.forEach(({slug,count,name},i)=>{
    const btn=node('button',name)
    btn.type='button'
    btn.dataset.filter=slug
    btn.dataset.count=count
    btn.setAttribute('aria-pressed','false')
    if(i<4)bar.insertBefore(btn,more)
    else panel.insertBefore(btn,one('a',panel))
  })
  event('glow:filters',active||undefined)
  const stat=[posts.length,categories.ranked.length,tags.ranked.length]
  all('.stats strong',view).forEach((el,i)=>{el.textContent=stat[i]})
  const tagList=one('.tag-list',view)
  if(tagList){
    all('a',tagList).forEach(a=>a.remove())
    for(const t of tags.ranked.slice(0,10))tagList.append(link(t.url,'# '+t.name))
  }
}
function terms(view,{categories,tags}) {
  const list=one('.all-tags,.all-topics',view)
  const isTags=list.classList.contains('all-tags')
  list.replaceChildren(...(isTags?tags:categories).ranked.map(t=>{
    const a=link(t.url)
    if(!isTags)a.append(cover(t.post))
    a.append(node('strong',(isTags?'# ':'')+t.name),node('span',t.count+' 篇'))
    return a
  }))
}
function timeline(view,posts,query) {
  const list=one('.dated',view), d=list.dataset
  const category=d.category||query.get('category')
  const tag=d.tag||query.get('tag')
  if(!d.category&&!d.tag&&(category||tag)){
    const title=category||'# '+tag
    one('.page-lead h1',view).textContent=title
    setHeading(title,title,location.pathname+location.search)
  }
  const entries=posts.filter(p=>
    (!category||p.categories.includes(category)) && (!tag||p.tags.includes(tag)) &&
    (!d.year||p.day.slice(0,4)===d.year) && (!d.month||p.day.slice(5,7)===pad(d.month)))
  const count=12
  const total=Math.ceil(entries.length/count)
  const current=Math.max(1,Math.min(total,parseInt(query.get('page')||d.current,10)||1))
  const arrow=one('.archive-entry svg',list)
  const rows=[]
  let year=''
  for(const p of entries.slice((current-1)*count,current*count)){
    if(year!==p.day.slice(0,4)){
      year=p.day.slice(0,4)
      rows.push(node('h2',year))
    }
    const row=link(p.url,null,'archive-entry')
    const info=node('div')
    info.append(node('h3',p.title),node('small',[p.categories[0],p.meta.progress].filter(Boolean).join('　·　')))
    row.append(node('time',p.day.slice(5).replace('.',' / ')),cover(p),info)
    if(arrow)row.append(arrow.cloneNode(true))
    rows.push(row)
  }
  if(total>1){
    const nav=node('nav',null,'pages')
    const target=new URL(location.href)
    target.pathname=target.pathname.replace(/\/page\/\d+\/$/,'/')
    for(let i=1;i<=total;i++){
      target.searchParams.set('page',i)
      nav.append(i===current?node('span',i,'current'):link(target.pathname+target.search,i))
    }
    rows.push(nav)
  }
  list.replaceChildren(...(rows.length?rows:[node('p','这里暂时没有文章。')]))
}

async function articleBody(post) {
  const {renderMarkdown}=await import('/js/post-markdown.js?v=3')
  const body=node('div',null,'reader-body')
  body.id='article-container'
  // renderMarkdown is the same sanitizer-backed renderer used for editing.
  body.innerHTML=await renderMarkdown(post.body)
  const ids=new Set()
  for(const h of all('h1,h2,h3,h4,h5,h6',body)){
    const label=h.textContent.trim()
    const base=label.replace(/[^\p{L}\p{N}\u3000-\u303f\uff00-\uffef_]+/gu,'-').replace(/^-|-$/g,'')||'heading'
    let id=base,i=1
    while(ids.has(id)||document.getElementById(id)&&!document.getElementById(id).closest('.reader-body'))id=base+'-'+i++
    ids.add(id)
    h.id=id
  }
  return body
}
function studyBook(p){
  return /计算机网络原理|琪露诺|Markdown\s*语法|关于butterfly/i.test(p.title)||p.categories.some(c=>c.includes('学习笔记'))
}
function studySections(post,body){
  const sections=[]
  for(const h of all('h2,h3',body)){
    const text=h.textContent.trim().replace(/^Part \d+：/,'')
    if(!text||text==='写在最后'||(/Markdown/i.test(post.title)&&/^([一二三]级标题|效果：)$/.test(text)))continue
    const entry={id:h.id,label:text,sections:[]}
    if(h.tagName==='H2'||!sections.length)sections.push(entry)
    else sections.at(-1).sections.push(entry)
  }
  return sections
}
function chapters(post,body,chevron){
  const href=id=>post.url+'#'+encodeURIComponent(id)
  const list=node('ol')
  studySections(post,body).forEach(({id,label:text,sections:children},i)=>{
    const row=node('li',null,'w-chapter'),a=link(href(id),text)
    a.prepend(node('span',pad(i+1)))
    row.append(a)
    if(children.length){
      const details=node('details'),summary=node('summary',children.length+' 小节'),items=node('div')
      summary.setAttribute('aria-label',text+'，'+summary.textContent)
      if(chevron)summary.append(chevron.cloneNode(true))
      items.append(...children.map(s=>link(href(s.id),s.label)))
      details.append(summary,items)
      row.append(details)
    }
    list.append(row)
  })
  return list
}
async function library(view,posts,before,signal) {
  const group=one('.w-library',view)
  const books=posts.filter(studyBook)
  const rank=p=>p.title.includes('计算机网络原理')?0:p.title.includes('琪露诺')?1:p.meta.progress==='待续'?3:2
  books.sort((a,b)=>rank(a)-rank(b))
  const old=new Map(all('[data-book]',group).map(el=>[one('.w-binding',el).href,el]))
  const sample=one('.w-binding',group),chevron=one('summary svg',group)
  const cards=await Promise.all(books.map(async (p,i)=>{
    const previous=old.get(new URL(p.url,location.origin).href)
    const prior=before?.get(p.file)
    const book=previous?.cloneNode(true)||node('section',null,'w-book')
    book.dataset.book=''
    if(!previous){
      const binding=sample?.cloneNode(true)||link(p.url,null,'w-binding')
      if(!sample)binding.append(node('img'),node('span'),node('h2'))
      book.append(binding)
    }
    const a=one('.w-binding',book)
    a.href=p.url
    one('span',a).textContent='VOL. '+pad(i+1)+(p.meta.progress?' · '+p.meta.progress:'')
    one('h2',a).textContent=p.title
    if(p.changed||prior?.changed||!previous)cover(p,one('img',a))
    if(!previous||(prior?prior.body!==p.body:p.changed&&p.snapshot.bodyHash!==await digest(p.body))){
      const contents=chapters(p,await articleBody(p),chevron)
      one('ol',book)?.remove()
      if(contents.childElementCount)book.append(contents)
    }
    return book
  }))
  if(!view.isConnected||signal.aborted)return
  group.replaceChildren(...cards)
  one('.w-find input',view).dispatchEvent(new Event('input'))
}
function logs(view,posts) {
  const list=one('.w-log',view),arrow=one('a svg',list)
  const gamePosts=posts.filter(p=>p.title.includes('群星归位之前')||p.categories.some(c=>/游戏|Godot/i.test(c)))
  const project=gamePosts.find(p=>p.title.includes('群星归位之前'))
  const intro=one('.w-night-copy',view)
  const quote=one('blockquote',intro),cta=one('.w-link',intro)
  if(quote&&cta){
    quote.hidden=cta.hidden=!project
    if(project){
      quote.textContent='「'+project.plain.slice(0,80)+'」'
      cta.href=project.url
    }
  }
  list.replaceChildren(one('h2',list),...gamePosts.map(p=>{
    const a=link(p.url),time=node('time',p.day)
    time.dateTime=p.date.slice(0,10)
    a.append(time,node('span',p.title))
    if(arrow)a.append(arrow.cloneNode(true))
    return a
  }))
}
function readerToc(root,body){
  const headings=all('h1,h2,h3',body)
  const head=one('.reader-tool-head>span',root)
  iconText(head,headings.length?'文章目录':'阅读工具')
  one('.reader-toc',root)?.remove()
  if(!headings.length)return
  const toc=node('nav',null,'reader-toc')
  toc.setAttribute('aria-label','本页目录')
  toc.tabIndex=0
  for(const h of headings)toc.append(link('#'+encodeURIComponent(h.id),h.textContent,'reader-depth-'+h.tagName[1]))
  one('.reader-top',root).before(toc)
}
function articleMeta(root,post,{categories,tags}) {
  const {meta,title,day,date,minutes}=post
  const time=one('.reader-meta time',root)
  time.dateTime=date
  time.textContent=day
  const minutesLabel=one('.reader-meta>span:nth-child(2)',root)
  iconText(minutesLabel,'阅读约 '+minutes+' 分钟')
  one('.reader-meta .progress-label',root)?.remove()
  if(meta.progress)minutesLabel.after(node('span',meta.progress,'progress-label'))
  const crumbs=one('.reader-category',root)
  const arrow=one('svg',crumbs)
  crumbs.replaceChildren(link('/archives/','文章'))
  for(const name of post.categories)crumbs.append(arrow?.cloneNode(true)||'›',link(categories.byName.get(name).url,name))
  one('#reader-heading',root).replaceChildren(...title.split(/(?=（)|(?<=：)|(?<=，)/u).map(part=>node('span',part)))
  one('.reader-focus-title',root).textContent=title
  one('.reader-signature>div',root).replaceChildren(...post.tags.map(name=>link(tags.byName.get(name).url,'#'+name)))
  one('.reader-signature>span',root).textContent=meta.author||'Firefly'
  one('.reader-art',root)?.remove()
  if(meta.cover)one('.reader-heading',root).prepend(cover(post,node('img',null,'reader-art')))
  setHeading(title,meta.description||post.plain.slice(0,130),post.url)
  one('meta[property="og:image"]').content=new URL(meta.cover||'/media/wallpaper1-card.webp',location.origin).href
}
function adjacent(root,post,posts){
  const i=posts.indexOf(post)
  const previous=posts[i-1], next=posts[i+1]
  const nav=one('.reader-next',root)||node('nav',null,'reader-next')
  nav.setAttribute('aria-label','前后文章')
  const left=one('.lucide-arrow-left',root), right=one('.lucide-arrow-right',root)
  nav.replaceChildren()
  for(const [p,name,arrow] of [[previous,'上一篇',left],[next,'下一篇',right]]){
    if(!p)continue
    const a=link(p.url),label=node('small',name)
    if(arrow)label.prepend(arrow.cloneNode(true))
    a.append(label,node('span',p.title))
    nav.append(a)
  }
  if(nav.childElementCount)one('.reader-page',root).append(nav)
  else nav.remove()
}
function unavailable(view,text) {
  event('glow:reader-stop')
  const box=node('section',null,'wrap live-post-notice')
  box.append(node('h1',text),link('/archives/','返回文章归档'))
  view.replaceChildren(box)
  setHeading(text,text,location.pathname+location.search)
  event('glow:refresh-nav')
}
async function article(view,catalog,query,before,signal,confirmed) {
  const {posts,local}=catalog
  const shell=one('[data-read-online]',view)
  const row=local.find(item=>pathOf(item.url)===pathOf(location.href))
  const file=row?.file||query.get('post')
  if(!file||(!shell&&!row&&!one('.glow-post[data-reader-path]',view)))return
  const post=posts.find(p=>p.file===file)
  // A local copy may predate a newly shared /read/ URL. Only a confirmed
  // response can say that a post is missing.
  if(!post){
    if(!confirmed)return false
    return unavailable(view,'这篇文章已移除或尚未发布。')
  }
  let root=one('.glow-post',view)
  if(shell)root=one('#online-reader-shell',view).content.firstElementChild.cloneNode(true)
  const prior=before?.get(file)
  const updateBody=shell||(prior?prior.body!==post.body:post.changed&&post.snapshot?.bodyHash!==await digest(post.body))
  const body=updateBody?await articleBody(post):null
  if(!view.isConnected||signal.aborted)return
  if(body) {
    event('glow:reader-stop')
    if(!shell){
      // Reading tools may have moved into the mobile dialog before the
      // request completed. Put them back before starting a new reader.
      one('.reader-aside',root).append(one('.reader-tools',root))
      root.classList.remove('is-ready','reader-pinned')
      one('.reader-resume',root).hidden=true
      one('[data-reader-action=focus]',root).setAttribute('aria-pressed','false')
      one('[data-reader-action=focus] span',root).textContent='专注'
    }else{
      root.dataset.readerPath=post.url
      const demo=one('img[src*="tcp-4-way-handshake"]',body)?'network':post.meta.series==='跨次元补习班'?'lesson':null
      if(demo)root.append(one('[data-online-demo="'+demo+'"]',root).content.cloneNode(true))
    }
    one('#article-container',root).replaceWith(body)
    readerToc(root,body)
  }
  if(prior?prior.hash!==post.hash:post.changed)articleMeta(root,post,catalog)
  adjacent(root,post,posts)
  if(shell)view.replaceChildren(root)
  if(body){
    event('glow:refresh-nav')
    event('glow:reader-start')
    if(location.hash){
      try{ document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView() }catch{}
    }
  }
}

// Avoid loading the Markdown renderer on unrelated pages. Only updated
// study articles need new heading anchors, and only when search is opened.
function searchEntry(p){
  const book=studyBook(p)
  return {
    title:p.title,url:p.url,date:p.day,tags:p.tags,content:p.plain,
    image:p.changed?p.meta.cover:undefined,categories:p.categories,
    study:book?undefined:null,
    loadStudy:book&&p.changed?async()=>{
      if(p.snapshot?.bodyHash===await digest(p.body))return
      if(!p.searchSections)p.searchSections=studySections(p,await articleBody(p))
      return p.searchSections
    }:undefined
  }
}
let searchCatalog
const same=(a,b)=>a?.local===b.local&&a.posts.length===b.posts.length&&a.posts.every((p,i)=>p.hash===b.posts[i].hash)
async function display(state,items,confirmed){
  const {view,query,local,signal,shown}=state
  const data=await catalog(items,local)
  if(signal.aborted||!view.isConnected||same(shown,data))return
  if(!same(searchCatalog,data)){
    if(data.changed||searchCatalog?.changed)event('glow:search-index',data.posts.map(searchEntry))
    searchCatalog=data
  }
  // Compare the fresh response to what is actually displayed. A cached edit
  // may have been reverted to the original Hexo version on another device.
  const dirty=data.changed||shown?.changed
  const before=shown&&new Map(shown.posts.map(p=>[p.file,p]))
  let rendered=true
  if(one('[data-read-online]',view)||dirty&&one('.glow-post',view)){
    if(await article(view,data,query,before,signal,confirmed)===false)return
  } else if(one('.dated',view)&&(dirty||['category','tag','page'].some(key=>query.has(key)))) {
    timeline(view,data.posts,query)
  } else if(dirty&&one('.stories',view)) {
    home(view,data,before)
  } else if(dirty&&one('.all-tags,.all-topics',view)) {
    terms(view,data)
  } else if(dirty&&one('.w-library',view)) {
    await library(view,data.posts,before,signal)
  } else if(dirty&&one('.w-log',view)) {
    logs(view,data.posts)
  } else rendered=false
  if(signal.aborted||!view.isConnected)return
  state.shown=data
  if(confirmed||window.FireflyPublic?.recent?.('posts')!==false)state.reveal()
  if(rendered)event('glow:content')
}
async function update(state) {
  const {view,query,signal}=state
  try {
    // Start both requests together. A verified local copy can be presented
    // without waiting for GitHub, but must never follow a faster response.
    const api=import('/js/content-remote.js?v=8')
    let latest
    const fresh=api.then(({readContent})=>readContent('posts',signal))
      .then(({items})=>latest=items).catch(()=>null)
    const local=await buildIndex()
    if(signal.aborted||!view.isConnected)return
    state.local=local
    if(one('[data-read-online]',view)){
      // A bookmark made before the next Hexo deployment now has a permalink.
      const post=local.find(p=>p.file===query.get('post'))
      if(post)return location.replace(post.url+location.hash)
    }
    await api
    if(signal.aborted||!view.isConnected)return
    const cached=!latest&&window.FireflyPublic?.peek('posts')
    if(cached)await display(state,cached,false)
    const items=await fresh
    if(items&&!signal.aborted)await display(state,items,true)
  } catch {
    // Leave the last working version intact.
  } finally {
    state.reveal()
  }
  if(!signal.aborted&&view.isConnected&&one('[data-read-online]',view)){
    unavailable(view,'暂时无法读取文章，请稍后刷新。')
  }
}
if(location.origin==='https://mas-qx.github.io'){
  let current
  function mount(refresh=false){
    const view=one('#view')
    if(!view||view===current?.view&&!refresh)return
    current?.controller.abort()
    const controller=new AbortController(), signal=controller.signal
    const reveal=()=>{
      clearTimeout(timer)
      if(!signal.aborted&&view.isConnected&&!view.dataset.postsReady)view.dataset.postsReady='true'
    }
    const timer=setTimeout(reveal,800)
    current={view,controller,signal,reveal,query:new URLSearchParams(location.search),
      shown:view===current?.view?current.shown:null}
    update(current)
  }
  document.addEventListener('glow:ready',()=>mount())
  document.addEventListener('glow:published',e=>{if(e.detail==='posts')mount(true)})
  document.addEventListener('glow:leave',()=>current?.controller.abort())
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>mount(),{once:true})
  else mount()
}
