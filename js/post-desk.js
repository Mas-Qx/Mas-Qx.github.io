// The textarea remains the only editable document. Live rendering and all
// commands use the same input / image paths as the regular article form.
const tools={
  h2:['标题','## ','','小标题'],
  bold:['加粗','**','**','文字','B'],
  italic:['斜体','*','*','文字','I'],
  link:['链接','[','](https://)','链接文字','K'],
  quote:['引用','> ','','摘录'],
  code:['代码块','~~~\n','\n~~~','代码'],
  formula:['公式','$','$','a+b'],
  inline:['行内代码','\x60','\x60','代码'],
  h3:['三级标题','### ','','小标题'],
  list:['无序列表','- ','','列表项'],
  number:['有序列表','1. ','','列表项'],
  table:['表格','| ',' | 说明 |\n| --- | --- |\n| 内容 | 内容 |','标题'],
  display:['独立公式','$$\n','\n$$','a+b'],
  image:['图片链接','![','](/img/)','图片说明']
}
const block=new Set(['h2','h3','quote','code','list','number','table','display'])
function applyFormat(input,key){
  const [,left,right,sample]=tools[key]
  const {value,selectionStart:start,selectionEnd:end}=input
  let text=value.slice(start,end)||sample
  let before=left,after=right
  if(['quote','list','number'].includes(key)){
    let n=1
    text=text.replace(/\n(?=.)/g,()=>'\n'+(key==='number'?++n+'. ':left))
  }
  if(block.has(key)){
    if(start&&value[start-1]!=='\n')before='\n'+before
    if(value[end]!=='\n')after+='\n'
  }
  input.focus({preventScroll:true})
  const a=start+before.length,b=a+text.length
  // Keep the selection so another click on bold/italic toggles it off.
  const boldOnly=key==='italic'&&value.slice(0,start).endsWith('**')&&!value.slice(0,start).endsWith('***')
  if(left===right&&!boldOnly&&end>start&&value.slice(0,start).endsWith(left)&&value.slice(end).startsWith(right)){
    input.setRangeText(text,start-left.length,end+right.length,'end')
    input.setSelectionRange(start-left.length,end-left.length)
  }else{
    input.setRangeText(before+text+after,start,end,'end')
    if(key==='link'&&start!==end)input.setSelectionRange(b+2,b+10)
    else input.setSelectionRange(a,b)
  }
  input.dispatchEvent(new window.Event('input',{bubbles:true}))
}

