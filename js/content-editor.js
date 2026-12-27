import {readContent,serialize,publishContent} from './content-remote.js?v=1'
const $=s=>document.querySelector(s)
const kind=document.body.dataset.kind
const isPost=kind==='posts',isLink=kind==='links'
const root=$('#cm-work'),form=$('#cm-form'),preview=$('#cm-preview'),list=$('#cm-list')
const search=$('#cm-search'),state=$('#cm-status'),group=$('#cm-group'),save=$('#cm-save'),reset=$('#cm-reset')
const modal=$('#pf-auth'),key=$('#pf-key'),post=$('#pf-publish'),warning=$('#pf-auth [role=alert]')
const live=location.origin==='https://mas-qx.github.io'&&window.top===window
let saved,items,revision,selected=0,folder=0,dirty=false,busy=false,renderId=0
const make=(tag,name,value)=>{
  const node=document.createElement(tag)
  if(name)node.className=name
  if(value!==undefined)node.textContent=value
  return node
}
const action=(label,handler,cls)=>{
  const b=make('button',cls,label)
  b.type='button'
  b.onclick=handler
  return b
}
const row=(...nodes)=>{
  const div=make('div','cm-row')
  div.append(...nodes)
  return div
}
const current=()=>isLink?items[folder].link_list:items
const chosen=()=>current()[selected]
const title=x=>x?.meta?.title||x?.title||x?.name||x?.line||'未命名'
const photo=x=>x?.poster||x?.avatar||x?.meta?.cover
const label=x=>isPost?[x.meta.date.split(/[T ]/)[0],[x.meta.categories].flat(2).join(' · ')].filter(Boolean).join(' · '):
  kind==='anime'?[x.genre,x.year].join(' · '):isLink?x.descr:x.who
