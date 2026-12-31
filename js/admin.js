import {binding,bind,unlock,forget} from './admin-device.js?v=3'
import {openVault} from './draft-vault.js?v=1'
import {manageDrafts} from './editor-drafts.js?v=1'
import {readRepository,readSnapshot} from './repository-read.js?v=7'
import {saveToBlog} from './save-to-blog.js?v=6'
const $=s=>document.querySelector(s)
const gate=$('#gate'),form=$('#gate-form'),info=$('#gate-info'),error=$('#gate-error')
const name=$('#gate-name'),password=$('#gate-password'),repeat=$('#gate-confirm'),token=$('#gate-token')
const submit=$('#gate-submit'),change=$('#gate-rebind'),remove=$('#gate-forget')
const idleMs=15*60*1000
let key='',vault=null,bound=false,setup=false,session=null,idleAt=0,navigating=false,authVersion=0
const allowed=new Set(['/edit/','/link/edit/','/anime/edit/','/quotes/edit/','/posts/edit/','/about/edit/'])
const theme=document.documentElement
try{theme.dataset.theme=localStorage.getItem('glow-theme')||(new Date().getHours()>=18||new Date().getHours()<6?'dark':'light')}catch{theme.dataset.theme='light'}
function wipe(){token.value=password.value=repeat.value=''}
function showLogin(first){
  setup=first
  wipe()
  error.textContent=''
  $('#gate-setup').hidden=$('#gate-confirm-label').hidden=!first
  repeat.required=token.required=first
  password.autocomplete=first?'new-password':'current-password'
  $('#gate-heading').textContent=first?(bound?'重新绑定此浏览器':'首次绑定此浏览器'):'登录管理后台'
  info.textContent=first?'仅限站主。授权会加密保存在此浏览器。GitHub 直连失败时，由你的 Firefly 云端接口代转本次授权。':'用本机博客密码解锁。发布时会自动选择可用线路，云端备用接口仅在需要时转发 GitHub 授权和内容。'
  $('#gate-pass-title').textContent=first?'设置博客密码':'博客密码'
  password.placeholder=first?'至少 12 个字符':'输入博客密码'
  submit.querySelector('span').textContent=first?'验证并绑定':'登录'
  change.hidden=!bound
  remove.hidden=!bound||first
  change.textContent=first?'返回登录':'更换令牌或忘记密码'
  form.hidden=false
  gate.hidden=false
  $('#admin').hidden=true
}
function lock(){
  if(key)session?.drafts.flush()
  authVersion++
  key=''
  vault=null
  session?.cancelRead()
  document.querySelectorAll('#admin dialog[open]').forEach(modal=>modal.close())
  showLogin(!bound)
  if(session?.dirty())info.textContent='页面已锁定。解锁后可继续编辑此页未保存的草稿。'
  window.scrollTo(0,0)
}
const touch=()=>{if(key)idleAt=Date.now()+idleMs}
for(const event of ['pointerdown','keydown','input','scroll'])addEventListener(event,e=>{
  if(!e.isTrusted||!key)return
  if(Date.now()>=idleAt)lock()
  else touch()
},{capture:true,passive:true})
setInterval(()=>{if(key&&Date.now()>=idleAt)lock()},10000)
document.addEventListener('visibilitychange',()=>{if(key&&Date.now()>=idleAt)lock()})
addEventListener('pagehide',()=>{if(key||!form.hidden)lock();wipe()})
addEventListener('beforeunload',e=>{if(session?.drafts.unsafe()){e.preventDefault();e.returnValue=''}})
function requireKey(){
  if(!key||Date.now()>=idleAt)throw Error('请先登录管理后台。')
  return key
}
function setStatus(value,warn=false){
  $('#admin-sync').textContent=value
  $('#admin-sync').dataset.warn=String(warn)
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function startSession(kind,editor){
  let reader,writer,revision,ready=false
  const upload=$('#admin-import'),filePicker=$('#admin-file')
  const drafts=manageDrafts({kind,editor,getVault:()=>vault,getRevision:()=>revision,download:downloadItems})
  const api={
    dirty:editor.dirty,drafts,
    cancelRead(){reader?.abort();writer?.abort()},
    refresh,
    close(){api.cancelRead();drafts.dispose();editor.dispose?.()}
  }
  function showFailure(e){
    const msg=e?.message||'暂时无法连接 GitHub。'
    setStatus(ready?'当前是上次读取的副本。'+msg+' 可继续编辑并下载草稿。':msg+' 请点「同步」重试。',true)
    if(!ready)editor.failure()
  }
  async function refresh(){
    if(!key)return
    reader?.abort()
    reader=new AbortController()
    const {signal}=reader
    const retry=$('#admin-retry')
    retry.disabled=true
    setStatus(ready?'正在核对 GitHub 版本…':'正在读取站内副本和 GitHub…')
    let gotRemote=false
    const remote=readRepository(kind,signal,true,requireKey())
    function present(data){
      if(signal.aborted)return
      try{
        if(!ready){
          editor.open(data)
          ready=true
          upload.disabled=false
        }else if(!same(data.items,editor.original())){
          if(editor.dirty()||editor.active()){
            setStatus('GitHub 已有更新，当前编辑未被替换。请下载草稿，再重新同步。',true)
            return
          }
          editor.replace(data)
        }
        revision=data.revision
        drafts.opened()
        if(data.source==='snapshot'){
          const date=new Date(data.generatedAt).toLocaleString('zh-CN',{hour12:false})
          setStatus('已打开 '+date+' 的站内副本，正在核对 GitHub…')
        }else{
          setStatus(data.source==='api'?'已与 GitHub 同步':'已从 GitHub 备用地址读取，发布时会核对版本。')
        }
      }catch{
        setStatus('页面无法显示这份内容，请刷新并检查文件格式。',true)
        if(!ready)editor.failure()
      }
    }
    const local=ready?Promise.resolve():readSnapshot(kind,signal).then(data=>{
      if(!gotRemote)present(data)
    }).catch(()=>{})
    try{
      const data=await remote
      gotRemote=true
      present(data)
    }catch(e){
      await local
      if(!signal.aborted)showFailure(e)
    }finally{if(!signal.aborted)retry.disabled=false}
  }
  $('#admin-retry').onclick=refresh
  $('#admin-lock').onclick=lock
  $('#admin-exit').onclick=async()=>{
    if(editor.processing?.())return setStatus('图片还在处理中，请稍候再退出。',true)
    if(!await drafts.leave()||session!==api||!key)return
    api.close()
    session=null
    lock()
    location.replace('/about/')
  }
  const download=$('#admin-export')
  download.hidden=false
  download.onclick=()=>{
    if(!ready||!key)return
    let images
    try{images=editor.attachments?.()||[]}catch{
      setStatus('图片引用不完整。请检查后再下载，以免草稿丢失图片。',true)
      return
    }
    downloadItems(editor.draft(),images,revision)
  }
  function downloadItems(items,images,sourceRevision){
    const doc=images.length?{format:'firefly-images-v1',kind,items,images}:items
    const data=JSON.stringify(doc,null,2)+'\n'
    const href=URL.createObjectURL(new Blob([data],{type:'application/json;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=href
    link.download='firefly-'+kind+'-'+Date.now()+(sourceRevision?'-'+sourceRevision:'')+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(href),2000)
  }
  const dialog=$('#pf-auth'),publish=$('#pf-publish'),warn=dialog.querySelector('[role=alert]')
  dialog.querySelector('[data-export]').onclick=download.onclick
  upload.onclick=()=>{if(ready&&key)filePicker.click()}
  filePicker.onchange=async()=>{
    const file=filePicker.files[0],version=authVersion
    filePicker.value=''
    if(!file||!ready||!key)return
    try{
      const match=/^firefly-(about|anime|links|quotes|posts)-\d{13}(?:-([a-f0-9]{40}))?(?: \(\d+\))?\.json$/.exec(file.name)
      if(!match||match[1]!==kind||file.size>16777216)throw Error('请选择本栏目下载的 JSON 草稿，保留原文件名。')
      const raw=JSON.parse(await file.text())
      if(version!==authVersion||session!==api||dialog.open)return
      const bundle=raw?.format==='firefly-images-v1'
      if(bundle&&(raw.kind!==kind||!editor.restoreImages||!Array.isArray(raw.images)))throw Error('图片草稿与当前栏目不匹配。')
      const value=bundle?raw.items:raw
      const items=kind==='about'?window.GlowProfileSchema.clean(value):window.GlowContent.clean(kind,value)
      if(!bundle&&same(items,editor.draft()))return setStatus('草稿与当前内容相同，无需导入。')
      if(match[2]&&match[2]!==revision)throw Error('草稿对应的版本与本页不同。请同步最新内容后对照合并，未替换当前编辑。')
      const restore=await editor.restoreImages?.(items,bundle?raw.images:[])
      if(version!==authVersion||session!==api||dialog.open)return
      const prompt=(!match[2]?'旧版草稿没有版本号，请在发布前核对其他设备的修改。\n':'')+
        (editor.dirty()?'导入会替换本页未保存的修改。\n':'')
      if(prompt&&!confirm(prompt+'确定导入到编辑器？导入不会自动发布。'))return
      restore?.()
      editor.loadDraft(items)
      setStatus('已导入草稿，尚未发布。请核对内容后再保存。')
    }catch(e){
      if(version===authVersion&&session===api)setStatus(e instanceof SyntaxError||e instanceof TypeError?'草稿格式不正确，当前内容未替换。':e.message,true)
    }
  }
  dialog.querySelectorAll('[data-close]').forEach(btn=>btn.onclick=()=>{if(!publish.disabled)dialog.close()})
  dialog.addEventListener('cancel',e=>{if(publish.disabled)e.preventDefault()})
  dialog.querySelector('[data-copy]').onclick=async()=>{
    const data=editor.serialize()
    try{await navigator.clipboard.writeText(data);dialog.querySelector('[data-copy]').textContent='已复制'}
    catch{const area=dialog.querySelector('textarea');area.value=data;area.hidden=false;area.select()}
  }
  publish.onclick=async()=>{
    if(!key||publish.disabled||!editor.dirty())return
    drafts.flush()
    const label=publish.innerHTML
    publish.disabled=true
    warn.textContent=''
    reader?.abort()
    $('#admin-retry').disabled=false
    writer=new AbortController()
    const {signal}=writer
    const version=authVersion
    const active=()=>version===authVersion&&session===api&&dialog.open&&!signal.aborted
    const hint=dialog.querySelector('.pf-hint')
    const progress=text=>{
      if(!active())return
      publish.textContent=text
      hint.textContent=text==='本机发布中…'?'正在通过这台电脑的 Git 发布。首次使用时，请允许博客访问本地网络。':
        text==='云端发布中…'?'正在通过你的 Firefly 云端接口核对并发布。':
        text.startsWith('上传图片')?'正在上传新图片，全部完成后会和文字一起提交。':
        text==='提交修改…'?'正在提交图片和文字，请保留此页。':
        '正在核对 GitHub 文件版本，请保留此页。'
    }
    try{
      const intended=editor.serialize()
      const {revision:updated}=await saveToBlog({kind,editor,revision,signal,progress,getKey:requireKey})
      if(!active())return
      if(editor.serialize()!==intended)throw Error('草稿已有新改动，请先下载并重新核对。')
      revision=updated
      editor.complete(updated)
      dialog.close()
      setStatus('已发布到 GitHub。')
    }catch(e){
      if(!active())return
      hint.textContent='修改仍保留在此页。重试时会先核对是否已经发布。'
      warn.textContent=e.code==='OFFLINE'?'当前处于离线状态。请保留这个页面，联网后重试发布。':
        e.message||'无法确认提交结果，草稿仍在本页。'
      if(warn.textContent.includes('冲突'))setStatus('GitHub 版本已变更，保留了本页草稿。',true)
    }
    finally{publish.innerHTML=label;publish.disabled=false;if(warn.textContent)publish.textContent='重试发布'}
  }
  refresh()
  return api
}
async function mount(){
  const kind=document.body.dataset.kind
  const version=authVersion
  const mod=kind==='about'?await import('./profile-editor.js?v=9'):await import('./content-editor.js?v=13')
  if(!key||version!==authVersion)return
  let current
  const editor=mod.mount(()=>current?.drafts.edit())
  current=session=startSession(kind,editor)
}
function reveal(){
  gate.hidden=true
  $('#admin').hidden=false
  window.scrollTo(0,0)
}
change.onclick=()=>showLogin(!setup)
remove.onclick=async()=>{
  if(!confirm('解除绑定会清除此浏览器里的加密授权和五个栏目的本机草稿。请先登录并备份需要的草稿。确定继续？'))return
  try{await forget();bound=false;session?.close();session=null;lock();location.reload()}catch(e){error.textContent=e.message}
}
form.onsubmit=async event=>{
  event.preventDefault()
  if(submit.disabled)return
  if(setup&&bound&&!confirm('重新绑定会清除旧密码下的本机草稿。需要保留时请先登录下载。确定重新绑定？'))return
  const version=++authVersion
  const label=submit.querySelector('span')
  const old=label.textContent
  error.textContent=''
  submit.disabled=change.disabled=remove.disabled=true
  label.textContent=setup?'正在验证 GitHub 账号…':'解锁中…'
  try{
    let nextVault
    const unlocked=(secret,transaction)=>{nextVault=openVault(secret,transaction)}
    const result=setup?await bind(name.value,password.value,repeat.value,token.value.trim(),unlocked):await unlock(name.value,password.value,unlocked)
    if(version!==authVersion)return
    if(setup&&session){wipe();session.close();session=null;location.reload();return}
    vault=nextVault
    key=result
    bound=true
    touch()
    wipe()
    if(session)session.refresh()
    else await mount()
    if(key)reveal()
  }catch(e){
    key=''
    vault=null
    password.value=repeat.value=''
    if(version===authVersion)error.textContent=e.message||'无法打开管理页，请刷新后重试。'
  }finally{
    submit.disabled=change.disabled=remove.disabled=false
    label.textContent=old
  }
}
// Keep this tab's unlock in memory while changing sections. Never put it in URLs or web storage.
document.addEventListener('click',async e=>{
  const a=e.target.closest('#admin a[href]')
  if(!key||!a||a.target||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
      a.origin!==location.origin||!allowed.has(a.pathname))return
  e.preventDefault()
  if(navigating||a.pathname===location.pathname)return
  navigating=true
  const shell=$('#admin')
  shell.inert=true
  try{
    if(session&&!await session.drafts.leave())return setStatus('待发布图片或草稿尚未保存，已保留当前栏目。',true)
    if(!key)return
    const r=await fetch(a.pathname,{cache:'no-cache',redirect:'error',signal:AbortSignal.timeout?.(15000)})
    if(!r.ok)throw Error()
    const doc=new DOMParser().parseFromString(await r.text(),'text/html')
    const next=doc.querySelector('#admin')
    if(!next||!doc.body.dataset.kind)throw Error()
    if(!key)return
    session?.close()
    session=null
    shell.replaceWith(next)
    document.title=doc.title
    document.body.className=doc.body.className
    document.body.dataset.kind=doc.body.dataset.kind
    history.replaceState(null,'',a.pathname)
    await mount()
    if(key)reveal()
  }catch{
    if(!shell.isConnected)location.reload()
    else setStatus('栏目加载失败，检查网络后再试。',true)
  }finally{shell.inert=false;navigating=false}
})
async function init(){
  if(window.top!==window||location.origin!=='https://mas-qx.github.io'){
    info.textContent='请单独打开正式博客的管理页面。'
    return
  }
  if(!crypto.subtle||!window.indexedDB){info.textContent='此浏览器不支持加密存储，请用新版浏览器打开。';return}
  try{bound=Boolean(await binding());showLogin(!bound)}
  catch{info.textContent='无法访问设备存储，请使用普通浏览窗口并允许本站保存数据。'}
}
init()