// Scan source offsets without assigning IDs to the author's document.
// Code samples often include shell comments that look like headings.
function outline(text){
  const result=[]
  let fence,offset=0
  for(const line of text.split('\n')){
    const marker=/^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line)
    if(fence){
      if(marker&&marker[1][0]===fence[0]&&marker[1].length>=fence.length&&!marker[2].trim())fence=null
    }else if(marker)fence=marker[1]
    else{
      const h=/^ {0,3}(#{1,6})\s+(.+?)\s*$/.exec(line)
      if(h)result.push({depth:h[1].length,title:h[2].replace(/\s+#+$/,''),offset})
    }
    offset+=line.length+1
  }
  return result
}

export function mountPostDesk(root,input,upload,previewImage){
  const node=(tag,cls,text)=>{
    const el=document.createElement(tag)
    if(cls)el.className=cls
    if(text!=null)el.textContent=text
    return el
  }
  function button(label,fn,cls){
    const b=node('button',cls,label)
    b.type='button'
    b.onclick=fn
    return b
  }
  const header=node('div','pd-head')
  const stats=node('span','pd-stats')
  const caption=node('label','pd-label','正文')
  caption.htmlFor=input.id='pd-markdown'
  input.spellcheck=false
  const modes=node('div','pd-modes')
  modes.setAttribute('role','group')
  modes.setAttribute('aria-label','正文视图')
  for(const [key,text] of [['write','写作'],['split','分栏'],['preview','预览']]){
    const b=button(text,()=>setMode(key))
    b.dataset.mode=key
    modes.append(b)
  }
  const contents=node('select','pd-outline')
  contents.setAttribute('aria-label','跳到文章标题')
  const focus=button('专注',()=>focusDesk(!root.hasAttribute('data-focus')),'pd-focus')
  focus.setAttribute('aria-pressed','false')
  header.append(caption,stats,contents,modes,focus)
  const surface=node('div','pd-surface')
  const source=node('div','pd-source cm-field')
  const toolbar=node('div','cm-md-tools')
  const more=node('select','pd-more')
  more.setAttribute('aria-label','更多格式')
  more.add(new Option('更多',''))
  for(const [key,[label,,,,hotkey]] of Object.entries(tools)){
    if(['h2','bold','italic','link','quote'].includes(key)){
      const b=button(key==='bold'?'B':key==='italic'?'I':label,()=>applyFormat(input,key))
      b.dataset.format=key
      b.setAttribute('aria-label',label)
      b.title=label
      if(hotkey){
        b.title+=' (Ctrl / ⌘ + '+hotkey+')'
        b.setAttribute('aria-keyshortcuts','Control+'+hotkey+' Meta+'+hotkey)
      }
      toolbar.append(b)
    }else more.add(new Option(label,key))
  }
  more.onchange=()=>{
    if(more.value)applyFormat(input,more.value)
    more.value=''
  }
  toolbar.append(more,upload)
  const textArea=node('div','pd-pad')
  const mirror=node('div','pd-measure')
  mirror.setAttribute('aria-hidden','true')
  textArea.append(input,mirror)
  source.append(toolbar,textArea)
  const preview=node('section','pd-preview cm-article')
  preview.setAttribute('aria-label','正文实时预览')
  const previewHead=node('div','pd-preview-head')
  const status=node('span','','实时预览')
  const sync=button('同步滚动',()=>{
    sync.setAttribute('aria-pressed',String(sync.getAttribute('aria-pressed')!=='true'))
    follow()
  })
  sync.setAttribute('aria-pressed','true')
  sync.title='让预览跟随正文滚动'
  previewHead.append(status,sync)
  const paper=node('div','reader-body')
  paper.tabIndex=0
  preview.append(previewHead,paper)
  surface.append(source,preview)
  root.append(header,surface,node('small','cm-note','可粘贴截图、拖入多张图片。选中文字后可用 Ctrl / ⌘ + B、I、K 加粗、倾斜或插入链接。'))

  let headings=[],timer,version=0,closed=false,scrollBefore=0,jumpTo,jumpScroll,previewAt
  function summarize(){
    const text=input.value
    const plain=text.replace(/\]\([^\n)]*\)/g,']').replace(/<[^<>\n]*>/g,'')
    const words=plain.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|\w+/gu)?.length||0
    stats.textContent=words.toLocaleString('zh-CN')+' 字 · 约 '+Math.ceil(words/350)+' 分钟'
    const next=outline(text)
    const unchanged=contents.length&&headings.length===next.length&&next.every((h,i)=>
      headings[i].title===h.title&&headings[i].depth===h.depth)
    headings=next
    if(unchanged)return
    contents.replaceChildren(new Option('目录 '+headings.length,''))
    contents.disabled=!headings.length
    headings.forEach((h,i)=>contents.add(new Option('　'.repeat(Math.max(0,h.depth-2))+h.title.slice(0,90),i)))
  }
  function follow(){
    if(root.dataset.mode!=='split'||sync.getAttribute('aria-pressed')!=='true')return
    const range=input.scrollHeight-input.clientHeight
    if(range>0)paper.scrollTop=input.scrollTop/range*(paper.scrollHeight-paper.clientHeight)
  }
  const fraction=el=>el.scrollTop/Math.max(1,el.scrollHeight-el.clientHeight)
  function locate(i){
    const h=paper.querySelectorAll('h1,h2,h3,h4,h5,h6')[i]
    if(h)paper.scrollTop+=h.getBoundingClientRect().top-paper.getBoundingClientRect().top-16
  }
  contents.onchange=()=>{
    if(contents.value==='')return
    const i=Number(contents.value),start=headings[i].offset
    contents.value=''
    if(!source.hidden){
      // Measure wrapped source lines rather than jumping to the character percentage.
      mirror.textContent=input.value.slice(0,start)+'\u200b'
      input.focus({preventScroll:true})
      input.setSelectionRange(start,start)
      input.scrollTop=Math.max(0,mirror.scrollHeight-78)
      jumpScroll=input.scrollTop
      mirror.textContent=''
    }
    if(!preview.hidden){
      if(preview.hasAttribute('aria-busy'))jumpTo=i
      else locate(i)
    }
  }
  input.addEventListener('scroll',()=>{
    if(input.scrollTop!==jumpScroll)follow()
    jumpScroll=null
  },{passive:true})
  input.addEventListener('keydown',e=>{
    if(e.isComposing||e.defaultPrevented||(!e.ctrlKey&&!e.metaKey)||e.altKey||e.shiftKey)return
    const command={b:'bold',i:'italic',k:'link'}[e.key.toLowerCase()]
    if(command){e.preventDefault();applyFormat(input,command)}
  })

  async function refresh(id){
    if(closed||id!==version||!root.isConnected||preview.hidden)return
    const text=input.value
    try{
      const {renderMarkdown}=await import('./post-markdown.js?v=3')
      if(closed||id!==version)return
      const html=await renderMarkdown(text,previewImage)
      if(closed||id!==version||!root.isConnected)return
      paper.innerHTML=html
      for(const a of paper.querySelectorAll('a[href]')){
        a.target='_blank'
        a.rel='noopener noreferrer'
      }
      if(!text.trim())paper.append(node('p','pd-empty','写下第一行，看看排版效果。'))
      status.textContent='实时预览'
      if(jumpTo!=null)locate(jumpTo)
      else if(previewAt!=null)paper.scrollTop=previewAt*(paper.scrollHeight-paper.clientHeight)
      else follow()
    }catch{
      if(closed||id!==version)return
      status.textContent='预览暂不可用'
      paper.replaceChildren(button('重新加载预览',()=>queue(0),'pd-retry'))
    }finally{
      if(id===version){preview.removeAttribute('aria-busy');jumpTo=null;previewAt=null}
    }
  }
  function queue(delay){
    const id=++version
    clearTimeout(timer)
    if(preview.hidden){preview.removeAttribute('aria-busy');return}
    preview.setAttribute('aria-busy','true')
    timer=setTimeout(()=>refresh(id),delay)
  }
  const priorInput=input.oninput
  input.oninput=e=>{
    priorInput.call(input,e)
    jumpTo=null
    summarize()
    queue(e?.isComposing||input.value.length>20000?550:280)
  }

  function setMode(mode){
    if(root.dataset.mode===mode)return
    const sourceAt=source.hidden&&!preview.hasAttribute('aria-busy')?fraction(paper):null
    previewAt=mode==='preview'?fraction(input):null
    root.dataset.mode=mode
    source.hidden=mode==='preview'
    preview.hidden=mode==='write'
    if(sourceAt!=null&&!source.hidden)input.scrollTop=sourceAt*(input.scrollHeight-input.clientHeight)
    sync.hidden=mode!=='split'
    for(const tab of modes.children)tab.setAttribute('aria-pressed',String(tab.dataset.mode===mode))
    queue(0)
  }
  const wide=window.matchMedia?.('(min-width:1120px)')
  function adapt(){
    const tab=modes.querySelector('[data-mode=split]')
    tab.hidden=!wide?.matches
    if(!root.dataset.mode||root.dataset.mode==='split'&&tab.hidden)setMode(tab.hidden?'write':'split')
  }
  function focusDesk(active){
    if(active)scrollBefore=window.scrollY
    root.toggleAttribute('data-focus',active)
    focus.setAttribute('aria-pressed',String(active))
    focus.textContent=active?'退出专注':'专注'
    if(active){
      window.scrollTo(0,0)
      if(!source.hidden)input.focus({preventScroll:true})
    }else window.scrollTo(0,scrollBefore)
  }
  function escape(e){
    if(e.key==='Escape'&&!e.isComposing&&!e.defaultPrevented&&root.hasAttribute('data-focus')&&
      !document.querySelector('dialog[open]')&&!root.closest('[hidden]'))focusDesk(false)
  }
  wide?.addEventListener?.('change',adapt)
  document.addEventListener('keydown',escape)
  summarize()
  adapt()
  return ()=>{
    closed=true
    clearTimeout(timer)
    wide?.removeEventListener?.('change',adapt)
    document.removeEventListener('keydown',escape)
  }
}
