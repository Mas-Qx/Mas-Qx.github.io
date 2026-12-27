import {serialize,publishContent} from './content-remote.js?v=4'
import {base,createStaging,prepareImage,accept} from './editor-images.js?v=1'
export function mount(){
const $=s=>document.querySelector(s)
const kind=document.body.dataset.kind
const isPost=kind==='posts',isLink=kind==='links'
const root=$('#cm-work'),form=$('#cm-form'),preview=$('#cm-preview'),list=$('#cm-list')
const search=$('#cm-search'),state=$('#cm-status'),group=$('#cm-group'),save=$('#cm-save'),reset=$('#cm-reset')
const modal=$('#pf-auth'),warning=$('#pf-auth [role=alert]')
let saved,items,selected=0,folder=0,dirty=false,renderId=0
let processing=false
const media=createStaging(kind)
const attachments=()=>media.files(items)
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
$('#cm-theme').onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark')
function message(text,error=false){
  state.textContent=text
  state.classList.toggle('pf-error',error)
}
function update(){
  dirty=!equal(items,saved)
  reset.disabled=!dirty
  save.disabled=!dirty||processing
  message(dirty?'有未保存的修改':'当前没有未保存的修改')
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
    img.src=media.preview(src)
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
// Selecting, dropping and pasting all go through the same local-only path.
function localPicker(zone,input,multiple,apply){
  const picker=make('input')
  picker.type='file'
  picker.accept=accept
  picker.multiple=multiple
  picker.hidden=true
  const pick=action(multiple?'插入本地图片':'本地选图',()=>picker.click(),'cm-upload')
  pick.insertAdjacentHTML('afterbegin','<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5-9 10"/></svg>')
  pick.title='选择 JPG、PNG、WebP 或 GIF，发布前只在本页预览'
  const wrap=make('div','cm-picker')
  wrap.append(pick,picker)
  async function add(list){
    if(!list.length||processing||modal.open)return
    if(list.length>(multiple?16:1))return message(multiple?'一次最多选择 16 张图片。':'此处只能选择一张图片。',true)
    const previous=input.value
    const start=input.selectionStart,end=input.selectionEnd
    processing=pick.disabled=save.disabled=true
    zone.setAttribute('aria-busy','true')
    let failure=''
    try{
      const prepared=[]
      for(const file of list){
        message('正在处理图片 '+(prepared.length+1)+' / '+list.length+'…')
        prepared.push(await prepareImage(file))
      }
      if(!zone.isConnected||input.value!==previous||modal.open||$('#admin').hidden)
        throw Error('编辑位置已改变，请重新选择图片。')
      const keep=media.refs(items)
      if(!multiple&&previous.startsWith(base)&&JSON.stringify(items).split(previous).length===2)keep.delete(previous.slice(base.length))
      const urls=media.stage(prepared,keep)
      apply(urls,start,end)
    }catch(e){failure=e.message||'图片处理失败，请重试。'}
    finally{
      processing=pick.disabled=false
      zone.removeAttribute('aria-busy')
      if(root.isConnected){
        update()
        if(failure)message(failure,true)
        else message('已在本机预览，点「一键发布」后图片才会公开。')
      }
    }
  }
  picker.onchange=()=>{const files=Array.from(picker.files);picker.value='';add(files)}
  zone.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();zone.classList.add('cm-drag')}}
  zone.ondragleave=e=>{if(!zone.contains(e.relatedTarget))zone.classList.remove('cm-drag')}
  zone.ondrop=e=>{
    zone.classList.remove('cm-drag')
    if(e.dataTransfer.files.length){e.preventDefault();add([...e.dataTransfer.files])}
  }
  zone.onpaste=e=>{
    const files=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'))
    if(files.length){e.preventDefault();add(files)}
  }
  return wrap
}
function imageField(obj,keyName,label){
  const block=make('div','cm-image-field')
  const show=()=>picture(chosen(),selected,'cm-art')
  const info=make('span','cm-image-status')
  const refresh=()=>{
    block.firstChild.replaceWith(show())
    info.textContent=media.info(obj[keyName])||'支持拖放或粘贴图片'
    info.classList.toggle('pending',Boolean(media.info(obj[keyName])))
  }
  const pick=field(obj,keyName,label,{list:'cm-images',hint:'站内路径或 HTTPS 图片地址',change:refresh})
  const input=pick.querySelector('input')
  const choose=value=>{
    if(obj[keyName]!==value&&keyName==='poster'&&obj.poster_source){
      obj.poster_source=''
      const source=form.querySelector('[name=poster_source]')
      if(source)source.value=''
    }
    obj[keyName]=input.value=value
    input.onchange()
    update()
  }
  const upload=localPicker(block,input,false,urls=>choose(urls[0]))
  const select=make('select')
  select.setAttribute('aria-label','选择已有图片')
  select.add(new Option('已有图片…',''))
  const choices=new Set([...$('#cm-images').options].map(x=>x.value))
  for(const name of media.refs(saved))choices.add(base+name)
  for(const url of choices)select.add(new Option(url.startsWith(base)?'已上传 · '+url.slice(base.length,base.length+10):url.split('/').at(-1),url))
  select.onchange=()=>{
    if(!select.value)return
    choose(select.value)
    select.value=''
  }
  const right=make('div','cm-image-info')
  const tools=make('div','cm-image-tools')
  tools.append(upload,select)
  right.append(pick,tools,info)
  block.append(show(),right)
  refresh()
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
  for(const [name,l,r,example] of [['标题','\n## ','\n','标题'],['加粗','**','**','文字'],['链接','[','](https://)','链接文字'],['图片链接','![','](/img/)','图片说明'],['引用','\n> ','\n','摘录'],['代码','\n~~~\n','\n~~~\n','代码'],['公式','$','$','a+b']]){
    toolbar.append(action(name,()=>{
      const {selectionStart:a,selectionEnd:b}=input
      const text=input.value.slice(a,b)||example
      input.setRangeText(l+text+r,a,b,'end')
      input.focus()
      input.setSelectionRange(a+l.length,a+l.length+text.length)
      input.oninput()
    }))
  }
  toolbar.append(localPicker(body,input,true,(urls,a,b)=>{
    const selected=input.value.slice(a,b).replace(/[\[\]\\\r\n]/g,' ').trim()
    const md=urls.map((url,i)=>'!['+(i===0&&selected?selected:'图片')+']('+url+')').join('\n\n')
    input.setRangeText(md,a,b,'end')
    input.focus()
    input.oninput()
  }))
  body.insertBefore(toolbar,input)
  body.append(make('small','cm-note','可直接粘贴截图或拖入多张图片。静态图会自动优化，动图请控制在 4 MB 以内。'))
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
  if(processing){message('正在处理图片，请稍候。');return false}
  try{serialize(kind,items);media.refs(items);return true}
  catch(e){message(e.message,true);return false}
}
async function peek(){
  if(!preview.hidden){preview.hidden=true;form.hidden=false;$('#cm-peek span').textContent='预览';return}
  if(!check())return
  const id=++renderId,x=chosen()
  const panel=make('div',isPost?'cm-article':'cm-sample')
  try{
    if(isPost){
      if(x.meta.cover)panel.append(picture(x,selected,'cm-art cm-preview-cover'))
      panel.append(make('h2','',x.meta.title),make('small','',label(x)))
      const body=make('div','reader-body')
      const {renderMarkdown}=await import('./post-markdown.js?v=2')
      body.innerHTML=await renderMarkdown(x.body,media.preview)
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
    media.clear()
    items=structuredClone(saved);folder=selected=0;search.value='';renderList();draw()
  }
  $('#cm-peek').onclick=peek
}
function setupPublish(){
  save.onclick=()=>{
    if(!dirty||!check())return
    const count=isLink?items.reduce((n,g)=>n+g.link_list.length,0):items.length
    const removed=isPost?saved.filter(p=>!items.some(a=>p.file===a.file)).length:0
    const images=attachments()
    $('.pf-delta').textContent='本次发布共 '+count+' 项'+(images.length?'，含 '+images.length+' 张本地图片':'')+'。'+(removed?'含删除 '+removed+' 篇文章。':'')
    $('[data-copy]').hidden=Boolean(images.length)
    $('#pf-auth details a').hidden=Boolean(images.length)
    $('#pf-auth details').classList.toggle('with-images',Boolean(images.length))
    warning.textContent=''
    $('#pf-auth textarea').hidden=true
    $('[data-copy]').textContent='复制内容'
    const previousCount=isLink?saved.reduce((n,g)=>n+g.link_list.length,0):saved.length
    $('#pf-auth details').open=false
    $('#pf-publish').textContent='确认发布'
    modal.showModal()
    if(!removed&&count>=previousCount)$('#pf-publish').click()
  }

}
const loading=$('#cm-loading')
function resetSource(data){
  media.clear()
  saved=data.items
  loadDraft(structuredClone(saved))
}
function loadDraft(draft){
  items=draft
  selected=folder=0
  if(isLink)folder=Math.max(0,items.findIndex(g=>g.class_name.endsWith('友情链接')))
  search.value=''
  root.hidden=false
  renderList();draw()
  loading.hidden=true;$('.cm-top').hidden=$('.cm-bottom').hidden=false
}
return {
  dirty:()=>dirty,active:()=>processing||form.contains(document.activeElement)||!preview.hidden,
  attachments,restoreImages:media.restore,imageRefs:()=>media.refs(items),
  original:()=>saved,draft:()=>items,serialize:()=>serialize(kind,items),
  open(data){initActions();setupPublish();resetSource(data)},
  replace:resetSource,loadDraft,
  failure(){loading.textContent='暂时没有可用数据，可在上方重新同步。'},
  publish:(revision,key,options)=>publishContent(kind,items,revision,key,options),
  complete(){
    saved=structuredClone(items)
    media.clear()
    renderList();draw()
    message('已保存到 GitHub，访客页刷新后读取。')
    if(isPost&&chosen()){
      const link=make('a','','阅读这篇文章 ↗')
      link.href='/read/?post='+encodeURIComponent(chosen().file)
      link.target='_blank';link.rel='noopener noreferrer'
      state.append(' ',link)
    }
  },
  dispose(){++renderId;media.clear()}
}
}
