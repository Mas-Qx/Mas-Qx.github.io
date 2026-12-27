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
