// One format for the editor, public reader, and Hexo's pre-deploy sync.
;(function(){
  'use strict'
  const kinds=['anime','links','quotes','posts']
  const assert=(ok,reason)=>{if(!ok)throw new Error(reason)}
  const size=s=>new TextEncoder().encode(s).length
  const reserved=name=>['constructor','__proto__','prototype'].includes(name)
  function text(s,max,required=true) {
    return typeof s==='string'&&s.length<=max&&(!required||Boolean(s.trim()))&&!/[\0-\x08\x0B\x0C\x0E-\x1F]|github_pat_|gh[pousr]_[\w]{24}|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s)
  }
  function url(s,optional=false) {
    if(!s)return optional && (s===''||s===undefined)
    if(!text(s,2048)||!/^(?:\/(?!\/)|https:\/\/)/.test(s)||/[\s\\<>"']/.test(s))return false
    try {
      const u=new URL(s,'https://mas-qx.github.io')
      return u.protocol==='https:'&&!u.username&&!u.password
    }catch{return false}
  }
  function validDate(s) {
    const m=typeof s==='string'&&s.match(/^(\d{4})-(\d\d?)-(\d\d?)(?:[ T](\d\d?):(\d\d)(?::(\d\d))?)?$/)
    if(!m)return false
    const [y,mo,d,h=0,mi=0,ss=0]=m.slice(1).map(n=>+(n||0))
    return y>1900&&mo>0&&mo<=12&&d>0&&d<=new Date(Date.UTC(y,mo,0)).getUTCDate()&&h<24&&mi<60&&ss<60
  }
  // Optional detail keeps all older collection records valid. Never coerce
  // dates, assign defaults or reorder arrays when reading an author's draft.
  function workDetail(d,n,id) {
    const fields=(obj,keys,label)=>{
      assert(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k)),
        label+'字段格式有误，请检查导入的草稿。')
    }
    const copy=(s,max)=>s===undefined||text(s,max,false)
    const day=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&validDate(s)
    const date=s=>s===undefined||s===''||day(s)
    const address=(s,optional=true)=>url(s,optional)&&(!s||!s.startsWith('https:///'))
    function list(key,name,max,keys,check){
      if(d[key]===undefined)return
      assert(Array.isArray(d[key])&&d[key].length<=max,n+name+'最多可添加 '+max+' 项。')
      for(const [i,item] of d[key].entries()){
        const label=n+name+'第 '+(i+1)+' 项 · '
        fields(item,keys,label)
        check(item,label)
      }
    }
    fields(d,['headline','eyebrow','subtitle','summary','status','rating','date','article',
      'heroes','characters','notes','album','timeline','chapters'],n)
    assert(copy(d.headline,140)&&copy(d.eyebrow,100)&&copy(d.subtitle,160),n+'请检查详情标题、顶标和副标题。')
    assert(copy(d.summary,2000)&&copy(d.status,40),n+'感想最多 2000 字，状态最多 40 字。')
    assert(d.rating===undefined||Number.isInteger(d.rating)&&d.rating>=0&&d.rating<=5,n+'评分应为 0 到 5 的整数。')
    assert(date(d.date),n+'请检查日期，格式为 YYYY-MM-DD。')
    assert(address(d.article),n+'相关文章请填站内路径或 HTTPS 地址。')
    list('heroes','主视觉',24,['image','caption','cutout'],(r,l)=>{
      assert(address(r.image,false),l+'请选图或填写有效的图片地址。')
      assert(copy(r.caption,300)&&(r.cutout===undefined||typeof r.cutout==='boolean'),l+'请检查图片说明和透明立绘选项。')
    })
    list('characters','角色墙',100,['name','alias','role','tagline','image','alternate','note'],(r,l)=>{
      assert(text(r.name,100)&&copy(r.alias,100)&&copy(r.role,100),l+'请填写角色名，名称、别名和身份最多各 100 字。')
      assert(address(r.image)&&address(r.alternate),l+'立绘请填站内路径或 HTTPS 地址。')
      assert(copy(r.tagline,300)&&copy(r.note,20000),l+'角色介绍最多 300 字，角色手记最多 20000 字。')
    })
    list('notes','手记',100,['title','date','image','body','spoiler'],(r,l)=>{
      assert(text(r.title,160)&&date(r.date),l+'请填写手记标题并检查日期。')
      assert(address(r.image),l+'插图请填站内路径或 HTTPS 地址。')
      assert(copy(r.body,50000)&&copy(r.spoiler,50000),l+'正文和剧透内容最多各 50000 字。')
    })
    list('album','相册',200,['image','caption'],(r,l)=>{
      assert(address(r.image,false),l+'请选图或填写有效的图片地址。')
      assert(copy(r.caption,300),l+'说明最多 300 字。')
    })
    list('timeline','时间轴',300,['date','title','body','image'],(r,l)=>{
      assert(day(r.date)&&text(r.title,160),l+'请填写有效的日期和标题。')
      assert(address(r.image),l+'配图请填站内路径或 HTTPS 地址。')
      assert(copy(r.body,5000),l+'记录最多 5000 字。')
    })
    // Chapter numbers are derived from array order, including after reordering
    // and deletion. No empty placeholders are necessary for missing chapters.
    assert(d.chapters===undefined||id==='anime-ada7a91f-14c',n+'章节手记仅供不列颠·勒·菲使用。')
    const pageKeys=['heading','body','spoiler','illustrations']
    function checkPage(page,label){
      assert(copy(page.heading,160),label+'手记标题最多 160 字。')
      assert(copy(page.body,50000)&&copy(page.spoiler,50000),label+'正文和剧透内容最多各 50000 字。')
      const pics=page.illustrations===undefined?[]:page.illustrations
      assert(Array.isArray(pics)&&pics.length<=20,label+'每页最多 20 张插画。')
      assert(page.body?.trim()||page.spoiler?.trim()||pics.length,label+'请填写手记或添加插画。')
      for(const [j,picture] of pics.entries()){
        const name=label+'插画 '+(j+1)+' · '
        fields(picture,['image','caption'],name)
        assert(address(picture.image,false),name+'请选图或填写有效的图片地址。')
        assert(copy(picture.caption,300),name+'说明最多 300 字。')
      }
    }
    list('chapters','章节',100,['title','location','pages',...pageKeys],(c,label)=>{
      assert(text(c.title,160),label+'请填写节名，最多 160 字。')
      assert(copy(c.location,160),label+'地点最多 160 字。')
      // Old drafts keep a single leaf directly on the chapter. Never silently
      // discard its content when a draft contains both representations.
      if(!Object.hasOwn(c,'pages'))return checkPage(c,label)
      fields(c,['title','location','pages'],label)
      assert(Array.isArray(c.pages)&&c.pages.length>0&&c.pages.length<=100,label+'请保留 1 至 100 张内页。')
      for(const [j,page] of c.pages.entries()){
        const name=label+'第 '+(j+1)+' 页 · '
        fields(page,pageKeys,name)
        checkPage(page,name)
      }
    })
  }
  function post(row,n,used){
    const {file,meta:m,body}=row
    assert(text(file,220)&&/^[^._\s][^/\\<>:"|?*]*\.md$/i.test(file)&&
      !/[/\\<>:"|?*#%\x00-\x1F]|^(con|prn|aux|nul|com\d|lpt\d)\.|[ .]\.md$/i.test(file)&&size(file)<=240,n+'文件名不适合用作文章地址。')
    const id=file.normalize('NFC').toLowerCase()
    assert(!used.has(id),n+'文章文件名重复。')
    used.add(id)
    assert(m&&text(m.title,250)&&validDate(m.date),n+'请检查标题和日期。')
    assert(url(m.cover,true),n+'封面请填站内路径或 HTTPS 地址。')
    assert(!['layout','source','path','slug','permalink','__post','_content','raw','password','encrypted','private','draft','hidden'].some(k=>m[k])&&
      (m.published==null||m.published===true)&&m.status!=='draft'&&m.visibility!=='private',n+'此文章包含私密、草稿或自定义路由设置，不能公开同步。')
    const terms=(s)=>text(s,80)&&!/[/\\?#<>\x00-\x1F]|^\.+$/.test(s)&&!reserved(s)
    const cats=m.categories==null?[]:[m.categories].flat(2)
    assert(cats.length<=24&&cats.every(terms)&&Array.isArray(m.tags)&&m.tags.length<=64&&m.tags.every(terms),n+'请检查分类和标签名称。')
    assert((m.description==null||text(m.description,3000,false))&&(m.progress==null||text(m.progress,120,false))&&
      (m.series==null||text(m.series,150,false))&&(m.sticky==null||Number.isSafeInteger(m.sticky)),n+'请检查摘要、进度和置顶顺序。')
    assert(text(body,500000,false),n+'正文过长或含敏感信息。')
    assert(!/<\s*(?:script|iframe|object|embed|base|form|meta|link|svg)\b|<[^>]+\son\w+\s*=|(?:java|vb)script\s*:/i.test(body),n+'正文不能插入脚本、内嵌页面或事件属性。')
    const allowed=/^(?:note|endnote|subnote|endsubnote|label|btn|folding|endfolding|checkbox|timeline|timenode|endtimenode|endtimeline|codeblock|endcodeblock|raw|endraw|blockquote|endblockquote|img)$/i
    for(const hit of body.matchAll(/{%[-\s]*([^\s%}]+)/g))assert(allowed.test(hit[1]),n+'该 Hexo 标签暂不支持在线同步。')
    assert(!/{{|{#/.test(body),n+'正文中含有模板表达式，请改为普通文字。')
  }
  function clean(kind,items){
    assert(kinds.includes(kind)&&Array.isArray(items)&&items.length>0&&items.length<=2000,'请至少保留一条内容。')
    const used=new Set()
    const json=JSON.stringify(items,(key,value)=>{
      assert(!reserved(key),'字段名无效。')
      if(typeof value==='string')assert(text(value,500000,false),'内容中疑似包含令牌、密钥或无效字符，已停止。')
      return value
    },2)
    assert(size(json)<990000,'该栏目接近 GitHub 单文件读取上限，暂时不能继续添加。')
    for(const [i,r] of items.entries()){
      const n='第 '+(i+1)+' 项 · '
      assert(r&&typeof r==='object'&&!Array.isArray(r),n+'内容格式不正确。')
      if(kind==='anime'){
        assert(text(r.id,64)&&/^[a-z0-9][a-z0-9_-]*$/i.test(r.id)&&!reserved(r.id)&&!used.has(r.id),n+'番剧标识重复或无效。')
        used.add(r.id)
        assert(text(r.title,140)&&text(r.genre,30)&&r.genre!=='全部'&&text(r.quote,2000,false),n+'请填写番名、题材和摘句，题材不能为「全部」。')
        assert(Number.isInteger(r.year)&&r.year>=1880&&r.year<=2200&&/^#[0-9a-f]{6}$/i.test(r.tone),n+'年份或主题色格式有误。')
        assert(url(r.poster)&&url(r.poster_source,true),n+'请填写海报地址，使用站内路径或 HTTPS 地址。')
        if(r.detail!==undefined)workDetail(r.detail,n+'作品详情 · ',r.id)
      }else if(kind==='links'){
        assert(text(r.class_name,80)&&text(r.class_desc||'',1000,false)&&Array.isArray(r.link_list),n+'请填写友链分组。')
        assert(!used.has(r.class_name),n+'分组重名。')
        used.add(r.class_name)
        for(const item of r.link_list){
          assert(text(item.name,90)&&text(item.descr,600,false)&&url(item.link)&&url(item.avatar,true)&&url(item.siteshot,true),r.class_name+' · 请检查「'+(item.name||'新友链')+'」的名称和地址。')
        }
      }else if(kind==='quotes'){
        assert(text(r.line,240)&&text(r.who,100,false),n+'请填写语录，正文最多 240 字。')
      }else post(r,n,used)
    }
    return items
  }
  const api=Object.freeze({clean,kinds,url,validDate})
  if(typeof module==='object'&&module.exports)module.exports=api
  else window.GlowContent=api
})()
