;(()=>{
const labels={note:'随笔',album:'相册',work:'作品'}
const group={note:'Notes',album:'Albums',work:'Gallery'}
const featured=[
 ['sky','银河之下','一条暗带穿过银河。试着让视线沿着它，走向右上角。','2026-07-03'],
 ['1','行星的晨昏线','大气层只有一道蓝边。它越薄，球体便越显得庞大。','2026-12-18'],
 ['3','山谷极光','在群山之间，留一块没有灯光的地方。','2026-10-09']
].map(([file,title,body,slug])=>({id:file,kind:'work',title,body,date:'Astra　/　程序绘图',files:[file+'.jpg'],slug}))
const archiveAlbum={id:'earth',title:'四次回望地球',kind:'album',date:'1968 — 2010　/　航天影像选辑',body:'从月球轨道到太阳系深处，四架相机回头看了一眼。',files:archive.map(a=>a[3]+'.jpg')}
const notes=journalEntries.slice(0,3).map(item=>({id:item.slug,kind:'note',title:item.title,slug:item.slug,date:item.date+'　/　手记摘录',files:[],body:item.body.split('\n').filter(x=>x&&!x.startsWith('##')).slice(0,2).join('\n\n')}))
const dialog=document.createElement('dialog')
dialog.id='exhibition'
dialog.setAttribute('aria-label','图文与视频详情')
document.body.append(dialog)
let current,position,records=[],loaded=false,host,serial=0
const safe=escapeText
const file=(item,n)=>item.user?'media/'+item.files[n]:item.files[n]
const video=name=>/\.(mp4|webm)$/.test(name)
function art(item,n,large){
 const src=file(item,n)
 return video(src)?`<video playsinline preload="metadata" ${large?'controls':'muted'} src="${src}" aria-label="${safe(item.title)}"></video>`:`<img ${large?'':'loading="lazy"'} src="${src}" alt="${safe(item.title)}">`
}
function close(){dialog.close();dialog.replaceChildren()}
dialog.addEventListener('close',()=>{if(!dialog.open)dialog.replaceChildren()})
dialog.addEventListener('click',e=>{if(e.target===dialog)close()})
function show(item,index=0){
 current=item
 const count=item.files.length
 position=count?(index+count)%count:0
 const previousFocus=dialog.querySelector(':focus')?.dataset.go
 const source=item===archiveAlbum?archive[position]:null
 const related=keys.indexOf(item.slug)
 dialog.innerHTML=`<div class="ex-wrap">
 <div class="ex-toolbar"><span>${labels[item.kind]}　 /　${safe(item.date)}</span><button aria-label="关闭详情" data-go="close">${icon('close')}</button></div>
 ${count?`<div class="ex-image">${art(item,position,true)}</div>`:''}
 ${count>1?`<div class="ex-controls"><button data-go="prev">←　上一张</button><span aria-live="polite">${position+1} / ${count}</span><button data-go="next">下一张　→</button></div>`:''}
 <div class="ex-body"><h2>${safe(item.title)}</h2>${source?`<a href="${source[2]}" target="_blank" rel="noopener">${source[0]}　·　${source[1]} ↗</a>`:''}<p>${safe(item.body)}</p>
 ${related>=0?'<button class="ex-link">阅读相关手记　→</button>':source?'<button class="ex-link">前往观星台　→</button>':''}</div></div>`
 if(!dialog.open)dialog.showModal()
 dialog.querySelector('[data-go=close]').onclick=close
 if(count>1){
  dialog.querySelector('[data-go=next]').onclick=()=>show(item,position+1)
  dialog.querySelector('[data-go=prev]').onclick=()=>show(item,position-1)
 }
 const link=dialog.querySelector('.ex-link')
 if(link)link.onclick=()=>{close();if(related>=0)read(related);else visit('atlas')}
 if(previousFocus)dialog.querySelector('[data-go="'+previousFocus+'"]')?.focus({preventScroll:true})
}
dialog.onkeydown=e=>{
 if(e.target.tagName==='VIDEO'||current.files.length<2)return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(current,position+(e.key==='ArrowLeft'?-1:1))}
}
function list(){
 const part=location.hash.split('/')[1]
 const tab=Object.hasOwn(labels,part)?part:'work'
 const items=records.filter(r=>r.kind===tab)
 if(tab==='work')items.push(...featured)
 if(tab==='album')items.push(archiveAlbum)
 if(tab==='note'&&!items.length)items.push(...notes)
 host.innerHTML=`<div class="ex-page"><div class="ex-head"><div><i>${group[tab]}</i><h2>个人画廊</h2></div><div role="group" aria-label="浏览分类">${['work','album','note'].map(k=>`<button data-section="${k}" aria-pressed="${tab===k}">${labels[k]}</button>`).join('')}</div></div>
 <div class="ex-grid ${tab}">${items.map((p,i)=>`<button class="ex-card" data-ex="${i}">
 ${p.files.length?`<div class="ex-crop">${art(p,0,false)}${p.files.length>1?'<b>'+(video(p.files[0])?'▷　':'')+p.files.length+' 件</b>':video(p.files[0])?'<b>▷ 视频</b>':''}</div>`:''}
 <div class="ex-text"><small>${safe(p.date)}</small><h3>${safe(p.title)}</h3><p>${safe(p.body)}</p><span>${p.files.length?'查看':'阅读'}　↗</span></div></button>`).join('')}</div></div>`
 host.querySelectorAll('[data-ex]').forEach(b=>b.onclick=()=>show(items[b.dataset.ex]))
 host.querySelectorAll('[data-section]').forEach(b=>b.onclick=()=>{if(tab!==b.dataset.section)location.hash='gallery/'+b.dataset.section})
}
window.renderExhibition=async container=>{
 const epoch=++serial
 host=container
 if(!loaded){
  host.textContent='正在布展…'
  try{
   const res=await fetch('exhibits.json',{cache:'no-cache'})
   if(!res.ok)throw Error()
   records=(await res.json()).map(r=>({...r,user:true})).sort((a,b)=>b.date.localeCompare(a.date))
   loaded=true
  }catch{if(epoch===serial&&location.hash.startsWith('#gallery'))host.textContent='暂时无法读取作品，请刷新重试。';return}
 }
 if(epoch===serial&&location.hash.startsWith('#gallery'))list()
}
window.addEventListener('hashchange',()=>{if(dialog.open)close()})
})()
