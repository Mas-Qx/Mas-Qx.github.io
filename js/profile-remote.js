import './profile-schema.js?v=1'
const api='https://api.github.com/repos/Mas-Qx/Mas-Qx.github.io/contents/about.json'
const raw='https://raw.githubusercontent.com/Mas-Qx/Mas-Qx.github.io/profile/about.json'
const decode=s=>new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)))
const encode=s=>{
  let bytes=''
  for(const b of new TextEncoder().encode(s))bytes+=String.fromCharCode(b)
  return btoa(bytes)
}
const options={credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'}
export const clean=window.GlowProfileSchema.clean
export async function readProfile(signal,editor) {
  const controller=new AbortController()
  const stop=()=>controller.abort()
  const timeout=setTimeout(stop,editor?14000:5500)
  signal?.addEventListener('abort',stop,{once:true})
  try {
    const url=api+'?ref=profile'+(editor?'&t='+Date.now():'')
    const r=await fetch(url,{...options,signal:controller.signal})
    if(!r.ok)throw Error('GitHub '+r.status)
    const {content,sha,encoding}=await r.json()
    if(encoding!=='base64'||!content||content.length>380000||!/^[a-f0-9]{40}$/.test(sha))throw Error('资料文件异常')
    return {profile:clean(JSON.parse(decode(content))),revision:sha}
  } catch(e) {
    if(editor||signal?.aborted)throw e
    // Anonymous GitHub API quotas can be shared across a campus network.
    const r=await fetch(raw,{...options,signal:signal||undefined})
    if(!r.ok)throw e
    return {profile:clean(await r.json())}
  } finally {clearTimeout(timeout);signal?.removeEventListener('abort',stop)}
}
export function serialize(profile) { return JSON.stringify(clean(profile),null,2)+'\n' }
export async function publish(profile,revision,key) {
  if(location.origin!=='https://mas-qx.github.io'||window.top!==window)
    throw Error('请在正式博客单独打开编辑器。')
  if(!/^github_pat_[a-zA-Z0-9_]{20,}$/.test(key))throw Error('请使用仅授权本仓库的 GitHub 细粒度令牌。')
  if(!/^[a-f0-9]{40}$/.test(revision))throw Error('未取得文件版本，请刷新后重试。')
  const body=JSON.stringify({message:'Update About profile from Firefly',branch:'profile',sha:revision,content:encode(serialize(profile))})
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),22000)
  let r
  try {
    r=await fetch(api,{...options,method:'PUT',signal:controller.signal,headers:{
      Accept:'application/vnd.github+json','Content-Type':'application/json',Authorization:'Bearer '+key
    },body})
  } catch {throw Error('网络中断，请先在 GitHub 检查是否已提交，草稿仍在本页。')}
  finally{clearTimeout(timeout)}
  if(r.status===409||r.status===422)throw Error('版本冲突或提交未通过。请复制草稿，刷新核对最新内容后再改。')
  if(r.status===401)throw Error('令牌已失效，请重新授权。')
  if([403,404].includes(r.status))throw Error('GitHub 拒绝写入。请核对仓库、Contents 读写权限和请求限额。')
  if(!r.ok)throw Error('GitHub 暂时无法保存（'+r.status+'）。草稿仍在本页。')
  const {content}=await r.json()
  if(!content?.sha)throw Error('请在 GitHub 核对提交结果。')
  return content.sha
}
export function renderProfile(root,profile,selected) {
  const get=s=>root.querySelector(s)
  const el=(tag,text)=>{
    const node=document.createElement(tag)
    if(text!==undefined)node.textContent=text
    return node
  }
  get('.w-portrait img').alt=profile.name+' 的黑白头像'
  get('.w-portrait figcaption').replaceChildren(profile.name+' ',el('span','✧'))
  get('.w-id h2').replaceChildren(profile.name,el('span','.'))
  const sub=get('.w-id p')
  sub.replaceChildren(profile.tagline)
  if(profile.tagline&&profile.signature)sub.append(' ',el('i','✦'),' ')
  sub.append(profile.signature)
  get('.w-bio>p').textContent=profile.bio
  const tabs=get('.w-bio .w-talk'),answers=get('.w-answers')
  const focused=tabs.contains(document.activeElement)
  const wasSelected=[...tabs.children].findIndex(t=>t.getAttribute('aria-pressed')==='true')
  const index=Math.max(0,Math.min(selected??wasSelected,profile.topics.length-1))
  const arrow=answers.querySelector('svg')
  tabs.replaceChildren()
  answers.replaceChildren()
  profile.topics.forEach((topic,i)=>{
    const btn=el('button',topic.name)
    btn.type='button'
    const box=el('div')
    box.id='w-answer-'+i
    box.hidden=index!==i
    btn.setAttribute('aria-controls',box.id)
    btn.setAttribute('aria-pressed',index===i)
    tabs.append(btn)
    box.append(el('p',topic.text))
    if(topic.url){
      const link=el('a',topic.label+' ')
      link.className='w-link'
      link.href=topic.url
      link.append(arrow?arrow.cloneNode(true):'→')
      box.append(link)
    }
    answers.append(box)
  })
  if(focused)tabs.children[index].focus({preventScroll:true})
}
