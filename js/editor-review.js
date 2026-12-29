// Read only. In-progress drafts may be missing required fields, so the review
// never calls the publishing serializer, renderer, or image loader.
const labels={
  about:'关于我',posts:'文章',anime:'作品',links:'友链分组',quotes:'语录',topics:'话题',
  name:'名称',bio:'自我介绍',tagline:'个性签名',signature:'副签名',text:'内容',label:'链接文字',url:'链接地址',
  line:'语录正文',who:'出处或作者',class_name:'分组名',class_desc:'分组介绍',link_list:'友链',
  link:'网址',avatar:'头像',descr:'介绍',siteshot:'网站截图',file:'文件名',cover:'封面',
  description:'摘要',tags:'标签',categories:'分类',sticky:'置顶顺序',series:'系列',progress:'进度',
  title:'标题',body:'正文',date:'日期',genre:'题材',year:'年份',poster:'海报',poster_source:'海报来源',
  tone:'主题色',quote:'摘句',headline:'详情标题',eyebrow:'顶标',subtitle:'副标题',summary:'感想',
  status:'状态',rating:'评分',article:'相关文章',heroes:'主视觉',characters:'角色',notes:'手记',
  album:'相册',timeline:'时间轴',chapters:'章节',pages:'内页',illustrations:'插画',location:'地点',
  caption:'图片说明',image:'图片',cutout:'透明立绘',heading:'手记标题',spoiler:'剧透内容',
  alternate:'第二张立绘',role:'身份',alias:'别名',note:'角色手记'
}
const identity={posts:'file',anime:'id',links:'class_name',link_list:'link',quotes:'line',topics:'name',
  characters:'name',notes:'title',timeline:'title',chapters:'title',pages:'heading',album:'image',
  heroes:'image',illustrations:'image'}
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const list=v=>Array.isArray(v)?v:[]
const path=(...parts)=>parts.filter(Boolean).join(' / ')
function title(type,item,index){
  const label=item?.meta?.title||item?.title||item?.name||item?.class_name||item?.heading||item?.line||item?.caption
  const short=label&&String(label).trim().replace(/\s+/g,' ')
  const name=short?(short.length>52?short.slice(0,52)+'…':short):''
  const number=type==='chapters'?'第 '+(index+1)+' 节':type==='pages'?'第 '+(index+1)+' 页':
    labels[type]+(name&&!['illustrations','album','heroes'].includes(type)?'':' '+(index+1))
  return name?number+' · '+name:number
}

// Match identical rows before names, as multiple spreads can share one title.
// Inserting a row must not mark every subsequent item as reordered.
function pairs(type,oldRows,newRows){
  const free=new Set(oldRows.keys())
  const rows=newRows.map((after,j)=>({after,j}))
  function match(key){
    const bins=new Map()
    for(const i of free){
      const k=key(oldRows[i])
      if(!k)continue
      if(!bins.has(k))bins.set(k,[])
      bins.get(k).push(i)
    }
    for(const row of rows){
      if(row.i!==undefined)continue
      const i=bins.get(key(row.after))?.shift()
      if(i===undefined)continue
      free.delete(i)
      row.i=i
      row.before=oldRows[i]
    }
  }
  if(type==='anime'||type==='posts')match(item=>item?.[identity[type]])
  else{
    match(item=>JSON.stringify(item))
    match(item=>item?.[identity[type]])
    match(()=>true)
  }
  const kept=rows.filter(r=>r.i!==undefined)
  const order=kept.map(r=>r.i).sort((a,b)=>a-b)
  kept.forEach((r,i)=>{r.moved=order[i]!==r.i&&r.i!==r.j})
  for(const i of free)rows.push({before:oldRows[i],i})
  for(const row of rows){
    row.title=title(type,row.after??row.before,row.j??row.i)
    row.state=row.j===undefined?'删除':row.i===undefined?'新增':row.moved?'调序':'修改'
  }
  return rows
}

// A chapter with no pages array is a single authored spread in the old format.
function chapter(item){
  if(!item||Array.isArray(item.pages))return item
  const {title,location,...page}=item
  return {title,location,pages:[page]}
}
function changes(type,pair){
  const fields=[]
  const push=(name,old,next)=>fields.push({name,old,next})
  function entry(key,row,prefix){
    if(row.moved)push(path(prefix,'顺序'),'第 '+(row.i+1)+' 位','第 '+(row.j+1)+' 位')
    const normalize=key==='chapters'?chapter:v=>v
    const start=fields.length
    compare(normalize(row.before),normalize(row.after),prefix,key)
    if(start===fields.length&&['新增','删除'].includes(row.state))
      push(prefix||row.title,row.before?'空白项':undefined,row.after?'空白项':undefined)
  }
  function compare(before,after,prefix,type){
    if(before===after)return
    if(!object(before)&&!object(after)){
      if(JSON.stringify(before)!==JSON.stringify(after))push(prefix,before,after)
      return
    }
    for(const key of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){
      const a=before?.[key],b=after?.[key]
      if(a===b)continue
      const label=type==='about'&&key==='name'?'昵称':type==='topics'&&key==='name'?'话题名称':
        type==='characters'&&key==='tagline'?'角色介绍':type==='chapters'&&key==='title'?'节名':
        key==='meta'||key==='detail'?'':Object.hasOwn(labels,key)?labels[key]:key
      if(Object.hasOwn(identity,key)&&(Array.isArray(a)||Array.isArray(b))){
        const from=list(a),to=list(b)
        if(from.length!==to.length)push(path(prefix,label+'数量'),from.length,to.length)
        for(const row of pairs(key,from,to)){
          const action=['新增','删除'].includes(row.state)?row.state+' ':''
          entry(key,row,path(prefix,action+row.title))
        }
      }else compare(a,b,path(prefix,label),key)
    }
  }
  entry(type,pair,'')
  return fields
}
function groups(kind,before,after){
  const rows=kind==='about'
    ? [{title:'基本资料',state:'修改',before:{...before,topics:undefined},after:{...after,topics:undefined}},
       ...pairs('topics',list(before?.topics),list(after?.topics))]
    : pairs(kind,list(before),list(after))
  return rows.map((row,i)=>({...row,fields:changes(kind==='about'&&i?'topics':kind,row)})).filter(row=>row.fields.length)
}

