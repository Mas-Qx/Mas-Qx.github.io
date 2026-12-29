import {showReview} from './editor-review.js?v=1'
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const time=value=>new Date(value).toLocaleTimeString('zh-CN',{hour12:false})
export function manageDrafts({kind,editor,getVault,getRevision,download}){
  const shell=document.querySelector('#admin')
  const q=s=>shell.querySelector(s)
  const about=kind==='about',notice=q('.pf-notice')||q('#cm-status')
  const recovery=q('.ed-recover'),restore=q('#ed-restore'),discard=q('#ed-discard')
  const badge=q('#ed-local')||document.createElement('span')
  if(about){
    const wrapper=document.createElement('div')
    wrapper.className='ed-feedback'
    notice.before(wrapper)
    badge.id='ed-local'
    badge.setAttribute('role','status')
    wrapper.append(notice,badge)
  }
  const add=(id,text)=>{
    const b=document.createElement('button')
    b.id=id;b.type='button';b.textContent=text
    badge.parentElement.append(b)
    return b
  }
  const save=add('ed-save','存草稿'),review=add('ed-review','查看改动')
  save.title='只保存在本机（Ctrl / ⌘ + S）'
  save.setAttribute('aria-keyshortcuts','Control+s Meta+s')
  const abort=new AbortController()
  let expected=null,pending=null,ready=false,loaded=false,closed=false,blocked=false
  let version=0,written=0,debounce,deadline,chain=Promise.resolve(true)
  const changed=()=>ready&&editor.dirty()
  function status(text,warn=false){
    badge.textContent=text
    badge.dataset.warn=String(warn)
    review.disabled=!changed()
    save.disabled=!changed()||!!pending||blocked||!loaded
  }
  function fail(error){
    blocked=!!error?.conflict
    status(blocked?error.message:'本机未能保存，请下载草稿备份。',true)
    return false
  }
  function compare(doc){
    showReview({kind,before:editor.original(),after:doc?.items||editor.draft(),
      images:doc?.images||editor.attachments?.()||[],stale:!!doc&&!same(doc.base,editor.original())})
  }
  function showPending(){
    if(!pending||closed)return
    const mismatch=!same(pending.base,editor.original())
    const saved=new Date(pending.date)
    recovery.hidden=false
    q('#ed-found').textContent='本机草稿 · '+saved.toLocaleDateString('zh-CN')+' '+time(saved)+
      (pending.images.length?' · 含 '+pending.images.length+' 张待发布图片':'')
    restore.disabled=mismatch
    q('#ed-description').textContent=mismatch?
      '草稿基于另一版内容，暂不替换。请同步后对比，或下载副本。':
      '可从上次停下的位置继续写。恢复或删除这份草稿后，本机自动保存才会继续。'
    status('有待处理的本机草稿',true)
  }
  function clearClock(){clearTimeout(debounce);clearTimeout(deadline);deadline=null}
  // Serialize before queueing so a later edit cannot alter this revision.
  // Never run publication validation here: an unfinished title is recoverable.
  function flush(force=false){
    clearClock()
    const vault=getVault()
    if(closed||!vault||!ready||editor.processing?.())return Promise.resolve(false)
    if(!loaded||blocked||pending)return Promise.resolve(!changed())
    if(!force&&written===version)return chain
    const seq=version
    let doc
    try{
      if(changed())doc=structuredClone({date:Date.now(),base:editor.original(),revision:getRevision(),
        items:editor.draft(),images:editor.attachments?.()||[],position:editor.position?.()})
    }catch(e){return Promise.resolve(fail(e))}
    if(doc)status('正保存到本机…')
    chain=chain.then(async()=>{
      if(blocked)return false
      expected=await vault.write(kind,expected,doc)
      written=seq
      if(seq===version&&!closed)status(doc?'已存本机 · '+time(doc.date):'')
      return true
    }).catch(fail)
    return chain
  }
  function edit(){
    if(closed||!ready)return
    version++
    if(pending||blocked){
      review.disabled=!changed()
      if(pending)showPending()
      return
    }
    if(!loaded)return
    if(!changed()){flush();return}
    status('等待保存到本机')
    clearTimeout(debounce)
    debounce=setTimeout(()=>flush(),700)
    // Also checkpoint long, uninterrupted writing sessions.
    if(!deadline)deadline=setTimeout(()=>flush(),5000)
  }
  async function opened(){
    if(ready){showPending();return}
    ready=true
    status('正在检查本机草稿…')
    try{
      const doc=await getVault().read(kind)
      if(closed)return
      loaded=true
      if(doc){
        expected=doc.id
        pending=doc
        showPending()
      }else{
        status('')
        if(changed())edit()
      }
    }catch{
      blocked=true
      status('无法读取本机草稿，请先下载当前编辑备份。',true)
    }
  }
  restore.onclick=async()=>{
    const doc=pending,vault=getVault(),seq=version
    if(!doc||!vault||editor.processing?.()||!same(doc.base,editor.original()))return
    if(changed()&&!confirm('要用本机草稿替换当前未保存的编辑吗？'))return
    restore.disabled=discard.disabled=true
    try{
      const items=structuredClone(doc.items)
      const apply=doc.images.length?await editor.restoreImages(items,doc.images):null
      if(closed||getVault()!==vault||version!==seq||pending!==doc||editor.processing?.()||
         !same(doc.base,editor.original())||q('#pf-auth').open)return
      apply?.()
      if(!apply)editor.clearImages?.()
      editor.loadDraft(items,doc.position)
      pending=null
      recovery.hidden=true
      written=version
      status('已恢复本机草稿 · '+time(doc.date))
    }catch{status('草稿恢复失败，请下载副本留存。',true)}
    finally{discard.disabled=false;if(pending)showPending()}
  }
  discard.onclick=async()=>{
    const vault=getVault()
    if(!vault||!pending||!confirm('删除这份本机草稿及其中的待发布图片？不会更改博客。'))return
    restore.disabled=discard.disabled=true
    try{
      expected=await vault.write(kind,expected,null)
      pending=null
      recovery.hidden=true
      status('')
      if(changed())edit()
    }catch(e){fail(e)}
    finally{discard.disabled=false;if(pending)showPending()}
  }
  q('#ed-compare').onclick=()=>{if(pending&&getVault())compare(pending)}
  q('#ed-backup').onclick=()=>{if(pending&&getVault())download(pending.items,pending.images,pending.revision)}
  review.onclick=()=>{
    if(!getVault()||!changed())return
    try{compare()}catch{status('请先检查图片地址再查看改动。',true)}
  }
  save.onclick=()=>flush(true)
  document.addEventListener('keydown',e=>{
    if(!ready||!getVault()||e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey)||
       e.key.toLowerCase()!=='s'||shell.querySelector('dialog[open]'))return
    e.preventDefault()
    if(pending){recovery.scrollIntoView({block:'center'});return}
    if(changed())flush(true)
  },{signal:abort.signal})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&changed())flush()
  },{signal:abort.signal})
  return {
    edit,opened,flush,
    unsafe:()=>!!editor.processing?.()||changed()&&(!!pending||!loaded||blocked||written!==version),
    async leave(){
      if(editor.processing?.())return false
      if(!changed()&&!pending){await chain;return true}
      if(!changed())return true
      if(await flush()&&written===version)return true
      return confirm('当前修改没有保存到本机。继续离开会丢失这些修改，确定离开？')
    },
    dispose(){closed=true;abort.abort();clearClock()}
  }
}
