import {commitImages} from './image-commit.js?v=1'

export async function publishImages({kind,revision,items,images,refs,check,signal,progress}){
  let n=0
  async function call(path,method='GET',payload){
    const key=check()
    if(location.origin!=='https://mas-qx.github.io'||window.top!==window||
      !/^github_pat_[a-zA-Z0-9_]{20,220}$/.test(key)||!path.startsWith('/git/')||path.includes('..')||path.includes('\\'))
      throw Error('请在正式博客的管理页发布。')
    if(payload?.encoding==='base64')progress('上传图片 '+(++n)+' / '+images.length)
    if(path==='/git/refs/heads/profile')progress('提交修改…')
    const controller=new AbortController()
    const abort=()=>controller.abort()
    const timer=setTimeout(abort,method==='GET'?8000:40000)
    signal.addEventListener('abort',abort,{once:true})
    try{
      const headers={Authorization:'Bearer '+key,Accept:'application/vnd.github+json'}
      if(payload)headers['Content-Type']='application/json'
      const r=await fetch('https://api.github.com/repos/Mas-Qx/Mas-Qx.github.io'+path,{
        signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
        method,headers,body:payload?JSON.stringify(payload):undefined
      })
      if(!r.ok){
        const reason=({401:'授权已失效。',403:'GitHub 拒绝写入，请核对 Contents 权限或稍后重试。',409:'版本冲突，请先核对最新内容。',
          422:'GitHub 未接受本次图片或版本，请核对后重试。',429:'请求已达限额，请稍后再试。'})[r.status]
        throw Object.assign(Error(reason||'GitHub 暂时无法处理图片。'),{status:r.status,code:'HTTP'})
      }
      return await r.json()
    }catch(e){
      if(signal.aborted||e.status)throw e
      throw Object.assign(Error('图片上传连接中断。'),{code:'NETWORK'})
    }finally{
      clearTimeout(timer)
      signal.removeEventListener('abort',abort)
    }
  }
  return commitImages(call,kind,revision,items,images,refs)
}
