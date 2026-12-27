// Memory Constellation Atlas (记忆星图)
// Maps essays, gallery works, Earth Archive plates & 3D Museum halls along real connections.
;(() => {
  const NODES = [
    // Essays arranged as a graceful night-sky constellation across 1000 x 560 canvas
    { id:'2026-08-30', x:165, y:190, kind:'essay', hall:'gallery', work:'rhone' },
    { id:'2026-07-03', x:305, y:118, kind:'essay', hall:'gallery', work:'sky' },
    { id:'2026-11-26', x:455, y:235, kind:'essay', hall:'gallery', work:'carina' },
    { id:'2026-12-18', x:620, y:142, kind:'essay', hall:'gallery', work:'1' },
    { id:'2026-10-09', x:775, y:248, kind:'essay', hall:'gallery', work:'3' },
    { id:'2026-08-12', x:840, y:392, kind:'essay', hall:'gallery', work:'rings' },
    { id:'2026-09-21', x:565, y:418, kind:'essay', hall:'gallery', work:'messenger' },
    { id:'2026-10-28', x:310, y:390, kind:'essay', hall:'gallery', work:'earth' },
    { id:'2026-12-06', x:155, y:438, kind:'essay', hall:'gallery', work:'dot' }
  ]

  const HALL_BEACONS = [
    { id:'museum-atrium', x:500, y:62, label:'星穹大厅 · 永恒天球仪', href:'./museum/?hall=atrium' },
    { id:'museum-gallery', x:695, y:328, label:'记忆长廊 · 3D 展厅', href:'./museum/?hall=gallery' },
    { id:'museum-terrace', x:895, y:148, label:'观星露台 · 望远镜', href:'./museum/?hall=terrace' }
  ]

  const wanderOrder = [
    '2026-08-30','2026-11-26','2026-12-18','2026-10-09',
    '2026-08-12','2026-09-21','2026-12-06','2026-10-28','2026-07-03'
  ]

  window.renderConstellation = container => {
    const bySlug = new Map(journalEntries.map((p,i) => [p.slug, { p, i }]))
    const activeNodes = NODES.filter(n => bySlug.has(n.id))
    const posMap = new Map(activeNodes.map(n => [n.id, n]))

    // Real edges from connections.js (deduplicated undirected pairs)
    const edges = []
    const seen = new Set()
    if(typeof connections !== 'undefined'){
      for(const [from, list] of Object.entries(connections)){
        if(!posMap.has(from)) continue
        for(const [to, note] of list){
          if(!posMap.has(to)) continue
          const key = [from, to].sort().join('|')
          if(seen.has(key)) continue
          seen.add(key)
          edges.push({ from, to, note })
        }
      }
    }

    let selectedId = activeNodes[0]?.id || ''
    let wanderIdx = 0

    container.innerHTML = `<div class="cs-page">
      <div class="cs-head">
        <div>
          <em>Constellation Atlas</em>
          <h2>记忆星图</h2>
          <p class="cs-preface">每一篇手记、一幅图版与一座展厅之间，都有一条真正写下过的线索。点选任一颗星，沿着关联漫游。</p>
        </div>
        <div class="cs-actions">
          <button type="button" class="cs-btn" id="cs-prev">${icon('arrowLeft')}<span>上一站</span></button>
          <button type="button" class="cs-btn cs-primary" id="cs-next"><span>沿线索漫游</span>${icon('arrowRight')}</button>
        </div>
      </div>

      <div class="cs-layout">
        <div class="cs-sky" role="region" aria-label="手记与展厅关联星图">
          <svg viewBox="0 0 1000 520" class="cs-svg" aria-hidden="true">
            <defs>
              <radialGradient id="cs-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#f5dca4" stop-opacity="0.32"/>
                <stop offset="100%" stop-color="#f5dca4" stop-opacity="0"/>
              </radialGradient>
            </defs>
            <g class="cs-edges">
              ${edges.map(e => {
                const a = posMap.get(e.from), b = posMap.get(e.to)
                return `<line data-from="${e.from}" data-to="${e.to}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`
              }).join('')}
            </g>
            <g class="cs-beacons">
              ${HALL_BEACONS.map(h => `<a href="${h.href}" class="cs-beacon">
                <circle cx="${h.x}" cy="${h.y}" r="18" fill="url(#cs-glow)"/>
                <polygon points="${h.x},${h.y-8} ${h.x+8},${h.y} ${h.x},${h.y+8} ${h.x-8},${h.y}"/>
                <text x="${h.x}" y="${h.y+25}">${escapeText(h.label)}</text>
              </a>`).join('')}
            </g>
            <g class="cs-stars">
              ${activeNodes.map(n => {
                const { p } = bySlug.get(n.id)
                const lit = saved.has(bySlug.get(n.id).i)
                return `<g class="cs-node ${lit?'is-saved':''}" data-node="${n.id}" tabindex="0" role="button" aria-label="${escapeText(p.title)}">
                  <circle class="cs-halo" cx="${n.x}" cy="${n.y}" r="26" fill="url(#cs-glow)"/>
                  <circle class="cs-core" cx="${n.x}" cy="${n.y}" r="${lit?6.5:5}"/>
                  <text class="cs-label" x="${n.x}" y="${n.y-14}">${escapeText(p.title.slice(0,10))}</text>
                </g>`
              }).join('')}
            </g>
          </svg>
        </div>

        <aside class="cs-card" id="cs-card" aria-live="polite"></aside>
      </div>
    </div>`

    const card = container.querySelector('#cs-card')
    if(!activeNodes.length){
      card.innerHTML = `<div style="padding:26px 22px"><h3 style="margin:0 0 8px;padding:0">星空正等待第一颗星。</h3><p class="cs-excerpt" style="margin:0 0 14px">目前还没有公开长文。你仍可以直接点击上方星图里的三维展厅信标，步入永恒博物馆。</p><a class="cs-btn cs-primary" href="./museum/?hall=atrium">${icon('museum')}<span>步入星穹大厅</span></a></div>`
      container.querySelector('#cs-next').disabled = true
      container.querySelector('#cs-prev').disabled = true
      return
    }
    function select(slug){
      const entry = bySlug.get(slug)
      if(!entry) return
      selectedId = slug
      const node = posMap.get(slug)
      const { p, i } = entry
      const wIdx = wanderOrder.indexOf(slug)
      if(wIdx >= 0) wanderIdx = wIdx

      container.querySelectorAll('.cs-node').forEach(el => {
        el.classList.toggle('active', el.dataset.node === slug)
      })
      container.querySelectorAll('.cs-edges line').forEach(line => {
        const hit = line.dataset.from === slug || line.dataset.to === slug
        line.classList.toggle('lit', hit)
      })

      const related = (typeof connections !== 'undefined' && connections[slug]) || []
      const lt = window.LIGHT_TIME?.[p.cover]
      const cov = p.cover ? (p.cover.includes('/') ? p.cover : p.cover + '.jpg') : ''
      card.innerHTML = `${cov?`<img class="cs-cover" src="${escapeText(cov)}" alt="${escapeText(p.title)}">`:''}
        <div class="cs-meta"><span>${escapeText(p.category)}</span><time>${p.date.replaceAll('-','.')}</time>${lt?`<b>${escapeText(lt.span)}</b>`:''}</div>
        <h3>${escapeText(p.title)}</h3>
        <p class="cs-excerpt">${escapeText(excerpt(p.body))}</p>
        <div class="cs-card-actions">
          <button type="button" class="cs-btn cs-primary" data-read="${i}">${icon('book')}<span>阅读全文</span></button>
          ${node?.work ? `<a class="cs-btn" href="./museum/?work=${encodeURIComponent(node.work)}">${icon('museum')}<span>步入 3D 展位</span></a>` : ''}
        </div>
        ${related.length ? `<div class="cs-links"><small>相连的星</small>${related.map(([to,note]) => {
          const dest = bySlug.get(to)
          if(!dest) return ''
          return `<button type="button" data-jump="${to}"><strong>${escapeText(dest.p.title)}</strong><span>${escapeText(note)}</span></button>`
        }).join('')}</div>` : ''}`

      card.querySelector('[data-read]').onclick = () => read(i)
      card.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => select(b.dataset.jump))
    }

    container.querySelectorAll('.cs-node').forEach(el => {
      el.addEventListener('click', () => select(el.dataset.node))
      el.addEventListener('keydown', e => {
        if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); select(el.dataset.node) }
      })
    })
    container.querySelector('#cs-next').onclick = () => {
      wanderIdx = (wanderIdx + 1) % wanderOrder.length
      select(wanderOrder[wanderIdx])
    }
    container.querySelector('#cs-prev').onclick = () => {
      wanderIdx = (wanderIdx - 1 + wanderOrder.length) % wanderOrder.length
      select(wanderOrder[wanderIdx])
    }
    select(selectedId)
  }
})()
