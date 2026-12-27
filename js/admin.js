import {binding,bind,unlock,forget} from './admin-device.js?v=1'
import {readRepository,readSnapshot,readForPublish} from './repository-read.js?v=2'
const $=s=>document.querySelector(s)
const gate=$('#gate'),form=$('#gate-form'),info=$('#gate-info'),error=$('#gate-error')
const name=$('#gate-name'),password=$('#gate-password'),repeat=$('#gate-confirm'),token=$('#gate-token')
const submit=$('#gate-submit'),change=$('#gate-rebind'),remove=$('#gate-forget')
const idleMs=15*60*1000
let key='',bound=false,setup=false,session=null,idleAt=0,navigating=false,authVersion=0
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
  info.textContent=first?'仅限站主。先用 GitHub 验证身份，再为这台设备设置独立密码。授权会加密保存在这个浏览器里。':'使用本机设置的博客密码解锁。换设备或清除站点数据后需要重新绑定。'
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
  authVersion++
  key=''
  session?.cancelRead()
  if($('#pf-auth')?.open)$('#pf-auth').close()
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
addEventListener('beforeunload',e=>{if(session?.dirty()){e.preventDefault();e.returnValue=''}})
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
  const api={
    dirty:editor.dirty,
    cancelRead(){reader?.abort();writer?.abort()},
    refresh,
    close(){api.cancelRead();editor.dispose?.()}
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
  $('#admin-exit').onclick=()=>{
    if(editor.dirty()&&!confirm('退出将放弃未保存的修改。确定退出？'))return
    api.close()
    session=null
    lock()
    location.replace('/about/')
  }
  const download=$('#admin-export')
  download.hidden=false
  download.onclick=()=>{
    if(!ready||!key)return
    const data=JSON.stringify(editor.draft(),null,2)+'\n'
    const href=URL.createObjectURL(new Blob([data],{type:'application/json;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=href
    link.download='firefly-'+kind+'-'+Date.now()+(revision?'-'+revision:'')+'.json'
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
      if(!match||match[1]!==kind||file.size>1048576)throw Error('请选择本栏目下载的 JSON 草稿，保留原文件名。')
      const raw=JSON.parse(await file.text())
      if(version!==authVersion||session!==api||dialog.open)return
      const items=kind==='about'?window.GlowProfileSchema.clean(raw):window.GlowContent.clean(kind,raw)
      if(same(items,editor.draft()))return setStatus('草稿与当前内容相同，无需导入。')
      if(match[2]&&match[2]!==revision)throw Error('草稿对应的版本与本页不同。请同步最新内容后对照合并，未替换当前编辑。')
      const prompt=(!match[2]?'旧版草稿没有版本号，请在发布前核对其他设备的修改。\n':'')+
        (editor.dirty()?'导入会替换本页未保存的修改。\n':'')
      if(prompt&&!confirm(prompt+'确定导入到编辑器？导入不会自动发布。'))return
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
    const label=publish.innerHTML
    publish.disabled=true
    warn.textContent=''
    reader?.abort()
    $('#admin-retry').disabled=false
    writer=new AbortController()
    const {signal}=writer
    const version=authVersion
    const active=()=>version===authVersion&&session===api&&dialog.open&&!signal.aborted
    const progress=text=>{if(active())publish.textContent=text}
    try{
      progress('核对版本…')
      const intended=editor.serialize()
      const latest=await readForPublish(kind,signal,requireKey())
      if(!active())return
      let updated=latest.revision
      if(!same(latest.items,JSON.parse(intended))){
        if(!same(latest.items,editor.original())){
          setStatus('GitHub 版本已变更，保留了本页草稿。',true)
          throw Error('版本冲突。请下载或复制草稿，另开页面对照最新内容后合并。')
        }
        progress('正在发布…')
        updated=await editor.publish(latest.revision,requireKey(),{signal,progress})
      }
      if(!active())return
      if(editor.serialize()!==intended)throw Error('草稿已有新改动，请先下载并重新核对。')
      revision=updated
      editor.complete(updated)
      dialog.close()
      setStatus('已发布到 GitHub。')
    }catch(e){
      if(!active())return
      warn.textContent=['NETWORK','TIMEOUT','OFFLINE','HTTP'].includes(e.code)?
        '无法连接 GitHub 写入接口，本次尚未提交。请下载草稿，或使用下方备用方式。':
        e.message||'无法确认提交结果，草稿仍在本页。'
      dialog.querySelector('details').open=true
    }
    finally{publish.innerHTML=label;publish.disabled=false}
  }
  refresh()
  return api
}
async function mount(){
  const kind=document.body.dataset.kind
  const version=authVersion
  const mod=kind==='about'?await import('./profile-editor.js?v=3'):await import('./content-editor.js?v=3')
  if(!key||version!==authVersion)return
  const editor=mod.mount()
  session=startSession(kind,editor)
}
function reveal(){
  gate.hidden=true
  $('#admin').hidden=false
  window.scrollTo(0,0)
}
change.onclick=()=>showLogin(!setup)
remove.onclick=async()=>{
  if(!confirm('解除绑定会清除此浏览器里的加密授权。下次登录需要重新绑定。确定继续？'))return
  try{await forget();bound=false;lock()}catch(e){error.textContent=e.message}
}
form.onsubmit=async event=>{
  event.preventDefault()
  if(submit.disabled)return
  const version=++authVersion
  const label=submit.querySelector('span')
  const old=label.textContent
  error.textContent=''
  submit.disabled=change.disabled=remove.disabled=true
  label.textContent=setup?'正在验证 GitHub 账号…':'解锁中…'
  try{
    const result=setup?await bind(name.value,password.value,repeat.value,token.value.trim()):await unlock(name.value,password.value)
    if(version!==authVersion)return
    key=result
    bound=true
    touch()
    wipe()
    if(session)session.refresh()
    else await mount()
    if(key)reveal()
  }catch(e){
    key=''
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
  if(session?.dirty()&&!confirm('切换栏目将放弃未保存的修改。确定继续？'))return
  navigating=true
  const shell=$('#admin')
  shell.inert=true
  try{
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
