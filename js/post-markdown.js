import {Marked} from './vendor/marked.js'
import sanitize from './vendor/purify.js'
import {isNetworkNote,formatNetworkNote} from './network-note.js?v=1'
const engine=new Marked({gfm:true})
let math
engine.use({extensions:[{
  name:'formula',level:'inline',start:s=>s.indexOf('$'),
  tokenizer(src){
    const m=/^\$\$([\s\S]+?)\$\$/.exec(src)||/^\$(?!\s|\$)((?:\\\$|[^$\n])+?)\$/.exec(src)
    if(m)return {type:'formula',raw:m[0],tex:m[1],display:m[0].startsWith('$$')}
  },
  renderer(token){
    if(!math)return false
    return math.renderToString(token.tex,{output:'mathml',displayMode:token.display,throwOnError:false,trust:false,strict:'ignore',maxSize:30,maxExpand:1000})
  }
},{
  name:'glowNote',level:'block',start:s=>s.indexOf('{%'),
  tokenizer(src){
    const m=/^{%\s*(note|subnote)(?:\s+(\w+))?\s*%}\s*\n([\s\S]*?)\n\s*{%\s*end\1\s*%}[ \t]*\n*/.exec(src)
    if(m)return {type:'glowNote',raw:m[0],style:['warning','success','danger','primary'].includes(m[2])?m[2]:'info',tokens:this.lexer.blockTokens(m[3])}
  },
  renderer(t){return '<div class="note '+t.style+'">'+this.parser.parse(t.tokens)+'</div>'}
}]})
export async function renderMarkdown(body,previewImage) {
  if(body.includes('$')&&!math)math=(await import('./vendor/katex.js')).default
  const out=sanitize.sanitize(engine.parse(formatNetworkNote(body),{breaks:isNetworkNote(body)}),{
    USE_PROFILES:{html:true,mathMl:true},RETURN_DOM_FRAGMENT:true,
    // Dropping only the MathML annotation tag leaks its TeX into the visible formula.
    ADD_FORBID_CONTENTS:['annotation','annotation-xml'],
    FORBID_TAGS:['style','form','input','select','option','textarea','audio','video','source','template','dialog','iframe','object','embed','annotation','annotation-xml','base','link','meta'],
    FORBID_ATTR:['style','id','name','form','formaction','srcset','autofocus','contenteditable','tabindex','popover','accesskey'],
    ALLOW_DATA_ATTR:false,ADD_ATTR:['data-play-track']
  })
  for(const el of out.querySelectorAll('*')){
    if(el.hasAttribute('class')){
      const safe=Array.from(el.classList).filter(c=>/^(?:note|primary|info|success|danger|warning|language-[\w-]+|net-(?:packet|udp|tcp|ruler|mail)|katex(?:-mathml|-display)?)$/.test(c))
      if(safe.length)el.className=safe.join(' ')
      else el.removeAttribute('class')
    }
    for(const attr of ['href','src']){
      if(!el.hasAttribute(attr))continue
      const value=el.getAttribute(attr)
      if(!/^(?:https?:\/\/|\/(?!\/)|#|mailto:|\.{1,2}\/)/i.test(value)||/[\x00-\x1F\\]/.test(value))el.removeAttribute(attr)
    }
    if(el.tagName==='A'&&el.origin!==location.origin){el.target='_blank';el.rel='noopener noreferrer'}
    if(el.tagName==='IMG'){
      el.loading='lazy';el.referrerPolicy='no-referrer'
      const src=el.getAttribute('src')
      if(previewImage&&src)el.setAttribute('src',previewImage(src))
    }
    if(el.tagName==='BUTTON'){
      el.type='button'
      if(!/^[01]$/.test(el.dataset.playTrack))el.replaceWith(el.textContent)
    }
  }
  const div=document.createElement('div')
  div.append(out)
  return div.innerHTML
}
