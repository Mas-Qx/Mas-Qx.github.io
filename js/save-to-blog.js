import {readForPublish} from './repository-read.js?v=7'
import {canSwitch,publishThroughSite,publishLocally} from './publish-route.js?v=2'
import {publishImages} from './git-images.js?v=1'

function recent(kind,result,text){
  // This path is reached only after GitHub confirmed the exact serialized data.
  // Never persist the editor instance, an unconfirmed draft or a token.
  try{window.FireflyPublic?.published(kind,JSON.parse(text))}catch{}
  try{
    const k='firefly-release-'+kind
    if(/^[a-f0-9]{40}$/.test(result.commit))
      localStorage.setItem(k,JSON.stringify({commit:result.commit,until:Date.now()+15000}))
    else localStorage.removeItem(k)
  }catch{}
  return result
}

// Each route checks the same base version. Only transport failures can switch
// routes, never an invalid login, a permission error or a concurrent edit.
export async function saveToBlog({kind,editor,revision,signal,progress,getKey}){
  const text=editor.serialize()
  const images=editor.attachments?.()||[]
  const refs=editor.imageRefs?.()
  const check=()=>{
    if(signal.aborted)throw new DOMException('已取消','AbortError')
    if(editor.serialize()!==text)throw Error('草稿已变动，已保留新内容，请检查后再试。')
    return getKey()
  }
  try{
    progress('核对版本…')
    const current=await readForPublish(kind,signal,check(),3800)
    check()
    const remote=JSON.stringify(current.items)
    if(remote===JSON.stringify(JSON.parse(text)))return recent(kind,{revision:current.revision},text)
    if(remote!==JSON.stringify(editor.original()))throw Error('版本冲突。GitHub 已有其他修改，请核对后再发布。')
    revision=current.revision
    progress('正在发布…')
    if(images.length||refs?.size){
      const result=await publishImages({kind,revision,items:JSON.parse(text),images,refs,check,signal,progress})
      return recent(kind,result,text)
    }
    let commit
    const updated=await editor.publish(revision,check(),{signal,progress,onCommit:sha=>{commit=sha}})
    return recent(kind,{revision:updated,commit},text)
  }catch(e){
    if(!canSwitch(e)||signal.aborted)throw e
  }
  if(!revision)throw Error('页面还没有文件版本，请先同步。')
  if(/Win/i.test(navigator.userAgentData?.platform||navigator.platform||'')){
    progress('本机发布中…')
    check()
    try{
      return recent(kind,await publishLocally(kind,revision,text,signal,images),text)
    }catch(e){if(!e.unavailable||signal.aborted)throw e}
  }
  progress('云端发布中…')
  return recent(kind,await publishThroughSite(kind,check(),revision,text,signal,images,true),text)
}