function make(tag,cls,text){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text!==undefined)el.textContent=text
  return el
}
function display(value){
  if(value===undefined||value===null)return '未设置'
  if(value==='')return '留空'
  if(typeof value==='boolean')return value?'是':'否'
  if(Array.isArray(value))return value.length?value.map(display).join(' / '):'无'
  return String(value)
}
function field({name,old,next},stale){
  const block=make('section','er-field')
  const head=make('div','er-label')
  head.append(make('strong','',name))
  const grid=make('div','er-columns')
  const values=[display(old),display(next)]
  const text=values.map((value,i)=>{
    const cell=make('div',i?'er-new':'er-old')
    const label=stale?(i?'旧草稿':'当前线上内容'):(i?'当前草稿':'修改前')
    const p=make('p')
    cell.append(make('small','',label),p)
    grid.append(cell)
    return p
  })
  // Show the changed passage even when the edit is near the end of a long post.
  const [left,right]=values
  let start=0,end=0
  while(start<left.length&&left[start]===right[start])start++
  // Keep an emoji together when two code points share the first surrogate.
  const splitAt=(s,i)=>i>0&&i<s.length&&s.charCodeAt(i)>=0xdc00&&s.charCodeAt(i)<=0xdfff
  if(splitAt(left,start)||splitAt(right,start))start--
  while(end<Math.min(left.length,right.length)-start&&left[left.length-1-end]===right[right.length-1-end])end++
  if(end&&(splitAt(left,left.length-end)||splitAt(right,right.length-end)))end--
  function draw(full){
    values.forEach((value,i)=>{
      let lo=full||value.length<=194?0:Math.max(0,start-54)
      if(splitAt(value,lo))lo--
      let hi=full?value.length:Math.min(value.length,lo+194)
      if(splitAt(value,hi))hi++
      const stop=Math.min(hi,value.length-end)
      const fragment=value.slice(start,stop)
      text[i].replaceChildren(lo?'…':'',value.slice(lo,start))
      if(fragment)text[i].append(make('mark','',fragment))
      text[i].append(value.slice(stop,hi),hi<value.length?'…':'')
    })
  }
  draw(false)
  if(Math.max(left.length,right.length)>194){
    const expand=make('button','','展开全文')
    expand.type='button'
    expand.setAttribute('aria-expanded','false')
    expand.onclick=()=>{
      const full=expand.getAttribute('aria-expanded')!=='true'
      expand.setAttribute('aria-expanded',String(full))
      expand.textContent=full?'收起全文':'展开全文'
      draw(full)
    }
    head.append(expand)
  }
  block.append(head,grid)
  return block
}

export function showReview({kind,before,after,images=[],stale=false}){
  const admin=document.getElementById('admin')
  const prior=admin.querySelector('dialog.ed-review')
  prior?.close()
  prior?.remove()
  const modal=make('dialog','ed-review')
  const name=stale?'对照旧草稿':'查看改动'
  modal.setAttribute('aria-label',name)
  const header=make('header','er-head')
  const close=make('button','er-close','×')
  close.type='button'
  close.setAttribute('aria-label','关闭对比')
  close.onclick=()=>modal.close()
  const rows=groups(kind,before,after)
  const stats=['新增','修改','调序','删除'].map(label=>{
    const n=rows.filter(row=>row.state===label).length
    return n?label+' '+n+' 项':''
  }).filter(Boolean)
  if(images?.length)stats.push(images.length+' 张本地图片')
  header.append(make('h2','',name),close,make('p','er-stats',stats.join('　·　')||'没有内容改动'))
  if(stale)header.append(make('p','er-warning','草稿的版本已过期。这里只显示差异，线上内容和草稿都会保留。'))
  modal.append(header)
  rows.forEach(({title,state,fields},i)=>{
    const group=make('details','er-group')
    const summary=make('summary')
    const badge=make('span','er-badge',state)
    badge.dataset.change=state
    summary.append(badge,make('strong','',title),make('small','',fields.length+' 处'))
    group.append(summary)
    let count=0
    const more=make('button','er-more','显示更多改动')
    more.type='button'
    function append(){
      const chunk=fields.slice(count,count+20)
      count+=chunk.length
      more.remove()
      group.append(...chunk.map(change=>field(change,stale)))
      if(count<fields.length)group.append(more)
    }
    more.onclick=append
    group.ontoggle=()=>{if(group.open&&!count)append()}
    if(!i){group.open=true;append()}
    modal.append(group)
  })
  modal.addEventListener('close',()=>modal.remove(),{once:true})
  admin.append(modal)
  modal.showModal()
  return modal
}
