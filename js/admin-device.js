import {verifyThroughSite} from './publish-route.js?v=1'
// Local unlock only. GitHub authenticates the owner at enrollment and authorizes every write.
const owner='Mas-Qx',ownerID=81308244
const encoder=new TextEncoder()
const context=encoder.encode('Firefly:Mas-Qx/Mas-Qx.github.io:profile:v1')
const validToken=value=>/^github_pat_[a-zA-Z0-9_]{20,}$/.test(value)
function storage(mode,action){
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('浏览器存储不可用，请允许本站保存数据，或改用普通浏览窗口。'))
    const open=indexedDB.open('firefly-device-v1',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('local')
    open.onerror=open.onblocked=fail
    open.onsuccess=()=>{
      const db=open.result
      const tx=db.transaction('local',mode)
      tx.onabort=tx.onerror=fail
      const result=action(tx.objectStore('local'))
      tx.oncomplete=()=>{db.close();resolve(result.result)}
    }
  })
}
export const binding=()=>storage('readonly',s=>s.get('owner'))
export const forget=()=>storage('readwrite',s=>s.delete('owner'))
function account(login){
  if(login.trim().toLowerCase()!==owner.toLowerCase())throw Error('账号与本站管理员不匹配。')
}
async function derive(password,salt){
  const input=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},input,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function verifyOwner(token){
  if(location.origin!=='https://mas-qx.github.io'||window.top!==window)throw Error('请在正式博客单独打开管理页。')
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),5000)
  try{
    const response=await fetch('https://api.github.com/user',{
      signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'}
    })
    if(response.status>=500)return verifyThroughSite(token)
    if(response.status===401)throw Error('令牌无效或已过期，请在 GitHub 重新创建。')
    if(response.status===403||response.status===429)throw Error('GitHub 拒绝了验证请求，请检查令牌或稍后重试。')
    if(!response.ok)throw Error('GitHub 暂时不能验证身份（'+response.status+'），请重试。')
    const user=await response.json()
    if(user.id!==ownerID||user.login?.toLowerCase()!==owner.toLowerCase())throw Error('此 GitHub 账号不是本站管理员。')
  }catch(e){
    if(e.name==='AbortError'||e instanceof TypeError)return verifyThroughSite(token)
    throw e
  }finally{clearTimeout(timeout)}
}
export async function bind(login,password,repeat,token){
  account(login)
  if(!validToken(token))throw Error('请粘贴 GitHub 生成的细粒度令牌（github_pat_ 开头）。')
  if(password.trim().length<12||password.length>256||password.includes('github_pat_'))throw Error('请设置至少 12 个字符的独立博客密码。')
  if(password!==repeat)throw Error('两次输入的博客密码不一致。')
  await verifyOwner(token)
  const salt=crypto.getRandomValues(new Uint8Array(16))
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const key=await derive(password,salt)
  const box=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context},key,encoder.encode(token))
  await storage('readwrite',s=>s.put({version:1,iv,salt,box},'owner'))
  return token
}
export async function unlock(login,password){
  account(login)
  const record=await binding()
  if(!record||record.version!==1)throw Error('此浏览器尚未绑定，请刷新后绑定。')
  const key=await derive(password,record.salt)
  try{
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:context},key,record.box)
    const token=new TextDecoder().decode(plain)
    new Uint8Array(plain).fill(0)
    if(!validToken(token))throw Error()
    return token
  }catch{throw Error('博客密码错误或本地绑定已损坏。可用新的令牌重新绑定。')}
}
