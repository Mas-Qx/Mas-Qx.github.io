// Fixed to the Site administered by the blog owner. Never take a destination
// from the page, URL, storage or a server response.
const endpoint='https://firefly-qx-publish-5y97tu.whole-seal-8703.chatgpt.site/v1/'
const allowed=['about','anime','links','quotes','posts']
const sha=/^[a-f0-9]{40}$/
export const canSwitch=e=>['NETWORK','TIMEOUT'].includes(e?.code)||
  (e?.code==='HTTP'&&e.status>=500)||e?.uncertain===true
const unavailable=message=>Object.assign(Error(message),{unavailable:true})
const local='http://127.0.0.1:43726/v1/'
const publicKey='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEkYfHL4gpnAWpXmfQEQa/+EumIoxMFW0EK2lXdpw1/Q6pBrFWH1im8bhX5MB5X3fkRETykfqWq3UbrsfhTXgSQg=='
const bytes=b64=>Uint8Array.from(atob(b64),v=>v.charCodeAt(0))
const safe={method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'}
async function post(url,body,signal,extra={},ms=6000){
  if(signal?.aborted)throw new DOMException('已取消','AbortError')
  const ctl=new AbortController()
  const abort=()=>ctl.abort()
  const timer=setTimeout(abort,ms)
  signal?.addEventListener('abort',abort,{once:true})
  try{
    const r=await fetch(url,{...safe,signal:ctl.signal,headers:{'Content-Type':'application/json',...extra},body:JSON.stringify(body)})
    return {status:r.status,data:await r.json()}
  }finally{
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
  }
}

// Authenticate this specific computer before sending a draft. Never give the
// local service the GitHub token, device record or blog password.
export async function publishLocally(kind,revision,text,signal,images=[]){
  if(window.top!==window||location.origin!=='https://mas-qx.github.io'||!allowed.includes(kind)||!sha.test(revision))
    throw Error('本机发布请求无效。')
  let result
  try{
    const nonce=Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('')
    const {status,data}=await post(local+'challenge',{nonce},signal,{},25000)
    if(status!==200||!/^[a-f0-9]{48}$/.test(data.ticket))throw Error()
    const pub=await crypto.subtle.importKey('spki',bytes(publicKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
    const input=new TextEncoder().encode('Firefly.Local.v1/'+nonce+'/'+data.ticket)
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pub,bytes(data.proof),input))throw Error()
    const payload={sha:revision,items:JSON.parse(text)}
    if(images.length)payload.images=images
    result=await post(local+kind,payload,signal,{'X-Firefly-Ticket':data.ticket},images.length?140000:75000)
  }catch{throw unavailable('暂时无法连接本机发布服务。')}
  if(result.status===409)throw Error('版本冲突。GitHub 已有其他修改，草稿仍保留在本页。')
  if([413,422].includes(result.status))throw Error('内容或图片校验失败，请检查图片大小和引用地址。')
  if(result.status===423)throw Error('本机正在处理另一次发布，请稍后重试。')
  if(result.status!==200||!result.data.ok||!sha.test(result.data.revision))throw unavailable('本机暂时无法确认发布结果。')
  return result.data
}

async function relay(kind,key,payload,signal){
  if(window.top!==window||location.origin!=='https://mas-qx.github.io'||
    !/^github_pat_[a-zA-Z0-9_]{20,220}$/.test(key)||!(kind==='owner'||allowed.includes(kind)))
    throw Error('请在正式博客的管理页面登录。')
  if(signal?.aborted)throw new DOMException('已取消','AbortError')
  const controller=new AbortController()
  const abort=()=>controller.abort()
  const timer=setTimeout(abort,kind==='owner'?18000:payload.images?.length?150000:55000)
  signal?.addEventListener('abort',abort,{once:true})
  let r,data
  try{
    // Never send authorization to a gateway that doesn't answer our
    // unauthenticated protocol check (for example a network block page).
    const check=await post(endpoint+'owner',{},signal,{},4500)
    if(check.status!==401||check.data?.code!=='missing')throw Error()
    r=await fetch(endpoint+kind,{
      method:'POST',signal:controller.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      cache:'no-store',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    })
    data=await r.json()
  }catch{
    throw unavailable(kind==='owner'?'无法连接 GitHub 和备用验证服务，请稍后再试。':'网络未能确认 GitHub 的发布结果，请稍后重试。')
  }finally{
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
  }
  if(r.status===401)throw Error('GitHub 授权已失效，请重新绑定。')
  if([403,404].includes(r.status))throw Error('GitHub 拒绝请求，请检查站主账号与仓库读写权限。')
  if(r.status===409)throw Error('版本冲突。其他设备已经修改了这份内容。已保留草稿，请先核对新版。')
  if(r.status===429)throw Error('GitHub 请求已达限额，请稍后再试。')
  if([413,422].includes(r.status))throw Error('文件大小或内容未通过校验，修改仍保留在本页。')
  if(!r.ok||data?.ok!==true)throw unavailable('无法确认 GitHub 的处理结果，请稍后重试。')
  return data
}
export async function verifyThroughSite(key){
  const user=await relay('owner',key,{})
  if(user.id!==81308244||user.login?.toLowerCase()!=='mas-qx')throw Error('此 GitHub 账号不是本站管理员。')
}

// Only network failures switch routes. Do not repeat a denied or stale write.
export async function publishThroughSite(kind,key,revision,text,signal,images=[],receipt=false){
  if(!allowed.includes(kind)||!sha.test(revision))throw Error('尚未取得文件版本，请先同步。')
  const payload={sha:revision,items:JSON.parse(text)}
  if(images.length)payload.images=images
  const data=await relay(kind,key,payload,signal)
  if(!sha.test(data.revision))throw Error('未收到 GitHub 文件版本，请重试核对。')
  return receipt?data:data.revision
}
