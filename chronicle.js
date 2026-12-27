// 「光阴」— Original Astronomical Personal Timeline with Year/Month Quick-Jump & Expand-All
;(() => {
  const MONTHS = ['Jan.','Feb.','Mar.','Apr.','May.','Jun.','Jul.','Aug.','Sep.','Oct.','Nov.','Dec.']
  const KIND_LABEL = { moment:'随笔', article:'文章', photo:'摄影', film:'影像', album:'相册', work:'作品' }
  const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

  function summarize(entries){
    const counts = {}
    for(const e of entries) counts[e.kind] = (counts[e.kind] || 0) + 1
    return Object.entries(counts).map(([k,n]) => n > 1 ? `${n} 条${KIND_LABEL[k]}` : KIND_LABEL[k]).join(' · ')
  }

  window.renderChronicle = container => {
    const all = (window.getPersonalStreamItems?.() || []).slice().sort((a,b) => b.date.localeCompare(a.date))
    if(!all.length){
      container.innerHTML = `<div class="ch-page">
        <div class="ch-head"><div><em>Chronicle · 光阴</em><h2>光阴</h2><p>把你亲手留下的每一天，按真实的日期串成一条缓缓延伸的刻度。</p></div></div>
        <div class="ch-empty"><h3>刻度已经备好，等待你的第一天。</h3><p>当你写下第一条随笔、上传第一张照片或发表第一篇文章时，这里会按照真实年份与月份自动生长。不会用虚构记录填满它。</p></div>
      </div>`
      return
    }

    const years = new Map()
    for(const it of all){
      const y = it.date.slice(0,4), m = it.date.slice(5,7), d = it.date.slice(8,10)
      if(!years.has(y)) years.set(y, new Map())
      const mMap = years.get(y)
      if(!mMap.has(m)) mMap.set(m, new Map())
      const dMap = mMap.get(m)
      if(!dMap.has(d)) dMap.set(d, [])
      dMap.get(d).push(it)
    }

    let jumpHtml = `<div class="ch-jump">`
    for(const [year, mMap] of years){
      jumpHtml += `<button type="button" data-ch-jump="ch-y-${year}">${year} 年</button>`
      for(const [month] of mMap){
        jumpHtml += `<button type="button" data-ch-jump="ch-m-${year}-${month}">${Number(month)} 月</button>`
      }
    }
    jumpHtml += `<button type="button" class="ch-jump-toggle is-toggle" id="ch-expand-all">展开全部</button></div>`

    let html = `<div class="ch-page">
      <div class="ch-head"><div><em>Chronicle · 光阴</em><h2>光阴</h2><p>共记录了 ${all.length} 条属于你的片段。点击任一日期节点，展开那一天发生的事。</p></div></div>
      ${jumpHtml}`

    let daySeq = 0
    for(const [year, mMap] of years){
      html += `<section class="ch-year" id="ch-y-${year}"><h3 class="ch-year-title">${year}</h3>`
      for(const [month, dMap] of mMap){
        html += `<div class="ch-month" id="ch-m-${year}-${month}"><div class="ch-month-label"><i></i>${MONTHS[Number(month)-1] || month}</div>`
        for(const [day, list] of dMap){
          const key = `ch-d-${daySeq++}`
          const previewTitle = list[0].title || (list[0].body ? list[0].body.slice(0,24).replace(/\n/g,' ') : summarize(list))
          html += `<div class="ch-day">
            <button type="button" class="ch-day-btn" aria-expanded="false" aria-controls="${key}" data-ch-toggle="${key}">
              <time>${Number(day)} 日</time>
              <span>${esc(previewTitle)}</span>
              <small>${esc(summarize(list))}</small>
            </button>
            <div class="ch-day-panel" id="${key}" hidden>
              ${list.map((it, idx) => window.renderPersonalItemHTML(it, `${key}-${idx}`)).join('')}
            </div>
          </div>`
        }
        html += `</div>`
      }
      html += `</section>`
    }
    html += `</div>`
    container.innerHTML = html

    container.querySelectorAll('[data-ch-jump]').forEach(btn => {
      btn.onclick = () => container.querySelector('#' + btn.dataset.chJump)?.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth', block:'start' })
    })
    let allOpen = false
    const expBtn = container.querySelector('#ch-expand-all')
    if(expBtn){
      expBtn.onclick = () => {
        allOpen = !allOpen
        expBtn.textContent = allOpen ? '收起全部' : '展开全部'
        container.querySelectorAll('[data-ch-toggle]').forEach(btn => {
          btn.setAttribute('aria-expanded', String(allOpen))
          container.querySelector('#' + btn.dataset.chToggle).hidden = !allOpen
        })
      }
    }
    container.querySelectorAll('[data-ch-toggle]').forEach(btn => {
      btn.onclick = () => {
        const panel = container.querySelector('#' + btn.dataset.chToggle)
        const open = panel.hidden
        panel.hidden = !open
        btn.setAttribute('aria-expanded', String(open))
      }
    })
    const lookup = new Map()
    daySeq = 0
    for(const [, mMap] of years){
      for(const [, dMap] of mMap){
        for(const [, list] of dMap){
          const key = `ch-d-${daySeq++}`
          list.forEach((it, idx) => lookup.set(`${key}-${idx}`, it))
        }
      }
    }
    container.querySelectorAll('[data-lb]').forEach(b => b.onclick = () => {
      const [k, fi] = b.dataset.lb.split(':')
      const it = lookup.get(k)
      if(it) window.openPersonalLightbox(it, Number(fi))
    })
    container.querySelectorAll('[data-read-idx]').forEach(b => b.onclick = () => read(Number(b.dataset.readIdx)))
    container.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {
      const it = lookup.get(b.dataset.play)
      if(!it || !it.files?.length) return
      const box = container.querySelector(`[data-vid-box="${b.dataset.play}"]`)
      const base = window.ASTRA_MEDIA_BASE || 'media/'
      if(box) box.innerHTML = `<video controls autoplay playsinline src="${base.replace(/\/?$/, '/')}${esc(it.files[0])}"></video>`
    })
  }
})()
