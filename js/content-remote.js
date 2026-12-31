import {readRepository} from './repository-read.js?v=7'
export {readSnapshot} from './repository-read.js?v=7'
const cache=new Map()
const {clean}=window.GlowContent
export {clean}
// Readers share a short per-tab cache across PJAX visits. Editors always read a fresh blob revision.
export async function readContent(kind,signal,editor=false,key){
  if(signal?.aborted)throw new DOMException('读取已取消。','AbortError')
  const previous=cache.get(kind)
  const publicData=window.FireflyPublic
  const base=publicData?.stamp(kind)
  if(!editor&&previous&&previous.base===base&&Date.now()-previous.time<10000){
    const copy=structuredClone(previous.data)
    copy.items=publicData?.peek(kind)||copy.items
    return copy
  }
  const data=await readRepository(kind,signal,editor,key)
  if(!editor&&base===publicData?.stamp(kind)){
    data.items=publicData?.remember(kind,data.items)||data.items
    cache.set(kind,{time:Date.now(),base,data:structuredClone(data)})
  }
  return data
}
export function serialize(kind,items){return JSON.stringify(clean(kind,items),null,2)+'\n'}
export async function publishContent(kind,items,revision,key,options){
  const {publishFile}=await import('./repository-write.js?v=6')
  const updated=await publishFile(kind,serialize(kind,items),revision,key,options)
  cache.delete(kind)
  return updated
}
