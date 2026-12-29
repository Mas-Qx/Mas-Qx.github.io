// Avalon only. Each sheet has two textures and turns around a fixed spine.
export function createStory(root,list,image,onTurn,onZoom,onCenter){
  const one=s=>root.querySelector(s)
  const area=one('.ff-folio'),surface=one('canvas'),ctx=surface.getContext('2d')
  const previous=one('[data-previous]'),next=one('[data-next]'),status=one('.ff-verbal')
  let current=0,leaves=[],activePage=0,activeSlide=0,notify
  const pi=Math.PI,settings={duration:1100}
  const song='"STKaiti","KaiTi","Kaiti SC","Songti SC","Noto Serif CJK SC","Source Han Serif SC",serif'
  const roman='Georgia,"Times New Roman",serif'
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
  const reduce=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const scale=window.devicePixelRatio>1?1.5:1.2,P=520
  let narrow=false,H=752,W=1120,V=862,L=40,T=55,nav=684
  let seed=29
  const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const R=(a,b)=>a+(b-a)*rand()
  const make=(w,h,d=scale)=>{
    const canvas=document.createElement('canvas')
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
    const c=canvas.getContext('2d');c.scale(d,d);c.lineCap='round';c.lineJoin='round'
    return c
  }
  function grad(gr,colors){colors.forEach((color,i)=>gr.addColorStop(i/(colors.length-1),color));return gr}
  function box(c,x,y,w,h,r,fill,stroke,sw=1){
    r=Math.min(w/2,h/2,r)
    c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=sw;c.stroke()}
  }
  function path(c,d,f,s,w=1){
    const p=new Path2D(d)
    if(f){c.fillStyle=f;c.fill(p)}
    if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke(p)}
  }
  function ellipse(c,x,y,r,f,h=r,a=0){
    c.fillStyle=f;c.beginPath();c.ellipse(x,y,r,h,a,0,pi*2);c.fill()
  }
  function line(c,x,y,xx,yy,color,width=.9){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke()
  }
  function mark(c,x,y,s,color){
    c.save();c.translate(x,y);c.scale(s,s)
    path(c,'M0 -1.5Q.04 -.09 .9 0Q.06 .1 0 1.5Q-.08 .1 -.9 0Q-.08 -.09 0 -1.5',color)
    c.restore()
  }
  function leaf(c,x,y,a,size,face,edge){
    c.save();c.translate(x,y);c.rotate(a);c.scale(size/20,size/20)
    path(c,'M0 0Q6 -8 20 0Q9 8 0 0',face,edge,.58)
    path(c,'M1 0Q8 -1 17 0',null,edge,.66);c.restore()
  }
  function flower(c,x,y,a,r){
    c.save();c.translate(x,y);c.rotate(a);c.scale(r/10,r/10)
    for(let i=0;i<9;i++){
      c.rotate(2.39)
      const s=1-i*.067
      c.save();c.scale(s,s)
      path(c,'M0 -2Q-8 -5 -5 -9Q-3 -13 2 -11Q9 -11 6 -5Q4 -3 0 -2',i%2?'#ae3d3f':'#c55048','#763341',.82)
      path(c,'M-4 -9Q-2 -11 3 -10',null,'#fba36c',1)
      c.restore()
    }
    ellipse(c,0,0,2,'#e4a94e');c.restore()
  }
  function sprig(c,x,y,sx,sy,foil=false){
    c.save();c.translate(x,y);c.scale(sx,sy)
    const gold=foil?'#f7d480':'#ad753f',ink=foil?'#f2c67e':'#526153'
    path(c,'M4 5Q6 31 40 21C78 6 76 39 58 34C48 32 56 21 61 27M4 7Q33 2 21 39C14 72 38 85 35 95M27 24Q23 40 43 44M30 21Q52 1 104 13',null,gold,1.5)
    for(const [xx,yy,a,l] of [[12,14,.4,16],[21,21,1,21],[27,28,.3,15],[39,20,-.86,21],[44,18,.19,14],[64,11,-.38,21],[77,11,.46,17],[25,30,1.7,20],[21,46,2.4,20],[21,56,.9,20],[24,68,1.93,18],[33,82,.64,16],[38,42,.36,12]]){
      leaf(c,xx,yy,a,l,foil?'#ecc67d66':(xx%2?'#396260':'#6c8270'),foil?'#f1cd7f':'#997644')
    }
    if(!foil){flower(c,21,20,.3,12);flower(c,94,13,1,5);flower(c,20,49,.7,4)}
    else mark(c,21,20,8,'#ffe6a4')
    for(let j=0;j<17;j++)ellipse(c,R(8,56),R(8,55),R(.4,1.7),gold)
    mark(c,42,52,3,gold);mark(c,112,13,3,gold)
    c.restore()
  }
  function butterfly(c,x,y,s=1){
    c.save();c.translate(x,y);c.scale(s,s)
    for(let k=0;k<2;k++){
      c.scale(-1,1)
      path(c,'M0 4C-3 -19 -37 -28 -28 -19C-24 -13 -31 -6 -15 -1C-30 0 -15 20 -7 10L-7 16Q-2 9 0 4', '#25364a','#a57c4c',1.3)
      path(c,'M-2 1Q-12 -17 -26 -21L-18 -7L-25 -11L-19 -4Z M-3 4Q-18 -1 -16 8L-11 5L-10 9Z','#4d9394')
      path(c,'M-2 0Q-14 -5 -19 -15M-1 0Q-1 -10 -8 -13',null,'#324254',.98)
      for(let i=0;i<4;i++)ellipse(c,-23+i*3,-17+i*3,1,'#edce8d')
    }
    ellipse(c,0,1,1.6,'#ab753f',8);c.restore()
  }
  function paper(){
    const c=make(P,H)
    c.fillStyle=grad(c.createLinearGradient(0,0,100,H),['#f5e3bd','#fdf3dc','#fcf2da','#f4e4c2']);c.fillRect(0,0,P,H)
    seed=1177
    for(let i=0;i<220;i++){
      const x=R(0,P),y=R(0,H),r=R(24,119)
      const a=c.createRadialGradient(x,y,0,x,y,r)
      a.addColorStop(0,i%2?'#c38c4a0b':'#fffceb2a');a.addColorStop(1,'#edd9ab00')
      c.fillStyle=a;c.fillRect(x-r,y-r,2*r,2*r)
    }
    const img=c.getImageData(0,0,c.canvas.width,c.canvas.height),buf=img.data
    for(let j=0;j<buf.length;j+=4){
      const n=(rand()+rand()+rand()-1.5)*10
      buf[j]+=n;buf[j+1]+=n;buf[j+2]+=n
    }
    c.save();c.resetTransform();c.putImageData(img,0,0);c.restore()
    for(let j=0;j<4400;j++){
      const x=R(0,P),y=R(0,H)
      line(c,x,y,x+R(-3,4),y+R(-2,4),'#83511c20',R(.2,1))
    }
    c.fillStyle=grad(c.createLinearGradient(0,0,0,19),['#9754213e','#c1945d00']);c.fillRect(0,0,P,19)
    c.fillStyle=grad(c.createLinearGradient(0,H,0,H-21),['#97542138','#c1945d00']);c.fillRect(0,H-21,P,21)
    return c.canvas
  }
  function type(c,text,x,y,size,color,face=song,bold=400,space=0){
    c.fillStyle=color;c.font=bold+' '+size+'px '+face
    c.textAlign='center';c.textBaseline='middle'
    if(!space){c.fillText(text,x,y);return}
    let chars=Array.from(text),m=chars.map(a=>c.measureText(a).width)
    let pen=x-(m.reduce((a,b)=>a+b,0)+space*(chars.length-1))/2
    chars.forEach((a,i)=>{c.fillText(a,pen+m[i]/2,y);pen+=m[i]+space})
  }
  function leafRule(c,x,y,sign){
    c.save();c.translate(x,y);c.scale(sign,1)
    path(c,'M0 0Q32 5 74 -3M11 1Q23 -8 36 -9M42 1Q51 11 69 5',null,'#9c7139',1.2)
    leaf(c,16,-2,-.4,14,'#497067','#b28753');leaf(c,31,1,.48,15,'#5f8275','#ba894a')
    leaf(c,48,-.1,-.6,13,'#8d915d','#987341')
    ellipse(c,36,-9,2.4,'#ae4838');mark(c,79,-3,2.5,'#c38844')
    c.restore()
  }
  // An authored page always begins a fresh spread. Keep its identity even
  // when a narrow screen or a long paragraph requires continuation leaves.
  function paginate(entries){
    const output=[]
    entries.forEach((item,i)=>{
      let size=narrow?27.5:24.5
      const min=narrow?21.5:20
      let pages=wrap(item,i,size)
      if(pages.length===2){
        while(size>min&&pages.length>1)pages=wrap(item,i,size-=.5)
        if(pages.length>1)pages=wrap(item,i,narrow?27.5:24.5)
      }
      output.push(...pages)
    })
    return output
  }
  function wrap(item,i,size){
    const width=narrow?430:405,lineH=size*1.6,gap=size*.51
    const room=nav-55-(narrow?533:188),metrics=new Map(),chunks=[]
    function measure(ch){
      if(!metrics.has(ch))metrics.set(ch,ctx.measureText(ch).width)
      return metrics.get(ch)
    }
    ctx.font='400 '+size+'px '+song
    let current
    const append=(row,start,end)=>{
      const before=start&&current?.rows.length?gap:0
      if(!current||current.height+before+lineH>room){
        current={item,num:i+1,part:(current?.part||0)+1,height:0,rows:[]}
        chunks.push(current)
      }
      if(current.rows.length)current.height+=before
      current.rows.push({row,base:current.height+lineH*.46,sz:end?size*1.075:size,last:end})
      current.height+=lineH
    }
    const lines=(item.body?.trim()||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
    if(!lines.length)append('',false,false)
    lines.forEach((text,k)=>{
      const last=lines.length>1&&k===lines.length-1
      let row='',length=0,first=true
      for(const char of text){
        const advance=measure(char)
        const limit=width/(last?1.075:1)
        if(row&&length+advance>limit&&(length>limit||!'。：”」』，？！…、；）》.,?!'.includes(char))){
          let keep=''
          if('「『（《“'.includes(row.slice(-1))&&row.length>1){keep=row.slice(-1);row=row.slice(0,-1)}
          append(row,first,false);first=false
          row=keep;length=keep?measure(keep):0
        }
        row+=char;length+=advance
      }
      append(row,first,last)
    })
    return chunks
  }
  function write(c,leaf,top,low){
    const width=narrow?430:405
    const y=top+(low-top-leaf.height)*.4
    for(const part of leaf.rows){
      if(!part.row)continue
      c.textAlign='left';c.textBaseline='middle'
      c.font=(part.last?600:400)+' '+part.sz+'px '+song
      c.fillStyle=part.last?'#913f33':'#282b34'
      c.fillText(part.row,(P-width)/2+4,y+part.base,width+9)
    }
    if(!leaf.item.body?.trim()){
      const mid=(top+low)/2
      butterfly(c,261,mid-30,1.5)
      const caption=leaf.item.spoiler?.trim()?'剧透内容见下方':leaf.item.illustrations?.[0]?.caption
      if(caption)fit(c,caption,mid+52,23,369)
    }
  }
  function fit(c,text,y,size,width,color='#232e3e',weight=600){
    const value=String(text||'').trim()
    c.font=weight+' '+size+'px '+song
    c.textBaseline='middle';c.textAlign='center';c.fillStyle=color
    const chars=Array.from(value)
    if(c.measureText(value).width>width*1.65){
      let line=''
      c.font=weight+' '+Math.min(size,29)+'px '+song
      for(const char of chars){if(c.measureText(line+char+'…').width>=width)break;line+=char}
      c.fillText(line+'…',262,y,width)
    }else c.fillText(value,262,y,width)
  }
  function drawIllustration(c,img,art,pic){
    const h=art?H:344
    if(img?.complete&&img.naturalWidth){
      const w=img.naturalWidth,b=img.naturalHeight
      const factor=Math.max(P/w,h/b)
      const sy=art?(b-h/factor)/2:Math.min(b-h/factor,
        b*(pic.image.endsWith('tale-water.webp')?.198:pic.image.endsWith('tale-throne.webp')?.173:.068))
      c.drawImage(img,(w-P/factor)/2,Math.max(0,sy),P/factor,h/factor,0,0,P,h)
    }else{
      c.fillStyle=grad(c.createLinearGradient(0,0,0,h),['#111f3a','#294e66','#23354f'])
      c.fillRect(0,0,P,h);seed=452
      for(let i=0;i<180;i++)mark(c,R(0,P),R(0,h),R(.35,1.8),'#ffe5a499')
      const r=Math.min(h*.27,109)
      ellipse(c,260,h/2,r,'#f5dea2')
      butterfly(c,260,h/2,r/45)
      if(img?.complete)type(c,'插画暂时无法显示',260,h*.89,20,'#f1dbac')
    }
    if(!art){
      c.fillStyle=grad(c.createLinearGradient(0,312,0,345),['#f5e6c900','#f6e7ca'])
      c.fillRect(0,312,P,33)
    }
  }

  function navLabel(c,x,y,dir,str){
    c.save();c.translate(x,y);c.scale(dir,1)
    path(c,'M34 0H0M15 -9Q10 -3 0 0Q10 3 15 9M8 -5L2 0L8 5',null,'#885225',1.65)
    mark(c,36,0,3,'#aa783c');c.restore()
    type(c,str,x+dir*(str.length>3?90:78),y,20.5,'#75431f',song,600,.6)
  }
  let stock,under,blank
  function rule(c,x,y,w){
    line(c,x,y,x+w,y,'#c8964d',1)
    mark(c,x-4,y,2.4,'#a67933');mark(c,x+w+4,y,2.4,'#a67933')
  }
  function forwardLabel(section,ix,count){
    if(!ix)return '翻开手记'
    if(ix<count)return '下一页'
    return section<list.length?'下一节':'合上手记'
  }
  function renderLeaf({section,ix,leaf,count},art=false){
    const c=make(P,H),chapter=list[section-1],item=leaf.item
    const top=narrow?345:0
    c.drawImage(stock,0,0,P,H)
    if(art||narrow){
      const pic=item.illustrations?.[section===current&&ix&&leaf.num===activePage?activeSlide:0]||item.illustrations?.[0]
      drawIllustration(c,getImage(pic),art,pic)
      if(art){
        box(c,15,15,P-31,H-30,1,null,'#ffe1a181',1.1)
        box(c,20,20,P-41,H-40,1,null,'#f4ce8173',.83)
        sprig(c,14,14,.79,.79,true);sprig(c,13,H-13,.65,-.65,true)
        sprig(c,P-15,14,-.68,.68,true);sprig(c,P-15,H-14,-.59,-.59,true)
      }else{
        box(c,12,12,P-24,H-24,2,null,'#bd915376')
        sprig(c,13,13,.58,.58,true);sprig(c,P-13,13,-.58,.58,true)
      }
    }
    if(!art){
      if(!narrow){
        box(c,23,17,P-40,H-34,2,null,'#bd905693',1.15)
        box(c,27,21,P-48,H-42,2,null,'#bd905665',.87)
        sprig(c,P-17,17,-.92,.92);sprig(c,24,18,.64,.64)
      }
      sprig(c,P-16,H-17,-.68,-.68);sprig(c,24,H-18,.49,-.49)
      if(ix>0){
        type(c,'Avalon le Fae',262,top+54,19.4,'#875629',roman,600,3)
        leafRule(c,359,top+54,1);leafRule(c,165,top+54,-1)
        fit(c,titleFor(leaf,chapter),top+106,39,412)
        fit(c,'第 '+section+' 节  ·  '+chapter.title,top+155,19.4,176,'#744c37',400)
        rule(c,117,top+155,43);rule(c,365,top+155,43)
        write(c,leaf,top+188,nav-55)
        const y=nav-26
        rule(c,112,y,112);rule(c,296,y,112);butterfly(c,260,y,.71)
        navLabel(c,68,nav+17,1,ix===1?'扉页':'上一页')
        navLabel(c,453,nav+17,-1,forwardLabel(section,ix,count))
        fit(c,String(ix).padStart(2,'0')+'  /  '+String(count).padStart(2,'0'),nav+17,19.5,88,'#684f38',400)
      }else{
        const y=top+(H-top)*.46
        type(c,'Avalon le Fae',264,y-154,23,'#714827',roman,400,4)
        butterfly(c,262,y-60,1.7)
        fit(c,chapter.title||'手记',y+41,66,400)
        type(c,'第 '+section+' 节',262,y+119,23,'#894429',song,400,3)
        if(chapter.location)fit(c,chapter.location,y+178,22,338,'#795737',400)
        leafRule(c,332,y+119,1);leafRule(c,194,y+119,-1)
        if(section>1)navLabel(c,68,nav-16,1,'上一节')
        navLabel(c,section>1?453:327,nav-16,-1,'翻开手记')
      }
    }
    const gutter=art?P:0
    c.fillStyle=grad(c.createLinearGradient(gutter,0,art?P-57:57,0),['#32170970','#512d162e','#87522115','#b7814200'])
    if(!narrow)c.fillRect(0,0,P,H)
    c.fillStyle=grad(c.createLinearGradient(art?0:P,0,art?12:P-12,0),['#53260d47','#7c4c1200']);c.fillRect(0,0,P,H)
    return c.canvas
  }
  function binding(){
    const c=make(W,V),w=W-2*L
    seed=552
    for(let j=0;j<3300;j++){
      const x=R(0,W),y=R(0,V)
      if(x>L&&x<W-L&&y>T&&y<V-T)continue
      ellipse(c,x,y,R(.1,1.2),'#f8e0b842')
      if(rand()<.022)mark(c,x,y,R(1.3,3.4),'#ffdfa776')
    }
    c.save();c.shadowColor='#060916ee';c.shadowBlur=23;c.shadowOffsetY=10
    box(c,L-13,T-11,w+26,H+33,10,'#142339')
    c.restore()
    box(c,L-10,T-8,w+20,H+26,8,null,'#a98650',1.35)
    for(let i=7;i>0;i--){
      const b=i*1.1
      box(c,L-b,T+b*.45,w+b*2,H+b*1.05,4,i%2?'#c39b64':'#e8cc96','#82633f',.52)
    }
    if(!narrow){
      c.fillStyle=grad(c.createLinearGradient(L+P-32,0,L+P+32,0),['#34233100','#392732ba','#17111a','#392732aa','#39273200'])
      c.fillRect(L+P-32,T-10,64,H+31)
    }
    return c.canvas
  }
  function place(c,pic,x){c.drawImage(pic,x,T,P,H)}
  function ribbon(){
    ctx.save();ctx.translate(W-L-60,T)
    ctx.shadowColor='#21101988';ctx.shadowBlur=3;ctx.shadowOffsetX=1.7;ctx.shadowOffsetY=3.5
    path(ctx,'M-12 -9L12 -9L11 54L0 43L-12 54Z',grad(ctx.createLinearGradient(-12,0,12,0),['#712336','#be3848','#8c2235']))
    ctx.shadowColor='transparent'
    path(ctx,'M-9 -7V48L0 39L8 47V-7',null,'#dfac6b',.8)
    mark(ctx,0,25,5,'#f6c779');ctx.restore()
  }
  let index=0,progress=0,direction=1,corner=1,raf=0,mode='',press=null,ready=false
  let lightA,lightB
  // Only a completed turn changes the route. While dragging, -1 and
  // length+1 address the adjacent spreads without moving the bookmark.
  const layouts=new Map()
  function layout(section){
    if(!layouts.has(section)){
      const chapter=list[section-1]
      layouts.set(section,paginate(chapter.pages||[chapter]))
    }
    return layouts.get(section)
  }
  function destination(d){
    if(d<0&&!index&&current===1)return 0
    if(d>0&&index===leaves.length&&current===list.length)return 0
    return index+d
  }
  function position(offset){
    const section=offset<0?current-1:offset>leaves.length?current+1:current
    const pages=layout(section)
    const ix=offset<0?pages.length:offset>leaves.length?0:offset
    return {section,ix,leaf:pages[Math.max(0,ix-1)],count:pages.length}
  }
  function drawRest(){
    ctx.clearRect(0,0,W,V);ctx.drawImage(under,0,0,W,V)
    if(!narrow)place(ctx,spread(index).left,L)
    place(ctx,spread(index).right,W-L-P)
    ribbon()
  }
  function locate(el,x,y,w){
    el.style.width=100*w/W+'%'
    el.style.height=100*66/V+'%'
    el.style.left=(x-w/2)*100/W+'%'
    el.style.top=y*100/V+'%'
    el.style.transform='translateY(-50%)'
  }
  // Paint the visible spread and its immediate neighbours only. Turning
  // back reuses the same pixels. Do not wait for external images to open.
  const cache=new Map(),images=new Map()
  function getImage(pic){
    if(!pic?.image)return null
    const key=pic.image
    if(images.has(key))return images.get(key)
    const img=image(key,pic.caption)
    const paint=()=>{
      if(images.get(key)!==img)return
      cache.clear()
      if(ready&&!root.hidden&&!mode&&!press&&root.isConnected)drawRest()
    }
    img.addEventListener('load',paint,{once:true})
    img.addEventListener('error',paint,{once:true})
    images.set(key,img)
    if(images.size>7)images.delete(images.keys().next().value)
    return img
  }
  function spread(ix){
    if(!cache.has(ix)){
      const target=position(ix)
      cache.set(ix,{left:narrow?null:renderLeaf(target,true),right:renderLeaf(target)})
      for(const key of cache.keys())if(Math.abs(index-key)>1&&key!==ix&&key!==destination(1))cache.delete(key)
    }
    return cache.get(ix)
  }
  function prepare(){
    for(const k of [destination(-1),destination(1)]){
      if(k===index)continue
      const {leaf}=position(k)
      getImage(leaf.item.illustrations?.[0])
    }
  }
  function display(section,num,part,slide){
    stop();press=null;progress=0;area.dataset.drag='0'
    if(!ready||(root.getBoundingClientRect().width<720)!==narrow)compose()
    if(section!==current){
      current=section
      for(const key of layouts.keys())if(Math.abs(key-current)>1)layouts.delete(key)
      leaves=layout(section)
      cache.clear()
    }
    if(slide!==activeSlide||slide&&num!==activePage)cache.clear()
    activeSlide=slide;activePage=num
    index=!num?0:leaves.findIndex(p=>p.num===num&&p.part===part)+1
    if(num&&!index)index=Math.max(1,leaves.findIndex(p=>p.num===num)+1)
    drawRest();label();prepare()
  }
  function titleFor(leaf,chapter){return leaf.item.heading||chapter.title||'手记'}
  function label(){
    const chapter=list[current-1],page=leaves[index-1]
    previous.hidden=!index&&current===1
    previous.setAttribute('aria-label',!index?'上一节':index===1?'回到扉页':'上一页')
    next.setAttribute('aria-label',forwardLabel(current,index,leaves.length))
    const y=T+nav+(index?17:-16)
    locate(previous,W-L-P+124,y,163)
    locate(next,W-L-P+(previous.hidden?260:389),y,183)
    status.textContent=page?[titleFor(page,chapter),'第 '+index+' 页，共 '+leaves.length+' 页',page.item.illustrations?.[activeSlide]?.caption,page.rows.map(r=>r.row).join('')].filter(Boolean).join('　'):'第 '+current+' 节　'+chapter.title
    area.dataset.section=String(current)
    area.dataset.page=String(index)
    area.dataset.pages=String(leaves.length)
    if(notify){
      // Keep hit targets anchored to the drawing, even after reflow.
      area.style.setProperty('--pin-x',100*(W-L-60)/W+'%')
      area.style.setProperty('--pin-y',100*(T+23)/V+'%')
      area.style.setProperty('--count-x',100*(W-L-P+260)/W+'%')
      area.style.setProperty('--count-y',100*(T+nav+17)/V+'%')
      notify({section:current,index,leaves})
    }
  }

  function stop(){
    if(raf)cancelAnimationFrame(raf)
    raf=0;mode=''
  }
  function cancel(){
    stop();press=null;progress=0;area.dataset.drag='0'
    if(ready)drawRest()
  }
  function compose(){
    stop();press=null;progress=0;area.dataset.drag='0'
    narrow=root.getBoundingClientRect().width<720
    area.dataset.narrow=narrow?'1':'0'
    H=narrow?1050:752;W=narrow?570:1120;V=narrow?1140:862;L=narrow?25:40;T=narrow?45:55
    nav=H-81
    surface.width=W*scale;surface.height=V*scale;ctx.scale(scale,scale)
    ctx.lineJoin='round';ctx.lineCap='round'
    current=0;cache.clear();layouts.clear()
    stock=paper();under=binding();blank=make(P,H)
    blank.drawImage(stock,0,0,P,H)
    butterfly(blank,P/2,H/2,1.6)
    lightA=make(P,H,1);lightB=make(P,H,1)
    ready=true
  }
  // Each cross-section is inextensible. Integrate its tangent from the
  // binding out to the free edge, then project the bowed paper in perspective.
  function tilt(u,v,t){
    const bend=narrow?1.24:.73
    return pi*clamp(t+Math.sin(pi*t)*(bend*(u-.5)+corner*(v-.5)*(.035+.237*u)))
  }
  function mesh(d,t,n,m,hinge){
    const a=[]
    for(let j=0;j<=m;j++){
      const v=j/m,strip=[]
      let x=0,z=0
      for(let i=0;i<=n;i++){
        if(i>0){
          const angle=tilt((i-.5)/n,v,t)
          x+=P/n*Math.cos(angle)
          z+=P/n*Math.sin(angle)
        }
        const depth=1/(1-z/(P*(narrow?15:8.6)))
        strip.push({x:hinge+d*x*depth,y:T+H/2+(v-.5)*H*depth,z})
      }
      a.push(strip)
    }
    return a
  }
  function tint(c,tex,sign,t,reverse){
    c.drawImage(tex,0,0,P,H)
    const s=corner*H*(narrow?.067:.088)
    const shade=c.createLinearGradient(sign===1?0:P,H/2-s,sign===1?P:0,H/2+s)
    for(let i=0;i<=28;i++){
      const u=i/28,a=tilt(u,.5,t)
      const light=Math.sin(pi*t)*(Math.sin(a)*.25+Math.pow(1-u,4)*.15)
      const gleam=Math.exp(-Math.pow((a-(reverse?2.3:.94))/.31,2))*.36*Math.sin(t*pi)
      const dark=light-gleam
      shade.addColorStop(u,dark>0?'rgba(35,18,15,'+dark+')':'rgba(255,251,223,'+(-dark)+')')
    }
    c.fillStyle=shade;c.fillRect(0,0,P,H)
  }
  // An affine patch per triangle keeps the printed words and reverse artwork
  // on the same paper surface. Extend the clip a hair to avoid antialias seams.
  function patch(a,b,c,u,v,du,dv,inv,d){
    const ax=b.x-a.x,ay=b.y-a.y,bx=c.x-a.x,by=c.y-a.y
    const determinant=ax*by-ay*bx
    if(Math.abs(determinant)<.08)return
    const front=determinant*d>0
    const sx=front?d:-d,tex=front?lightA.canvas:lightB.canvas
    const tx=sx===1?u:P-u
    ctx.save()
    ctx.transform(ax/du,ay/du,bx/dv,by/dv,a.x,a.y)
    const bloat=1.05
    ctx.beginPath();ctx.moveTo(-bloat,-bloat)
    ctx.lineTo(du+bloat,-bloat);ctx.lineTo(du+bloat,1)
    ctx.lineTo(bloat,dv+1);ctx.lineTo(-bloat,dv+1)
    ctx.closePath();ctx.clip()
    ctx.scale(sx*inv,inv)
    const x0=Math.max(0,tx-(sx*inv<0?du:0)-2),y0=Math.max(0,v-(inv<0?dv:0)-2)
    const w=Math.min(P,tx+(sx*inv>0?du:0)+2)-x0,h=Math.min(H,v+(inv>0?dv:0)+2)-y0
    ctx.drawImage(tex,x0,y0,w,h,x0-tx,y0-v,w,h)
    ctx.restore()
  }
  function drawTurn(t,d){
    if(!ready)return
    progress=t
    if(t<=0){drawRest();return}
    const to=destination(d),hinge=narrow?(d>0?L:W-L):L+P
    const front=narrow||d>0?spread(index).right:spread(index).left
    const back=narrow?blank.canvas:d>0?spread(to).left:spread(to).right
    ctx.clearRect(0,0,W,V);ctx.drawImage(under,0,0,W,V)
    if(!narrow)place(ctx,d>0?spread(index).left:spread(to).left,L)
    place(ctx,narrow||d===1?spread(to).right:spread(index).right,W-L-P)
    if(!narrow&&d<0)ribbon()
    const n=24,m=2,a=mesh(d,t,n,m,hinge)
    const du=P/n,dv=H/m
    const k=Math.sin(t*pi),mid=a[1]
    const west=Math.min(...mid.map(p=>p.x)),east=Math.max(...mid.map(p=>p.x))
    const shadow=24+103*k
    ctx.save()
    ctx.beginPath();ctx.rect(L,T,W-2*L,H);ctx.clip()
    const dark=ctx.createLinearGradient(west-shadow,0,east+shadow,0)
    const bound=shadow/(east-west+2*shadow)
    dark.addColorStop(0,'rgba(24,14,17,0)')
    dark.addColorStop(bound,'rgba(24,14,17,'+(.36*k)+')')
    dark.addColorStop(1-bound,'rgba(24,14,17,'+(.45*k)+')')
    dark.addColorStop(1,'rgba(24,14,17,0)')
    ctx.fillStyle=dark;ctx.fillRect(0,0,W,V)
    ctx.restore()
    tint(lightA,front,d,t,false);tint(lightB,back,-d,t,true)
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const A=a[j][i],B=a[j][i+1],C=a[j+1][i],D=a[j+1][i+1]
      patch(A,B,C,i*du,j*dv,du,dv,1,d)
      patch(D,C,B,(i+1)*du,(j+1)*dv,du,dv,-1,d)
    }
    ctx.save();ctx.beginPath()
    a[0].forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y))
    for(let j=1;j<=m;j++)ctx.lineTo(a[j][n].x,a[j][n].y)
    for(let i=n-1;i>=0;i--)ctx.lineTo(a[m][i].x,a[m][i].y)
    ctx.lineWidth=1.45;ctx.strokeStyle='#f8e5b8';ctx.stroke();ctx.restore()
    if(d>0||narrow)ribbon()
  }
  function settle(goal,ms,kind){
    stop()
    const start=progress,d=direction,startTime=performance.now()
    mode=kind
    const last=()=>{
      progress=goal===1?0:goal;mode='';raf=0
      if(goal===1){
        const {section,ix,leaf}=position(destination(d))
        // The reader updates history, ribbon and display in one synchronous render.
        onTurn(ix?leaf.num:0,ix?leaf.part:1,section)
        return
      }
      if(progress)drawTurn(progress,d)
      else drawRest()
    }
    if(reduce()||ms<18){last();return}
    function frame(now){
      if(!root.isConnected||root.hidden){stop();return}
      const f=clamp((now-startTime)/ms)
      if(f>=1){last();return}
      const eased=kind==='commit'&&start<.2?.55*f+.45*f*f*(3-2*f):1-Math.pow(1-f,2.4)
      drawTurn(start+(goal-start)*eased,d)
      raf=requestAnimationFrame(frame)
    }
    raf=requestAnimationFrame(frame)
  }
  function turn(d){
    if(!ready||mode==='commit'||press?.active||destination(d)===index)return
    if(direction!==d)progress=0
    direction=d;corner=1
    settle(1,settings.duration*(1-progress),'commit')
  }
  function pos(e){
    const r=area.getBoundingClientRect()
    return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*V}
  }
  function hover(e){
    if(e.pointerType!=='mouse'||mode==='commit'||reduce()||!ready||press)return
    const {x,y}=pos(e)
    let d=x>W-L-68?1:x<L+68&&!previous.hidden?-1:0
    if(y<V-T-107||y>V-T+8)d=0
    if(d){
      if(direction!==d)progress=0
      if(mode==='hint'&&direction===d)return
      direction=d;corner=1
      if(progress<.169)settle(.17,260,'hint')
    }else if(progress&&mode!=='return')settle(0,220,'return')
  }
  function start(e){
    if(!ready||press||mode==='commit'||e.button!==0||e.isPrimary===false)return
    if(e.target.closest('.folio-pin,.folio-pages'))return
    stop()
    const {x,y}=pos(e)
    press={id:e.pointerId,x,y,active:false,t:performance.now(),button:e.target.closest('button')}
  }
  function move(e){
    if(!press){hover(e);return}
    if(press.id!==e.pointerId)return
    const {x,y}=pos(e),dx=press.x-x,dy=y-press.y
    if(!press.active){
      if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>12){cancel();return}
      if(Math.abs(dx)<10)return
      const d=dx>0?1:-1
      if(destination(d)===index){cancel();return}
      stop();direction=d;corner=press.y<T+H/2?-.92:1;press.active=true
      area.dataset.drag='1'
      area.setPointerCapture?.(e.pointerId)
    }
    const q=clamp(dx*direction/(W-2*L))
    if(!reduce()){
      const fraction=Math.acos(1-2*q)/pi
      drawTurn(narrow?fraction*.82:fraction,direction)
    }
  }
  let ignoreClick=0
  function release(e){
    if(!press||press.id!==e.pointerId)return
    const p=press;press=null;area.dataset.drag='0'
    const {x,y}=pos(e),distance=(p.x-x)*direction
    if(!p.active){
      if(!p.button&&Math.abs(p.x-x)<12&&Math.abs(p.y-y)<18){
        if(index&&narrow&&y<T+343)onZoom()
        else if(x>=W-L-93)turn(1)
        else if(x<=L+93&&!previous.hidden)turn(-1)
        else if(index===0)turn(1)
        else if(!narrow&&x<L+P)onZoom()
        else if(progress)settle(0,200,'return')
        else if(y>T&&y<T+nav-30)onCenter?.()
      }
      return
    }
    ignoreClick=performance.now()+450
    const elapsed=performance.now()-p.t
    const finish=distance>=(W-2*L)*.24||(elapsed<380&&distance>68)
    const duration=finish?clamp((1-progress)*settings.duration*.84,210,805):420
    settle(finish?1:0,duration,finish?'commit':'return')
  }
  area.addEventListener('pointerdown',start)
  area.addEventListener('pointermove',move)
  area.addEventListener('pointerup',release)
  area.addEventListener('pointercancel',e=>{if(press?.id===e.pointerId)cancel()})
  area.addEventListener('lostpointercapture',e=>{if(press?.id===e.pointerId)cancel()})
  area.addEventListener('pointerleave',()=>{
    if(press&&!press.active)cancel()
    if(!press&&mode!=='commit'&&(progress||mode==='hint'))settle(0,205,'return')
  })
  previous.addEventListener('click',e=>{if(!e.detail||performance.now()>ignoreClick)turn(-1)})
  next.addEventListener('click',e=>{if(!e.detail||performance.now()>ignoreClick)turn(1)})
  const reader=root.closest('#ff-abbey26')
  const keyboard=e=>{
    if(root.hidden||!root.isConnected||e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||press)return
    if(document.querySelector('dialog[open]'))return
    if(!reader.contains(e.target)&&(e.target!==document.body||reader.closest(".cm-work-preview")))return
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();turn(e.key==='ArrowRight'?1:-1)
    }
  }
  const blur=()=>{if(press||mode==='hint')cancel()}
  const resize=()=>{
    if(!root.isConnected){
      observer?.disconnect()
      document.removeEventListener('keydown',keyboard)
      window.removeEventListener('blur',blur)
      window.removeEventListener('resize',resize)
      stop()
    }else if(ready&&!root.hidden&&(root.getBoundingClientRect().width<720)!==narrow){
      const leaf=leaves[index-1]
      display(current,leaf?.num||0,leaf?.part||1,activeSlide)
    }
  }
  const observer=window.ResizeObserver?new window.ResizeObserver(resize):null
  if(observer)observer.observe(reader)
  else window.addEventListener('resize',resize)
  document.addEventListener('keydown',keyboard)
  window.addEventListener('blur',blur)
  return {
    display,pause:cancel,pages:layout,
    onLocation(fn){notify=fn;if(current)label()}
  }
}
