import {verifyImages} from './image-validation.js?v=1'
export const base='https://raw.githubusercontent.com/Mas-Qx/Mas-Qx.github.io/profile/uploads/'
const MiB=1024*1024
const types={jpg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'}
export const accept=Object.values(types).join(',')
const asSize=n=>n<MiB?Math.max(1,Math.round(n/1024))+' KB':(n/MiB).toFixed(1)+' MB'
const b64=bytes=>{
  let text=''
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(text)
}
async function pack(blob,format){
  const bytes=new Uint8Array(await blob.arrayBuffer())
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  const name=Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')+'.'+format
  const file={name,content:b64(bytes)}
  await verifyImages('anime',[{poster:base+name}],[file])
  return {file,blob}
}

// Nothing leaves the tab until the owner publishes. Names never include a
// local path. Re-encode still photos to avoid copying EXIF location data.
export async function prepareImage(file){
  if(!file.size||file.size>24*MiB)throw Error('请选择不超过 24 MB 的图片。')
  const head=new Uint8Array(await file.slice(0,256).arrayBuffer())
  const signature=String.fromCharCode(...head)
  const format=signature.startsWith('\xff\xd8\xff')?'jpg':
    signature.startsWith('\x89PNG\r\n\x1a\n')?'png':
    signature.startsWith('RIFF')&&signature.slice(8,12)==='WEBP'?'webp':
    /^GIF8[79]a/.test(signature)?'gif':''
  if(!format||file.type&&file.type!==types[format])throw Error('请选择 JPG、PNG、WebP 或 GIF 图片。')
  const animated=format==='gif'||format==='webp'&&signature.slice(12,16)==='VP8X'&&Boolean(head[20]&2)||
    format==='png'&&signature.includes('acTL')
  if(animated&&file.size>4*MiB)throw Error('为保留动画，请选择 4 MB 以内的动图。')
  const url=URL.createObjectURL(file)
  const img=new Image()
  try{
    img.src=url
    try{await img.decode()}catch{throw Error('图片无法读取，请重新选择或另存为 JPG、PNG。')}
    const w=img.naturalWidth,h=img.naturalHeight
    if(!w||!h||w*h>64000000||Math.max(w,h)>16384)throw Error('图片尺寸过大，请换一张较小的图片。')
    if(animated)return await pack(file,format)
    const canvas=document.createElement('canvas')
    let scale=Math.min(1,2560/Math.max(w,h))
    try{
      for(let n=0;n<4;n++){
        canvas.width=Math.max(1,Math.round(w*scale))
        canvas.height=Math.max(1,Math.round(h*scale))
        const ctx=canvas.getContext('2d')
        if(!ctx)throw Error('当前设备无法处理图片，请换一张较小的图片。')
        ctx.imageSmoothingQuality='high'
        ctx.drawImage(img,0,0,canvas.width,canvas.height)
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',n===0 ? .92 : .87))
        if(blob&&blob.size<=4*MiB){
          const ext=blob.type==='image/webp'?'webp':'png'
          return await pack(blob,ext)
        }
        scale*=.76
      }
    }finally{canvas.width=canvas.height=1}
    throw Error('图片处理后仍超过 4 MB，请选择更小的图片。')
  }finally{URL.revokeObjectURL(url)}
}

export function createStaging(kind){
  const pending=new Map()
  function clear(){
    for(const x of pending.values())URL.revokeObjectURL(x.href)
    pending.clear()
  }
  function refs(items){
    return verifyImages.references(kind,items)
  }
  function files(items){
    const used=refs(items)
    return Array.from(pending.values()).filter(x=>used.has(x.file.name)).map(x=>x.file)
  }
  function stage(prepared,keep){
    const active=new Set(keep)
    for(const x of prepared)active.add(x.file.name)
    const all=new Map(pending)
    for(const x of prepared)all.set(x.file.name,x)
    const used=[...all].filter(([name])=>active.has(name))
    if(used.length>16||used.reduce((sum,[,x])=>sum+x.blob.size,0)>10*MiB)
      throw Error('一次最多发布 16 张新图片，处理后合计不能超过 10 MB。可分次发布。')
    for(const [name,x] of pending)if(!active.has(name)){
      URL.revokeObjectURL(x.href)
      pending.delete(name)
    }
    for(const x of prepared)if(!pending.has(x.file.name))
      pending.set(x.file.name,{...x,href:URL.createObjectURL(x.blob)})
    return prepared.map(x=>base+x.file.name)
  }
  async function restore(items,images){
    const checked=await verifyImages(kind,items,images)
    const prepared=checked.map(({name,bytes})=>({
      file:images.find(x=>x.name===name),blob:new Blob([bytes],{type:types[name.slice(65)]})
    }))
    // The caller commits this change only after validating the version and
    // confirming replacement of any existing unsaved draft.
    return ()=>{clear();stage(prepared,[])}
  }
  const staged=url=>url?.startsWith(base)&&pending.get(url.slice(base.length))
  return {refs,files,stage,clear,restore,
    preview:url=>staged(url)?.href||url,
    info:url=>{const x=staged(url);return x?asSize(x.blob.size)+' · 待发布':''},
    names:()=>[...pending.keys()]}
}
