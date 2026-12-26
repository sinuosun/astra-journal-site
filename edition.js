;(() => {
const drawer=matchMedia('(max-width: 860px)')
const routes={home:'首页',archive:'文章归档',atlas:'观星台',saved:'我的星图',history:'阅读足迹',gallery:'个人画廊'}
let page='',timer,selectedYear='',selectedTag='',ascending=false
const shell=$('#subpage')
const recent=()=>recentItems().filter(item=>Number.isFinite(item.at))
function notice(message){
 const n=$('#notice')
 n.textContent=message;n.classList.add('visible')
 clearTimeout(timer);timer=setTimeout(()=>n.classList.remove('visible'),1800)
}
const navItem=(k,label)=>`<button class="destination" data-route="${k}" title="${label}" onclick="visit('${k}')">${icon(k)}<span>${label}</span><small></small></button>`
$('#routes').innerHTML='<div class="navGroup">'+Object.entries(routes).slice(0,3).concat([['gallery',routes.gallery]]).map(([k,t])=>navItem(k,t)).join('')+'</div><div class="navGroup"><label>我的书架</label>'+navItem('saved',routes.saved)+navItem('history',routes.history)+'</div><div class="navGroup" id="topics"><label>主题</label>'+categoryList.slice(1).map((t,i)=>`<button title="${escapeText(t)}" class="destination topic" data-tag="${i}" onclick="topic(${i})">${icon(Object.hasOwn(paths,t)?t:"stars")}<span>${escapeText(t)}</span><small>${posts.filter(p=>p[1]===t).length}</small></button>`).join('')+'</div>'
$('[data-route=archive] small').textContent=posts.length
if(!/Mac|iPhone|iPad/.test(navigator.platform))$('.find kbd').textContent='Ctrl K'
function updateRail(){
 $('[data-route=saved] small').textContent=saved.size
 $('[data-route=history] small').textContent=recent().length
 const last=recent().find(item=>{const p=Number(get('read-'+item.slug));return p>.04&&p<.98})
 const i=last?keys.indexOf(last.slug):-1
 $('#resume').innerHTML=i<0?'':`<button onclick="read(${i})">${icon('book')}<small>继续阅读</small><span>${escapeText(posts[i][0])}</span><b>${Math.round(get('read-'+last.slug)*100)}%</b></button>`
}
$('#dock').innerHTML=['home','archive','atlas','gallery','saved'].map((key,i)=>'<button data-dest="'+key+'">'+icon(key)+['首页','归档','观星台','画廊','星图'][i]+'</button>').join('')
for(const node of $$('#dock button'))node.onclick=()=>visit(node.dataset.dest)
function focusRoute(){
 for(const node of $$('#dock button')){
  if(node.dataset.dest===page)node.setAttribute('aria-current','page')
  else node.removeAttribute('aria-current')
 }
 for(const node of $$('.destination')){
 const chosen=node.dataset.route===page&&!(page==='archive'&&selectedTag)||page==='archive'&&categoryList[Number(node.dataset.tag)+1]===selectedTag
 if(chosen)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current')
 }
}
window.foldRail=()=>{
 if(drawer.matches){closeMenu();return}
 document.body.classList.toggle('compact');put('compact',document.body.classList.contains('compact')?'1':'0')
 updateFold()
}
function updateFold(){
 const bl=drawer.matches?'关闭导航':document.body.classList.contains('compact')?'展开侧栏':'折叠侧栏'
 $('#fold').title=bl;$('#fold').setAttribute('aria-label',bl)
 $('#fold').innerHTML=icon(drawer.matches?'close':'fold')
}
drawer.addEventListener('change',()=>{closeMenu();updateFold()})
document.body.classList.toggle('compact',get('compact')==='1');updateFold()
window.layout=mode=>{
 const list=mode==='lines'
 $('#journal').classList.toggle('linear',list)
 $('#tiles').setAttribute('aria-pressed',!list);$('#lines').setAttribute('aria-pressed',list)
 put('layout',mode)
}
layout(get('layout')||'tiles')
function paintTheme(){
 const dark=get('night')==='1'
 document.body.classList.toggle('night',dark)
 $('#night').innerHTML=icon(dark?'sun':'moon')
 $('#night').title=dark?'切换日间模式':'切换夜间模式'
 $('#night').setAttribute('aria-label',$('#night').title)
}
window.switchNight=()=>{
 const dark=get('night')!=='1';put('night',dark?'1':'0');theme=dark?'夜色':'纸白';put('mode',theme)
 if(document.startViewTransition&&!reduce)document.startViewTransition(paintTheme)
 else paintTheme()
}
paintTheme()
window.shufflePost=()=>{
 const pool=keys.filter(slug=>slug!==get('last-random'))
 const slug=pool[Math.floor(Math.random()*pool.length)]||keys[0]
 put('last-random',slug);read(keys.indexOf(slug))
}
function renderArchive(){
 const yearList=[...new Set(journalEntries.map(p=>p.date.slice(0,4)))]
 shell.innerHTML=`<div class="catalog"><div class="pageHeading"><div><em>Archives</em><h2>文章归档</h2></div><button class="bordered" onclick="shufflePost()">${icon('shuffle')} 随机翻阅</button></div>
 <div class="facets"><select aria-label="年份"><option value="">所有年份</option>${yearList.map(y=>'<option>'+y+'</option>').join('')}</select><select aria-label="分类"><option value="">所有主题</option>${categoryList.slice(1).map(c=>'<option>'+escapeText(c)+'</option>').join('')}</select><button id="order"></button></div>
 <div id="archiveBody"></div></div>`
 const [ys,ts]=shell.querySelectorAll('select')
 ys.value=selectedYear;ts.value=selectedTag
 function paintRows(){
 selectedYear=ys.value;selectedTag=ts.value;focusRoute()
 $('#order').innerHTML=icon('list')+(ascending?'最早优先':'最新优先')
 let last='',out=''
 const all=journalEntries.map((p,i)=>({...p,i})).filter(p=>p.date.startsWith(selectedYear)&&(!selectedTag||p.category===selectedTag))
 for(const p of ascending?all.reverse():all){
 const month=p.date.slice(0,7)
 if(last!==month)out+='<h3>'+month.replace('-',' 年 ')+' 月</h3>'
 last=month
 out+=`<button class="archiveRow" onclick="read(${p.i})"><time>${p.date.slice(-2)} 日</time><span>${escapeText(p.title)}</span><small>${escapeText(p.category)}</small>${saved.has(p.i)?icon('saved'):''}</button>`
 }
 $('#archiveBody').innerHTML=out||'<p>这个时间段还没有此类手记。</p>'
 }
 ys.onchange=ts.onchange=()=>{
  paintRows()
  history.replaceState({},'','#archive'+(selectedTag?'/'+encodeURIComponent(selectedTag):''))
 }
 $('#order').onclick=()=>{ascending=!ascending;paintRows()}
 paintRows()
}
window.topic=i=>{selectedTag=categoryList[i+1];selectedYear='';visit('archive',true)}
function renderPage(){
 $('#home').hidden=page!=='home';shell.hidden=page==='home'
 shell.replaceChildren()
 if(page==='archive')renderArchive()
 if(page==='saved'||page==='history')renderLibrary(shell,page)
 if(page==='atlas')renderAtlas(shell)
 if(page==='gallery')renderExhibition(shell)
 if(page==='home')alignTab()
 document.title=page==='home'?'Astra · 星野手记':routes[page]+' · 星野手记'
 focusRoute();updateRail()
}
window.visit=(route,tagged=false,replace=false)=>{
 closeMenu();hidePeek()
 if(!Object.hasOwn(routes,route))route='home'
 if(!tagged){selectedTag='';selectedYear=''}
 page=route
 const hash=route==='home'?'':'#'+route+(selectedTag?'/'+encodeURIComponent(selectedTag):'')
 if(!replace&&location.hash!==hash)history.pushState({},'',location.pathname+location.search+hash)
 renderPage()
 scrollTo(0,0)
}
function fromURL(){
 if(location.hash.startsWith('#post/')){if(!page){page='home';focusRoute();updateRail()}return}
 let [route,tag]=location.hash.slice(1).split('/')
 try{tag=decodeURIComponent(tag||'')}catch{tag=''}
 if(route==='gallery'&&page==='gallery'){renderExhibition(shell);return}
 if(page===(route||'home')&&(!tag||tag===selectedTag))return
 selectedTag=categoryList.includes(tag)?tag:''
 visit(route,!!selectedTag,true)
}
window.addEventListener('popstate',fromURL)
window.addEventListener('hashchange',fromURL)
window.addEventListener('astra:historychange',updateRail)
window.addEventListener('astra:save',({detail})=>{
 updateRail()
 if(!modal.open)notice(saved.has(detail)?'已点亮，收藏在我的星图':'已取消收藏')
})
modal.addEventListener('close',()=>{
 updateRail()
 document.title=page==='home'?'Astra · 星野手记':routes[page]+' · 星野手记'
 if(page==='saved'||page==='history'||page==='archive'){
 const y=scrollY;renderPage();scrollTo(0,y)
 }
})
window.viewPainting=()=>{
 observe(-1,true);$('.viewTop span').textContent='画作原览'
}
window.shortcuts=()=>{
 origin='';show('键盘快捷键','<div class="shortcuts">'+[['搜索手记','⌘ / Ctrl + K'],['随机翻阅','R'],['切换日夜','D'],['打开快捷键','?'],['关闭窗口','Esc'],['观星台切换照片','← / →'],['放大、缩小、复位','+ / − / 0']].map(([a,b])=>'<div>'+a+'<kbd>'+b+'</kbd></div>').join('')+'</div>')
}
window.subscribe=()=>{
 origin='';show('订阅星野手记','<p>把下面的地址添加到 RSS 阅读器，就可以在那里读到新手记。</p><input readonly aria-label="RSS 地址"><div class="subActions"><button class="bordered">复制地址</button><a href="feed.xml">查看订阅源</a></div>')
 const input=body.querySelector('input');input.value=new URL('feed.xml',location.href).href
 body.querySelector('.bordered').onclick=async e=>{
 const b=e.currentTarget
 try{await navigator.clipboard.writeText(input.value);b.textContent='已复制'}catch{input.select();b.textContent='请手动复制'}
 }
}
document.addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||modal.open||viewer.open||document.querySelector("dialog[open]")||e.isComposing)return
 if(e.key==='Tab'&&document.body.classList.contains('drawer-open')){
 const items=$$('#rail button').filter(el=>el.offsetWidth)
 if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus()}
 if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus()}
 }
 if(e.target.matches('input,select,textarea'))return
 if(e.key==='?')shortcuts()
 if(e.key==='r')shufflePost()
 if(e.key==='d')switchNight()
})
$('#portal').innerHTML=`<button class="ex-entry" onclick="visit('gallery')"><span><strong>个人画廊</strong><small>作品　 /　 相册　 /　 随笔</small></span><i>Gallery　↗</i></button><button onclick="visit('atlas')"><span><em>Earth Archive</em><strong>回望地球</strong><small>从月球轨道到太阳系深处，四次回望我们的家。</small></span><b>${icon('atlas')} 进入观星台</b></button>`
fromURL()
})()
