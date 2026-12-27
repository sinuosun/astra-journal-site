// Reading pages are local to this browser. The shared reader owns article history.
;(() => {
  const glyph = path => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'
  const book = glyph('M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14')
  const clock = glyph('M4 10a8.5 8.5 0 1 1 1 7M4 5v5h5m3-3v6l3 1.5')
  const sort = glyph('M4 6h10M4 12h7M4 18h4m10-13v14m-4-4 4 4 4-4')
  const trash = glyph('M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7')
  const choice = {saved:'recent',history:'recent'}
  const fraction = i => Math.max(0, Math.min(1, Number(get('read-'+keys[i])) || 0))
  const pct = i => fraction(i)>=.98 ? 100 : Math.round(fraction(i)*100)
  const number = value => String(value).padStart(2,'0')
  const atTime = date => number(date.getHours())+':'+number(date.getMinutes())
  const day = date => date.getFullYear()+'年'+(date.getMonth()+1)+'月'+date.getDate()+'日'
  const label = i => pct(i)===100?'已读':pct(i)>4?'已读 '+pct(i)+'%':'开始阅读'
  function historyEntries(){
    const items = new Map()
    try {
      const raw = JSON.parse(get('recent')||'[]')
      if(Array.isArray(raw))for(const item of raw){
        const i = keys.indexOf(item?.slug)
        if(i<0||!Number.isFinite(item?.at)||!Number.isFinite(+new Date(item.at)))continue
        if(!items.has(i)||items.get(i)<item.at)items.set(i,item.at)
      }
    } catch {}
    return items
  }

  function chart(ids){
    // Show six most recent favorites, filling vacant positions with unread suggestions.
    const pins = ids.slice(0,6)
    for(let i=0;i<posts.length&&pins.length<6;i++)if(!saved.has(i))pins.push(i)
    const points=[[9,62],[24,29],[41,47],[58,21],[75,54],[91,34]].slice(0,pins.length)
    return `<div class="lib-sky">
      <div class="lib-chart" role="group" aria-label="星图，选择一颗星阅读文章">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points.map(p=>p.join(',')).join(' ')}"/></svg>
        ${pins.map((i,k)=>`<button style="left:${points[k][0]}%;top:${points[k][1]}%" data-pin="${i}" data-open="${i}" class="${saved.has(i)?'lib-lit':''}" aria-label="${saved.has(i)?'已收藏':'未收藏'}，${escapeText(posts[i][0])}"><i></i></button>`).join('')}
      </div>
      <div class="lib-legend">${ids.length>6?'星图展示最近收藏的六篇，点星阅读':ids.length?'金色星点是你收藏的手记，点星阅读':'选一颗星读手记，收藏后它会变成金色。'}</div>
    </div>`
  }

  function line(i,stamp){
    const [title,category,,cover]=posts[i]
    const value=pct(i)
    const stampText=stamp?atTime(new Date(stamp)):journalEntries[i].date.replaceAll('-','.')
    const cov = cover ? (cover.includes('/') ? cover : cover + '.jpg') : ''
    return `<div class="lib-line">
      <button class="lib-open" data-open="${i}">
        ${cov ? `<img alt="" loading="lazy" src="${escapeText(cov)}">` : ''}
        <span class="lib-desc">
          <span class="lib-info">${escapeText(category)}　·　${stampText}</span>
          <span class="lib-name">${escapeText(title)}</span>
        </span>
        <span class="lib-progress">${label(i)}<i><b style="width:${value}%"></b></i></span>
      </button>
      <button class="lib-star" data-save="${i}" title="${saved.has(i)?'取消收藏':'收藏'}">${starIcon}</button>
    </div>`
  }

  function feature(i,again){
    const text=again?'接着读 · '+pct(i)+'%':'翻开一篇手记'
    const cov = posts[i][3] ? (posts[i][3].includes('/') ? posts[i][3] : posts[i][3] + '.jpg') : ''
    return `<button class="lib-feature" data-open="${i}">
      ${cov ? `<img src="${escapeText(cov)}" alt="">` : ''}
      <span>${book} ${text}</span>
      <strong>${escapeText(posts[i][0])}</strong>
    </button>`
  }

  window.renderLibrary = function renderLibrary(container,view){
    const isSaved = view==='saved'
    const recent=historyEntries()
    const ids=isSaved?[...saved].reverse():[...recent.keys()].sort((a,b)=>recent.get(b)-recent.get(a))
    const unfinished = ids.filter(i=>pct(i)>4&&pct(i)<100)
    const title=isSaved?'我的星图':'阅读足迹'
    const order=choice[view]
    const selected=order==='finish'?unfinished.slice():ids.slice()
    if(order==='publish')selected.sort((a,b)=>a-b)
    if(order==='early')selected.reverse()
    const today=new Date(), yesterday=new Date()
    yesterday.setDate(today.getDate()-1)
    const groups=new Map()
    for(const i of selected){
      let heading=''
      if(!isSaved&&order!=='publish'){
        const date=day(new Date(recent.get(i)))
        heading=date===day(today)?'今天':date===day(yesterday)?'昨天':date
      }else if(order==='publish') heading=journalEntries[i].date.slice(0,4)+' 年'
      if(!groups.has(heading))groups.set(heading,[])
      groups.get(heading).push(i)
    }
    const options=[['recent',isSaved?'最近收藏':'最近阅读'],['early',isSaved?'最早收藏':'最早阅读'],['publish','最新发表'],['finish','未读完 ('+unfinished.length+')']]
    const lead=isSaved?chart(ids):unfinished.length?feature(unfinished[0],true):''
    const list=[...groups].map(([heading,entries])=>
      (heading?'<h3>'+heading+'</h3>':'')+entries.map(i=>line(i,isSaved||order==='publish'?null:recent.get(i))).join('')).join('')
    const empty=ids.length?
      '<div class="lib-empty">没有读到一半的手记。<button data-reset>显示全部</button></div>':
      '<div class="lib-empty">'+(isSaved?'收藏的手记会列在这里。':'还没有阅读记录。打开一篇手记，下次就能在这里找到它。')+'<button data-home>浏览全部手记</button></div>'
    container.innerHTML=`<div class="lib-page">
      <div class="lib-heading"><h2 tabindex="-1">${title}</h2><em>${isSaved?'My Constellation':'Reading History'}</em></div>
      ${lead}
      <div class="lib-tools">
        <span>${isSaved?starIcon:clock} ${isSaved?'收藏':'读过'} ${ids.length} 篇</span>
        ${ids.length?`<label>${sort}<select aria-label="排列手记">${options.map(([k,v])=>'<option value="'+k+'"'+(order===k?' selected':'')+'>'+v+'</option>').join('')}</select></label>`:''}
        ${!isSaved&&ids.length?'<button data-clear>'+trash+'清空记录</button>':''}
      </div>
      ${!isSaved&&ids.length?'<div class="lib-confirm" hidden role="group" aria-label="确认清空阅读足迹"><span>清空此浏览器的阅读足迹？收藏和阅读进度会保留。</span><button data-cancel>取消</button><button data-confirm>确认清空</button></div>':''}
      ${list||empty}
      ${!isSaved&&!ids.length&&posts.length?feature(0,false):''}
      <div class="lib-note">仅保存在当前浏览器</div>
    </div>`
    const page=container.querySelector('.lib-page')
    const find=s=>page.querySelector(s)
    const refresh=(selector)=>{
      renderLibrary(container,view)
      const target=container.querySelector(selector)||container.querySelector('.lib-heading h2')
      target?.focus({preventScroll:true})
    }
    sync()
    const legend=find('.lib-legend'), defaultLegend=legend?.textContent
    page.querySelectorAll('[data-pin]').forEach(el=>{
      const show=()=>{legend.textContent=posts[+el.dataset.pin][0]}
      const reset=()=>{legend.textContent=defaultLegend}
      el.onfocus=el.onpointerenter=show
      el.onblur=el.onpointerleave=reset
    })
    if(find('select'))find('select').onchange=e=>{choice[view]=e.target.value;refresh('.lib-tools select')}
    page.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      const d=b.dataset
      if('home' in d)return window.visit('home')
      if('open' in d)return read(+d.open)
      if('reset' in d){choice[view]='recent';refresh('.lib-tools select');return}
      if('save' in d){
        const index=selected.indexOf(+d.save)
        const next=isSaved?selected[index+1]??selected[index-1]:+d.save
        toggleStar(+d.save)
        if(!isSaved)b.title=saved.has(+d.save)?'取消收藏':'收藏'
        if(isSaved)refresh('.lib-star[data-save="'+next+'"]')
        return
      }
      if('clear' in d){
        find('.lib-confirm').hidden=false
        find('[data-cancel]').focus()
      }
      if('cancel' in d){
        find('.lib-confirm').hidden=true
        find('[data-clear]').focus()
      }
      if('confirm' in d){
        put('recent','[]')
        choice[view]='recent'
        refresh('.lib-heading h2')
        window.dispatchEvent(new Event('astra:historychange'))
      }
    }
    page.onkeydown=e=>{
      if(e.key==='Escape'&&find('.lib-confirm:not([hidden])'))find('[data-cancel]').click()
    }
  }
})()
