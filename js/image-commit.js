// Shared by the editor and its publishing Worker. The caller validates the
// image formats and supplies a repository-scoped, non-redirecting REST client.
export async function commitImages(call,kind,sha,items,images,names=null){
  const problem=(status,message)=>Object.assign(Error(message),{status})
  const invalid=()=>problem(422,'图片名称、内容或引用无效，请检查后重试。')
  const conflict=()=>problem(409,'版本冲突。GitHub 上的内容已更新，请先核对最新版本。')
  const incomplete=()=>problem(502,'无法核实 GitHub 的文件版本，请稍后重试。')
  const isId=value=>typeof value==='string'&&/^[0-9a-f]{40}$/.test(value)
  const id=value=>{if(!isId(value))throw incomplete();return value}
  if(!['anime','links','posts'].includes(kind)||!isId(sha)||!Array.isArray(items)||
    !Array.isArray(images)||images.length>16)throw invalid()

  const encoder=new TextEncoder()
  async function blobId(bytes){
    const prefix=encoder.encode('blob '+bytes.byteLength+'\0')
    const raw=new Uint8Array(prefix.length+bytes.byteLength)
    raw.set(prefix);raw.set(bytes,prefix.length)
    const digest=await crypto.subtle.digest('SHA-1',raw)
    return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
  }
  const file=kind+'.json',text=JSON.stringify(items,null,2)+'\n'
  const revision=await blobId(encoder.encode(text))
  const refs=/https:\/\/raw\.githubusercontent\.com\/Mas-Qx\/Mas-Qx\.github\.io\/profile\/uploads\/([0-9a-f]{64}\.(?:jpg|png|webp|gif))(?=["'#?()\s<>\\\]])/g
  const required=new Set(Array.from(text.matchAll(refs),m=>m[1]))
  // A Markdown-aware caller can exclude literal sample URLs in code blocks.
  if(names)for(const name of required)if(!names.has(name))required.delete(name)
  const staged=new Map()
  let total=0
  for(const image of images){
    const {name,content}=image||{}
    if(!required.has(name)||typeof content!=='string'||!content.length||content.length>5592408)throw invalid()
    if(staged.has(name)){
      if(staged.get(name).content!==content)throw conflict()
      continue
    }
    let bin
    try{bin=atob(content)}catch{throw invalid()}
    total+=bin.length
    if(!bin.length||bin.length>4194304||total>10485760)throw invalid()
    const bytes=new Uint8Array(bin.length)
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)
    staged.set(name,{content,sha:await blobId(bytes),encoding:'base64'})
  }
  // Read the commit and tree by immutable IDs. Never build on the current
  // branch name after checking a revision from an earlier snapshot.
  async function inspect(){
    const ref=await call('/git/ref/heads/profile','GET')
    const head=id(ref?.object?.sha)
    const current=await call('/git/commits/'+head,'GET')
    const base=id(current?.tree?.sha)
    const result=await call('/git/trees/'+base+'?recursive=1','GET')
    if(result?.truncated!==false||!Array.isArray(result.tree))throw incomplete()
    const paths=new Map(result.tree.map(entry=>[entry.path,entry]))
    const regular=entry=>entry?.type==='blob'&&entry.mode==='100644'&&isId(entry.sha)
    const json=paths.get(file),folder=paths.get('uploads')
    if(!regular(json)||folder&&(folder.type!=='tree'||folder.mode!=='040000'))throw conflict()
    if(json.sha!==sha&&json.sha!==revision)throw conflict()
    const missing=[]
    for(const name of required){
      const path='uploads/'+name,remote=paths.get(path),local=staged.get(name)
      if(remote){
        if(!regular(remote)||local&&remote.sha!==local.sha)throw conflict()
      }else{
        if(!local)throw invalid()
        missing.push({path,...local})
      }
    }
    return {head,base,existing:json.sha,missing}
  }
  const matches=s=>s.existing===revision&&!s.missing.length
  const snapshot=await inspect()
  if(matches(snapshot))return {revision,commit:snapshot.head}
  if(snapshot.existing!==sha)throw conflict()

  const changes=[...snapshot.missing]
  if(snapshot.existing!==revision)changes.push({path:file,sha:revision,content:text,encoding:'utf-8'})
  const tree=[]
  for(const {path,sha,content,encoding} of changes){
    const blob=await call('/git/blobs','POST',{content,encoding})
    if(blob?.sha!==sha)throw incomplete()
    tree.push({path,mode:'100644',type:'blob',sha})
  }
  const root=await call('/git/trees','POST',{base_tree:snapshot.base,tree})
  const created=await call('/git/commits','POST',{
    message:'Publish '+kind+' with images from Firefly',parents:[snapshot.head],tree:id(root?.sha)
  })
  const commit=id(created?.sha)
  // Moving the ref is the only externally visible step. If another device
  // advanced it, GitHub rejects the non-fast-forward update.
  try{
    const updated=await call('/git/refs/heads/profile','PATCH',{sha:commit,force:false})
    if(updated?.object?.sha!==commit)throw incomplete()
    return {revision,commit}
  }catch(e){
    if(e.name==='AbortError'||e.status<500&&![408,409,422].includes(e.status))throw e
    let latest
    try{latest=await inspect()}
    catch(error){
      if(e.status===409||e.status===422)throw conflict()
      throw error
    }
    if(matches(latest))return {revision,commit:latest.head}
    if(latest.head!==snapshot.head||e.status===409||e.status===422)throw conflict()
    throw e
  }
}
