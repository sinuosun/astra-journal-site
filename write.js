'use strict'
const $=id=>document.getElementById(id)
const limit=25*1024*1024, urls=[], encoder=new TextEncoder()
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
const fresh=()=>({id:crypto.randomUUID().replaceAll('-',''),date:today(),body:'',files:[],time:Date.now()})
let draft=fresh(),db,busy=false,timer,sequence=0,downloadURL
function warn(message=''){$('warning').textContent=message}
function packet(){
  const head={format:'astra-public-1',id:draft.id,date:draft.date,body:draft.body,time:draft.time,sizes:draft.files.map(f=>f.size)}
  return new Blob([encoder.encode(JSON.stringify(head)+'\n'),...draft.files],{type:'application/octet-stream'})
}
function count(){
  const n=packet().size
  $('size').textContent=draft.files.length?(n/1048576).toFixed(1)+' / 25 MiB':draft.body.length+' 字'
  $('size').style.color=n>limit?'#a6381c':''
}
function save(){
  clearTimeout(timer)
  if(!db){$('state').textContent='无法暂存 · 请先下载';return}
  const seq=++sequence
  try {
    const tx=db.transaction('draft','readwrite')
    tx.objectStore('draft').put(draft,'current')
    tx.oncomplete=()=>{if(sequence===seq)$('state').textContent='✓ 已存本机 '+new Date().toTimeString().slice(0,5)}
    tx.onabort=()=>{if(sequence===seq)$('state').textContent='暂存失败 · 请下载'}
  }catch{$('state').textContent='暂存失败 · 请下载'}
}
function sync(){
  draft.date=$('day').value;draft.body=$('body').value
  sequence++;$('state').textContent='正在暂存…';count()
  clearTimeout(timer);timer=setTimeout(save,450)
}
function draw(){
  urls.splice(0).forEach(u=>URL.revokeObjectURL(u))
  $('grid').replaceChildren()
  draft.files.forEach((f,i)=>{
    const figure=document.createElement('figure'),movie=f.type.startsWith('video/')
    const item=document.createElement(movie?'video':'img')
    urls.push(URL.createObjectURL(f));item.src=urls[i]
    if(movie){item.playsInline=true;item.muted=true;item.controls=true;item.preload='metadata'}
    else item.alt='照片 '+(i+1)
    const del=document.createElement('button')
    del.textContent='×';del.setAttribute('aria-label','移除附件 '+(i+1))
    del.onclick=()=>{if(!busy){draft.files.splice(i,1);warn();draw();save()}}
    figure.append(item,del);$('grid').append(figure)
  })
  count()
}
function lock(v){
  busy=v
  for(const k of ['photo','clip','blank','preview'])$(k).disabled=v
}
function restore(){
  $('body').value=draft.body;$('day').value=draft.date
  draw();lock(false);$('body').disabled=$('day').disabled=false
  $('state').textContent=!db?'无法暂存 · 请下载':draft.files.length||draft.body?'已恢复本机草稿':'本机草稿'
}
async function jpeg(file){
  const img=new Image(),url=URL.createObjectURL(file)
  try{
    img.src=url;await img.decode()
    const scale=Math.min(1,2400/Math.max(img.width,img.height))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    const data=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.88))
    canvas.width=canvas.height=1
    if(!data)throw Error()
    return data
  }finally{URL.revokeObjectURL(url)}
}
async function add(files,isVideo){
  if(busy)return
  lock(true);warn()
  const errors=[]
  try{
    for(const f of files){
      if(draft.files.length>=12){errors.push('最多添加 12 件，请分篇发布。');break}
      $('state').textContent='正在处理附件…'
      try{
        if(isVideo&&f.size>limit){errors.push(f.name+' 超过 25 MiB，请剪短。');continue}
        let blob
        if(isVideo){
          const data=new Uint8Array(await f.slice(0,12).arrayBuffer())
          if(String.fromCharCode(...data.slice(4,8))!=='ftyp'&&data[0]!==26)throw Error()
          blob=f.slice(0,f.size,f.type.startsWith('video/')?f.type:'video/mp4')
        }else blob=await jpeg(f)
        if(packet().size+blob.size+16>limit){errors.push(f.name+' 未加入，整包超过 25 MiB。');continue}
        draft.files.push(blob)
      }catch{errors.push(f.name+' 无法读取，请转为 JPG 或 MP4。')}
    }
    draw();save();warn(errors.join('\n'))
  }finally{lock(false)}
}
for(const [key,input] of [['photo','images'],['clip','videos']]){
  $(key).onclick=()=>$(input).click()
  $(input).onchange=e=>{const files=Array.from(e.target.files);e.target.value='';add(files,key==='clip')}
}
$('body').oninput=$('day').onchange=sync
document.addEventListener('visibilitychange',()=>{if(document.hidden&&db&&!$('body').disabled)save()})
$('blank').onclick=()=>$('clear').showModal()
$('cancel').onclick=()=>$('clear').close()
$('reset').onclick=()=>{draft=fresh();restore();save();warn();$('clear').close();$('body').focus()}
$('preview').onclick=()=>{
  sync();save()
  if(!draft.body.trim()&&!draft.files.length)return warn('先写一句话，或选一张照片、一段视频。')
  if(!/^\d{4}-\d\d-\d\d$/.test(draft.date)||draft.date.startsWith('0000'))return warn('请填写有效的日期。')
  const file=packet()
  if(file.size>limit)return warn('整包超过 25 MiB，请移除部分附件。')
  $('text').textContent=draft.body;$('stamp').textContent=draft.date+'　·　'+draft.files.length+' 件附件'
  $('media').replaceChildren()
  draft.files.forEach((f,i)=>{
    const video=f.type.startsWith('video/'),el=document.createElement(video?'video':'img')
    el.src=urls[i]
    if(video){el.playsInline=true;el.controls=true;el.preload='metadata'}
    $('media').append(el)
  })
  if(downloadURL)URL.revokeObjectURL(downloadURL)
  downloadURL=URL.createObjectURL(file)
  $('download').href=downloadURL;$('download').download='astra-'+draft.id+'.astra'
  $('filename').textContent=$('download').download
  $('download').textContent='下载投稿文件 · '+Math.max(1,Math.ceil(file.size/1024))+' KB'
  $('again').click();$('sheet').showModal()
}
$('download').onclick=()=>setTimeout(()=>{$('review').hidden=true;$('receipt').hidden=false;$('heading').textContent='最后一步 · 提交'},0)
$('again').onclick=()=>{$('review').hidden=false;$('receipt').hidden=true;$('heading').textContent='发布前预览'}
$('back').onclick=()=>$('sheet').close()
$('sheet').onclose=()=>{$('media').replaceChildren();$('sheet').scrollTop=0}
lock(true);$('body').disabled=$('day').disabled=true
try{
  const req=indexedDB.open('astra-mobile-write',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('draft')
  req.onsuccess=()=>{
    db=req.result
    const get=db.transaction('draft').objectStore('draft').get('current')
    get.onsuccess=()=>{draft=get.result||draft;restore()}
    get.onerror=()=>{db=null;restore()}
  }
  req.onerror=restore
}catch{restore()}
