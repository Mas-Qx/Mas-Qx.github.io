import {readRepository} from './repository-read.js?v=4'
export {readSnapshot} from './repository-read.js?v=4'
const cache=new Map()
const {clean}=window.GlowContent
export {clean}
// Readers share a short per-tab cache across PJAX visits. Editors always read a fresh blob revision.
export async function readContent(kind,signal,editor=false,key){
  if(signal?.aborted)throw new DOMException('读取已取消。','AbortError')
  const previous=cache.get(kind)
  if(!editor&&previous&&Date.now()-previous.time<45000)return structuredClone(previous.data)
  const data=await readRepository(kind,signal,editor,key)
  if(!editor)cache.set(kind,{time:Date.now(),data:structuredClone(data)})
  return data
}
export function serialize(kind,items){return JSON.stringify(clean(kind,items),null,2)+'\n'}
export async function publishContent(kind,items,revision,key,options){
  const {publishFile}=await import('./repository-write.js?v=3')
  const updated=await publishFile(kind,serialize(kind,items),revision,key,options)
  cache.delete(kind)
  return updated
}
