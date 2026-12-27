const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const posts=journalEntries.map(p=>[p.title,p.category,p.date.slice(5).replace('-','.'),p.cover,p.body])
const keys=journalEntries.map(p=>p.slug)
const legacy=['12-18','11-26','10-09','09-21','08-12','07-03'].map(d=>'2026-'+d)
const categoryList=['全部',...new Set(posts.map(p=>p[1]))]
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const modal=$('dialog'), body=$('section'), peek=$('#peek'), viewer=$('#viewer')
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches
const credits=[
 ['行星的晨昏线','Astra · 程序绘图'],
 ['船底座星云 · 宇宙悬崖','Webb · NASA, ESA, CSA, STScI','https://science.nasa.gov/asset/webb/cosmic-cliffs-in-the-carina-nebula-nircam-image/'],
 ['山谷极光','Astra · 程序绘图'],
 ['银河之下','Astra · 程序绘图'],
 ['土星的影子','Cassini · NASA/JPL/Space Science Institute','https://science.nasa.gov/resource/in-saturns-shadow/'],
 ['仙女座星系','GALEX · NASA/JPL-Caltech','https://science.nasa.gov/photojournal/andromeda/']
]
credits.push(['暗淡蓝点','NASA / JPL-Caltech','https://science.nasa.gov/mission/voyager/voyager-1s-pale-blue-dot/'],['地出','NASA / Bill Anders','https://science.nasa.gov/resource/apollo-8s-iconic-earthrise/'],['罗讷河上的星夜','Vincent van Gogh · 1888','https://www.musee-orsay.fr/en/artworks/la-nuit-etoilee-78696'])
const coverNames=['1','carina','3','sky','rings','galaxy','dot','earth','rhone']
const coverSrc=c=>!c?'':(c.includes('/')||/\.\w+$/.test(c)?c:c+'.jpg')
const media=journalEntries.map(p=>{
 const idx=coverNames.indexOf(p.cover)
 return idx>=0?credits[idx]:[p.title||'文章封面',p.origin==='personal'?'作者个人拍摄/上传':'Astra · 文章图版']
})
const get=k=>{try{return localStorage.getItem('astra-'+k)}catch{}}
const put=(k,v)=>{try{localStorage.setItem('astra-'+k,v)}catch{}}
function loadStars(){
 try{
 const list=JSON.parse(get('stars'))
 if(Array.isArray(list))return new Set(list.map(v=>keys.indexOf(Number.isInteger(v)?legacy[v]:v)).filter(i=>i>=0))
 }catch{}
 return new Set()
}
function recentItems(){
 try{return JSON.parse(get('recent')||'[]').filter(x=>x&&keys.includes(x.slug))}catch{return []}
}
function recordRead(i){
 put('recent',JSON.stringify([{slug:keys[i],at:Date.now()},...recentItems().filter(x=>x.slug!==keys[i])].slice(0,100)))
 window.dispatchEvent(new Event('astra:historychange'))
}
let saved=loadStars(),theme=get('mode')||'纸白',size=Number(get('size'))||17
let category='全部',origin='',query='',returnTop=0,article=-1,anchor=null
const mapCoords=[[5,59],[23,26],[45,49],[66,36],[87,10],[79,77]]
function closeMenu(){
 if(!document.body.classList.contains('drawer-open'))return
 document.body.classList.remove('drawer-open')
 $('#scrim').hidden=true;$('#desk').inert=false
 $('#drawer').setAttribute('aria-expanded','false')
 $('#drawer').focus({preventScroll:true})
}
function toggleMenu(){
 if(document.body.classList.contains('drawer-open'))return closeMenu()
 document.body.classList.add('drawer-open')
 $('#scrim').hidden=false;$('#desk').inert=true
 $('#drawer').setAttribute('aria-expanded','true');$('#fold').focus()
}
const starIcon=icon('bookmark')
function excerpt(copy){
 const first=copy.replace(/^(## |[-＞>] )/gm,'').replaceAll('**','').split(/\n/)[0]
 return first.length>74?first.slice(0,74)+'…':first.split('。')[0]+(first.includes('。')?'。':'')
}
function alignTab(){
 let b=$('.filters .active');if(b)Object.assign($('.filters i').style,{width:b.offsetWidth+'px',transform:'translateX('+b.offsetLeft+'px)'})
}
window.addEventListener('resize',alignTab)
function filter(type){
 category=type
 if(!$('.filters button'))categoryList.forEach(t=>{
  const btn=document.createElement('button')
  btn.textContent=t;btn.onclick=()=>filter(t)
  $('.filters').append(btn)
 })
 $$('.filters button').forEach(b=>{let active=b.textContent===type;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active)})
 alignTab()
 const matched=posts.filter(p=>type==='全部'||p[1]===type)
 $('#journalTotal').textContent=String(matched.length).padStart(2,'0')
 $('.grid').innerHTML=posts.length?posts.map(([title,t,date,img,copy],i)=>type==='全部'||type===t?`<article style="--delay:${Math.min(i,6)*35}ms">
 <button class="card" onclick="read(${i})">${img?`<div class="photo"><img loading="lazy" src="${escapeText(coverSrc(img))}" alt=""><b>${escapeText(t)}</b></div>`:''}
 <div class="postmeta"><span>${escapeText(t)}</span><time>${journalEntries[i].date.replaceAll('-', '.')}</time></div><h3>${escapeText(title)}</h3><p>${escapeText(excerpt(copy))}</p><small class="duration">${icon('clock')}${Math.max(1,Math.ceil(copy.length/400))} 分钟阅读</small></button>
 <button class="bookmark" data-save="${i}" onclick="toggleStar(${i})">${starIcon}</button></article>`:'').join(''):`<div class="ps-empty" style="grid-column:1/-1"><h3>特刊栏目前还没有公开长文。</h3><p>可以先从上方的随笔、照片或一篇草稿开始记录自己的日子。</p></div>`
 sync()
}
// Painted stars measured on the uncropped 900 by 695 reference.
const positions=[[496,116],[612,86],[621,144],[561,158],[596,237],[823,137]].map(([x,y])=>[x/9,y/6.95])
function guideStars(){
 const enabled=$('#stars').classList.toggle('guided')
 $('#guide').setAttribute('aria-pressed',String(enabled))
 $('#guide span:last-child').textContent=enabled?'收起标记':'点星读文'
}
function sky(map=false){
 if(!posts.length){
  if($('#guide')) $('#guide').hidden=true
  return ''
 }
 const coords=(map?mapCoords:positions).slice(0,posts.length)
 const path=coords.map(p=>p.join(',')).join(' ')+(coords.length>2?' '+coords[2].join(','):'')
 return `<div class="sky"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${map?path:[0,3,1,5,2,4,3].map(i=>coords[i]).filter(Boolean).join(' ')}"/></svg>`+
 coords.map(([x,y],i)=>`<button aria-label="${escapeText(posts[i][0])}" data-index="${i}" class="star" style="left:${x}%;top:${y}%" ${map?'onclick="read('+i+')"':'onpointerenter="if(event.pointerType===\'mouse\')preview(this)" onfocus="if(this.matches(\':focus-visible\'))preview(this)" onclick="choose(this,event)"'}><i></i></button>`).join('')+(map?'':'<span class="guide">点星读文</span>')+'</div>'
}
function sync(){
 $$('.star').forEach(el=>el.classList.toggle('lit',saved.has(+el.dataset.index)))
 $$('[data-save]').forEach(el=>{
 const i=+el.dataset.save,lit=saved.has(i)
 el.classList.toggle('on',lit);el.setAttribute('aria-pressed',lit);el.setAttribute('aria-label',(lit?'取消收藏':'收藏')+posts[i][0])
 if(el.classList.contains('save'))el.innerHTML=starIcon+(lit?'已点亮':'收藏到星图')
 })
}
function toggleStar(i){
 if(saved.has(i))saved.delete(i);else saved.add(i)
 put('stars',JSON.stringify([...saved].map(i=>keys[i])));sync();window.dispatchEvent(new CustomEvent('astra:save',{detail:i}))
}
$('#stars').innerHTML=sky()
filter('全部')
function hidePeek(){peek.hidden=true;anchor?.classList.remove('selected');anchor=null}
function preview(el){
 if(modal.open||viewer.open)return
 hidePeek();anchor=el;el.classList.add('selected')
 let i=+el.dataset.index,[title,t,date,img]=posts[i],r=el.getBoundingClientRect()
 peek.innerHTML=`${img?`<img src="${escapeText(coverSrc(img))}" alt="">`:''}<span><small>${escapeText(t)}　·　${date}</small>${escapeText(title)}</span>`
 peek.hidden=false
 peek.style.left=Math.max(10,Math.min(document.documentElement.clientWidth-peek.offsetWidth-10,r.left+24-peek.offsetWidth/2))+'px'
 peek.style.top=((innerWidth<681?Math.max(62,r.bottom):r.bottom-1))+'px'
 peek.onclick=()=>{el.focus({preventScroll:true});read(i)}
}
function choose(el,e){
 if(e.pointerType==='touch'||(e.detail>0&&matchMedia('(hover:none)').matches)){
 if(anchor!==el){preview(el);return}
 }
 read(+el.dataset.index)
}
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('.star,#peek'))hidePeek()
 if(!e.target.closest('#rail,#drawer'))closeMenu()
})
document.addEventListener('pointermove',e=>{
 if(e.target.closest('#peek'))return
 if(e.pointerType!=='mouse')return
 if(e.pointerType!=='mouse'||!anchor||e.target.closest('#peek'))return
 let r=anchor.getBoundingClientRect()
 if(e.clientX<r.left-8||e.clientX>r.right+8||e.clientY<r.top-8||e.clientY>r.bottom+6)hidePeek()
})
window.addEventListener('resize',hidePeek)
window.addEventListener('scroll',hidePeek,{passive:true})
document.addEventListener('focusin',e=>{
 if(!e.target.closest('.star,#peek'))hidePeek()
 if(!e.target.closest('#rail,#drawer'))closeMenu()
})
function show(title,html){
 closeMenu();hidePeek();modal.className='';$('#utilities').innerHTML='';article=-1
 $('#panel-name').textContent=title;body.innerHTML=html
 if(!modal.open)modal.showModal()
 modal.scrollTop=0;$('.bar button:last-child').focus({preventScroll:true})
}
function rows(test){
 return posts.map(([title,t,date,img],i)=>test(posts[i],i)?`<button class="row flex" onclick="read(${i})"><img src="${img}.jpg" alt=""><span>${escapeText(title)}<small>${escapeText(t)}${saved.has(i)?'　★ 已收藏':''}</small></span><time>${date}</time></button>`:'').join('')||'<p>没有匹配的文章，试试「极光」或「设计」。</p>'
}
function panel(t,restore=false){
 origin=t
 if(t==='关于')show(t,'<h2>你好，我是 Astra。</h2><p>这里收存一些尚未被时间带走的东西。我用代码画星空，也写关于设计、宇宙和日常生活的短文。</p><p>首页是梵高在 1888 年画的《罗讷河上的星夜》。画中的六颗星指向六篇手记；收藏文章，它就会在「我的收藏」与「记忆星图」里亮起金色。</p><p>如果愿意多走几步，还可以推开青铜大门，进入悬浮于真实银河下的三维永恒博物馆。</p><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px"><button class="save" onclick="modal.close();visit(&quot;constellation&quot;)">打开记忆星图</button><button class="save" onclick="modal.close();visit(&quot;atlas&quot;)">进入观星台</button><a class="save" style="text-decoration:none;color:inherit" href="./museum/">步入永恒博物馆 3D ↗</a></div>')
 if(t==='搜索文章'){
 show(t,'<input type="search" placeholder="搜索手记、标签、观星档案或 3D 展厅（如「极光」「穹顶」）" aria-label="全站检索"><div id="found" aria-live="polite"></div><div id="results"></div>')
 const input=$('input')
 input.value=query
 const quickPlaces=[
  {title:'星穹大厅 · 永恒天球仪',kind:'3D 展厅',sub:'永恒博物馆中央大厅',href:'./museum/?hall=atrium',img:'sky'},
  {title:'记忆长廊 · 循光看三幅画',kind:'3D 展厅',sub:'卢浮宫式酒红长廊',href:'./museum/?hall=gallery',img:'rhone'},
  {title:'穹顶壁画《仰观》',kind:'3D 展厅',sub:'诗与天 · 观与测 · 弦与律 · 规与度',href:'./museum/?hall=atrium&view=zenith',img:'carina'},
  {title:'时间档案馆',kind:'3D 展厅',sub:'胡桃木螺旋梯与手记卷册',href:'./museum/?hall=archive',img:'1'},
  {title:'观星露台 · 黄铜望远镜',kind:'3D 展厅',sub:'悬空石栏杆与银河全景',href:'./museum/?hall=terrace',img:'3'},
  {title:'记忆星图 · Constellation',kind:'站内导航',sub:'文章与展厅关联网络',route:'constellation',img:'galaxy'}
 ]
 input.oninput=()=>{
  query=input.value
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const indices=[]
  const articleHtml=posts.map(([title,t,date,img],i)=>{
   const hay=[title,t,posts[i][4],(journalEntries[i].tags||[]).join(' '),journalEntries[i].subtitle||''].join(' ').toLowerCase()
   if(!terms.every(term=>hay.includes(term)))return ''
   indices.push(i)
   return `<button class="row flex" onclick="read(${i})">${img?`<img src="${escapeText(coverSrc(img))}" alt="">`:''}<span>${escapeText(title)}<small>手记 · ${escapeText(t)}${saved.has(i)?' · 已收藏':''}</small></span><time>${date}</time></button>`
  }).join('')
  const matchedPlaces=terms.length?quickPlaces.filter(q=>terms.every(term=>(q.title+' '+q.sub+' '+q.kind).toLowerCase().includes(term))):[]
  const placeHtml=matchedPlaces.map((q,k)=>q.href
    ? `<a class="row flex" style="text-decoration:none" href="${q.href}"><img src="${q.img}.jpg" alt=""><span>${escapeText(q.title)}<small>${q.kind} · ${escapeText(q.sub)}</small></span><time>前往 ↗</time></a>`
    : `<button class="row flex" onclick="modal.close();visit('${q.route}')"><img src="${q.img}.jpg" alt=""><span>${escapeText(q.title)}<small>${q.kind} · ${escapeText(q.sub)}</small></span><time>前往</time></button>`
  ).join('')
  $('#results').innerHTML=(articleHtml+placeHtml)||'<p>没有匹配的内容，试试「极光」「设计」「穹顶」或「星图」。</p>'
  $('#found').textContent=(indices.length+matchedPlaces.length)+' 条结果'
  $$('#results button.row').forEach((row,j)=>{
   if(!terms.length||j>=indices.length)return
   const post=posts[indices[j]],copy=post[4].replace(/\n/g,' ')
   const term=terms.find(k=>copy.toLowerCase().includes(k)&&!post[0].includes(k))||terms.find(k=>copy.toLowerCase().includes(k))
   if(term){
    const from=Math.max(0,copy.toLowerCase().indexOf(term)-12)
    const excerpt=document.createElement('small')
    excerpt.textContent=(from?'…':'')+copy.slice(from,from+40)+(copy.length>from+40?'…':'')
    row.querySelector('span').append(excerpt)
   }
   const walker=document.createTreeWalker(row.querySelector('span'),NodeFilter.SHOW_TEXT)
   let node;const nodes=[]
   while(node=walker.nextNode())nodes.push(node)
   nodes.forEach(node=>{
    let remaining=node.data
    const fragment=document.createDocumentFragment()
    while(remaining){
     let index=remaining.length,word=''
     for(const k of terms){
      const pos=remaining.toLowerCase().indexOf(k)
      if(pos>=0&&pos<index){index=pos;word=k}
     }
     fragment.append(remaining.slice(0,index))
     if(!word)break
     const mark=document.createElement('mark')
     mark.textContent=remaining.slice(index,index+word.length);fragment.append(mark)
     remaining=remaining.slice(index+word.length)
    }
    node.replaceWith(fragment)
   })
  })
  modal.scrollTop=0
 }
 input.oninput();input.focus()
 input.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Escape'){e.preventDefault();modal.close();return}
  if(e.key==='Enter'){e.preventDefault();e.stopPropagation();$('#results .row')?.click()}
  if(e.key==='ArrowDown'){e.preventDefault();$('#results .row')?.focus()}
 }
 $('#results').onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  const row=e.target.closest('.row')
  if(row)(e.key==='ArrowUp'?row.previousElementSibling||input:row.nextElementSibling||row).focus()
 }
 }
 if(restore)modal.scrollTop=returnTop
}
function backToList(){if(article>=0&&origin)panel(origin,true);else modal.close()}
modal.oncancel=e=>{e.preventDefault();backToList()}
modal.onclose=()=>{origin='';query='';article=-1;hidePeek()}
modal.onclick=e=>{if(e.target===modal){let r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}}
function typeset(delta=0){
 size=Math.max(15,Math.min(23,size+delta));put('size',size);put('mode',theme)
 body.style.setProperty('--size',size+'px')
 modal.classList.toggle('paper',theme==='纸白')
 $('#tone').textContent=theme==='纸白'?'夜间':'浅色'
 $('#smaller').disabled=size===15;$('#larger').disabled=size===23
 progress()
}
function progress(){let max=modal.scrollHeight-modal.clientHeight;$('#progress').style.width=(max>0?100*modal.scrollTop/max:100)+'%'}
modal.onscroll=progress
function read(i){
 if(!posts[i])return
 if(origin&&article<0)returnTop=modal.scrollTop
 const [title,t,date,img,copy]=posts[i],next=posts.length>1?(i+1)%posts.length:-1
 const mEntry=media[i]||[title,'']
 const covMarkup=img?`<button class="expand" onclick="observe(${i},true)" aria-label="放大查看${escapeText(mEntry[0])}"><img src="${escapeText(coverSrc(img))}" alt="${escapeText(mEntry[0])}"><span><svg viewBox="0 0 24 24"><path d="M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15"/></svg></span></button>
 <small class="byline">${mEntry[2]?'<a href="'+mEntry[2]+'" target="_blank" rel="noopener">'+mEntry[1]+' ↗</a>':escapeText(mEntry[1])}</small>`:'<small class="byline"></small>'
 const updText=journalEntries[i].updated?'　·　修改于 '+journalEntries[i].updated.replaceAll('-','.'):''
 show(t,`<div class="meta">ASTRA　 /　${journalEntries[i].date.replaceAll('-', '.')}${updText}　·　约 ${Math.max(1,Math.ceil(copy.length/400))} 分钟</div><h2>${escapeText(title)}</h2>
 ${covMarkup}
 ${journalEntries[i].html}
 <div class="end"><button class="save" data-save="${i}" onclick="toggleStar(${i})"></button></div>
 ${next>=0?`<button class="row flex" onclick="read(${next})">${posts[next][3]?`<img src="${escapeText(coverSrc(posts[next][3]))}" alt="">`:''}<span><small>下一篇</small>${escapeText(posts[next][0])}</span></button>`:''}`)
 article=i;modal.classList.add('reading');recordRead(i)
 if(origin)$('#panel-name').innerHTML='<button onclick="backToList()">返回'+origin+'</button>'
 $('#utilities').innerHTML='<button id="smaller" aria-label="缩小字号" onclick="typeset(-2)">A−</button><button id="larger" aria-label="放大字号" onclick="typeset(2)">A+</button><button id="tone" onclick="theme=theme===\'纸白\'?\'夜色\':\'纸白\';typeset()"></button>'
 sync();typeset();
const expImg=$('.expand img'); if(expImg) expImg.onload=progress
}
const stage=$('#stage'),target=$('#target'),film=$('.film')
let selected=0,zoom=1,px=0,py=0
const pointers=new Map()
function paint(){
 const maxX=Math.max(0,(target.offsetWidth*zoom-stage.clientWidth)/2)
 const maxY=Math.max(0,(target.offsetHeight*zoom-stage.clientHeight)/2)
 px=Math.min(maxX,Math.max(-maxX,px));py=Math.min(maxY,Math.max(-maxY,py))
 target.style.transform=`translate3d(${px}px,${py}px,0) scale(${zoom})`
 stage.classList.toggle('zoomed',zoom>1)
 $('#scale').textContent=Math.round(zoom*100)+'%'
 $('#minus').disabled=zoom<=1;$('#plus').disabled=zoom>=5
}
function magnify(z,x=0,y=0){
 let next=Math.min(5,Math.max(1,z))
 px=x-(x-px)*next/zoom;py=y-(y-py)*next/zoom;zoom=next;paint()
}
const archive=[
 ['地出','NASA / Bill Anders','https://science.nasa.gov/resource/apollo-8s-iconic-earthrise/','earth','1968.12.24','APOLLO 8','月球轨道','圣诞前夜，比尔·安德斯从舷窗里看见地球越过月面。第一次，地平线上升起的是家。'],
 ['暗淡蓝点','NASA / JPL-Caltech · 2020 重制版','https://science.nasa.gov/mission/voyager/voyager-1s-pale-blue-dot/','dot','1990.02.14','VOYAGER 1','海王星轨道以外','画面正中偏右，那束斜光里的一粒微尘就是地球。34 分钟后，旅行者一号永远关掉了相机。'],
 ['土星的影子',credits[4][1],credits[4][2],'rings','2006.09.15','CASSINI','土星背光面','土星挡住了太阳。卡西尼号用了近三小时拍下 165 幅画面，拼成这张全景。地球藏在明亮主环上方。'],
 ['一对微光','NASA / Johns Hopkins University APL / Carnegie Institution of Washington','https://science.nasa.gov/photojournal/earth-and-moon-from-114-million-miles/','messenger','2010.05.06','MESSENGER','飞往水星途中','左下方的两个光点，一亮一暗。拉近一些，地球和月亮便能分开。我们习惯仰望的月亮，也和我们一起被远方看见。']
]
let single=false
film.innerHTML=archive.map(([name,,,file,date],i)=>`<button onclick="observe(${i})" aria-label="${name}"><img loading="lazy" alt="" src="${file}.jpg"><span>${date.slice(0,4)}</span></button>`).join('')
function observe(i,detail=false){
 closeMenu();hidePeek()
 single=detail;viewer.classList.toggle('single',single)
 $('.viewTop span').textContent=single?'文章影像':'回望地球　 /　EARTH ARCHIVE'
 if(!viewer.open)viewer.showModal()
 selected=single?i:(i+archive.length)%archive.length
 const [title,credit,url,file,date,craft,location,story]=single?(i<0?credits[8]:media[i]):archive[selected]
 $('#mission').textContent=single?'':date+'　 /　'+craft+'　 ·　'+location
 $('#story').textContent=single?'':story
 $('#object').textContent=title
 $('#credit').innerHTML=url?`<a href="${url}" target="_blank" rel="noopener">${credit}</a>`:credit
 $$('.film button').forEach((el,j)=>el.setAttribute('aria-pressed',j===selected))
 target.alt=title;target.src=single?(i<0?'rhone.jpg':coverSrc(posts[i][3])):(file+'.jpg')
 if(!reduce)$('.caption>div').animate([{opacity:0,translate:'0 9px'},{opacity:1,translate:'0 0'}],{duration:480})
 zoom=1;px=0;py=0;paint()
 if(!reduce)target.animate([{opacity:.1,filter:'blur(6px)'},{opacity:1,filter:'blur(0px)'}],{duration:440})
}
target.onload=paint
new ResizeObserver(paint).observe(stage)
$('#minus').onclick=()=>magnify(zoom/1.5)
$('#plus').onclick=()=>magnify(zoom*1.5)
$('#scale').onclick=()=>magnify(1)
function relative(e){
 const r=stage.getBoundingClientRect()
 return [e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2]
}
stage.onwheel=e=>{e.preventDefault();magnify(zoom*Math.exp(-e.deltaY*.002),...relative(e))}
stage.ondblclick=e=>magnify(zoom>1?1:2.5,...relative(e))
let start=null
stage.onpointerdown=e=>{
 stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,relative(e));stage.classList.add('drag')
 start=pointers.size===1?relative(e):null
}
function distance(){let [a,b]=pointers.values();return Math.hypot(a[0]-b[0],a[1]-b[1])}
stage.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 const [x,y]=relative(e),[a,b]=pointers.get(e.pointerId),d=pointers.size===2?distance():0
 pointers.set(e.pointerId,[x,y])
 if(d>0){const [p,q]=pointers.values();magnify(zoom*distance()/d,(p[0]+q[0])/2,(p[1]+q[1])/2)}
 else if(zoom>1){px+=x-a;py+=y-b;paint()}
}
stage.onpointerup=e=>{
 if(!single&&start&&zoom===1){const [x,y]=relative(e);if(Math.abs(x-start[0])>65&&Math.abs(x-start[0])>Math.abs(y-start[1])*1.5)observe(selected+Math.sign(start[0]-x))}
 start=null
}
stage.onlostpointercapture=e=>{pointers.delete(e.pointerId);if(!pointers.size)stage.classList.remove('drag')}
onkeydown=e=>{
 if($('#exhibition')?.open)return
 if(viewer.open){
 if(e.metaKey||e.ctrlKey||e.altKey)return
 if(!single&&e.key==='ArrowRight')observe(selected+1)
 if(!single&&e.key==='ArrowLeft')observe(selected-1)
 if(['+','='].includes(e.key))magnify(zoom*1.5)
 if(e.key==='-')magnify(zoom/1.5)
 if(e.key==='0')magnify(1)
 return
 }
 if(e.key==='Escape'){hidePeek();closeMenu()}
 if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();panel('搜索文章')}
}
let audio
$('#sound').onclick=async function(){
if(!audio){audio=new AudioContext();[146.83,220,293.66,369.99,440,554.37].forEach((hz,i)=>{let osc=audio.createOscillator(),g=audio.createGain(),l=audio.createOscillator(),depth=audio.createGain();osc.frequency.value=hz;g.gain.value=.019;depth.gain.value=.018;l.frequency.value=.045+i*.017;l.connect(depth).connect(g.gain);osc.connect(g).connect(audio.destination);l.start();osc.start()});await audio.resume()}else if(audio.state==='running')await audio.suspend();else await audio.resume()
let on=audio.state==='running';this.classList.toggle('on',on);this.setAttribute('aria-pressed',on);this.ariaLabel=on?'暂停环境音乐':'播放环境音乐';$('#playIcon').innerHTML=icon(on?'pause':'play')}
if(!reduce){
 let previous
 $('.grid').onpointermove=e=>{
 const card=e.target.closest('article')
 if(e.pointerType!=='mouse')return;if(!card){previous?.removeAttribute('data-hover');return}
 if(previous&&previous!==card)previous.removeAttribute('data-hover')
 previous=card
 let box=card.getBoundingClientRect(),x=(e.clientX-box.x)/box.width,y=(e.clientY-box.y)/box.height
 card.dataset.hover=''
 for(let [k,v] of Object.entries({rx:(.5-y)*9+'deg',ry:(x-.5)*10+'deg',x:x*100+'%',y:y*100+'%'}))card.style.setProperty('--'+k,v)
 }
 $('.grid').onpointerleave=()=>previous?.removeAttribute('data-hover')
}
