// Historical negatives come from the existing image archive. Keep a single
// selected exposure when moving between the contact sheet and the loupe.
;(() => {
  const icon = (lines, size = 20) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${lines}"/></svg>`
  const previous = icon('M14.5 5 7.5 12l7 7')
  const next = icon('M9.5 5l7 7-7 7')
  const plus = icon('M19 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM17 16l5 5M8 10h6m-3-3v6')
  const globe = icon('M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2C6.4 7 6.4 17 12 22 17.6 17 17.6 7 12 2Z')
  const book = icon('M12 6C9 4 6 4 2 4v14c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2Zm0 0v14')
  const translations = {
    earth: ['阿波罗八号', '月球灰白的地平线上，蓝色的地球悬在黑暗里。'],
    dot: ['旅行者一号', '一束斜穿黑暗的阳光中有一颗极小的蓝点。'],
    rings: ['卡西尼号', '被太阳从背后照亮的土星，四周环绕着层层光环。'],
    messenger: ['信使号', '黑色的星空左下方，地球和月球相隔很近。']
  }
  let lastIndex = 0
  window.renderAtlas = (container, initialIndex) => {
    const host = document.createElement('div')
    host.className = 'astro-atlas'
    host.innerHTML = `
      <div class="aa-heading">
        <h2>回望地球 <em>Earth Archive</em></h2>
        <div class="aa-controls">
          <button type="button" aria-label="上一幅影像">${previous}</button>
          <button type="button" aria-label="下一幅影像">${next}</button>
        </div>
      </div>
      <div class="aa-years" role="tablist" aria-label="按拍摄年份切换影像">
        ${archive.map(([title,,,file,date],i)=>`
          <button type="button" role="tab" id="aa-year-${i}" aria-controls="aa-plate" aria-label="${date.slice(0,4)} 年，${translations[file]?.[0] || archive[i][5]}，${title}">
            <time datetime="${date.replaceAll('.', '-')}">${date.slice(0,4)}</time>
            <span class="aa-track"><i></i></span>
            <span class="aa-mission">${translations[file]?.[0] || archive[i][5]}</span>
          </button>`).join('')}
      </div>
      <div class="aa-plate" id="aa-plate" role="tabpanel">
        <button type="button" class="aa-photo">
          <span class="aa-loupe">${plus}放大查看</span>
        </button>
        <div class="aa-notes">
          <div class="aa-dateline"></div>
          <div class="aa-copy" aria-live="polite" aria-atomic="true">
            <h3></h3>
            <div class="aa-place">${globe}<span></span></div>
            <p></p>
          </div>
          <a class="aa-source" target="_blank" rel="noopener noreferrer">${book}<span></span></a>
        </div>
      </div>`
    container.replaceChildren(host)
    const $ = selector => host.querySelector(selector)
    const tabs = [...host.querySelectorAll('[role=tab]')]
    const photo = $('.aa-photo')
    let current = -1
    function select(i, focus = false) {
      i = (i + archive.length) % archive.length
      if (i === current) return
      lastIndex = current = i
      const [title, credit, href, file, date, mission, place, story] = archive[i]
      tabs.forEach((button, j) => {
        button.tabIndex = j===i ? 0 : -1
        button.setAttribute('aria-selected', j===i ? 'true' : 'false')
      })
      if(focus) tabs[i].focus({preventScroll:true})
      $('.aa-plate').setAttribute('aria-labelledby',tabs[i].id)
      $('.aa-dateline').textContent = date.replaceAll('.', ' · ')+'   /   '+mission
      $('.aa-copy h3').textContent = title
      $('.aa-place span').textContent = place
      $('.aa-copy p').textContent = story
      $('.aa-notes .light-time-badge')?.remove()
      const lt = window.lightTimeMarkup?.(file)
      if(lt) $('.aa-copy').insertAdjacentHTML('afterend', lt)
      $('.aa-source').href = href
      $('.aa-source span').textContent = credit
      $('.aa-source').setAttribute('aria-label', '查看影像来源（新窗口） '+credit)
      photo.setAttribute('aria-label', '放大查看《'+title+'》')
      const img = new Image()
      img.alt = translations[file]?.[1] || title
      img.className='aa-negative'
      img.src=file+'.jpg'
      photo.querySelector('.aa-negative')?.remove()
      photo.prepend(img)
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        $('.aa-copy').animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'})
      }
    }
    tabs.forEach((button,i) => button.onclick = () => select(i))
    $('.aa-years').onkeydown = e => {
      if(e.altKey || e.ctrlKey || e.metaKey) return
      const moves={ArrowLeft:current-1,ArrowRight:current+1,Home:0,End:archive.length-1}
      if(!Object.hasOwn(moves,e.key)) return
      e.preventDefault()
      select(moves[e.key],true)
    }
    $('.aa-controls button:first-child').onclick=()=>select(current-1)
    $('.aa-controls button:last-child').onclick=()=>select(current+1)
    photo.onclick=()=>{
      observe(current)
      viewer.addEventListener('close',()=>{
        if(host.isConnected && !single) select(selected)
      },{once:true})
    }
    select(Number.isInteger(initialIndex) && archive[initialIndex] ? initialIndex : lastIndex)
  }
})()
