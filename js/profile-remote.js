import {readRepository} from './repository-read.js?v=7'
export {readSnapshot} from './repository-read.js?v=7'
export const clean=window.GlowProfileSchema.clean
export async function readProfile(signal,editor=false,key) {
  const {items:profile,revision,source}=await readRepository('about',signal,editor,key)
  return {profile,revision,source}
}
export function serialize(profile) { return JSON.stringify(clean(profile),null,2)+'\n' }
export async function publish(profile,revision,key,options) {
  const {publishFile}=await import('./repository-write.js?v=6')
  return publishFile('about',serialize(profile),revision,key,options)
}
export function renderProfile(root,profile,selected) {
  const get=s=>root.querySelector(s)
  const el=(tag,text)=>{
    const node=document.createElement(tag)
    if(text!==undefined)node.textContent=text
    return node
  }
  // Keep matching Hexo nodes. Replacing an unchanged answer restarts its
  // entrance animation and can interrupt keyboard or screen-reader focus.
  const portrait=get('.w-portrait img'),caption=get('.w-portrait figcaption'),name=get('.w-id h2')
  const alt=profile.name+' 的黑白头像'
  if(portrait.alt!==alt)portrait.alt=alt
  if(caption.textContent!==profile.name+' ✧')caption.replaceChildren(profile.name+' ',el('span','✧'))
  if(name.textContent!==profile.name+'.')name.replaceChildren(profile.name,el('span','.'))
  const sub=get('.w-id p')
  const paired=Boolean(profile.tagline&&profile.signature)
  if(sub.textContent!==[profile.tagline,profile.signature].filter(Boolean).join(' ✦ ') || Boolean(sub.querySelector('i'))!==paired){
    sub.replaceChildren(profile.tagline)
    if(paired)sub.append(' ',el('i','✦'),' ')
    sub.append(profile.signature)
  }
  const bio=get('.w-bio>p')
  if(bio.textContent!==profile.bio)bio.textContent=profile.bio
  const tabs=get('.w-bio .w-talk'),answers=get('.w-answers')
  const active=tabs.querySelector('[aria-pressed="true"]')
  const oldIndex=[...tabs.children].indexOf(active)
  const chosen=profile.topics[oldIndex]?.name===active?.textContent
    ? oldIndex : profile.topics.findIndex(t=>t.name===active?.textContent)
  const index=Math.max(0,Math.min(selected??(chosen<0?oldIndex:chosen),profile.topics.length-1))
  const focused=active===document.activeElement
  const arrow=answers.querySelector('svg')
  profile.topics.forEach((topic,i)=>{
    let btn=tabs.children[i],box=answers.children[i]
    if(!btn){
      btn=el('button')
      btn.type='button'
      box=el('div')
      box.id='w-answer-'+i
      btn.setAttribute('aria-controls',box.id)
      box.append(el('p'))
      tabs.append(btn)
      answers.append(box)
    }
    if(btn.textContent!==topic.name)btn.textContent=topic.name
    if(btn.getAttribute('aria-pressed')!==String(index===i))btn.setAttribute('aria-pressed',index===i)
    if(box.hidden!==(index!==i))box.hidden=index!==i
    const text=box.querySelector('p'),link=box.querySelector('a')
    if(text.textContent!==topic.text)text.textContent=topic.text
    if(!topic.url)link?.remove()
    else if(!link||link.getAttribute('href')!==topic.url||link.firstChild?.nodeValue!==topic.label+' '){
      const next=link||el('a')
      next.className='w-link'
      next.href=topic.url
      next.replaceChildren(topic.label+' ',arrow?arrow.cloneNode(true):'→')
      if(!link)box.append(next)
    }
  })
  while(tabs.children.length>profile.topics.length){
    tabs.lastElementChild.remove()
    answers.lastElementChild.remove()
  }
  if(focused&&oldIndex!==index)tabs.children[index].focus({preventScroll:true})
}
