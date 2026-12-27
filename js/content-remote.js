import './content-schema.js?v=1'
const repo='Mas-Qx/Mas-Qx.github.io'
const api='https://api.github.com/repos/'+repo+'/contents/'
const raw='https://raw.githubusercontent.com/'+repo+'/profile/'
const cache=new Map()
const {kinds,clean}=window.GlowContent
export {clean}
const options={credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'}
const nameFor=kind=>{
  if(!kinds.includes(kind))throw Error('栏目不存在。')
  return kind+'.json'
}
const decode=s=>new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)))
const encode=s=>{
  const bytes=new TextEncoder().encode(s)
  let result=''
  for(let i=0;i<bytes.length;i+=16384)result+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(result)
}
const request=async(url,init,timeout)=>{
  const controller=new AbortController()
  const abort=()=>controller.abort()
  if(init.signal?.aborted)abort()
  init.signal?.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(abort,timeout)
  try {
    const r=await fetch(url,{...options,...init,signal:controller.signal})
    if(!r.ok)throw Object.assign(Error('GitHub 暂时无法访问（'+r.status+'）。'),{status:r.status})
    return await r.json()
  }finally{clearTimeout(timer);init.signal?.removeEventListener('abort',abort)}
}
// Readers share a short per-tab cache across PJAX visits. Editors always read a fresh blob revision.
export async function readContent(kind,signal,editor=false){
  const name=nameFor(kind)
  const previous=cache.get(kind)
  if(!editor&&previous&&Date.now()-previous.time<45000)return structuredClone(previous.data)
  let data
  try{
    const doc=await request(api+name+'?ref=profile'+(editor?'&t='+Date.now():''),{signal},editor?18000:5500)
    if(doc.encoding!=='base64'||!doc.content||doc.content.length>1400000||!/^[a-f0-9]{40}$/.test(doc.sha))throw Error('文件类型或大小异常。')
    data={items:clean(kind,JSON.parse(decode(doc.content))),revision:doc.sha}
  }catch(e){
    if(signal?.aborted)throw e
    // Raw response carries no revision. Never use it to overwrite the remote file.
    if(editor)throw e
    data={items:clean(kind,await request(raw+name,{signal},6500)),revision:null}
  }
  cache.set(kind,{time:Date.now(),data:structuredClone(data)})
  return data
}
export function serialize(kind,items){return JSON.stringify(clean(kind,items),null,2)+'\n'}
export async function publishContent(kind,items,revision,key){
  if(location.origin!=='https://mas-qx.github.io'||window.top!==window)throw Error('请在正式博客单独打开编辑器。')
  if(!/^github_pat_[a-zA-Z0-9_]{20,}$/.test(key))throw Error('请填写本仓库的 GitHub 细粒度令牌。')
  if(!/^[a-f0-9]{40}$/.test(revision))throw Error('文件版本无效，请重新读取。')
  const name=nameFor(kind)
  const body=JSON.stringify({message:'Update '+kind+' from Firefly',branch:'profile',sha:revision,content:encode(serialize(kind,items))})
  try{
    const result=await request(api+name,{method:'PUT',headers:{'Content-Type':'application/json',Accept:'application/vnd.github+json',Authorization:'Bearer '+key},body},30000)
    if(!/^[a-f0-9]{40}$/.test(result.content?.sha))throw Error('提交结果待确认')
    cache.delete(kind)
    return result.content.sha
  }catch(e){
    if([409,422].includes(e.status))throw Error('版本冲突或提交未通过。请先复制草稿，再核对 GitHub 最新内容。')
    if(e.status===401)throw Error('令牌无效或已过期，请重新授权。')
    if([403,404].includes(e.status))throw Error('GitHub 拒绝写入。请核对仓库和 Contents 读写权限。')
    throw Error('无法确认提交结果，请先检查 GitHub。修改仍保留在本页。')
  }
}
