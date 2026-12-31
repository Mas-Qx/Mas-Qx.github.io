import {readForPublish} from './repository-read.js?v=7'
import {canSwitch} from './publish-route.js?v=1'

const api='https://api.github.com/repos/Mas-Qx/Mas-Qx.github.io/contents/'
const sha=/^[a-f0-9]{40}$/
function encode(text){
  const bytes=new TextEncoder().encode(text)
  let result=''
  for(let i=0;i<bytes.length;i+=16384)result+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(result)
}
function rejected(r){
  if(r.status===401)return 'GitHub 授权已失效，请更换令牌。'
  if(r.status===429||r.status===403&&(r.headers.has('retry-after')||r.headers.get('x-ratelimit-remaining')==='0'))
    return 'GitHub 请求已达限额，请稍后再试。'
  if([403,404].includes(r.status))return 'GitHub 拒绝写入，请核对仓库和 Contents 读写权限。'
  if([409,422].includes(r.status))return '版本冲突或提交未通过。请先下载草稿，核对 GitHub 上的最新内容。'
  return 'GitHub 拒绝提交（'+r.status+'）。修改仍保留在本页。'
}
async function attempt(url,key,body,signal){
  const controller=new AbortController()
  const abort=()=>controller.abort()
  signal?.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(abort,20000)
  try{
    const r=await fetch(url,{
      method:'PUT',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
      signal:controller.signal,body,headers:{Accept:'application/vnd.github+json','Content-Type':'application/json',Authorization:'Bearer '+key}
    })
    if(!r.ok){
      if(r.status===408||r.status>=500)return {uncertain:'GitHub 响应异常（'+r.status+'）'}
      return {error:rejected(r)}
    }
    const data=await r.json()
    return sha.test(data?.content?.sha)?{revision:data.content.sha,commit:data.commit?.sha}:{uncertain:'GitHub 未返回文件版本'}
  }catch{
    return {uncertain:controller.signal.aborted?'等待 GitHub 响应超时':'与 GitHub 的连接中断'}
  }finally{
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
  }
}

export async function publishFile(kind,text,revision,key,{signal,progress=()=>{},onCommit}={}){
  if(location.origin!=='https://mas-qx.github.io'||window.top!==window)throw Error('请单独打开正式博客的管理页面。')
  if(kind!=='about'&&!window.GlowContent.kinds.includes(kind))throw Error('栏目不存在。')
  if(!/^github_pat_[a-zA-Z0-9_]{20,}$/.test(key))throw Error('请使用本仓库的 GitHub 细粒度令牌。')
  if(!sha.test(revision))throw Error('未取得文件版本，请重新同步。')
  const url=api+kind+'.json'
  const body=JSON.stringify({message:'Update '+kind+' from Firefly',branch:'profile',sha:revision,content:encode(text)})
  const intended=JSON.stringify(JSON.parse(text))
  // Reuse the initial SHA even on retry. Never adopt a newer base silently.
  for(let n=0;n<2;n++){
    if(n)await new Promise(resolve=>setTimeout(resolve,1200))
    if(signal?.aborted)throw new DOMException('已取消','AbortError')
    progress(n?'重试发布…':'正在发布…')
    const result=await attempt(url,key,body,signal)
    if(result.error)throw Error(result.error)
    if(result.revision){
      if(sha.test(result.commit))onCommit?.(result.commit)
      return result.revision
    }
    progress('核实结果…')
    let current
    try{current=await readForPublish(kind,signal,key)}
    catch(e){
      if(!canSwitch(e))throw e
      throw Object.assign(Error(result.uncertain),{uncertain:true})
    }
    if(JSON.stringify(current.items)===intended)return current.revision
    if(current.revision!==revision)throw Error('版本冲突。GitHub 内容已变更，已停止重试，请下载草稿后对照合并。')
    if(n)throw Object.assign(Error(result.uncertain),{uncertain:true})
  }
}
