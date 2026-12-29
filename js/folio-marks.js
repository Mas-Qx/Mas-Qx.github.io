// This bookmark belongs to a reader, not the author's editable chapter data.
const memory=new Map()
const entries=chapter=>chapter.pages||[chapter]
const art=item=>item.illustrations?.[0]?.image||''
const length=leaf=>leaf.rows.reduce((sum,r)=>sum+r.row.length,0)
function anchor(section,index,leaves,list){
  const chapter=list[section-1],page=leaves[index-1]
  const offset=page?leaves.slice(0,index-1).reduce((n,p)=>n+(p.num===page.num?length(p):0),0):0
  const heading=page?.item.heading||''
  return {section,title:chapter.title,num:page?.num||0,heading,
    repeated:entries(chapter).filter(p=>(p.heading||'')===heading).length>1,
    picture:page?art(page.item):'',offset}
}

// Reordering sections should not redirect a saved page to a different story.
// Map the first character to its new spread when phone and desktop wraps differ.
export function findBookmark(saved,list,pages){
  if(!saved||!Number.isInteger(saved.num)||saved.num<0||!Number.isInteger(saved.offset)||saved.offset<0)return
  const matches=list.map((ch,i)=>ch.title===saved.title?i+1:0).filter(Boolean)
  const section=matches.length===1?matches[0]:matches.find(s=>s===saved.section)
  if(!section)return
  if(!saved.num)return {section,index:0}
  const items=entries(list[section-1])
  let choices=items.filter(p=>(p.heading||'')===saved.heading)
  if(saved.picture){
    const same=choices.filter(p=>art(p)===saved.picture)
    if(same.length)choices=same
    else if(!choices.length||saved.repeated||choices.length>1)choices=items.filter(p=>art(p)===saved.picture)
  }
  const item=choices.length===1?choices[0]:choices.find(p=>p===items[saved.num-1])
  if(!item)return
  let offset=saved.offset,result
  const leaves=pages(section)
  for(const [i,leaf] of leaves.entries()){
    if(leaf.item!==item)continue
    result={section,index:i+1,leaf}
    offset-=length(leaf)
    if(offset<0)break
  }
  return result
}

function element(tag,name,text){
  const el=document.createElement(tag)
  el.className=name
  if(text)el.textContent=text
  return el
}
function button(name,text,click){
  const el=element('button',name,text)
  el.type='button'
  el.addEventListener('click',click)
  return el
}
function describe(el,label){
  el.title=label
  el.setAttribute('aria-label',label)
}

export function mountBookmarks({root,row,book,image,go}){
  if(!book.onLocation||!window.HTMLDialogElement?.prototype.showModal)return
  const list=row.detail.chapters,key='glow:folio:'+row.id
  const area=root.querySelector('.ff-folio'),extras=root.querySelector('.ab-extras')
  let current,saved,target,timeout
  try{saved=JSON.parse(window.localStorage.getItem(key))}catch{}
  if(memory.has(key))saved=memory.get(key)
  const pin=button('folio-pin','',toggle),counter=button('folio-pages','',open)
  const status=element('span','folio-status')
  status.setAttribute('role','status')
  const resume=button('folio-resume','',jump)
  const picker=button('folio-picker','选页',open)
  const dialog=element('dialog','folio-dialog')
  dialog.setAttribute('aria-label','绘本选页')
  const header=element('div','folio-bar'),tabs=element('div','folio-sections'),grid=element('div','folio-grid')
  const close=button('folio-close','×',()=>dialog.close())
  describe(close,'关闭选页')
  const back=button('folio-return','',jump)
  const mark=button('folio-toggle','',()=>{dialog.close();toggle()})
  const actions=element('div','folio-actions')
  actions.append(mark,back)
  header.append(element('h2','','绘本选页'),close)
  dialog.append(header,tabs,grid,actions)
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  })
  root.querySelector('.ab-volume').append(dialog)
  area.append(pin,counter,status)
  extras.querySelector('[data-b=plain]').before(picker,resume)
  const isSaved=(section,index)=>section===target?.section&&index===target.index
  function refresh(){
    const {section,index,leaves}=current
    target=findBookmark(saved,list,book.pages)
    const active=isSaved(section,index)
    pin.setAttribute('aria-pressed',String(active))
    mark.textContent=active?'移除书签':target?'将书签移到当前页':'收藏当前页'
    describe(pin,mark.textContent)
    counter.hidden=!index
    if(index)describe(counter,'第 '+index+' 页，共 '+leaves.length+' 页，打开选页')
    resume.hidden=back.hidden=!target||active
    if(target){
      const where='第 '+target.section+' 节 · '+(target.index?'第 '+target.index+' 页':'扉页')
      resume.textContent='回到书签'
      describe(resume,'回到书签 · '+where)
      back.textContent='回到书签 · '+where
    }
  }
  function toggle(){
    const {section,index,leaves}=current
    saved=isSaved(section,index)?null:anchor(section,index,leaves,list)
    let temporary=false
    try{
      if(saved)window.localStorage.setItem(key,JSON.stringify(saved))
      else window.localStorage.removeItem(key)
      memory.delete(key)
    }catch{memory.set(key,saved);temporary=true}
    refresh()
    status.textContent=(saved?'已标记第 '+section+' 节 · '+(index?'第 '+index+' 页':'扉页'):'已移除书签')+
      (temporary?'（仅本次有效）':'')
    clearTimeout(timeout)
    timeout=setTimeout(()=>{status.textContent=''},2300)
  }
  function navigate(section,leaf){
    if(dialog.open)dialog.close()
    go(section,leaf?.num||0,leaf?.part||1)
  }
  function jump(){
    if(target)navigate(target.section,target.leaf)
  }
  function show(section){
    const leaves=book.pages(section)
    for(const [i,tab] of Array.from(tabs.children).entries())tab.setAttribute('aria-pressed',String(section===i+1))
    grid.replaceChildren()
    for(const [index,leaf] of [null,...leaves].entries()){
      const card=button('folio-thumb','',()=>navigate(section,leaf))
      const item=leaf?.item||leaves[0]?.item
      const label=index?'第 '+index+' 页':'扉页'
      const caption=leaf?.item.heading||list[section-1].title
      const frame=element('span','folio-mini')
      if(index&&item&&art(item)){
        const img=image(art(item),'')
        img.loading='lazy'
        frame.append(img)
      }else frame.append(element('span','',caption))
      const active=current.section===section&&current.index===index
      if(active)card.setAttribute('aria-current','page')
      const marked=isSaved(section,index)
      if(marked)card.setAttribute('data-marked','')
      describe(card,label+' · '+caption+(marked?' · 已收藏':''))
      card.append(frame,element('span','',label))
      grid.append(card)
    }
    grid.scrollTop=0
    grid.querySelector('[aria-current]')?.scrollIntoView?.({block:'nearest'})
    tabs.children[section-1]?.scrollIntoView?.({block:'nearest',inline:'nearest'})
  }
  function open(){
    if(!current||dialog.open)return
    book.pause()
    tabs.replaceChildren(...list.map((chapter,i)=>button('','第 '+(i+1)+' 节 · '+chapter.title,()=>show(i+1))))
    dialog.showModal()
    show(current.section)
  }
  book.onLocation(spot=>{
    current=spot
    status.textContent=''
    refresh()
    if(dialog.open)show(spot.section)
  })
}
