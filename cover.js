// The cover is a small, manually turned gallery. All three images stay in their
// original proportions, including the shared coordinate plane of the painted stars.
;(() => {
  const plates = [
    {
      title:'星野手记', slug:'2026-08-30', picture:'rhone', credit:8,
      line:'把字往左移一点，让出一颗星。', caption:'罗讷河上的星夜', by:'梵高', year:'1888'
    },
    {
      title:'月上望乡', slug:'2026-10-28', picture:'earth', credit:7,
      line:'搬家那天，我先收起了窗外的风景。', caption:'地出', by:'阿波罗八号', year:'1968'
    },
    {
      title:'星云习作', slug:'2026-11-26', picture:'carina', credit:1,
      line:'在几行代码里，试着画一座星际山崖。', caption:'宇宙悬崖', by:'韦布空间望远镜', year:'2022'
    }
  ]
  const box = document.querySelector('#canvasBox')
  const element = selector => box.querySelector(selector)
  const label = element('#paintingLabel')
  const title = label.querySelector('h1')
  const text = label.querySelector('p')
  const guide = element('#guide')
  const full = element('#enlarge')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const artwork = [element('#cosmos')]
  const ease = 'cubic-bezier(.19,.77,.19,1)'
  let current = 0
  box.setAttribute('role','region')
  box.setAttribute('aria-label','夜航特刊')
  box.setAttribute('aria-roledescription','图版轮播')
  box.classList.add('night-issue')
  plates.slice(1).forEach(p => {
    const image = new Image()
    image.alt = p.caption
    image.src = p.picture+'.jpg'
    image.decoding='async'
    image.fetchPriority='low'
    image.className='issue-art art-'+p.picture
    image.draggable=false
    box.insertBefore(image,label)
    artwork.push(image)
  })
  // Hand-drawn relief seal, vertical 星野.
  label.querySelector('.overline').innerHTML='Astra’s Journal<i></i><small>夜航特刊</small>'
  title.insertAdjacentHTML('afterend',`<svg class="issue-seal" aria-hidden="true" viewBox="0 0 28 50">
    <path fill="#b3442d" d="M2 1 26 2 27 47 24 49 1 48 1 6Z"/>
    <g stroke="#ffead0" stroke-linecap="square" fill="none">
      <path stroke-width=".75" d="M11 3 24 4 25 45 22 47 3 46 3 5 7 3"/>
      <path stroke-width="1.65" d="M8 7 20 7 20 13 8 13Z M9 10h10 M8 15l-2 4 M9 16h11 M14 14v8 M9 19h10 M6 22h16 M6 27l8 .2v10H6Z M10 27v15 M6 32h8 M6 40h8 M6 44l8-1 M17 27h5l-4 5 2 2 M16 35h6l-1 3 M18 35v8l-1-1"/>
    </g></svg>`)
  const lockup=document.createElement('div')
  lockup.className='issue-name'
  label.insertBefore(lockup,title)
  lockup.append(title,element('.issue-seal'))
  label.querySelector('.paintActions').insertAdjacentHTML('afterbegin',`<button class="issue-open">
    <span>阅读本篇</span><svg aria-hidden="true" viewBox="0 0 34 14"><path d="M1 7h31L26 1m6 6-6 6"/></svg></button>`)
  const launch=element('.issue-open')
  const arrow='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>'
  box.insertAdjacentHTML('beforeend',`<div class="plate-strip">
    <a class="plate-source" target="_blank" rel="noopener" aria-live="polite" aria-atomic="true"></a>
    <div class="plate-nav">
      <button class="plate-prev" title="上一幅" aria-label="上一幅">${arrow}</button>
      <div class="plate-index" role="group" aria-label="选择图版">
        ${plates.map(p=>`<button class="plate-option" title="${p.caption}" aria-label="切换到${p.caption}"><img draggable="false" alt="" src="${p.picture}.jpg"></button>`).join('')}
        <i aria-hidden="true"></i>
      </div>
      <button class="plate-next" title="下一幅" aria-label="下一幅">${arrow}</button>
      <div class="plate-count" aria-hidden="true"><em></em> / 03</div>
    </div>
  </div>`)
  const source=element('.plate-source')
  const choices=Array.from(box.querySelectorAll('.plate-option'))
  function turn(next, direction = Math.sign(next-current)) {
    const index=(next+plates.length)%plates.length
    const plate=plates[index]
    const changed=current!==index
    const initial=!box.hasAttribute('data-plate')
    if (!initial&&!changed) return
    hidePeek()
    current=index
    box.dataset.plate=plate.picture
    const post=keys.indexOf(plate.slug)
    full.onclick=index===0?viewPainting:()=>observe(post,true)
    full.title='全屏查看《'+plate.caption+'》'
    full.setAttribute('aria-label',full.title)
    full.hidden=index!==0&&post<0
    launch.onclick=post>=0?()=>read(post):(posts.length?shufflePost:()=>visit('atlas'))
    launch.querySelector('span').textContent=post>=0?'阅读本篇':(posts.length?'随机阅读':'前往观星台')
    launch.setAttribute('aria-label',post>=0?'阅读本篇《'+posts[post][0]+'》':(posts.length?'随机阅读':'前往观星台'))
    guide.hidden=index!==0||!posts.length
    title.textContent=plate.title
    title.setAttribute('aria-label',plate.title)
    text.textContent=plate.line
    element('.plate-count em').textContent='0'+(index+1)
    source.href=credits[plate.credit][2]
    source.innerHTML=`<span>${plate.year}</span><strong>${plate.caption}</strong><small>${plate.by}</small><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg>`
    source.title='查看原作与署名 · '+credits[plate.credit][1]
    element('.plate-index').style.setProperty('--selected',index)
    choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
    const visibility=artwork.map(node=>Number(getComputedStyle(node).opacity))
    artwork.forEach((node,i)=>{
      node.inert=i!==index
      node.classList.toggle('plate-current',i===index)
      node.getAnimations().forEach(anim=>anim.cancel())
      if(changed&&!motion.matches&&(i===index||visibility[i]>0)) {
        node.animate([
          {opacity:visibility[i],transform:i===index?'translateX('+direction*14+'px) scale(1.04)':'none'},
          {opacity:i===index?1:0,transform:i===index?'none':'translateX('+(-direction*12)+'px) scale(1.035)'}
        ],{duration:750,easing:ease})
      }
    })
    if(!motion.matches){
      ;[lockup,text,launch,source].forEach((node,n)=>{
        node.getAnimations().forEach(anim=>anim.cancel())
        node.animate([
          {opacity:0,transform:'translateY('+(direction||1)*(n===0?18:10)+'px)'},
          {opacity:1,transform:'none'}
        ],{duration:570,delay:65*n+45,easing:ease,fill:'backwards'})
      })
    }
  }
  choices.forEach((choice,i)=>choice.onclick=()=>turn(i))
  element('.plate-prev').onclick=()=>turn(current-1)
  element('.plate-next').onclick=()=>turn(current+1)
  box.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight'].includes(event.key))return
    event.preventDefault()
    const shiftFocus=event.target.closest('.star,.plate-option,#guide')
    turn(current+(event.key==='ArrowRight'?1:-1))
    if(shiftFocus)choices[current].focus({preventScroll:true})
  })
  let touch
  box.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null},{passive:true})
  box.addEventListener('touchcancel',()=>{touch=null},{passive:true})
  box.addEventListener('touchend',e=>{
    if(!touch)return
    const {clientX,clientY}=e.changedTouches[0]
    const dx=clientX-touch.clientX,dy=clientY-touch.clientY
    touch=null
    if(Math.abs(dx)>Math.max(48,Math.abs(dy)*1.5))turn(current+(dx<0?1:-1))
  },{passive:true})
  turn(0)
})()
