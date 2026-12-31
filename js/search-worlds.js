(() => {
  'use strict'
  const uploads='https://raw.githubusercontent.com/Mas-Qx/Mas-Qx.github.io/profile/uploads/'
  const compact=values=>values.filter(Boolean)
  const words=(...values)=>compact(values).join(' ')
  const line=(...values)=>compact(values).join(' · ')

  // Use the same ordered, one-based positions as the public reader. Include
  // searchable fields explicitly so spoilers and private records stay out.
  function entries(items,local,snapshot){
    const rows=[]
    function image(src){
      if(!src?.startsWith(uploads))return src
      const name=src.slice(uploads.length)
      if(snapshot&&/^[a-f0-9]{64}\.(?:webp|jpg|png|gif)$/.test(name))local.add(name)
      return local.has(name)?'/uploads/'+name:src
    }
    for(const item of items){
      const {title,poster,genre,year,quote,detail={}}=item
      const root='/anime/work/?id='+encodeURIComponent(item.id)
      const {characters=[],notes=[],chapters=[]}=detail
      const tags=compact([title,detail.headline,detail.eyebrow])
      const cover=image(poster)
      rows.push({
        kind:'work',title,url:root,image:cover,subtitle:line(genre,year),
        content:words(detail.summary,quote,detail.subtitle),
        tags:compact([genre,String(year),detail.headline,detail.eyebrow,
          ...characters.flatMap(c=>[c.name,c.alias]),...chapters.map(c=>c.title),...notes.map(n=>n.title)])
      })
      characters.forEach((c,i)=>{
        const hash=chapters.length?'#character/'+(i+1)+'/1':'#person/'+(i+1)
        const nicknames=item.id!=='anime-ada7a91f-14c'?[]:
          c.name==='摩根'?['王姐']:c.name==='阿尔托莉雅·卡斯特'?['C呆','卡斯特']: []
        rows.push({kind:'character',title:c.name,url:root+hash,image:image(c.image||c.alternate)||cover,
          subtitle:line(title,c.role),content:words(c.alias,c.role,c.tagline,c.note),tags:[...tags,...nicknames]})
      })
      notes.forEach((note,i)=>{
        rows.push({kind:'note',title:note.title,url:root+'#note/'+(i+1),image:image(note.image)||cover,
          subtitle:line(title,note.date),content:note.body||'',tags})
      })
      chapters.forEach((chapter,i)=>{
        const num=i+1,section='第 '+num+' 节',pages=chapter.pages||[chapter]
        const chapterTags=compact([...tags,chapter.title,chapter.location,section])
        const picture=page=>image(page.illustrations?.[0]?.image)||cover
        rows.push({kind:'note',title:chapter.title,url:root+'#page/'+num,image:picture(pages[0]),
          subtitle:line(title,section,'扉页'),content:chapter.location||'',tags:chapterTags})
        pages.forEach((page,j)=>{
          const hash='#chapter/'+num+(j?'/'+(j+1):'')
          rows.push({kind:'note',title:page.heading||chapter.title,url:root+hash,image:picture(page),
            subtitle:line(title,section+' '+chapter.title,'第 '+(j+1)+' 页'),
            content:words(page.body,...(page.illustrations||[]).map(p=>p.caption)),tags:chapterTags})
        })
      })
    }
    return rows
  }

  async function load(emit){
    const local=new Set()
    const online=location.origin==='https://mas-qx.github.io'
    const {readSnapshot}=await import('/js/repository-read.js?v=7')
    const catalog=document.querySelector('[data-world="work"] template[data-work-catalog]')
    let snapshot
    if(catalog){
      try{snapshot=window.GlowContent.clean('anime',JSON.parse(catalog.content.textContent))}catch{}
    }
    if(!snapshot){
      try{snapshot=(await readSnapshot('anime')).items}
      catch(error){if(!online)throw error}
    }
    const saved=online&&window.FireflyPublic?.peek('anime')
    if(snapshot){
      const fallback=entries(snapshot,local,true)
      if(!saved)emit(fallback)
    }
    if(saved)emit(entries(saved,local,false))
    if(!online)return
    let fresh
    try{
      const {readContent}=await import('/js/content-remote.js?v=8')
      fresh=(await readContent('anime')).items
    }catch(error){
      if(!snapshot&&!saved)throw error
      return
    }
    document.dispatchEvent(new window.CustomEvent('glow:search-catalog',{detail:fresh}))
    if(JSON.stringify(saved||snapshot)!==JSON.stringify(fresh))emit(entries(fresh,local,false))
  }
  window.GlowSearchWorlds={load}
})()
