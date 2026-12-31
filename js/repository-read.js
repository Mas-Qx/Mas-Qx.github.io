import './content-schema.js?v=4'
import './profile-schema.js?v=1'

const repo='Mas-Qx/Mas-Qx.github.io'
const options={credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'}
const sha=/^[a-f0-9]{40}$/
const fileFor=kind=>{
  if(kind!=='about'&&!window.GlowContent.kinds.includes(kind))throw Error('栏目不存在。')
  return kind+'.json'
}
const clean=(kind,value)=>kind==='about'?window.GlowProfileSchema.clean(value):window.GlowContent.clean(kind,value)
const error=(code,message,status)=>Object.assign(Error(message),{code,status})
const cancelled=()=>new DOMException('读取已取消。','AbortError')
const invalid=()=>error('INVALID_DATA','数据格式或字段校验未通过，请检查文件。')
const decode=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))

function httpError(response,source){
  const {status,headers}=response
  if(source==='snapshot')return error('SNAPSHOT','站内快照暂时无法读取（'+status+'）。',status)
  if(status===429 || status===403&&(headers.get('x-ratelimit-remaining')==='0'||headers.has('retry-after')))
    return error('RATE_LIMIT','GitHub 请求已达限额，请稍后重试。',status)
  if(status===401)return error('AUTH','GitHub 授权无效或已过期，请重新授权。',status)
  if(status===403)return error('PERMISSION','GitHub 拒绝访问，请检查权限或稍后重试。',status)
  if(status===404)return error('NOT_FOUND','未找到 GitHub 上的栏目文件。',status)
  return error('HTTP','GitHub 暂时无法访问（'+status+'）。',status)
}

// Keep the original bytes (including line endings and any BOM) for the Git blob ID.
async function blobId(bytes){
  const header=new TextEncoder().encode('blob '+bytes.byteLength+'\0')
  const input=new Uint8Array(header.length+bytes.byteLength)
  input.set(header)
  input.set(bytes,header.length)
  const digest=await crypto.subtle.digest('SHA-1',input)
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
}

async function get(kind,source,signal,editor,key,timeout){
  if(signal?.aborted)throw cancelled()
  const name=fileFor(kind)
  // Avoid reusing a several-minute-old branch response from the Raw CDN.
  // A short bucket still lets public readers share a cached response.
  const fresh=editor?'t='+Date.now():source==='raw'?'v='+Math.floor(Date.now()/15000):''
  const controller=new AbortController()
  const abort=()=>controller.abort()
  const request={...options,signal:controller.signal}
  let url
  if(source==='snapshot')url='/cms-data/'+name
  else if(source==='raw'){
    let ref='profile'
    if(!editor)try{
      const latest=JSON.parse(localStorage.getItem('firefly-release-'+kind))
      if(latest?.until>Date.now()&&latest.until<=Date.now()+15000&&sha.test(latest.commit))ref=latest.commit
    }catch{}
    url='https://raw.githubusercontent.com/'+repo+'/'+ref+'/'+name+(fresh?'?'+fresh:'')
  }
  else {
    url='https://api.github.com/repos/'+repo+'/contents/'+name+'?ref=profile'+(fresh?'&'+fresh:'')
    if(editor&&key){
      if(location.origin!=='https://mas-qx.github.io'||window.top!==window)throw error('AUTH','请在正式博客单独打开编辑器。')
      request.headers={Authorization:'Bearer '+key}
    }
  }
  signal?.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(abort,timeout??(source==='snapshot'?6000:editor?12000:6000))
  try{
    const response=await fetch(url,request)
    if(!response.ok)throw httpError(response,source)
    const bytes=new Uint8Array(await response.arrayBuffer())
    if(bytes.length>1600000)throw invalid()
    try{
      const doc=decode(bytes)
      if(source==='snapshot'){
        if((doc.revision!==null&&!sha.test(doc.revision))||!Number.isFinite(Date.parse(doc.generatedAt)))throw invalid()
        return {items:clean(kind,doc.items),revision:doc.revision,generatedAt:doc.generatedAt,source}
      }
      if(source==='raw'){
        return {items:clean(kind,doc),revision:editor?await blobId(bytes):null,source}
      }
      if(doc.encoding!=='base64'||!doc.content||!sha.test(doc.sha))throw invalid()
      const content=Uint8Array.from(atob(doc.content),c=>c.charCodeAt(0))
      return {items:clean(kind,decode(content)),revision:doc.sha,source}
    }catch{throw invalid()}
  }catch(e){
    if(signal?.aborted)throw cancelled()
    if(controller.signal.aborted)throw error('TIMEOUT',source==='snapshot'?'站内快照读取超时。':'GitHub 连接超时，请稍后重试。')
    if(e.code&&typeof e.code==='string')throw e
    if(navigator.onLine===false)throw error('OFFLINE','当前设备已离线，请联网后再同步。')
    throw error('NETWORK',source==='snapshot'?'无法连接站内快照。':'无法连接 GitHub，请检查网络后重试。')
  }finally{
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
  }
}
export function readSnapshot(kind='about',signal){
  return get(kind,'snapshot',signal)
}
// A cached Raw response can be useful for editing, but can't confirm a write.
export function readForPublish(kind,signal,key,timeout=4500){
  return get(kind,'api',signal,true,key,timeout)
}

// Prefer raw files for readers to avoid exhausting the shared anonymous API quota.
// Start a second route only when the first fails or stalls, and cancel the loser.
export async function readRepository(kind,signal,editor=false,key){
  if(signal?.aborted)throw cancelled()
  const controller=new AbortController()
  const abort=()=>controller.abort()
  signal?.addEventListener('abort',abort,{once:true})
  const sources=editor?['api','raw']:['raw','api']
  let timer,begin
  const wait=new Promise(resolve=>{begin=resolve;timer=setTimeout(resolve,editor?1800:1200)})
  const primary=get(kind,sources[0],controller.signal,editor,key).catch(e=>{begin();throw e})
  const backup=wait.then(()=>get(kind,sources[1],controller.signal,editor,key))
  try{
    const result=await Promise.any([primary,backup])
    if(signal?.aborted)throw cancelled()
    return result
  }catch(e){
    if(signal?.aborted)throw cancelled()
    const failures=e.errors||[e]
    throw failures.find(err=>['AUTH','RATE_LIMIT','PERMISSION','NOT_FOUND','INVALID_DATA','OFFLINE'].includes(err.code))||
      failures.find(err=>err.code==='TIMEOUT')||failures[0]
  }finally{
    clearTimeout(timer)
    controller.abort()
    signal?.removeEventListener('abort',abort)
  }
}