const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,19).replace('T',' ')
const tagsOf=s=>s.split(/[,，]/).map(v=>v.trim()).filter(Boolean)
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const setTheme=theme=>{document.documentElement.dataset.theme=theme}
try{setTheme(localStorage.getItem('glow-theme')||(new Date().getHours()>=18||new Date().getHours()<6?'dark':'light'))}catch{setTheme('light')}
$('#cm-theme').onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark')
function message(text,error=false){
  state.textContent=text
  state.classList.toggle('pf-error',error)
}
function update(){
  dirty=!equal(items,saved)
  save.disabled=reset.disabled=!dirty
  message(dirty?'有未保存的修改':'已读取 GitHub 最新内容')
  $('#cm-title').textContent=chosen()?title(chosen()):'编辑分组'
  const count=isLink?items.reduce((n,g)=>n+g.link_list.length,0):items.length
  $('#cm-count').textContent=count+' '+({anime:'部',links:'个',quotes:'条',posts:'篇'})[kind]
  const entry=$('.cm-item[aria-current=true]')
  if(entry&&chosen()){
    entry.querySelector('strong').textContent=title(chosen())
    entry.querySelector('small').textContent=label(chosen())
  }
}
function picture(x,n,cls){
  const slot=make('span',cls)
  const src=photo(x)
  slot.textContent=isLink?Array.from(title(x))[0]:String(n+1).padStart(2,'0')
  if(src&&window.GlowContent.url(src)){
    const img=new Image()
    img.alt=''
    img.referrerPolicy='no-referrer'
    img.loading='lazy'
    img.onerror=()=>img.remove()
    img.src=src
    slot.append(img)
  }
  return slot
}
function renderList(){
  const q=search.value.trim().toLowerCase()
  list.replaceChildren()
  if(group){
    group.replaceChildren(...items.map((g,i)=>new Option(g.class_name+' ('+g.link_list.length+')',i)))
    group.value=String(folder)
  }
  for(const [i,x] of current().entries()){
    if(q&&![title(x),label(x),x.link,x.quote,x.meta?.tags,x.body].join(' ').toLowerCase().includes(q))continue
    const b=action('',()=>{selected=i;openEntry()},'cm-item')
    b.setAttribute('aria-current',i===selected)
    const copy=make('span','cm-label')
    copy.append(make('strong','',title(x)),make('small','',label(x)))
    b.append(picture(x,i,'cm-thumb'),copy)
    list.append(b)
  }
  if(!list.children.length)list.append(make('p','cm-empty',q?'没有匹配的内容':'这个分组还没有友链。'))
}
function field(obj,keyName,label,opts={}){
  const labelEl=make('label','cm-field')
  const input=make(opts.lines?'textarea':'input')
  input.name=keyName
  if(opts.lines)input.rows=opts.lines
  else input.type=opts.type||'text'
  if(opts.max)input.maxLength=opts.max
  if(opts.list)input.setAttribute('list',opts.list)
  input.value=opts.value??obj[keyName]??''
  input.placeholder=opts.hint||''
  if(opts.readonly)input.readOnly=true
  input.autocomplete='off'
  input.oninput=()=>{
    obj[keyName]=opts.convert?opts.convert(input.value):opts.type==='number'?Number(input.value):input.value
    if(keyName==='name'||keyName==='title')input.setCustomValidity('')
    update()
  }
  input.onchange=()=>{
    if(opts.change)opts.change(input)
    if(keyName!=='body')renderList()
  }
  labelEl.append(make('span','',label),input)
  return labelEl
}
function imageField(obj,keyName,label){
  const block=make('div','cm-image-field')
  const show=()=>picture(chosen(),selected,'cm-art')
  const pick=field(obj,keyName,label,{list:'cm-images',hint:'站内图片路径或 HTTPS 图片地址',change:()=>block.firstChild.replaceWith(show())})
  const select=make('select')
  select.setAttribute('aria-label','选择已有图片')
  select.add(new Option('从已有图片中选择…',''))
  for(const option of $('#cm-images').options)select.add(new Option(option.value.split('/').at(-1),option.value))
  select.onchange=()=>{
    if(!select.value)return
    const input=pick.querySelector('input')
    obj[keyName]=input.value=select.value
    input.onchange()
    update()
    select.value=''
  }
  const right=make('div','cm-image-info')
  right.append(pick,select)
  block.append(show(),right)
  return block
}
function optionList(terms){
  $('#cm-options').replaceChildren(...[...new Set(terms.filter(Boolean))].map(t=>new Option(t,t)))
}
function animeFields(x){
  optionList(items.map(s=>s.genre))
  form.append(imageField(x,'poster','海报'),field(x,'title','番剧名称',{max:140}),
    row(field(x,'genre','题材',{max:30,list:'cm-options'}),field(x,'year','首播年份',{type:'number'}),field(x,'tone','主题色',{type:'color'})),
    field(x,'quote','摘句或短评',{lines:4,max:2000}),field(x,'poster_source','封面出处（选填）',{type:'url',hint:'https://…'}),
    make('p','cm-note','改名或换海报不会改变番剧编号。访客的评分和观看进度仍保留在各自的浏览器。'))
}
function linkFields(x){
  const g=items[folder]
  const settings=make('details','cm-settings')
  settings.open=!x
  settings.append(make('summary','','分组设置'),field(g,'class_name','分组名称',{max:80}),
    field(g,'class_desc','分组简介',{max:1000}),action('删除空分组',()=>{
      if(g.link_list.length||items.length<2)return message('请先移走组内的友链，并至少保留一个分组。',true)
      if(confirm('删除「'+g.class_name+'」分组？')){items.splice(folder,1);folder=0;selected=0;openEntry()}
    },'cm-danger'))
  if(x){
    const dest=make('label','cm-field')
    const select=make('select')
    select.name='destination'
    items.forEach((g,i)=>select.add(new Option(g.class_name,i)))
    select.value=folder
    select.onchange=()=>{
      const [item]=current().splice(selected,1)
      folder=Number(select.value)
      selected=current().push(item)-1
      search.value=''
      openEntry()
    }
    dest.append(make('span','','所在分组'),select)
    form.append(imageField(x,'avatar','头像（选填）'),row(field(x,'name','名称',{max:90}),dest),
      field(x,'link','网站地址',{type:'url',hint:'https://…'}),field(x,'descr','一句话介绍',{lines:3,max:600}))
  }
  form.append(settings)
}
function postFields(x){
  const m=x.meta
  const isNew=!saved.some(p=>p.file===x.file)
  optionList(items.flatMap(p=>[p.meta.categories].flat(2)))
  const details=make('details','cm-settings')
  details.open=isNew
  const file=field(x,'file',isNew?'文件名（保留 .md）':'原文件名（保留原链接）',{readonly:!isNew,max:180})
  const cats=field(m,'categories','分类 · 保留原名',{list:'cm-options',value:[m.categories].flat(2).join(' / '),convert:v=>{
    const names=v.split('/').map(s=>s.trim()).filter(Boolean)
    return names.length===1?names[0]:names
  }})
  const date=field(m,'date','发布时间 · 北京时间',{hint:'2026-12-27 14:30:00'})
  details.append(make('summary','','文章信息与封面'),field(m,'description','文章摘要',{lines:2,max:3000}),
    imageField(m,'cover','封面（选填）'),row(cats,field(m,'tags','标签 · 逗号分隔',{value:m.tags.join('，'),convert:tagsOf})),
    row(field(m,'progress','写作进度',{max:120,hint:'例如 连载中'}),field(m,'sticky','置顶权重',{type:'number',value:m.sticky??0})),
    row(date,file))
  const body=field(x,'body','正文 · Markdown',{lines:17,hint:'在这里写下你的故事…'})
  const toolbar=make('div','cm-md-tools')
  const input=body.querySelector('textarea')
  input.spellcheck=false
  for(const [name,l,r,example] of [['标题','\n## ','\n','标题'],['加粗','**','**','文字'],['链接','[','](https://)','链接文字'],['图片','![','](/img/)','图片说明'],['引用','\n> ','\n','摘录'],['代码','\n~~~\n','\n~~~\n','代码'],['公式','$','$','a+b']]){
    toolbar.append(action(name,()=>{
      const {selectionStart:a,selectionEnd:b}=input
      const text=input.value.slice(a,b)||example
      input.setRangeText(l+text+r,a,b,'end')
      input.focus()
      input.setSelectionRange(a+l.length,a+l.length+text.length)
      input.oninput()
    }))
  }
  body.insertBefore(toolbar,input)
  form.append(field(m,'title','文章标题',{max:250}),details,body,
    make('p','cm-note','发布后正文和历史版本都会公开。未发布的修改只在此页面保留。新文章会先提供在线阅读链接，下次 Hexo 发布后生成正式地址。'))
}
function draw(){
  ++renderId
  preview.hidden=true
  form.hidden=false
  $('#cm-peek span').textContent='预览'
  const x=chosen()
  form.replaceChildren()
  $('#cm-del').disabled=!x||(!isLink&&items.length===1)
  $('#cm-peek').disabled=!x
  if(!isPost){
    $('#cm-up').disabled=selected===0||!x
    $('#cm-down').disabled=selected>=current().length-1
  }
  if(isLink)linkFields(x)
  else if(kind==='anime')animeFields(x)
  else if(isPost)postFields(x)
  else form.append(field(x,'line','语录正文',{lines:5,max:240}),field(x,'who','出处或作者（选填）',{max:100}),quoteCard(x))
  if(kind==='quotes')form.oninput=()=>form.lastChild.replaceWith(quoteCard(x))
  update()
}
function quoteCard(x){
  const tile=make('blockquote','cm-quote')
  tile.append(make('p','','「 '+x.line+' 」'),make('small','',x.who?'—— '+x.who:''))
  return tile
}
function openEntry(){
  renderList()
  draw()
  root.classList.add('cm-detail')
  if(matchMedia('(max-width: 760px)').matches)window.scrollTo(0,0)
  else $('.cm-item[aria-current=true]')?.scrollIntoView({block:'nearest'})
}
function check(){
  try{serialize(kind,items);return true}
  catch(e){message(e.message,true);return false}
}
async function peek(){
  if(!preview.hidden){preview.hidden=true;form.hidden=false;$('#cm-peek span').textContent='预览';return}
  if(!check())return
  const id=++renderId,x=chosen()
  const panel=make('div',isPost?'cm-article':'cm-sample')
  try{
    if(isPost){
      panel.append(make('h2','',x.meta.title),make('small','',label(x)))
      const body=make('div','reader-body')
      const {renderMarkdown}=await import('./post-markdown.js?v=1')
      body.innerHTML=await renderMarkdown(x.body)
      panel.append(body)
    }else if(kind==='quotes')panel.append(quoteCard(x))
    else{
      const copy=make('div')
      copy.append(make('h2','',title(x)),make('small','',label(x)),make('p','',x.quote||x.link||''))
      panel.append(picture(x,selected,'cm-art'),copy)
    }
    if(id!==renderId)return
    preview.replaceChildren(panel)
    preview.hidden=false;form.hidden=true
    $('#cm-peek span').textContent='继续编辑'
    $('.cm-panel').scrollIntoView({block:'start'})
  }catch(e){message('预览失败，请检查格式或网络。',true)}
}
function createEntry(){
  const now=today()
  const data={
    anime:()=>({id:'anime-'+crypto.randomUUID().slice(0,12),title:'',genre:'',year:Number(now.slice(0,4)),tone:'#754789',poster:'',poster_source:'',quote:''}),
    quotes:()=>({line:'',who:''}),
    links:()=>({name:'',link:'',descr:'',avatar:''}),
    posts:()=>({file:'post-'+now.slice(0,10)+'-'+crypto.randomUUID().slice(0,6)+'.md',meta:{title:'',date:now,cover:'',categories:[],tags:[],description:''},body:''})
  }[kind]()
  if(isPost){items.unshift(data);selected=0}
  else selected=current().push(data)-1
  search.value=''
  openEntry()
  form.querySelector('[name=title],[name=line],[name=name]')?.focus()
}
function move(dir){
  const l=current()
  l.splice(selected+dir,0,...l.splice(selected,1))
  selected+=dir;openEntry()
}
function initActions(){
  search.oninput=renderList
  if(group){
    group.onchange=()=>{folder=Number(group.value);search.value='';selected=0;renderList();draw()}
    $('#cm-group-add').onclick=()=>{
      items.push({class_name:'新分组 '+(items.length+1),class_desc:'',link_list:[]})
      folder=items.length-1;selected=0;openEntry()
      form.querySelector('[name=class_name]').select()
    }
  }
  if(!isPost){$('#cm-up').onclick=()=>move(-1);$('#cm-down').onclick=()=>move(1)}
  $('#cm-add').onclick=createEntry
  $('#cm-back').onclick=()=>{root.classList.remove('cm-detail');renderList()}
  $('#cm-del').onclick=()=>{
    if(!confirm('删除「'+title(chosen()).slice(0,50)+'」？保存发布后生效。'))return
    current().splice(selected,1)
    selected=Math.max(0,Math.min(selected,current().length-1))
    openEntry()
  }
  reset.onclick=()=>{
    if(!confirm('放弃本栏目所有未保存的修改？'))return
    items=structuredClone(saved);folder=selected=0;search.value='';renderList();draw()
  }
  $('#cm-peek').onclick=peek
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
}
function setupPublish(){
  save.onclick=()=>{
    if(!dirty||busy||!check())return
    const count=isLink?items.reduce((n,g)=>n+g.link_list.length,0):items.length
    const removed=isPost?saved.filter(p=>!items.some(a=>p.file===a.file)).length:0
    $('.pf-delta').textContent='将提交本栏目的全部修改，共 '+count+' 项。'+(removed?'含删除 '+removed+' 篇文章。':'')
    warning.textContent=key.value=''
    $('#pf-auth textarea').hidden=true
    $('[data-copy]').textContent='复制内容'
    modal.showModal()
  }
  if(!live){key.disabled=post.disabled=true;key.placeholder='仅正式域名可直接提交'}
  $('[data-copy]').onclick=async()=>{
    const value=serialize(kind,items)
    try{await navigator.clipboard.writeText(value);$('[data-copy]').textContent='已复制'}
    catch{const txt=$('#pf-auth textarea');txt.hidden=false;txt.value=value;txt.select()}
  }
  modal.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!busy)modal.close()})
  modal.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
  modal.onclose=()=>{key.value=''}
  window.addEventListener('pagehide',()=>{key.value=''})
  post.onclick=async()=>{
    if(busy||!dirty||!live)return
    if(!key.value.trim()){warning.textContent='请输入令牌，或选择在 GitHub 网页确认。';key.focus();return}
    busy=true
    modal.querySelectorAll('input,button').forEach(b=>b.disabled=true)
    const caption=post.innerHTML
    post.textContent='正在发布…'
    warning.textContent=''
    try{
      const request=publishContent(kind,items,revision,key.value.trim())
      key.value=''
      revision=await request
      saved=structuredClone(items)
      modal.close()
      renderList();draw()
      message('已保存到 GitHub，访客页刷新后读取。')
      if(isPost&&chosen()){
        const link=make('a','','阅读这篇文章 ↗')
        link.href='/read/?post='+encodeURIComponent(chosen().file)
        link.target='_blank';link.rel='noopener noreferrer'
        state.append(' ',link)
      }
    }catch(e){warning.textContent=e.message}
    finally{
      busy=false;post.innerHTML=caption
      modal.querySelectorAll('input,button').forEach(b=>b.disabled=false)
    }
  }
}
async function start(){
  const loading=$('#cm-loading')
  if(window.top!==window){loading.textContent='请在独立页面打开编辑器。';return}
  try{
    const result=await readContent(kind,undefined,true)
    saved=result.items;items=structuredClone(saved);revision=result.revision
    if(isLink)folder=Math.max(0,items.findIndex(g=>g.class_name.endsWith('友情链接')))
    initActions();setupPublish()
    root.hidden=false
    renderList();draw()
    loading.hidden=true;$('.cm-top').hidden=$('.cm-bottom').hidden=false
  }catch(e){
    console.warn('无法打开编辑器',e.message)
    root.hidden=true
    loading.replaceChildren('未能读取 GitHub 的最新内容。请检查网络或稍后再试。',action('重新读取',()=>location.reload()))
  }
}
start()
