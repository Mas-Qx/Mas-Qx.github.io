import {readRepository} from './repository-read.js?v=3'
export {readSnapshot} from './repository-read.js?v=3'
export const clean=window.GlowProfileSchema.clean
export async function readProfile(signal,editor=false,key) {
  const {items:profile,revision,source}=await readRepository('about',signal,editor,key)
  return {profile,revision,source}
}
export function serialize(profile) { return JSON.stringify(clean(profile),null,2)+'\n' }
export async function publish(profile,revision,key,options) {
  const {publishFile}=await import('./repository-write.js?v=2')
  return publishFile('about',serialize(profile),revision,key,options)
}
export function renderProfile(root,profile,selected) {
  const get=s=>root.querySelector(s)
  const el=(tag,text)=>{
    const node=document.createElement(tag)
    if(text!==undefined)node.textContent=text
    return node
  }
  get('.w-portrait img').alt=profile.name+' 的黑白头像'
  get('.w-portrait figcaption').replaceChildren(profile.name+' ',el('span','✧'))
  get('.w-id h2').replaceChildren(profile.name,el('span','.'))
  const sub=get('.w-id p')
  sub.replaceChildren(profile.tagline)
  if(profile.tagline&&profile.signature)sub.append(' ',el('i','✦'),' ')
  sub.append(profile.signature)
  get('.w-bio>p').textContent=profile.bio
  const tabs=get('.w-bio .w-talk'),answers=get('.w-answers')
  const focused=tabs.contains(document.activeElement)
  const wasSelected=[...tabs.children].findIndex(t=>t.getAttribute('aria-pressed')==='true')
  const index=Math.max(0,Math.min(selected??wasSelected,profile.topics.length-1))
  const arrow=answers.querySelector('svg')
  tabs.replaceChildren()
  answers.replaceChildren()
  profile.topics.forEach((topic,i)=>{
    const btn=el('button',topic.name)
    btn.type='button'
    const box=el('div')
    box.id='w-answer-'+i
    box.hidden=index!==i
    btn.setAttribute('aria-controls',box.id)
    btn.setAttribute('aria-pressed',index===i)
    tabs.append(btn)
    box.append(el('p',topic.text))
    if(topic.url){
      const link=el('a',topic.label+' ')
      link.className='w-link'
      link.href=topic.url
      link.append(arrow?arrow.cloneNode(true):'→')
      box.append(link)
    }
    answers.append(box)
  })
  if(focused)tabs.children[index].focus({preventScroll:true})
}
