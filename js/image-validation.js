'use strict'
// Shared with the Sites Worker. No filesystem access or Node-specific APIs.
const verifyImages=(()=>{
  const base='https://raw.githubusercontent.com/Mas-Qx/Mas-Qx.github.io/profile/uploads/'
  const namePattern=/^[a-f0-9]{64}\.(?:jpg|png|webp|gif)$/
  const maxSize=4194304
  const check=ok=>{if(!ok)throw Error('图片内容或引用无效。')}
  function references(kind,items){
    const names=new Set()
    function add(url){
      if(typeof url!=='string'||!url.startsWith(base))return
      const name=url.slice(base.length)
      check(namePattern.test(name))
      names.add(name)
    }
    if(kind==='anime')for(const row of items){
      add(row.poster)
      // Only actual image fields authorize uploads. A pasted URL in a note,
      // article link or caption must not publish a discarded local picture.
      for(const key of ['heroes','characters','notes','album','timeline']){
        const list=row.detail?.[key]
        if(list===undefined)continue
        check(Array.isArray(list))
        for(const entry of list){
          add(entry?.image)
          if(key==='characters')add(entry?.alternate)
        }
      }
      const chapters=row.detail?.chapters
      if(chapters!==undefined){
        check(Array.isArray(chapters))
        for(const chapter of chapters){
          // Existing drafts use the chapter itself as the only page.
          const pages=chapter.pages===undefined?[chapter]:chapter.pages
          check(Array.isArray(pages))
          for(const page of pages){
            const pictures=page?.illustrations
            if(pictures===undefined)continue
            check(Array.isArray(pictures))
            for(const picture of pictures)add(picture?.image)
          }
        }
      }
    }
    if(kind==='links')for(const group of items)for(const link of group.link_list)add(link.avatar)
    if(kind==='posts')for(const row of items){
      add(row.meta.cover)
      let fence=''
      for(const line of row.body.split('\n')){
        const marker=/^ {0,3}(\x60{3,}|~{3,})/.exec(line)?.[1]
        if(marker&&!fence){fence=marker;continue}
        if(fence){
          if(marker?.startsWith(fence)&&line.trim()===marker)fence=''
          continue
        }
        if(!line.includes(base))continue
        const text=line.replace(/(\x60+)[^\x60]*\1/g,'')
        const links=/(?<!\\)!\[(?:\\.|[^\]\\])*\]\(\s*(?:<([^<>]+)>|([^()\s]+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g
        for(const match of text.matchAll(links))add(match[1]||match[2])
      }
    }
    return names
  }
  function inspect(bytes,format){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
    const n=bytes.length
    const tag=(i,s)=>i+s.length<=n&&[...s].every((c,k)=>bytes[i+k]===c.charCodeAt(0))
    const dims=(w,h)=>check(w>0&&h>0&&w<=16384&&h<=16384&&w*h<=64000000)
    const le16=i=>view.getUint16(i,true)
    const le24=i=>le16(i)+bytes[i+2]*65536
    if(format==='png'){
      check(tag(0,'\x89PNG\r\n\x1a\n')&&view.getUint32(8)===13&&tag(12,'IHDR'))
      dims(view.getUint32(16),view.getUint32(20))
      check([1,2,4,8,16].includes(bytes[24])&&[0,2,3,4,6].includes(bytes[25])&&bytes[26]===0&&bytes[27]===0&&bytes[28]<=1)
      let size=0
      for(let i=33;i+12<=n;){
        const len=view.getUint32(i)
        check(i+12+len<=n)
        if(tag(i+4,'IDAT'))size+=len
        if(tag(i+4,'IEND'))return check(size>0&&len===0&&i+12===n&&view.getUint32(i+8)===0xae426082)
        i+=12+len
      }
    }else if(format==='jpg'){
      check(tag(0,'\xff\xd8')&&tag(n-2,'\xff\xd9'))
      let frame=false
      for(let i=2;i+4<n;){
        check(bytes[i]===255)
        while(bytes[i]===255)i++
        const type=bytes[i++],len=view.getUint16(i)
        check(len>=2&&i+len<n-2)
        if([0xc0,0xc1,0xc2].includes(type)){
          check(len>=11&&bytes[i+2]===8)
          dims(view.getUint16(i+5),view.getUint16(i+3))
          frame=true
        }
        if(type===0xda)return check(frame&&len>=8)
        i+=len
      }
    }else if(format==='gif'){
      check(tag(0,'GIF87a')||tag(0,'GIF89a'))
      const width=le16(6),height=le16(8)
      dims(width,height)
      const palette=bits=>(bits&128)?6<<(bits&7):0
      let frames=0
      for(let i=13+palette(bytes[10]);i<n;){
        const type=bytes[i++]
        if(type===0x3b)return check(i===n&&frames>0)
        if(type===0x21)i++
        else{
          check(type===0x2c&&++frames<=1000)
          const w=le16(i+4),h=le16(i+6)
          check(w&&h&&le16(i)+w<=width&&le16(i+2)+h<=height)
          i+=9+palette(bytes[i+8])
          check(bytes[i]>=2&&bytes[i]<=8&&bytes[i+1]>0)
          i++
        }
        while(i<n&&bytes[i])i+=1+bytes[i]
        i++
      }
    }else if(format==='webp'){
      check(tag(0,'RIFF')&&tag(8,'WEBP')&&view.getUint32(4,true)===n-8)
      let frames=0,animated=false,i=12
      for(;i+8<=n;){
        const len=view.getUint32(i+4,true),p=i+8
        check(p+len<=n)
        if(tag(i,'VP8X')){
          check(i===12&&len===10)
          dims(le24(p+4)+1,le24(p+7)+1)
          animated=Boolean(bytes[p]&2)
        }else if(tag(i,'VP8 ')){
          check(len>10&&tag(p+3,'\x9d\x01\x2a'))
          dims(le16(p+6)&16383,le16(p+8)&16383)
          frames++
        }else if(tag(i,'VP8L')){
          check(len>5&&bytes[p]===0x2f)
          const bits=view.getUint32(p+1,true)
          dims((bits&16383)+1,((bits>>>14)&16383)+1)
          frames++
        }else if(tag(i,'ANMF')){
          check(animated&&len>24)
          dims(le24(p+6)+1,le24(p+9)+1)
          frames++
        }
        i=p+len+(len%2)
      }
      return check(i===n&&frames>0&&frames<=1000)
    }
    check(false)
  }
  async function verify(kind,items,images=[]){
    check(Array.isArray(images)&&images.length<=16)
    if(!images.length)return []
    check(['anime','links','posts'].includes(kind))
    const refs=references(kind,items),accepted=new Map()
    let total=0
    for(const image of images){
      check(image&&typeof image==='object'&&Object.keys(image).length===2)
      const {name,content}=image
      check(typeof name==='string'&&namePattern.test(name)&&refs.has(name))
      check(typeof content==='string'&&content.length<=Math.ceil(maxSize/3)*4&&content.length%4===0)
      const raw=atob(content)
      total+=raw.length
      check(raw.length>12&&raw.length<=maxSize&&total<=10485760&&btoa(raw)===content)
      const bytes=new Uint8Array(raw.length)
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
      inspect(bytes,name.slice(65))
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
      check(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')===name.slice(0,64))
      accepted.set(name,{name,bytes})
    }
    return [...accepted.values()]
  }
  verify.references=references
  return verify
})()
export {verifyImages}
