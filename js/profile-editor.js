import {clean,renderProfile,publish,serialize} from './profile-remote.js?v=8'
export function mount(onEdit=()=>{}){
  const node=(tag,text,cls)=>{
    const el=document.createElement(tag)
    if (text!=null) el.textContent=text
    if (cls) el.className=cls
    return el
  }
  function button(label,action,cls) {
    const el=node('button',label,cls)
    el.type='button'
    el.addEventListener('click',action)
    return el
  }
    const root=document.querySelector('.world-about')
    const get=s=>root.querySelector(s)
    const heading=get('.w-heading'), bio=get('.w-bio'), portrait=get('.w-portrait figcaption')
    const controls=node('div',null,'pf-tools')
    const state=node('span','正在读取 GitHub…','pf-status')
    state.setAttribute('role','status')
    heading.append(controls)
    controls.append(state)
    let saved,profile,active=0,mode='view'
    const editor=node('section',null,'pf-form')
    const footer=node('div',null,'pf-footer')
    const notice=node('span','','pf-notice')
    notice.setAttribute('role','status')
    const actions=node('div',null,'pf-actions')
    const edit=button('编辑资料',()=>setMode('edit'),'w-action')
    edit.insertAdjacentHTML('afterbegin','<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5 4 4m-15 11 5-1L21 7a2.8 2.8 0 0 0-4-4L5 15zM13 21h8"/></svg>')
    const cancel=button('取消',()=>{
      if(changed()&&!confirm('放弃这次修改？'))return
      profile=structuredClone(saved)
      setMode('view')
    })
    const preview=button('预览',()=>{
      if(mode==='edit'&&!verify())return
      setMode(mode==='edit'?'preview':'edit')
      if(mode==='preview') heading.scrollIntoView({block:'start'})
    },'pf-preview')
    const save=button('一键发布',authorize,'w-action')
    controls.append(edit)
    footer.append(notice,actions)
    actions.append(cancel,preview,save)
    bio.after(editor)
    root.append(footer)
    const tabs=get('.w-bio .w-talk')
    tabs.addEventListener('click', e=>{
      const btn=e.target.closest('button')
      if(!btn)return
      active=[...tabs.children].indexOf(btn)
      ;[...tabs.children].forEach((b,i)=>{
        b.setAttribute('aria-pressed',i===active)
        get('#'+b.getAttribute('aria-controls')).hidden=i!==active
      })
    })
    function changed(){return JSON.stringify(profile)!==JSON.stringify(saved)}
    function dirty(){
      save.disabled=!changed()
      onEdit()
      notice.textContent=changed()?'修改尚未发布':'修改后可预览，发布需 GitHub 写入权限'
      notice.classList.remove('pf-error')
    }
    function setMode(next) {
      mode=next
      active=Math.min(profile.topics.length-1,active)
      edit.hidden=mode!=='view'
      state.textContent=mode==='edit'?'正在编辑':mode==='preview'?'预览 · 尚未发布':''
      footer.hidden=mode==='view'
      root.classList.toggle('pf-editing',!footer.hidden)
      preview.textContent=mode==='edit'?'预览':'继续编辑'
      bio.hidden=mode==='edit'
      editor.hidden=!bio.hidden
      if (bio.hidden) buildForm()
      else render()
      dirty()
    }
    function render() { renderProfile(root,profile,active) }
    function field(obj,key,title,max,rows,placeholder='') {
      const label=node('label',null,'pf-field')
      const input=node(rows?'textarea':'input')
      if(rows)input.rows=rows
      input.value=obj[key]
      input.maxLength=max
      input.placeholder=placeholder
      input.name=key
      input.addEventListener('input',()=>{
        obj[key]=input.value
        if(key==='name'){
          if(obj===profile)portrait.replaceChildren(input.value+' ',node('span','✧'))
          else editor.querySelector('[aria-pressed=true]').textContent=input.value||'未命名'
        }
        dirty()
      })
      label.append(node('span',title),input)
      return label
    }
    function pair(a,b){
      const row=node('div',null,'pf-pair')
      row.append(a,b)
      return row
    }
    function buildForm() {
      const area=node('div',null,'pf-topics')
      editor.replaceChildren(field(profile,'name','昵称',40),
        pair(field(profile,'tagline','个性签名',80),field(profile,'signature','副签名',80)),
        field(profile,'bio','自我介绍',2400,3),area)
      topicForm()
    }
    function topicForm(){
      const list=profile.topics, topic=list[active]
      const picks=node('div',null,'w-talk')
      list.forEach((t,i)=>{
        const b=button(t.name||'未命名',()=>{active=i;topicForm()})
        b.setAttribute('aria-pressed',active===i)
        picks.append(b)
      })
      if(list.length<16)picks.append(button('＋ 新话题',()=>{
        active=list.push({name:'',text:'',label:'',url:''})-1
        topicForm();dirty()
        get('.pf-topics input').focus()
      },'pf-new'))
      const ops=node('div',null,'pf-ops')
      const move=dir=>{
        const next=active+dir
        list.splice(next,0,...list.splice(active,1))
        active=next
        topicForm();dirty()
      }
      const left=button('前移',()=>move(-1)),right=button('后移',()=>move(1))
      left.disabled=active===0
      right.disabled=active===list.length-1
      const remove=button('删除话题',()=>{
        if(!confirm('移除「'+(topic.name||'未命名')+'」？保存后生效。'))return
        list.splice(active,1)
        active=Math.min(active,list.length-1)
        topicForm();dirty()
      },'pf-remove')
      remove.disabled=list.length===1
      ops.append(left,right,remove)
      get('.pf-topics').replaceChildren(picks,pair(field(topic,'name','话题名称',24),ops),
        field(topic,'text','话题内容',2000,3),
        pair(field(topic,'label','链接文字',60,0,'可留空'),field(topic,'url','链接地址',1024,0,'/anime/ 或 https://…')))
    }
    function error(message) {
      notice.classList.add('pf-error')
      notice.textContent=message
    }
    function verify() {
      if (!profile.name.trim()||!profile.bio.trim()){
        error('请填写昵称和自我介绍。')
        get(profile.name.trim()?'[name=bio]':'[name=name]').focus()
        return false
      }
      for(const [i,topic] of profile.topics.entries()){
        let bad=''
        if (!topic.name.trim())bad='name'
        else if(!topic.text.trim())bad='text'
        else if(topic.label.trim()||topic.url){
          try {
            const u=new URL(topic.url,'https://mas-qx.github.io')
            if(!/^(?:\/(?!\/)|https:\/\/)/.test(topic.url)||/[\s\\]/.test(topic.url)||u.username||u.password)bad='url'
            else if(!topic.label.trim())bad='label'
          } catch {bad='url'}
        }
        if (bad){
          active=i;topicForm()
          error(bad==='url'?'地址请填 / 开头的路径或 HTTPS 网址。':bad==='label'?'请为链接填写文字。':'请补全话题名称和内容。')
          get('.pf-topics [name='+bad+']').focus()
          return false
        }
      }
      return true
    }
    const modal=document.querySelector('#pf-auth')
    const find=s=>modal.querySelector(s)
    const alert=find('[role=alert]')
    function authorize() {
      if (!changed()||!verify())return
      try { clean(profile) } catch (e) {error(e.message);return}
      const delta=Object.entries({name:'昵称',tagline:'个性签名',signature:'副签名',bio:'自我介绍',topics:'话题'})
        .filter(([field])=>JSON.stringify(saved[field])!==JSON.stringify(profile[field])).map(([,label])=>label)
      find('.pf-delta').textContent='已修改 '+delta.join('、')
      find('[data-copy]').textContent='复制内容'
      find('textarea').hidden=true
      alert.textContent=''
      find('details').open=false
      find('#pf-publish').textContent='确认发布'
      modal.showModal()
      if(profile.topics.length>=saved.topics.length)find('#pf-publish').click()
    }

    document.querySelector('#pf-theme').onclick=()=>{
      const html=document.documentElement
      html.dataset.theme=html.dataset.theme==='dark'?'light':'dark'
    }
    function resetSource(data){
      saved=data.items
      profile=structuredClone(saved)
      active=0
      setMode('view')
    }
    edit.hidden=true
    footer.hidden=editor.hidden=true
    return {
      dirty:changed,active:()=>mode!=='view',original:()=>saved,
      draft:()=>profile,serialize:()=>serialize(profile),
      open:resetSource,replace:resetSource,
      position:()=>({active}),
      loadDraft(items,position){
        profile=items
        active=Math.max(0,profile.topics.findIndex((t,i)=>JSON.stringify(t)!==JSON.stringify(saved.topics[i])))
        if(profile.topics[position?.active])active=position.active
        setMode('edit')
      },
      failure(){state.textContent='暂时无法打开资料，请重试。'},
      publish:(revision,key,options)=>publish(profile,revision,key,options),
      complete(){
        saved=structuredClone(profile)
        setMode('view')
        state.textContent='已提交到 GitHub'
        heading.scrollIntoView({block:'start'})
      }
    }
}
